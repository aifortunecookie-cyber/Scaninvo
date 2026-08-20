import { z } from 'zod';

export const receiptItemSchema = z.object({
  urun_adi: z.string().min(1).max(500),
  miktar: z.coerce.number().positive().default(1),
  toplam_fiyat: z.coerce.number().finite(),
  kdv_orani: z.coerce.number().min(0).max(100).optional(),
  kdv_tutari: z.coerce.number().finite().optional(),
  discount_amount: z.coerce.number().finite().optional()
});

export const receiptSchema = z.object({
  id: z.string().min(3).max(160).optional(),
  isletme_adi: z.string().min(1).max(500),
  tarih: z.string().min(8).max(40),
  fis_numarasi: z.string().max(160).nullish(),
  fatura_numarasi: z.string().max(160).nullish(),
  seri_sira_no: z.string().max(160).nullish(),
  vergi_dairesi: z.string().max(250).nullish(),
  vergi_numarasi: z.string().max(80).nullish(),
  toplam_tutar: z.coerce.number().finite(),
  toplam_kdv: z.coerce.number().finite().nullish(),
  kategori: z.string().min(1).max(100).default('other'),
  urunler: z.array(receiptItemSchema).max(1000).default([]),
  garanti_bitis_tarihi: z.string().max(40).nullish(),
  note: z.string().max(5000).nullish(),
  currency: z.string().length(3).default('TRY'),
  exchangeRate: z.coerce.number().positive().nullish(),
  convertedAmount: z.coerce.number().finite().nullish(),
  targetCurrency: z.string().length(3).nullish(),
  image_url: z.string().max(2000).nullish(),
  customerId: z.string().max(160).nullish(),
  projectId: z.string().max(160).nullish(),
  organizationId: z.uuid().nullish(),
  uploadedByName: z.string().max(200).nullish()
});

export type ReceiptInput = z.infer<typeof receiptSchema>;

export function mapReceiptRow(row: any, items: any[] = []) {
  return {
    id: row.id,
    isletme_adi: row.merchant_name,
    tarih: new Date(row.receipt_date).toISOString(),
    fis_numarasi: row.receipt_number ?? undefined,
    fatura_numarasi: row.invoice_number ?? undefined,
    seri_sira_no: row.serial_number ?? undefined,
    vergi_dairesi: row.tax_office ?? undefined,
    vergi_numarasi: row.tax_number ?? undefined,
    toplam_tutar: Number(row.total_amount),
    toplam_kdv: row.total_vat == null ? undefined : Number(row.total_vat),
    kategori: row.category,
    currency: row.currency,
    note: row.note ?? undefined,
    customerId: row.customer_id ?? undefined,
    projectId: row.project_id ?? undefined,
    organizationId: row.organization_id ?? undefined,
    image_url: row.image_key ?? undefined,
    uploadedBy: row.uploaded_by ?? undefined,
    uploadedByName: row.uploaded_by_name ?? undefined,
    createdAt: new Date(row.created_at).toISOString(),
    urunler: items.map((item) => ({
      urun_adi: item.name,
      miktar: Number(item.quantity),
      toplam_fiyat: Number(item.total_price),
      kdv_orani: item.vat_rate == null ? undefined : Number(item.vat_rate),
      kdv_tutari: item.vat_amount == null ? undefined : Number(item.vat_amount),
      discount_amount: item.discount_amount == null ? undefined : Number(item.discount_amount)
    }))
  };
}
