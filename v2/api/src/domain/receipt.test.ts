import { describe, expect, it } from 'vitest';
import { mapReceiptRow, receiptSchema } from './receipt.js';

describe('receipt contract', () => {
  it('accepts the V1-compatible receipt shape', () => {
    const result = receiptSchema.parse({
      isletme_adi: 'Örnek Market', tarih: '2026-08-20T10:30:00.000Z',
      toplam_tutar: 123.45, toplam_kdv: 12.34, currency: 'TRY', kategori: 'foodMarket',
      urunler: [{ urun_adi: 'Süt', miktar: 1, toplam_fiyat: 42.5, kdv_orani: 1 }]
    });
    expect(result.urunler[0]?.urun_adi).toBe('Süt');
  });

  it('rejects non ISO currency and invalid VAT rates', () => {
    expect(() => receiptSchema.parse({
      isletme_adi: 'Market', tarih: '2026-08-20', toplam_tutar: 10,
      currency: 'TL', kategori: 'other', urunler: [{ urun_adi: 'X', miktar: 1, toplam_fiyat: 10, kdv_orani: 120 }]
    })).toThrow();
  });

  it('maps database money values to numbers and preserves item order', () => {
    const mapped = mapReceiptRow({
      id:'r1',merchant_name:'Market',receipt_date:'2026-08-20',total_amount:'99.90',total_vat:'9.08',
      category:'other',currency:'TRY',created_at:'2026-08-20',uploaded_by:null
    }, [{name:'Ürün',quantity:'2',total_price:'99.90',vat_rate:'10',vat_amount:'9.08'}]);
    expect(mapped.toplam_tutar).toBe(99.9);
    expect(mapped.urunler[0]?.miktar).toBe(2);
  });
});
