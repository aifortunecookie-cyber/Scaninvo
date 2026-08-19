import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import axios from 'axios';

// Bu fonksiyon, binary veriyi (Blob) Base64 string'e çevirir.
const blobToBase64 = (blob) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      // reader.result, "data:application/octet-stream;base64,..." formatında olacaktır.
      // Sadece base64 verisini almak için başlığı ayırmalıyız.
      const dataUrl = reader.result;
      const base64Data = dataUrl.split(',')[1];
      resolve(base64Data);
    };
    reader.readAsDataURL(blob);
  });
};

const downloadAndSaveExcel = async () => {
  try {
    // 1. Dosyayı binary formatında (blob) indirin.
    const response = await axios.get('https://sunucunuz.com/api/excel-indir', {
      responseType: 'blob', // Bu çok önemli!
    });

    const blob = new Blob([response.data], { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
    });

    // 2. İndirilen binary veriyi (Blob) Base64 string'e dönüştürün.
    const base64Data = await blobToBase64(blob);
    
    // Eğer sunucunuz zaten Base64 string dönüyorsa, yukarıdaki adımlara gerek yok.
    // const base64Data = response.data.base64Content;

    // 3. Dosyayı Capacitor Filesystem ile cihaza yazın.
    const fileName = `rapor-${new Date().getTime()}.xlsx`;

    const result = await Filesystem.writeFile({
      path: fileName,
      data: base64Data, // Base64 formatındaki veri
      directory: Directory.Documents, // Veya Directory.Downloads
      encoding: Encoding.UTF8, // DİKKAT: Encoding.Base64 diye bir seçenek yoktur. Capacitor v4/v5 bunu data'nın formatına göre anlar.
                               // Capacitor'ün eski sürümlerinde encoding: 'base64' denenebilir.
                               // Capacitor v5+ için 'data' bir Blob ise, encoding belirtilmez.
                               // Eğer 'data' base64 string ise, Encoding.UTF8 varsayılanı yeterli olur, Capacitor bunu anlar.
    });

    console.log('Dosya başarıyla kaydedildi:', result.uri);
    alert(`Dosya "${fileName}" adıyla Belgeler klasörüne kaydedildi.`);

  } catch (error) {
    console.error('Excel indirme hatası:', error);
    alert('Dosya indirilirken bir hata oluştu.');
  }
};
