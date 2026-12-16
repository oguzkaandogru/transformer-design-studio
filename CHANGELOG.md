# Değişiklik günlüğü

Bu dosya [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) düzenini, sürüm
numaraları [Semantic Versioning](https://semver.org/lang/tr/) kuralını izler.

## [2.0.0] — yayımlanmadı

### Eklenenler
- **Proje dosyası:** üst çubukta *Yeni / Aç / Kaydet*. Girdiler ve birim fiyatlar `.json`
  olarak kaydedilir; eski sürüm dosyaları yeni alanlar varsayılanla tamamlanarak açılır.
- **Otomatik kayıt:** son çalışma tarayıcıda saklanır ve sayfa açılınca geri yüklenir.
- **Girdi denetimi:** eksik / sıfır / negatif / çelişkili değerler alanın altında ve sağ
  panelde listelenir; düzeltilene kadar sonuç gösterilmez.
- **Optimizasyon Web Worker'da** çalışır: arayüz donmaz, ilerleme çubuğu ve iptal vardır;
  girdiler sonradan değişirse sonuç "eski" olarak işaretlenir.
- **Hata ekranı (ErrorBoundary):** beklenmeyen bir arayüz hatasında beyaz sayfa yerine
  açıklama ve "kaydı temizle" seçeneği.
- **Testler ve CI:** 26 vakalık golden regresyon, optimizasyon / doğrulama / proje dosyası
  testleri (Vitest), ESLint, GitHub Actions.

### Düzeltilenler
- Akım yoğunluğu çok yüksek olduğunda **kısa devre sıcaklığı** negatif °C çıkıyor ve tasarım
  "uygun" görünüyordu; artık sınırsız (∞) kabul edilip ihlal olarak raporlanıyor. Golden
  vakalardan ikisinde (−665 °C ve −985 °C) bu durum gizliydi.
- **Gaz yastığı basıncı**nda yağ genleşmesi gaz hacmini aştığında negatif basınç çıkıyordu;
  artık ihlal.
- Hesaplanamayan (NaN / ∞) büyüklükler ve sıfır/negatif iletken kesiti artık ihlal; eskiden
  karşılaştırmalar `false` döndüğü için yeşil "Tüm kısıtlar sağlanıyor" görünebiliyordu.
- "Elektriksel boşluklar otomatik" kapatıldığında kenar payı (`edge`) tanımsızdı ve sargı
  gradyanları NaN çıkıyordu; varsayılan 60 mm eklendi.
- Kanat hatvesi boş veya çok küçükken kazan çizimi sekmeyi çökertiyordu.
- Genleşme şeması gaz yastığı yüksekliğini her zaman 250 mm gösteriyordu.
- Tasarım kimlik kartında tolerans renkleri ihlal kuralıyla çelişiyordu (garantinin
  altındaki kayıp kırmızı, tolerans dışı Uk yeşil görünebiliyordu); kayıp kartı girilen
  tolerans yerine sabit %15 kullanıyordu.
- Optimizasyon sonucu Tasarım sekmesine aktarılırken elle girilmiş net kesit / pencere eni
  korunuyor, bu yüzden aktarılan tasarım optimizasyondakinden farklı olabiliyordu.
- Boş formda "Ön Tasarım Öner" NaN değerler yazıyordu; artık asgari isterler girilmeden
  düğme etkin değil. İnşa boyu boşsa tipik pencere/çap oranıyla başlatılıyor.
- Sekme düğmeleri her çizimde yeniden oluşturuluyordu (odak kayboluyordu); tablo içinde
  geçersiz `<p>`; seçim kutularında açıklama (tooltip) görünmüyordu; sürükleme dinleyicileri
  bileşen kapanınca temizlenmiyordu; optimizasyon kartındaki ağırlıkta soğutucu eksikti.

### Değişenler
- Hesap motoru `src/engine/` altında modüllere ayrıldı. Sayısal sonuçlar, yukarıdaki bilinçli
  düzeltmeler dışında, önceki sürümle birebir aynıdır (golden test).
- Node 20 veya üzeri gerekir.

## [1.0.0]
- İlk yayımlanan sürüm.
