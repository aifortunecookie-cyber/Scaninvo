import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../services/firebase';

export async function analyzeReceiptImage(imageBase64: string, prompt: string, mimeType: string = 'image/jpeg') {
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

export async function analyzeExpenses(receipts: any[], promptText?: string, language: string = 'tr'): Promise<any> {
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
