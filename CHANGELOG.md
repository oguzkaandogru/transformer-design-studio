# Değişiklik günlüğü

Bu dosya [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) düzenini, sürüm
numaraları [Semantic Versioning](https://semver.org/lang/tr/) kuralını izler.

## [2.1.0] — yayımlanmadı

### İngilizce arayüz
- Üst çubukta **TR | EN** seçimi: tüm ekranlar, çizim etiketleri, yardım metinleri, hata ve
  ihlal mesajları, optimizasyon tablosu ve yazdırılan rapor iki dilde. Seçim tarayıcıda
  saklanır; ilk açılışta tarayıcı dili Türkçe değilse İngilizce gelir.
- Hesap sonuçları ve Türkçe metinler değişmedi; proje dosyaları iki dilde de aynıdır.
- `src/i18n/`: metinler kodda Türkçe yazılıp `tr("…")` ile sarılır, İngilizcesi `en.js`
  sözlüğündedir. `tests/i18n.test.js` eksik veya kullanılmayan çeviriyi yakalar.

### Testler
- Golden testi sayıları son bit yuvarlamasına toleranslı karşılaştırır (göreli 1e-9).
  CI'daki Node 22 ile yerel Node 24 arasındaki son basamak farkı (`pre-ges`, `Pstray`)
  v2.0.0'dan beri CI'ı kırıyordu; hesap sonuçları değişmedi.

### AB Ecodesign kontrolü ve toplam sahip olma maliyeti (TOC)
- **Ecodesign (AB 548/2014, 2019/1783 değişikliğiyle):** yağlı trafolar için kayıp
  sınırları yönetmeliğin resmi metninden alındı (`src/engine/ecodesign.js`).
  - 3150 kVA'ya kadar ve Um ≤ 36 kV: Tablo I.1 P0 ve Pk üst sınırları, satırlar arasında
    doğrusal ara değer; 36 kV sargı veya 3.6 kV üstü AG için Tablo I.3a düzeltmesi
    (Pk +%10, P0 +%15).
  - 3150 kVA üstü veya Um > 36 kV: Tablo I.7 en düşük tepe verim endeksi (PEI).
  - Tier 2 (varsayılan), Tier 1 veya kapalı; Um otomatik bulunur ya da elle girilir.
  - Sonuç garanti şeridinde, Özet sekmesindeki kartta (tasarım ve garanti değerleri ayrı)
    ve yazdırılan raporda görünür. Bilgi amaçlıdır, ihlal listesine girmez.
  - Modellenmeyenler: çift gerilimli sargılar (Tablo I.3b), direk tipi trafolar (Tablo I.6),
    PEI'de soğutma gücü (ONAN kabulü).
- **TOC = malzeme maliyeti + A·P0 + B·Pk:** Fiyatlar bölümünde A ve B katsayıları
  (para birimi/W) ve enerji fiyatı, süre, iskonto oranı ve yük oranından A ile B'yi bulan
  hesaplayıcı. TOC garanti şeridinde, Maliyet sekmesinde ve raporda gösterilir.
- **Optimizasyon ölçütü:** adaylar malzeme maliyetine veya TOC'a göre sıralanabilir.
  Tabloya TOC ve Ecodesign (Eco) sütunları eklendi; "Fark" seçilen ölçüte göre.
- Proje dosyasına yeni alanlar: `ecoTier`, `ecoUmHV`, `ecoUmLV` (girdiler) ve
  `capA`, `capB`, `optBy` (fiyatlar). Eski dosyalar varsayılanlarla açılır.
- Golden dosyası yalnızca bu üç yeni girdi alanı için yenilendi; hesap sonuçları değişmedi.

### Arayüz yenilemesi (hesap sonuçları değişmez)
- **Yeni düzen:** solda dikey bölüm listesi, ortada girdi paneli, sağda sonuçlar. Orta
  genişlikte bölümler yatay şerit olur; telefonda "Girdiler / Sonuçlar" arasında geçilir.
- **Hep görünen garanti şeridi:** durum, P0, Pk, Uk, IEC toplam kayıp sınırı, maliyet ve
  ağırlık; her değer garantiye göre renklendirilir. Durum kutusu ihlallere götürür.
- **Sonuçlar sekmelere ayrıldı:** Özet, Çizimler, Elektriksel, Nüve ve sargılar, Isıl ve tank,
  Maliyet, Bara (bara hesabı açıksa).
- **Hatalara ve elle değerlere bağlantı:** bölüm listesinde hatalı alan sayısı görünür;
  hata listesinden veya "Etkin elle değerler" kartından ilgili alana tek tıkla gidilir.
- **Ön tasarım** kendi bölümüne, **Optimizasyon** sonuç sekmelerine taşındı.
- **Optimizasyon tablosu:** sütuna göre sıralama, en üstte mevcut tasarım ve her aday için
  maliyet farkı, satırdan "Tasarıma yükle".
- **Görsel dil:** nötr gri/beyaz yüzeyler, tek mavi vurgu rengi, daha büyük ve okunaklı yazı,
  büyük harfli başlıklar yerine normal yazım. Renkler ve yazı tipleri tek dosyada
  (`src/ui/theme.js`).
- Binlik ayırıcı ince boşluk (32 804), çünkü uygulamada ondalık ayırıcı nokta.
- Kimlik kartındaki Uk toleransı artık IEC kuralıyla daraltılmış değeri gösteriyor.
- Arayüz dosyası bölündü: `src/ui/` (tema, kontroller, görünümler, sonuçlar, şerit, optimizasyon).

## [2.0.0] — 2026-12-16

### Model değişiklikleri (sonuçları değiştirir)
Kaynak: K.R.M. Nair, *Power and Distribution Transformers*, CRC Press 2021; IEC 60076-1 / -5.
- **Kısa devre sıcaklığı, alüminyum:** sabit 235 yerine **225** (Denk. 14.3). Örnek
  tasarımda AG/YG ≈ 1 °C düşer.
- **Gaz yastığı basıncı:** yağ genleşmesi ortalama yağ sıcaklığından,
  **Ta + 0,8·Δθyağ − T_dolum** ile hesaplanır (Denk. 13.4–13.5, Ek A.1.10). Önceki sürüm
  Ta yerine sargı ısınmasını kullanıyordu; örnekte ΔP 0,736 → 0,545 kg/cm².
- **Hoop gerilmesi, alüminyum:** Denk. 14.5'in β katsayısı bakır içindir; kuvvet özdirence
  bağlı olmadığından Al sargıda eşdeğer bakır direnci kullanılır (mühendislik kabulü).
  Örnekte YG 529 → 328 kg/cm².
- **IEC 60076-1 Tablo 1 toleransları** (İsterler'de kapatılabilir): toplam kayıp en fazla
  +%10; Uk ≥ %10 için ±%7,5; oran toleransı %0,5 veya Uk/10'un küçüğü.
- **Ses basıncı garantisi** girildiyse aşılması artık ihlal.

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
- **Tam tasarım raporu:** üst çubukta *Rapor* (önizleme) ve *Yazdır / PDF*; nüve, sargılar,
  kayıplar, ısıl, kısa devre, ses, ağırlık/maliyet, verim ve kademe tabloları, ihlal listesi.
- **Para birimi seçimi** ($, €, ₺, £) — yalnızca gösterim.
- **Testler ve CI:** 26 vakalık golden regresyon, fizik değişmezleri, IEC kuralları,
  optimizasyon / doğrulama / proje dosyası testleri (Vitest, 82 test), ESLint, GitHub Actions.
- Klavyeyle kullanılabilir panel bölme çubuğu, sekmelerde ARIA rolleri.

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

- Proje dosyası açılırken alan türleri ve seçim değerleri denetlenir; bozuk veya kötü
  niyetli bir dosya uygulamayı çökertemez (2 MB sınırı).

### Bilinen sınırlamalar (testlerde `it.skip` ile belgelendi)
- Düşük gerilim sınıflarında (Um < 12 kV) bazı otomatik açıklıklar tabloda olmadığı için
  36 kV değerine düşer (ihtiyatlı ama büyük).
- Nüve çapı 1 mm adımla değiştiğinde kademe genişliklerinin 10 mm'ye yuvarlanması kesiti
  nadiren küçültebilir; tasarım ızgarası 5 mm adımla çalıştığı için optimizasyonu etkilemez.
- Bağlantı grubu yalnızca Dyn11 / Dyn5 (YG üçgen, AG yıldız).

### Değişenler
- Hesap motoru `src/engine/` altında modüllere ayrıldı. Sayısal sonuçlar, yukarıdaki bilinçli
  düzeltmeler dışında, önceki sürümle birebir aynıdır (golden test).
- Node 20 veya üzeri gerekir.

## [1.0.0]
- İlk yayımlanan sürüm.
