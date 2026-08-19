import { onCall, HttpsError } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { GoogleGenAI } from "@google/genai";
import * as nodemailer from "nodemailer";
import { constants } from "crypto";

initializeApp();

// Initialize Gemini
const apiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey: apiKey || '' });

const receiptSchema = {
    type: "OBJECT" as const,
    properties: {
        isletme_adi: { type: "STRING" as const, description: "Merchant/business name at the top of the receipt." },
        tarih: { type: "STRING" as const, description: "Receipt date and time in YYYY-MM-DD HH:MM format. Use 00:00 if time is missing." },
        toplam_tutar: { type: "NUMBER" as const, description: "Grand total / total due / amount payable at the bottom of the receipt. NOT subtotal or tax base. Use dot (.) as decimal separator." },
        para_birimi: { type: "STRING" as const, description: "ISO 4217 currency code detected from the receipt. ₺/TL→TRY, €→EUR, $→USD, £→GBP, ¥→JPY, ₹→INR, CHF→CHF, kr→SEK/NOK/DKK, R$→BRL, A$→AUD, C$→CAD. If no symbol, infer from merchant's country." },
        toplam_kdv: { type: "NUMBER" as const, description: "Total tax/VAT/KDV/IVA/MwSt/GST amount on the receipt. Use dot (.) as decimal separator." },
        fis_numarasi: { type: "STRING" as const, description: "Receipt number (FİŞ NO) or transaction ID (if available)." },
        fatura_numarasi: { type: "STRING" as const, description: "Invoice number only (FATURA NO). Do NOT put tax registration number (VKN/TCKN/VD) here." },
        seri_sira_no: { type: "STRING" as const, description: "Serial or sequence number (if available)." },
        vergi_dairesi: { type: "STRING" as const, description: "Tax office name (Vergi Dairesi / VD). Example: 'Ayvalık VD', 'Kadıköy VD'. Extract from lines like 'AYV.VD.', 'VD:', 'Vergi Dairesi:'." },
        vergi_numarasi: { type: "STRING" as const, description: "Tax registration number (VKN or TCKN). The number after 'VD:', 'VKN:', 'TCKN:'. Example: '0991407556'. Do NOT confuse with receipt number or invoice number." },
        kategori: { type: "STRING" as const, description: "Expense category. Values: foodMarket, diningOut, fuelAndVehicleOps, transportAndTransit, lodgingAndTravel, healthAndPharmacy, personalCareAndBeauty, clothingAndAccessories, electronicsAndAppliances, homeAndLiving, specialtyFood, subscriptionsAndDigital, educationAndStationery, utilitiesAndBills, entertainmentAndCulture, giftsAndDonations, hobbyAndSports, repairsAndServices, taxesAndOfficialPayments, financialTransactions, other" },
        urunler: {
            type: "ARRAY" as const,
            description: "ALL line items from the receipt. Extract EXACTLY as printed. DO NOT subtract or distribute discounts. Include any discounts as separate negative items.",
            items: {
                type: "OBJECT" as const,
                properties: {
                    urun_adi: { type: "STRING" as const, description: "Product or service name exactly as printed. Merge multi-line names." },
                    miktar: { type: "NUMBER" as const, description: "Quantity. Default 1 if not shown." },
                    toplam_fiyat: { type: "NUMBER" as const, description: "Price printed next to this item. Use dot (.) as decimal separator. Negative for discounts/cancellations." },
                    kdv_orani: { type: "NUMBER" as const, description: "Tax rate number printed next to this item on the receipt (e.g., 1, 10, 20). READ from receipt, do not guess." },
                    kdv_tutari: { type: "NUMBER" as const, description: "Tax amount if explicitly printed on receipt for this item. Otherwise set to 0." }
                },
                required: ['urun_adi', 'miktar', 'toplam_fiyat', 'kdv_orani'],
            }
        }
    },
    required: ['isletme_adi', 'tarih', 'toplam_tutar', 'toplam_kdv', 'para_birimi', 'kategori', 'urunler'],
};

const expenseAnalysisSchema = {
    type: "OBJECT" as const,
    properties: {
        summary: {
            type: "STRING" as const,
            description: "A comprehensive executive summary of the expense report, including total spend, average per receipt, and key financial patterns."
        },
        topCategory: {
            type: "STRING" as const,
            description: "The primary expense category with highest spend or highest frequency (e.g. foodMarket, diningOut, utilitiesAndBills, etc.)."
        },
        savingsTips: {
            type: "ARRAY" as const,
            description: "3 to 5 practical, actionable recommendations for cost optimization, tax savings, and budget control based on the analyzed receipts.",
            items: {
                type: "STRING" as const
            }
        },
        analysis: {
            type: "STRING" as const,
            description: "Detailed breakdown of spending trends, tax deductions/VAT breakdown, recurring expenses, and anomalous or high-value purchases."
        }
    },
    required: ['summary', 'topCategory', 'savingsTips', 'analysis']
};

export const analyzeReceipt = onCall({ cors: true, minInstances: 0, maxInstances: 10, invoker: 'public', timeoutSeconds: 120 }, async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }
    const { imageBase64, prompt, mimeType } = request.data;

    if (!imageBase64) {
        throw new HttpsError('invalid-argument', 'The function must be called with an "imageBase64" argument.');
    }

    if (!apiKey) {
        logger.error("API Key missing");
        throw new HttpsError('internal', 'Gemini API Key is not configured.');
    }

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: {
                parts: [{
                    inlineData: {
                        mimeType: mimeType || 'image/jpeg',
                        data: imageBase64,
                    },
                }, {
                    text: prompt || `Bu bir fiş/fatura görüntüsüdür. Fişi satır satır oku ve aynen yaz. Hiçbir hesaplama yapma, sadece gördüğünü yaz.

KURALLAR:
1. TOPLAM: Fişin en altındaki TOPLAM / TOTAL satırını bul, oradaki sayıyı aynen kopyala. Kendin toplama yapma. Ondalık ayırıcı olarak nokta (.) kullan.
2. ÜRÜNLER: Fişte gördüğün her satırı sırayla listele:
   - Ürün adını aynen yaz
   - Yanında yazan fiyatı aynen yaz
   - Yanında yazan KDV/vergi oranını (%1, %10, %20 gibi) aynen oku. Ürün adından tahmin etme, fişte ne yazıyorsa onu yaz.
   - İndirim satırlarını (İndirim, IND, negatif tutarlar) ayrı satır olarak eksi fiyatla yaz
   - İptal satırlarını (URUN IPTAL, İPTAL) ayrı satır olarak eksi fiyatla yaz
   - Hiçbir ürünü atlama, fiş ne kadar uzun olursa olsun hepsini yaz
3. KDV TOPLAMI: Fişin altındaki TOPKDV satırını bul, oradaki sayıyı aynen kopyala.
4. VERGİ BİLGİLERİ: Fişte VD (Vergi Dairesi) ve VKN/TCKN (Vergi Kimlik No) varsa bunları ayrı ayrı oku. "AYV.VD.:0991407556" gibi satırlarda VD=Ayvalık, VKN=0991407556. Bu numarayı fatura_numarasi ile KARIŞTIRMA.
5. FİŞ/FATURA NUMARASI: FİŞ NO ve FATURA NO alanlarını doğru şekilde ayrıştır. Vergi numarası (VKN) fatura numarası DEĞİLDİR.
6. Para birimi: ₺/TL→TRY, €→EUR, $→USD, £→GBP, ¥→JPY, ₹→INR, CHF, kr→SEK/NOK/DKK, R$→BRL. Sembol yoksa fişin dilinden ve ülkesinden çıkar.
7. Kategori: foodMarket, diningOut, fuelAndVehicleOps, transportAndTransit, lodgingAndTravel, healthAndPharmacy, personalCareAndBeauty, clothingAndAccessories, electronicsAndAppliances, homeAndLiving, specialtyFood, subscriptionsAndDigital, educationAndStationery, utilitiesAndBills, entertainmentAndCulture, giftsAndDonations, hobbyAndSports, repairsAndServices, taxesAndOfficialPayments, financialTransactions, other.
8. FARKLI DİLLER: Fiş Türkçe olmayabilir. Almanca (MwSt/USt), İngilizce (VAT), Fransızca (TVA), İspanyolca (IVA), İtalyanca (IVA), Japonca (消費税) gibi dillerdeki vergi terimlerini de tanı. Vergi oranını fişte yazan değerden oku.`
                }]
            },
            config: {
                responseMimeType: "application/json",
                responseSchema: receiptSchema,
            },
        });

        const text = response.text;
        if (!text) throw new Error('AI empty response');

        const receiptData = JSON.parse(text);

        return {
            receipt: receiptData,
            usage: response.usageMetadata
        };
    } catch (error: any) {
        logger.error("Gemini Error:", error);
        throw new HttpsError('internal', 'Error analyzing receipt: ' + error.message);
    }
});

// Expense Analysis Function
export const analyzeExpenses = onCall({ cors: true, minInstances: 0, maxInstances: 10, invoker: 'public', timeoutSeconds: 120 }, async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }
    const { receipts, promptText, language = 'tr' } = request.data;

    if (!receipts || !Array.isArray(receipts) || receipts.length === 0) {
        throw new HttpsError('invalid-argument', 'The function must be called with a non-empty "receipts" array.');
    }

    if (!apiKey) {
        logger.error("API Key missing");
        throw new HttpsError('internal', 'Gemini API Key is not configured.');
    }

    try {
        const sanitizedReceipts = receipts.slice(0, 50).map((r: any) => ({
            isletme_adi: r.isletme_adi || 'Bilinmeyen İşletme',
            tarih: r.tarih || '',
            toplam_tutar: r.toplam_tutar || 0,
            para_birimi: r.para_birimi || r.currency || 'TRY',
            kategori: r.kategori || 'other',
            toplam_kdv: r.toplam_kdv || 0,
            fis_numarasi: r.fis_numarasi || '',
            fatura_numarasi: r.fatura_numarasi || '',
            urunler: Array.isArray(r.urunler) ? r.urunler.map((u: any) => ({
                urun_adi: u.urun_adi || '',
                miktar: u.miktar || 1,
                toplam_fiyat: u.toplam_fiyat || 0,
                kdv_orani: u.kdv_orani || 0
            })) : []
        }));

        const systemInstruction = `Sen Scaninvo için uzman bir finans ve muhasebe analistisin. Verilen fiş/fatura listesini incele ve kullanıcı için detaylı, profesyonel bir harcama raporu oluştur. Çıktıyı istenen JSON şemasına uygun olarak (${language === 'en' ? 'İngilizce' : language === 'de' ? 'Almanca' : 'Türkçe'} dilinde) üret.`;

        const prompt = `${promptText ? `${promptText}\n\n` : ''}Aşağıdaki ${sanitizedReceipts.length} adet fiş/fatura verisini analiz et:\n\n${JSON.stringify(sanitizedReceipts, null, 2)}`;

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: {
                parts: [{ text: `${systemInstruction}\n\n${prompt}` }]
            },
            config: {
                responseMimeType: "application/json",
                responseSchema: expenseAnalysisSchema,
            }
        });

        const text = response.text;
        if (!text) throw new Error('AI empty response');

        const analysisData = JSON.parse(text);

        return {
            analysis: analysisData,
            usage: response.usageMetadata
        };
    } catch (error: any) {
        logger.error("Expense Analysis Error:", error);
        throw new HttpsError('internal', 'Error analyzing expenses: ' + error.message);
    }
});

// Email Sender Function
export const sendInvitationEmail = onCall({ cors: true }, async (request) => {
    // Check Auth
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'User must be logged in');
    }

    const { email, inviterName, orgName, language = 'tr' } = request.data;

    if (!email || !inviterName || !orgName) {
        throw new HttpsError('invalid-argument', 'Missing email, inviterName, or orgName');
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        throw new HttpsError('invalid-argument', 'Invalid recipient email address');
    }

    const verifiedInviterEmail = request.auth.token.email || request.data.inviterEmail || '';

    // Configure Transporter
    const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || "mail.kurumsaleposta.com",
        port: 465,
        secure: true,
        auth: {
            user: process.env.SMTP_USER || "noreply@scaninvo.com",
            pass: process.env.SMTP_PASS,
        },
        tls: {
            rejectUnauthorized: false,
            secureOptions: constants.SSL_OP_LEGACY_SERVER_CONNECT
        }
    });

    // Content Translations
    const content: Record<string, any> = {
        tr: {
            subject: `Davet: ${inviterName} sizi "${orgName}" projesine davet etti`,
            greeting: 'Merhaba',
            textBody: `${inviterName} (${verifiedInviterEmail}) sizi Scaninvo üzerinde "${orgName}" organizasyonuna/projesine katılmaya davet etti.\n\nDaveti kabul etmek için uygulamaya giriş yapın ve bildirimlerinizi kontrol edin.`,
            htmlTitle: 'Ekip Daveti',
            htmlBody: `<strong>${inviterName}</strong> (${verifiedInviterEmail}), sizi Scaninvo üzerinde <strong>${orgName}</strong> projesine/ekibine üye olarak eklemek istiyor.`,
            projectLabel: 'Davet Edilen Proje/Müşteri:',
            instruction: 'Daveti kabul etmek için uygulamaya giriş yapın. Hesabınız yoksa oluşturduktan sonra daveti otomatik olarak göreceksiniz.',
            button: 'Uygulamayı Aç',
            footer: 'Bu e-posta otomatik olarak gönderilmiştir. Lütfen cevaplamayınız.',
            fallbackNote: '(Link çalışmazsa lütfen telefonunuzdan Scaninvo uygulamasını açın)'
        },
        en: {
            subject: `Invitation: ${inviterName} invited you to join "${orgName}"`,
            greeting: 'Hello',
            textBody: `${inviterName} (${verifiedInviterEmail}) has invited you to join the "${orgName}" organization/project on Scaninvo.\n\nLog in to the application and check your notifications to accept the invitation.`,
            htmlTitle: 'Team Invitation',
            htmlBody: `<strong>${inviterName}</strong> (${verifiedInviterEmail}) wants to add you as a member to the <strong>${orgName}</strong> project/team on Scaninvo.`,
            projectLabel: 'Invited Project/Customer:',
            instruction: 'Log in to the application to accept the invitation. If you don\'t have an account, you will see the invitation automatically after creating one.',
            button: 'Open Application',
            footer: 'This email was sent automatically. Please do not reply.',
            fallbackNote: '(If the link does not work, please open the Scaninvo app on your phone manually)'
        },
        de: {
            subject: `Einladung: ${inviterName} hat Sie zu "${orgName}" eingeladen`,
            greeting: 'Hallo',
            textBody: `${inviterName} (${verifiedInviterEmail}) hat Sie eingeladen, der Organisation/dem Projekt "${orgName}" auf Scaninvo beizutreten.\n\nLoggen Sie sich in die App ein und prüfen Sie Ihre Benachrichtigungen, um die Einladung anzunehmen.`,
            htmlTitle: 'Teameinladung',
            htmlBody: `<strong>${inviterName}</strong> (${verifiedInviterEmail}) möchte Sie als Mitglied zum Projekt/Team <strong>${orgName}</strong> auf Scaninvo hinzufügen.`,
            projectLabel: 'Eingeladenes Projekt/Kunde:',
            instruction: 'Loggen Sie sich in die Anwendung ein, um die Einladung anzunehmen. Wenn Sie noch kein Konto haben, sehen Sie die Einladung automatisch nach der Erstellung.',
            button: 'App öffnen',
            footer: 'Diese E-Mail wurde automatisch versendet. Bitte antworten Sie nicht darauf.',
            fallbackNote: '(Wenn der Link nicht funktioniert, öffnen Sie bitte die Scaninvo-App auf Ihrem Telefon)'
        }
    };

    const t = content[language] || content.tr;

    const mailOptions = {
        from: `"${inviterName} (Scaninvo)" <${process.env.SMTP_USER || 'noreply@scaninvo.com'}>`,
        replyTo: verifiedInviterEmail || undefined,
        to: email,
        subject: t.subject,
        text: `${t.greeting},\n\n${t.textBody}\n\nScaninvo Team`,
        html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 40px 20px; color: #333; background-color: #f9f9f9;">
                <div style="max-width: 600px; margin: 0 auto; background-color: white; border-radius: 12px; padding: 40px; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
                    <div style="text-align: center; margin-bottom: 30px;">
                        <h2 style="color: #2563eb; margin: 0;">Scaninvo</h2>
                    </div>
                    
                    <h2 style="color: #111827; font-size: 24px; margin-bottom: 20px;">${t.htmlTitle}</h2>
                    
                    <p style="font-size: 16px; line-height: 1.6; color: #374151;">${t.greeting},</p>
                    
                    <p style="font-size: 16px; line-height: 1.6; color: #374151;">
                        ${t.htmlBody}
                    </p>
                    
                    <div style="background-color: #f3f4f6; border-radius: 8px; padding: 20px; margin: 30px 0;">
                        <p style="margin: 0; font-size: 14px; color: #6b7280;">${t.projectLabel}</p>
                        <p style="margin: 5px 0 0 0; font-size: 18px; font-weight: 600; color: #111827;">${orgName}</p>
                    </div>

                    <p style="font-size: 16px; line-height: 1.6; color: #374151;">
                        ${t.instruction}
                    </p>
                    
                    <div style="text-align: center; margin-top: 40px; margin-bottom: 20px;">
                        <a href="scaninvo://open" style="display: inline-block; padding: 14px 30px; background-color: #2563eb; color: white; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 16px;">
                            ${t.button}
                        </a>
                    </div>

                    <p style="font-size: 14px; color: #6b7280; text-align: center;">
                        ${t.fallbackNote}
                    </p>
                    
                    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;" />
                    
                    <p style="margin: 0; font-size: 12px; color: #9ca3af; text-align: center;">
                        ${t.footer}<br>
                        © ${new Date().getFullYear()} Scaninvo. All rights reserved.
                    </p>
                </div>
            </div>
        `
    };

    try {
        await transporter.verify();
        logger.info("SMTP Connection verified");

        const info = await transporter.sendMail(mailOptions);
        logger.info("Email sent:", info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error: any) {
        logger.error("Email send error:", error);
        throw new HttpsError('internal', 'Email could not be sent: ' + error.message);
    }
});

// Submit Receipt Function with Authorization Validation
export const submitReceipt = onCall({ cors: true }, async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'User must be logged in');
    }

    const { receipt, targetOwnerEmail } = request.data;

    if (!receipt || !targetOwnerEmail) {
        throw new HttpsError('invalid-argument', 'Missing receipt or targetOwnerEmail');
    }

    const callerEmail = (request.auth.token.email || '').toLowerCase();
    const callerUid = request.auth.uid;
    const targetEmail = targetOwnerEmail.toLowerCase();

    const db = getFirestore();

    // Authorization check: Caller is either uploading to own account, or is an authorized folder member
    if (callerEmail !== targetEmail && callerUid !== targetEmail) {
        let isAuthorized = false;

        // Check if caller has folder access in caller's profile
        try {
            const callerDoc = await db.collection('users').doc(callerEmail || callerUid).get();
            if (callerDoc.exists) {
                const callerData = callerDoc.data();
                const folderAccess = callerData?.profile?.folderAccess || [];
                const matchingAccess = folderAccess.find((f: any) =>
                    f.invitedByEmail?.toLowerCase() === targetEmail &&
                    (f.folderId === receipt.projectId || f.folderId === receipt.customerId)
                );
                if (matchingAccess) {
                    isAuthorized = true;
                }
            }
        } catch (authErr) {
            logger.warn("Caller folderAccess check failed", authErr);
        }

        // Secondary check: verify target folder's member list
        if (!isAuthorized && (receipt.projectId || receipt.customerId)) {
            try {
                const folderType = receipt.customerId ? 'customers' : 'projects';
                const folderId = receipt.customerId || receipt.projectId;
                const folderDoc = await db.collection('users').doc(targetEmail).collection(folderType).doc(folderId).get();
                if (folderDoc.exists) {
                    const folderData = folderDoc.data();
                    const members = folderData?.members || [];
                    const isMember = members.some((m: any) =>
                        (m.email && m.email.toLowerCase() === callerEmail) ||
                        (m.uid && m.uid === callerUid)
                    );
                    if (isMember) {
                        isAuthorized = true;
                    }
                }
            } catch (folderErr) {
                logger.warn("Folder doc member check failed", folderErr);
            }
        }

        if (!isAuthorized) {
            logger.warn(`Unauthorized receipt submission attempt by ${callerEmail} (${callerUid}) to ${targetEmail}`);
            throw new HttpsError('permission-denied', 'You do not have permission to submit receipts to this account or folder.');
        }
    }

    try {
        const receiptId = receipt.id || `receipt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

        const uploaderName = request.data.uploaderDisplayName ||
            request.auth.token.name ||
            request.auth.token.email ||
            'Unknown';

        const finalReceipt = {
            ...receipt,
            id: receiptId,
            uploadedBy: callerUid,
            uploadedByName: uploaderName,
            createdAt: new Date().toISOString()
        };

        await db.collection('users').doc(targetEmail).collection('receipts').doc(receiptId).set(finalReceipt);

        return { success: true, receiptId };
    } catch (error: any) {
        logger.error("Submit Receipt Error:", error);
        throw new HttpsError('internal', 'Failed to save receipt: ' + error.message);
    }
});
