import React from 'react';

export const Terms: React.FC = () => {
    return (
        <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto', color: 'var(--text-primary)' }}>
            <header style={{ marginBottom: '2rem' }}>
                <p style={{ color: 'var(--text-secondary)' }}>Güncel sürüm: 2025-01-05</p>
                <h1 style={{ marginBottom: '1rem', color: 'var(--primary)' }}>Scaninvo Hizmet Şartları</h1>
                <p style={{ color: 'var(--text-secondary)' }}>
                    Bu şartlar Scaninvo uygulamasını (web, iOS ve Android) kullanırken geçerlidir. Uygulamayı kullanarak bu
                    şartları, <a href="/privacy-policy" style={{ color: 'var(--primary)' }}>Gizlilik Politikamızı</a> ve <a href="/data-deletion" style={{ color: 'var(--primary)' }}>veri silme süreçlerini</a> kabul etmiş olursunuz.
                </p>
            </header>

            <div className="card" style={{ padding: '2rem', background: 'var(--surface)', borderRadius: '16px', border: '1px solid var(--border)' }}>
                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>Hesap ve Kullanım</h2>
                    <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        <li>Hesap oluştururken doğru ve güncel bilgi vermekle yükümlüsünüz.</li>
                        <li>Hesabınızın güvenliğinden siz sorumlusunuz; paylaşılmış veya izinsiz erişim durumunda bizi bilgilendirin.</li>
                        <li>Uygulama; fiş/fatura verilerinizi saklama, kategorize etme ve raporlama amaçlıdır. Üçüncü taraflarla paylaşmadan önce doğruluk kontrolü size aittir.</li>
                    </ul>
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>Ücretlendirme ve Üyelik</h2>
                    <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        <li>Ücretli planlar, belirtilen kullanım limitleri ve yenileme tarihlerine tabidir.</li>
                        <li>Deneme veya bekleyen üyelikler, ödeme doğrulanana kadar sınırlı kalabilir.</li>
                        <li>Mağaza (App Store / Google Play) iadeleri ilgili mağaza politikalarına göre gerçekleştirilir.</li>
                    </ul>
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>Veri Gizliliği ve İzinler</h2>
                    <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        <li>Kamera ve dosya erişimi, fiş/fatura tarama özelliği için gereklidir; izinleri dilediğiniz zaman kapatabilirsiniz.</li>
                        <li>Veri işleme detayları ve saklama süreleri için <a href="/privacy-policy" style={{ color: 'var(--primary)' }}>Gizlilik Politikası</a> geçerlidir.</li>
                        <li>Hesap ve verilerinizi dilediğiniz zaman uygulama içinden silebilirsiniz.</li>
                    </ul>
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>Sorumluluk Reddi</h2>
                    <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        <li>Scaninvo, girilen verilerin doğruluğundan ve mevzuata uygunluğundan kullanıcıyı sorumlu tutar.</li>
                        <li>Üçüncü taraf servislerdeki kesinti veya hatalardan doğan veri kaybı/erişim sorunlarında makul destek sağlanır ancak tazmin sorumluluğu bulunmaz.</li>
                    </ul>
                </section>

                <section style={{ marginBottom: '2rem' }}>
                    <h2 style={{ marginBottom: '1rem' }}>Fesih ve Hesap Silme</h2>
                    <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        <li>Hesabınızı uygulama içindeki “Hesabı Sil” özelliğiyle kapatabilir, tüm verilerinizi silebilirsiniz.</li>
                        <li>Şartları ihlal eden veya kötüye kullanım tespit edilen hesaplar askıya alınabilir ya da sonlandırılabilir.</li>
                    </ul>
                </section>

                <section>
                    <h2 style={{ marginBottom: '1rem' }}>İletişim</h2>
                    <p style={{ color: 'var(--text-secondary)' }}>Soru ve talepler için: <a href="mailto:support@scaninvo.com" style={{ color: 'var(--primary)' }}>support@scaninvo.com</a></p>
                </section>
            </div>
        </div>
    );
};
