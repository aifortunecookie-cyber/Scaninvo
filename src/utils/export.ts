import * as XLSX from 'xlsx';
import { Receipt } from '../types';
import { CATEGORY_DEFINITIONS } from '../constants/categories';

import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

interface ExportOptions {
    language?: 'tr' | 'en' | 'de';
    currency?: string;
    t?: (key: string) => string;
}

export const exportReceiptsToExcel = async (
    receipts: Receipt[],
    options: ExportOptions = {}
) => {
    const { language = 'tr', currency = 'TRY', t } = options;

    // Get translation function or use fallback
    const translate = (key: string): string => {
        if (t) return t(key);
        // Fallback translations
        const fallbacks: Record<string, Record<string, string>> = {
            'export.date': { tr: 'Tarih', en: 'Date', de: 'Datum' },
            'export.businessName': { tr: 'İşletme Adı', en: 'Business Name', de: 'Geschäftsname' },
            'export.category': { tr: 'Kategori', en: 'Category', de: 'Kategorie' },
            'export.receiptNo': { tr: 'Fiş No', en: 'Receipt No', de: 'Beleg-Nr' },
            'export.invoiceNo': { tr: 'Fatura No', en: 'Invoice No', de: 'Rechnungs-Nr' },
            'export.note': { tr: 'Not', en: 'Note', de: 'Notiz' },
            'export.totalAmount': { tr: 'Toplam Tutar', en: 'Total Amount', de: 'Gesamtbetrag' },
            'export.totalVAT': { tr: 'Toplam KDV', en: 'Total VAT', de: 'Gesamt-MwSt' },
            'export.productCount': { tr: 'Ürün Sayısı', en: 'Product Count', de: 'Produktanzahl' },
            'export.productDetails': { tr: 'Ürün Detayları', en: 'Product Details', de: 'Produktdetails' },
            'export.filename': { tr: 'harcamalarim', en: 'expenses', de: 'ausgaben' },
            'export.sheetName': { tr: 'Harcamalar', en: 'Expenses', de: 'Ausgaben' }
        };
        return fallbacks[key]?.[language] || key;
    };

    // Get locale for date formatting
    const locale = language === 'tr' ? 'tr-TR' : language === 'de' ? 'de-DE' : 'en-GB';

    // Translate category name
    const translateCategory = (canonical: string): string => {
        const cat = CATEGORY_DEFINITIONS.find(c => c.canonical === canonical);
        if (!cat) return canonical;
        const langKey = (language && language in (cat.translations || {}) ? language : 'tr') as 'tr' | 'en' | 'de';
        return cat.translations?.[langKey] || canonical;
    };

    // Find all unique VAT rates across all receipts to create dynamic columns
    const allVatRates = new Set<number>();
    receipts.forEach(r => {
        const items = Array.isArray(r.urunler) ? r.urunler : [];
        items.forEach(item => {
            if (item.kdv_orani !== undefined && item.kdv_orani !== null) {
                allVatRates.add(Number(item.kdv_orani));
            }
        });
    });
    const sortedVatRates = Array.from(allVatRates).sort((a, b) => a - b);

    // Flatten receipt data for Excel
    const data = receipts.map(r => {
        const items = Array.isArray(r.urunler) ? r.urunler : [];

        // Calculate VAT breakdown for this receipt
        const vatBreakdown: Record<number, number> = {};
        items.forEach(item => {
            const rate = Number(item.kdv_orani) || 0;
            const total = Number(item.toplam_fiyat) || 0;
            const base = total / (1 + rate / 100);
            const vat = total - base;
            vatBreakdown[rate] = (vatBreakdown[rate] || 0) + vat;
        });

        // Format product details
        const productDetails = items
            .map(item => `${item.urun_adi || ''} (x${item.miktar || 1})`)
            .join(', ');

        let formattedDate = '-';
        try {
            if (r.tarih) {
                formattedDate = new Date(r.tarih).toLocaleDateString(locale);
            }
        } catch {
            formattedDate = r.tarih || '-';
        }

        const row: Record<string, any> = {
            [translate('export.date')]: formattedDate,
            [translate('export.businessName')]: r.isletme_adi || '',
            [translate('export.category')]: translateCategory(r.kategori || 'other'),
            [translate('export.receiptNo')]: r.fis_numarasi || '',
            [translate('export.invoiceNo')]: r.fatura_numarasi || '',
            [translate('export.note')]: r.note || '',
            [translate('export.totalAmount')]: Number(r.toplam_tutar) || 0,
            [translate('export.totalVAT')]: Number(r.toplam_kdv) || 0,
        };

        // Add VAT columns
        sortedVatRates.forEach(rate => {
            const vatLabel = language === 'tr' ? 'KDV' : 'VAT';
            row[`${vatLabel} %${rate}`] = Math.round((vatBreakdown[rate] || 0) * 100) / 100;
        });

        row[translate('export.productCount')] = items.length;
        row[translate('export.productDetails')] = productDetails;

        return row;
    });

    // Create worksheet
    const ws = XLSX.utils.json_to_sheet(data);

    // Create workbook
    const wb = XLSX.utils.book_new();
    const sheetName = translate('export.sheetName');
    XLSX.utils.book_append_sheet(wb, ws, sheetName);

    // Generate filename based on language
    const filename = `${translate('export.filename')}.xlsx`;

    if (Capacitor.isNativePlatform()) {
        try {
            // Write to base64 string
            const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });

            // Write file to Cache directory
            const saveResult = await Filesystem.writeFile({
                path: filename,
                data: wbout,
                directory: Directory.Cache,
                // No encoding means binary/base64 in Capacitor Filesystem usually, or inferred from data? 
                // Actually usually we should just pass data.
                // If we want to be safe about writing binary data, we rely on the fact that wbout is base64.
            });

            // Share the file
            await Share.share({
                title: translate('export.filename'),
                text: `${translate('export.filename')} - ${new Date().toLocaleDateString()}`,
                url: saveResult.uri,
                dialogTitle: translate('export.sheetName'), // "Share Expenses" or similar
            });
        } catch (e) {
            console.error("Export error:", e);
            alert("Export failed: " + (e as any).message);
        }
    } else {
        // Generate Excel file and trigger download (Browser)
        XLSX.writeFile(wb, filename);
    }
};
