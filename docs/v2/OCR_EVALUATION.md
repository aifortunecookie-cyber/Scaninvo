# Scaninvo V2 OCR değerlendirmesi

Tarih: 20 Ağustos 2026

## Karar

V2'nin ilk üretim sürümünde Gemini sağlayıcısı korunacak. Sağlayıcı, backend içindeki `OcrProvider` arayüzünün arkasında olduğu için mobil uygulama değiştirilmeden başka bir motor eklenebilir. Türkiye fişlerinden oluşan etiketli bir test kümesi olmadan başka bir servisin “daha iyi” olduğu iddia edilmeyecek.

İlk karşılaştırma adayı Azure Document Intelligence `prebuilt-receipt`, ikinci aday AWS Textract `AnalyzeExpense` olmalıdır. Google Document AI Expense Parser güçlü bir üçüncü adaydır fakat resmi liste yalnızca 17 genel alan çıkardığını belirtiyor ve liste fiyatı işlem başına 0,10 USD; bu nedenle erken aşamada maliyet açısından daha zayıf görünüyor.

## Neden mevcut temel Gemini?

- Gemini görüntüyü doğrudan alabiliyor ve JSON Schema ile tip güvenli yapılandırılmış çıktı üretebiliyor. Bu, Scaninvo'nun Türkiye'ye özgü vergi dairesi, vergi numarası, KDV ve ürün alanlarını tek çağrıda istemesine imkân veriyor.
- V2 çıktıyı ayrıca Zod şemasıyla doğruluyor; sağlayıcıdan gelen bozuk JSON uygulama verisine dönüşmüyor.
- Genel amaçlı üretken model çıktıları yanlış olabilir. Google da sonradan işleme ve insan değerlendirmesini gerekli görüyor; bu yüzden sağlayıcı kararı gerçek fiş ölçümüyle verilmeli.

Resmi kaynaklar: [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output), [Gemini image understanding](https://ai.google.dev/gemini-api/docs/image-understanding).

## Adaylar

| Motor | Güçlü taraf | Risk / maliyet | Deney önceliği |
|---|---|---|---|
| Gemini | Özel Scaninvo şemasına esnek çıktı, görüntü + dil bağlamı | Alan bazında güven skoru yok; üretken hata ihtimali | Üretim temeli |
| Azure prebuilt-receipt | Fişe özel model; satır, vergi ve yapılandırılmış alanlar; baskı/el yazısı desteği | Türk fişlerindeki alan kapsamı gerçek veriyle doğrulanmalı | 1 |
| AWS Textract AnalyzeExpense | Standart alan taksonomisi, satır kalemleri, alan güven skorları; senkron/asenkron | Türkiye KDV/vergi alanları standart taksonominin dışında kalabilir; resmi örnek fiyat ilk 1 milyon sayfa için 0,01 USD/sayfa | 2 |
| Google Document AI Expense Parser | Normalizasyon ve hazır masraf alanları | 17 genel alan; resmi liste fiyatı 0,10 USD/işlem | 3 |

Resmi kaynaklar: [Azure receipt model](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/receipt?view=doc-intel-4.0.0), [AWS AnalyzeExpense](https://docs.aws.amazon.com/textract/latest/dg/invoices-receipts.html), [AWS fiyatlandırma](https://aws.amazon.com/textract/pricing/), [Google Document AI hazır modeller](https://cloud.google.com/document-ai/docs/pretrained-overview), [Google Document AI fiyatlandırma](https://cloud.google.com/products/document-ai/pricing).

## Kabul testi

Kişisel bilgiler maskelenmiş en az 300 gerçek fiş kullanılmalı:

- 200 Türkçe perakende/restoran/akaryakıt fişi
- 50 e-arşiv veya uzun fatura
- 30 düşük ışık, eğik ya da kırışık görüntü
- 20 İngilizce/Almanca fiş

Birincil ölçüt, kritik alanların ağırlıklı doğruluğudur: toplam tutar %25, tarih %15, işletme %15, KDV %15, ürün satırları %20, diğer alanlar %10. Ayrıca p50/p95 süre, başarısız çağrı oranı ve fiş başı gerçek maliyet kaydedilir. Yeni motor ancak kritik doğrulukta en az 3 puan iyileşir veya aynı doğruluğu en az %25 daha düşük maliyetle sağlarsa varsayılan yapılmalıdır.

`npm run benchmark:ocr -- <ground-truth-dir> <candidate-dir>...` komutu, sağlayıcılardan normalize edilmiş JSON çıktıları geldiğinde alan doğruluğu ve gecikme özetini üretir.
