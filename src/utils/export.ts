import { strToU8, zipSync } from 'fflate';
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

const xmlEscape = (value: unknown) => String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[character]!));
const columnName = (index: number) => { let name=''; for(let value=index+1;value;value=Math.floor((value-1)/26))name=String.fromCharCode(65+(value-1)%26)+name;return name; };

export function createWorkbook(rows: Array<Array<string|number>>, sheetName: string): Uint8Array {
    const rowXml=rows.map((row,rowIndex)=>`<row r="${rowIndex+1}">${row.map((value,columnIndex)=>{
        const reference=`${columnName(columnIndex)}${rowIndex+1}`;
        return typeof value==='number'&&Number.isFinite(value)
            ? `<c r="${reference}"${rowIndex===0?' s="1"':''}><v>${value}</v></c>`
            : `<c r="${reference}" t="inlineStr"${rowIndex===0?' s="1"':''}><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const width=rows[0]?.length??1;
    const files:Record<string,Uint8Array>={
        '[Content_Types].xml':strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'),
        '_rels/.rels':strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
        'xl/workbook.xml':strToU8(`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`),
        'xl/_rels/workbook.xml.rels':strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
        'xl/styles.xml':strToU8('<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'),
        'xl/worksheets/sheet1.xml':strToU8(`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="${width}" width="18" customWidth="1"/></cols><sheetData>${rowXml}</sheetData></worksheet>`)
    };
    return zipSync(files,{level:6});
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

    const sheetName = translate('export.sheetName');
    const headers = data.length ? Object.keys(data[0]) : [];
    const workbook = createWorkbook([headers,...data.map(row=>headers.map(header=>row[header] as string|number))],sheetName.replace(/[\\/*?:[\]]/g,' ').slice(0,31));

    // Generate filename based on language
    const filename = `${translate('export.filename')}.xlsx`;

    if (Capacitor.isNativePlatform()) {
        try {
            const bytes = workbook;
            let binary = '';
            for (let offset = 0; offset < bytes.length; offset += 0x8000) {
                binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
            }
            const wbout = btoa(binary);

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
        const buffer = workbook.buffer.slice(workbook.byteOffset,workbook.byteOffset+workbook.byteLength) as ArrayBuffer;
        const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
    }
};
