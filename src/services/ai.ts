import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../services/firebase';
import { isV2Enabled, v2Request } from './v2/client';

const pendingV2Analyses = new Map<string,string>();
const analysisKey = (type:string,targetId:string|undefined,ids:string[]) => `${type}:${targetId||''}:${[...ids].sort().join(',')}`;
export const consumePendingV2AnalysisId = (type:string,targetId:string|undefined,ids:string[]) => {
    const key=analysisKey(type,targetId,ids);const id=pendingV2Analyses.get(key);if(id)pendingV2Analyses.delete(key);return id;
};

type OcrDestination = {customerId?:string;projectId?:string;imageKey?:string};

const wait = (milliseconds:number) => new Promise(resolve=>setTimeout(resolve,milliseconds));

async function waitForV2OcrJob(jobId:string) {
    const deadline=Date.now()+180_000;
    let delay=500;
    while(Date.now()<deadline){
        const job=await v2Request<any>(`/v2/ocr/jobs/${encodeURIComponent(jobId)}`);
        if(job.status==='completed'&&job.result)return job.result;
        if(job.status==='failed')throw new Error(job.last_error||'OCR işlemi tamamlanamadı.');
        await wait(delay);delay=Math.min(Math.round(delay*1.5),3_000);
    }
    throw new Error('OCR işlemi arka planda devam ediyor; lütfen kısa süre sonra yeniden deneyin.');
}

export async function analyzeReceiptImage(imageBase64: string, prompt: string, mimeType: string = 'image/jpeg',destination?:OcrDestination) {
    if (isV2Enabled) {
        if(destination?.imageKey){
            const job=await v2Request<any>('/v2/ocr/jobs',{
                method:'POST',body:JSON.stringify({imageKey:destination.imageKey,prompt,mimeType,customerId:destination.customerId,projectId:destination.projectId})
            });
            const result=await waitForV2OcrJob(job.id);
            return {receipt:result.receipt,usage:result.usage};
        }
        const result = await v2Request<any>('/v2/ocr/analyze', {
            method: 'POST', body: JSON.stringify({ imageBase64, prompt, mimeType, ...destination })
        });
        return { receipt: result.receipt, usage: result.usage };
    }
    const functions = getFunctions(app);
    const analyzeReceiptFunction = httpsCallable(functions, 'analyzeReceipt', { timeout: 120000 });

    try {
        const result = await analyzeReceiptFunction({
            imageBase64,
            prompt,
            mimeType
        });

        const data = result.data as any;
        return {
            receipt: data.receipt,
            usage: data.usage
        };
    } catch (error: any) {
        console.error("Cloud Function Error:", error);
        throw new Error(error.message || "Failed to analyze receipt via Cloud Function");
    }
}

export async function analyzeExpenses(receipts: any[], promptText?: string, language: string = 'tr', options?: {type?:'general'|'customer'|'project';targetId?:string}): Promise<any> {
    if (isV2Enabled) {
        const type=options?.type||'general';const receiptIds=receipts.map(r=>r.id);
        const result = await v2Request<any>('/v2/analyses', {
            method: 'POST', body: JSON.stringify({ type, targetId:options?.targetId, receiptIds, promptText, language })
        });
        pendingV2Analyses.set(analysisKey(type,options?.targetId,receiptIds),result.id);
        return { analysis: result.result, usage: undefined };
    }
    const functions = getFunctions(app);
    const analyzeExpensesFunction = httpsCallable(functions, 'analyzeExpenses', { timeout: 120000 });

    try {
        const result = await analyzeExpensesFunction({
            receipts,
            promptText,
            language
        });

        const data = result.data as any;
        return {
            analysis: data.analysis,
            usage: data.usage
        };
    } catch (error: any) {
        console.error("Cloud Function analyzeExpenses Error:", error);
        throw new Error(error.message || "Failed to analyze expenses via Cloud Function");
    }
}
