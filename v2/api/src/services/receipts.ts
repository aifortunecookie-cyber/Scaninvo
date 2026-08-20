import type pg from 'pg';
import type { Database } from '../db.js';
import { transaction } from '../db.js';
import type { ReceiptInput } from '../domain/receipt.js';
import { mapReceiptRow } from '../domain/receipt.js';
import { forbidden, notFound } from '../lib/errors.js';
import { newId } from '../lib/ids.js';
import { assertScanQuota } from './quota.js';

async function replaceItems(client: pg.PoolClient, receiptId: string, items: ReceiptInput['urunler']) {
  await client.query('delete from receipt_items where receipt_id = $1', [receiptId]);
  for (const [index, item] of items.entries()) {
    await client.query(
      `insert into receipt_items(receipt_id, line_no, name, quantity, total_price, vat_rate, vat_amount, discount_amount)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [receiptId, index, item.urun_adi, item.miktar, item.toplam_fiyat, item.kdv_orani ?? null, item.kdv_tutari ?? null, item.discount_amount ?? null]
    );
  }
}

export async function createReceipt(db: Database, actorId: string, input: ReceiptInput) {
  return transaction(db, async (client) => {
    let ownerId=actorId;
    const folderType=input.customerId?'customer':input.projectId?'project':null;
    const folderId=input.customerId||input.projectId;
    if(folderType&&folderId){
      const membership=await client.query(`select owner_id,role from folder_members where folder_type=$1 and folder_id=$2 and user_id=$3 and status='active'`,[folderType,folderId,actorId]);
      if(membership.rows[0]){if(membership.rows[0].role==='viewer')throw forbidden('Bu klasöre fiş yükleme yetkiniz yok.');ownerId=membership.rows[0].owner_id;}
    }
    await client.query('select pg_advisory_xact_lock(hashtext($1))', [ownerId]);
    await assertScanQuota(client, ownerId);
    const id = input.id ?? newId('receipt');
    if (input.image_url && !/^https?:\/\//i.test(input.image_url)) {
      const upload = await client.query('select 1 from uploads where key=$1 and owner_id=$2 for update',[input.image_url,actorId]);
      if(!upload.rowCount) throw notFound('Yüklenen görsel');
      await client.query('update uploads set attached_at=now() where key=$1',[input.image_url]);
    }
    const result = await client.query(
      `insert into receipts(
        id, owner_id, uploaded_by, uploaded_by_name, customer_id, project_id, organization_id,
        merchant_name, receipt_date, receipt_number, invoice_number, serial_number, tax_office,
        tax_number, total_amount, total_vat, currency, category, warranty_end_date, note,
        image_key, exchange_rate, converted_amount, target_currency)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
       returning *`,
      [id, ownerId, actorId, input.uploadedByName ?? null, input.customerId ?? null, input.projectId ?? null,
       input.organizationId ?? null, input.isletme_adi, input.tarih, input.fis_numarasi ?? null,
       input.fatura_numarasi ?? null, input.seri_sira_no ?? null, input.vergi_dairesi ?? null,
       input.vergi_numarasi ?? null, input.toplam_tutar, input.toplam_kdv ?? null, input.currency.toUpperCase(),
       input.kategori, input.garanti_bitis_tarihi ?? null, input.note ?? null, input.image_url ?? null,
       input.exchangeRate ?? null, input.convertedAmount ?? null, input.targetCurrency?.toUpperCase() ?? null]
    );
    await replaceItems(client, id, input.urunler);
    await client.query(
      `insert into audit_logs(actor_id,event_type,entity_type,entity_id) values($1,'receipt.created','receipt',$2)`,
      [actorId, id]
    );
    return mapReceiptRow(result.rows[0], input.urunler.map((item) => ({
      name: item.urun_adi, quantity: item.miktar, total_price: item.toplam_fiyat,
      vat_rate: item.kdv_orani, vat_amount: item.kdv_tutari, discount_amount: item.discount_amount
    })));
  });
}

export async function getReceipt(db: Database, ownerId: string, id: string) {
  const result = await db.query(`select * from receipts r where id=$1 and (owner_id=$2 or (uploaded_by=$2 and exists(select 1 from folder_members fm where fm.user_id=$2 and fm.status='active' and ((fm.folder_type='customer' and fm.folder_id=r.customer_id) or (fm.folder_type='project' and fm.folder_id=r.project_id)))))`, [id, ownerId]);
  if (!result.rows[0]) throw notFound('Fiş');
  const items = await db.query('select * from receipt_items where receipt_id = $1 order by line_no', [id]);
  return mapReceiptRow(result.rows[0], items.rows);
}

export async function updateReceipt(db: Database, ownerId: string, id: string, input: ReceiptInput) {
  return transaction(db, async (client) => {
    const result = await client.query(
      `update receipts set merchant_name=$3,receipt_date=$4,receipt_number=$5,invoice_number=$6,
       serial_number=$7,tax_office=$8,tax_number=$9,total_amount=$10,total_vat=$11,currency=$12,
       category=$13,warranty_end_date=$14,note=$15,customer_id=$16,project_id=$17,organization_id=$18,
       exchange_rate=$19,converted_amount=$20,target_currency=$21,updated_at=now()
       where id=$1 and (owner_id=$2 or (uploaded_by=$2 and exists(select 1 from folder_members fm where fm.user_id=$2 and fm.status='active' and ((fm.folder_type='customer' and fm.folder_id=receipts.customer_id) or (fm.folder_type='project' and fm.folder_id=receipts.project_id))))) returning *`,
      [id, ownerId, input.isletme_adi, input.tarih, input.fis_numarasi ?? null, input.fatura_numarasi ?? null,
       input.seri_sira_no ?? null, input.vergi_dairesi ?? null, input.vergi_numarasi ?? null,
       input.toplam_tutar, input.toplam_kdv ?? null, input.currency.toUpperCase(), input.kategori,
       input.garanti_bitis_tarihi ?? null, input.note ?? null, input.customerId ?? null,
       input.projectId ?? null, input.organizationId ?? null, input.exchangeRate ?? null,
       input.convertedAmount ?? null, input.targetCurrency?.toUpperCase() ?? null]
    );
    if (!result.rows[0]) throw notFound('Fiş');
    await replaceItems(client, id, input.urunler);
    return mapReceiptRow(result.rows[0], input.urunler.map((item) => ({
      name: item.urun_adi, quantity: item.miktar, total_price: item.toplam_fiyat,
      vat_rate: item.kdv_orani, vat_amount: item.kdv_tutari, discount_amount: item.discount_amount
    })));
  });
}
