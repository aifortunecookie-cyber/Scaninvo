import { GoogleGenAI } from '@google/genai';
import { receiptSchema } from '../../domain/receipt.js';
import { AppError } from '../../lib/errors.js';
import type { OcrInput, OcrProvider, OcrResult } from './types.js';

const defaultPrompt = `Bu bir fiş veya fatura görüntüsüdür. Görüntüdeki bilgileri eksiksiz çıkar ve yalnızca JSON döndür.
Alanlar: isletme_adi, tarih (ISO tarih), toplam_tutar, toplam_kdv, currency (ISO 4217), kategori,
fis_numarasi, fatura_numarasi, seri_sira_no, vergi_dairesi, vergi_numarasi ve urunler.
urunler alanındaki her satır urun_adi, miktar, toplam_fiyat, kdv_orani ve kdv_tutari içersin.
İndirim/iptal satırlarını negatif kalem olarak koru. Tahmin etme; okunamayan isteğe bağlı alanları boş bırak.`;

const receiptResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['isletme_adi', 'tarih', 'toplam_tutar', 'currency', 'kategori', 'urunler'],
  properties: {
    isletme_adi: { type: 'string' },
    tarih: { type: 'string', description: 'ISO 8601 tarih veya tarih-saat' },
    toplam_tutar: { type: 'number' },
    toplam_kdv: { type: ['number', 'null'] },
    currency: { type: 'string', description: 'ISO 4217 üç harfli para birimi kodu' },
    kategori: { type: 'string' },
    fis_numarasi: { type: ['string', 'null'] },
    fatura_numarasi: { type: ['string', 'null'] },
    seri_sira_no: { type: ['string', 'null'] },
    vergi_dairesi: { type: ['string', 'null'] },
    vergi_numarasi: { type: ['string', 'null'] },
    urunler: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['urun_adi', 'miktar', 'toplam_fiyat'],
        properties: {
          urun_adi: { type: 'string' },
          miktar: { type: 'number' },
          toplam_fiyat: { type: 'number' },
          kdv_orani: { type: ['number', 'null'] },
          kdv_tutari: { type: ['number', 'null'] },
          discount_amount: { type: ['number', 'null'] }
        }
      }
    }
  }
} as const;

export class GeminiOcrProvider implements OcrProvider {
  readonly name = 'gemini';
  private readonly client: GoogleGenAI;

  constructor(apiKey: string, private readonly model: string) {
    this.client = new GoogleGenAI({ apiKey, httpOptions: { timeout: 60_000 } });
  }

  async analyze(input: OcrInput): Promise<OcrResult> {
    const started = performance.now();
    const response = await this.client.models.generateContent({
      model: this.model,
      contents: { parts: [
        { inlineData: { data: input.imageBase64, mimeType: input.mimeType } },
        { text: input.prompt || defaultPrompt }
      ] },
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: receiptResponseSchema
      }
    });
    if (!response.text) throw new AppError(502, 'ocr_empty_response', 'OCR sağlayıcısı boş yanıt verdi.');
    let raw: unknown;
    try { raw = JSON.parse(response.text); }
    catch { throw new AppError(502, 'ocr_invalid_response', 'OCR sağlayıcısı geçersiz JSON döndürdü.'); }
    const parsed = receiptSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(502, 'ocr_schema_mismatch', 'OCR yanıtı fiş şemasıyla uyuşmuyor.', parsed.error.flatten());
    }
    return {
      receipt: parsed.data,
      provider: this.name,
      model: this.model,
      durationMs: Math.round(performance.now() - started),
      usage: response.usageMetadata
    };
  }
}
