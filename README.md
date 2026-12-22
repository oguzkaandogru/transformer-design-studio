# Trafo Tasarım Stüdyosu

**Electrical and mechanical design calculator for oil-immersed distribution transformers.**
A single-page web application: a pure calculation engine plus a live interface that redraws
the geometry as any input changes.

🔗 **Live demo:** https://oguzkaandogru.github.io/transformer-design-studio/

![The application with an example design loaded](screenshots/screenshot-app.png)

*(English below · [Türkçe için aşağı bakınız](#türkçe))*

---

## What it does

Enter the rated data of a transformer and the tool works through the design procedure the
way a design office does — core section, turns, conductors, insulation, impedance, losses,
temperature rise, tank and cooling — and shows every intermediate quantity together with a
scaled drawing of the result. Change any input and the whole design and all four drawings
update immediately.

The application opens with an empty form. Fill in the requirements and press
**“Ön Tasarım Öner”** (*Suggest pre-design*) and the core diameter, the turns, the conductor
dimensions and the insulation thicknesses are derived from the requirements alone; or press
**“Örnek tasarımı yükle”** (*Load example design*) to see a complete worked example.

### Calculated quantities

| Group | Output |
|---|---|
| Core | Stepped cross-section, gross and net area, stacking factor, ovality ratio, window dimensions, core mass |
| Windings | Volts per turn, flux density, turns and tap turns, ratio deviation at every tap, turns per layer, layers, axial height, radial depth, mean turn length, resistance, conductor mass |
| Conductors | Cross-section from the target current density, actual current densities, foil / flat / enamelled round forms with parallels |
| Losses | No-load loss with building factor; load loss separated into I²R, eddy and stray components; efficiency at five load factors |
| Impedance | Rogowski-corrected leakage reactance, resistive component, short-circuit impedance |
| Thermal | Winding-to-oil gradient, tank and cooling surface sizing for corrugated-wall and radiator cooling, oil volume |
| Short circuit | Peak asymmetric current, hoop stress, winding temperature reached during a short circuit |
| Acoustics | Core, winding and fan sound power; sound pressure at 1 m; level versus load |
| Mass & cost | Mass breakdown, paintable surface area, raw-material cost |

### Live drawings

The active part seen from above (core, windings and oil ducts to scale), the core seen from
the front (window dimensions, step lap, clamping frame and tie rods), the tank seen from
above (coil spacing, wall clearances, busbar exit) and the cooling tank from the side with
the developed corrugated wall panels. Mass and cost distribution are shown as donut charts,
and a printable summary card collects the guaranteed values against the calculated ones.

## Working with projects

- **Language:** the TR | EN switch in the header changes the whole interface and the
  printed report. The choice is remembered; project files are the same in both languages.
- **Autosave:** the inputs and unit prices are kept in the browser and restored the next
  time the page is opened.
- **Save / Open:** the header buttons download the current project as a `.json` file and
  open it again later (also on another computer). Files from older versions open with any
  new fields filled with their defaults.
- **Input checks:** a missing or physically meaningless value (empty, zero, negative, an
  insulated size smaller than the bare size …) is marked under the field and no result is
  shown until it is corrected. Results that cannot be computed (NaN / ∞) are reported as
  violations instead of passing silently.
- **Optimization** runs in a background Web Worker, so the page stays responsive; it can be
  cancelled, and a warning appears when the inputs change after a run.

## Running it locally

```bash
npm install
npm run dev      # development server
npm test         # engine regression and unit tests (Vitest)
npm run lint     # ESLint
npm run check    # lint + tests + production build into docs/
```

Requires Node 20 or newer.

### Tests

`tests/golden/engine.json` holds the engine output for 26 input sets that exercise every
calculation branch (conductor types, oval and asymmetric cores, cooling and expansion types,
busbar, manual overrides). Any change that alters a calculated number fails the test. When
a change to the model is intended, regenerate the file with `npm run golden:update`, review
the difference with `git diff tests/golden`, and describe it in `CHANGELOG.md`.

## Deploying

The built site is committed to the `docs/` folder, so no build step runs on GitHub. To
publish: **Settings → Pages → Source → Deploy from a branch → Branch: `main`, folder:
`/docs` → Save**.

After changing the source, rebuild and commit the output:

```bash
npm run build     # writes docs/
git add -A && git commit -m "rebuild" && git push
```

If you rename the repository, change `REPO` in `vite.config.js` to the new name and rebuild —
otherwise the published page loads blank because the asset paths no longer match.

## Structure

```
src/
├── engine/                 pure calculation engine — no interface code
│   ├── computeDesign.js    the design procedure: one input set → all results
│   ├── geometry.js         stepped / oval core section, winding build
│   ├── materials.js        core steels, oils, resistivities
│   ├── auto.js             clearances by voltage class, empirical stray losses
│   ├── preDesign.js        derives a starting design from the requirements
│   ├── optimize.js         grid search (also used by optimize.worker.js)
│   ├── validate.js         input checks run before the calculation
│   ├── project.js          project file save / open
│   ├── cost.js, defaults.js
│   └── index.js            public interface of the engine
├── i18n/                   Turkish / English texts (en.js is the dictionary)
├── ui/                     interface pieces
│   ├── theme.js            colours and fonts in one place
│   ├── controls.jsx        input rows, cards, table rows
│   ├── views.jsx           drawings, design ID card, radial table, charts
│   ├── Results.jsx         result tabs (summary, drawings, electrical, …)
│   ├── KpiStrip.jsx        always-visible guarantee summary
│   ├── Optimize.jsx        optimisation table and comparison
│   └── fieldPanels.js      which input belongs to which section
├── components/             error boundary, printable report
└── TrafoTasarimStudyosu.jsx   app shell and input sections
tests/                      Vitest: golden regression, optimizer, validation, project file
```

The engine is deliberately kept free of interface code so that it can be executed and
tested on its own, and so that a change to the interface cannot alter a calculated result.

## Scope and limitations

This tool was written to learn and to exercise the design procedure, not to replace an
industrial design program. It is **not suitable for releasing a transformer to production**.
In particular:

- the empirical coefficients are generic published values, not figures calibrated against a
  particular factory's production and test records, so the quantities that depend on them
  (building factor, eddy and stray loss factors, thermal correlations) are approximate;
- standardized core step configurations are not implemented — the core diameter is searched
  continuously, and the section it returns has to be replaced by the nearest standard one;
- the guaranteed loss limits are entered by hand rather than derived from an efficiency class;
- the pre-design suggestion does not aim at the guaranteed impedance; the impedance it gives
  must be checked and the winding height / core diameter adjusted (or the optimizer used);
- the busbar bending stress assumes each parallel bar carries the full force (conservative);
- the impulse and applied-voltage withstand levels are not derived from the voltage class,
  and the dielectric design that follows from them is not covered;
- the conductor is sized from the current density alone, with no stock list to constrain the
  choice to conductors that can actually be obtained;
- the corrugations are assumed to run around all four walls of the tank;
- the cost figure is a **raw-material cost only** — the mass of each material times a price
  per kilogram — and takes no account of labour, insulation materials, fittings, accessories
  or overheads.

The formulas are taken from published transformer-design literature; no manufacturer-specific
data, drawing or design document is contained in this repository, and the example design is a
generic set of round rated values that does not correspond to any real project.

## References

1. K. R. M. Nair, *Power and Distribution Transformers: Practical Design Guide*, 1st ed. CRC Press, 2021.
2. R. M. Del Vecchio, B. Poulin, P. T. Feghali, D. M. Shah, R. Ahuja, *Transformer Design Principles*, 3rd ed. CRC Press, 2018.
3. M. J. Heathcote, *The J & P Transformer Book*, 13th ed. Newnes/Elsevier, 2007.
4. S. V. Kulkarni, S. A. Khaparde, *Transformer Engineering: Design, Technology, and Diagnostics*, 2nd ed. CRC Press, 2013.
5. *Power Transformers — Part 1: General*, IEC 60076-1, 2011.
6. *Power Transformers — Part 10: Determination of Sound Levels*, IEC 60076-10, 2016.

## Notes on how it was built

The application was written with the assistance of an AI coding assistant, used as a
development tool. The selection of the formulas, the definition of the calculation model,
the choice of which quantities to expose and the verification of the results against the
reference works above were carried out by the author. The interface is available in Turkish and English.

## License

MIT — see [LICENSE](LICENSE).

---

<a name="türkçe"></a>

# Türkçe

**Yağlı tip dağıtım transformatörleri için elektriksel ve mekanik tasarım hesap aracı.**
Tek sayfalık bir web uygulaması: saf bir hesap motoru ve her girdi değişiminde geometriyi
yeniden çizen canlı bir arayüz.

🔗 **Canlı demo:** https://oguzkaandogru.github.io/transformer-design-studio/

![Boş başlangıç ekranı](screenshots/screenshot-start.png)

## Ne yapar

Bir transformatörün anma değerlerini girersiniz; araç tasarım ofisinin izlediği sırayı
takip eder — nüve kesiti, sarım sayısı, iletkenler, yalıtım, empedans, kayıplar, ısınma,
kazan ve soğutma — ve her ara büyüklüğü sonucun ölçekli çizimiyle birlikte gösterir. Bir
girdiyi değiştirdiğinizde tasarımın tamamı ve dört çizim anında güncellenir.

Uygulama boş bir formla açılır. İsterleri doldurup **“Ön Tasarım Öner”** butonuna basınca
çekirdek çapı, sarım sayısı, iletken ölçüleri ve yalıtım kalınlıkları yalnızca isterlerden
türetilir; **“Örnek tasarımı yükle”** butonu ise eksiksiz bir örnek tasarım açar.

### Hesaplanan büyüklükler

| Grup | Çıktı |
|---|---|
| Nüve | Kademeli kesit, brüt ve net alan, dolgu faktörü, ovallik oranı, pencere ölçüleri, nüve ağırlığı |
| Sargılar | Volt/sipir, indüksiyon, sarım ve kademe sarımları, her kademede oran hatası, kattaki sipir, kat sayısı, eksenel yükseklik, radyal kalınlık, ortalama sarım uzunluğu, direnç, iletken ağırlığı |
| İletkenler | Hedef akım yoğunluğundan kesit, gerçekleşen akım yoğunlukları, folyo / yassı / emaye tipleri ve paralel iletken |
| Kayıplar | Yapı faktörlü boşta kayıp; I²R, eddy ve dağınık bileşenlerine ayrılmış yük kaybı; beş yük seviyesinde verim |
| Empedans | Rogowski düzeltmeli kaçak reaktans, dirençsel bileşen, kısa devre empedansı |
| Isıl | Sargı-yağ gradyanı, dalga duvarlı ve radyatörlü soğutma için kazan ve yüzey boyutlandırması, yağ hacmi |
| Kısa devre | Tepe asimetrik akım, hoop gerilmesi, kısa devrede ulaşılan sargı sıcaklığı |
| Akustik | Nüve, sargı ve fan ses gücü; 1 m'de ses basıncı; yüke göre seviye |
| Ağırlık ve maliyet | Ağırlık dökümü, boyanacak yüzey alanı, hammadde maliyeti |

### Canlı çizimler

Aktif kesitin üstten görünümü (nüve, sargılar ve yağ kanalları ölçekli), nüvenin karşıdan
görünümü (pencere ölçüleri, step-lap, sıkıştırma demiri ve tijler), kazanın üstten görünümü
(bobin aralığı, duvar boşlukları, bara çıkışı) ve soğutma kazanının yandan görünümü ile
açılmış dalga duvar panelleri. Ağırlık ve maliyet dağılımı halka grafiklerle, garanti
değerleri ile hesap sonuçları da yazdırılabilir bir kimlik kartında gösterilir.

## Projelerle çalışma

- **Dil:** üst çubuktaki TR | EN seçimi tüm arayüzü ve yazdırılan raporu değiştirir. Seçim
  hatırlanır; proje dosyaları iki dilde de aynıdır.
- **Otomatik kayıt:** girdiler ve birim fiyatlar tarayıcıda saklanır, sayfa yeniden
  açıldığında geri yüklenir.
- **Kaydet / Aç:** üst çubuktaki düğmeler projeyi `.json` dosyası olarak indirir ve daha
  sonra (başka bir bilgisayarda da) yeniden açar. Eski sürümde kaydedilmiş dosyalarda yeni
  alanlar varsayılan değerleriyle tamamlanır.
- **Girdi denetimi:** eksik veya fiziksel olarak anlamsız bir değer (boş, sıfır, negatif,
  izoleli ölçünün çıplaktan küçük olması …) alanın altında işaretlenir ve düzeltilene kadar
  sonuç gösterilmez. Hesaplanamayan sonuçlar (NaN / ∞) sessizce geçmek yerine ihlal olarak
  raporlanır.
- **Optimizasyon** arka planda bir Web Worker'da çalışır, sayfa donmaz; iptal edilebilir ve
  çalıştırıldıktan sonra girdiler değişirse uyarı gösterilir.

## Çalıştırma

```bash
npm install
npm run dev      # geliştirme sunucusu
npm test         # motor regresyon ve birim testleri (Vitest)
npm run lint     # ESLint
npm run check    # lint + testler + docs/ altına üretim derlemesi
```

Node 20 veya üzeri gerekir.

### Testler

`tests/golden/engine.json`, hesabın her dalını çalıştıran 26 girdi setinin motor çıktısını
saklar (iletken tipleri, oval ve asimetrik nüve, soğutma ve genleşme tipleri, bara, elle
girilen değerler). Hesaplanan bir sayıyı değiştiren her değişiklik testi bozar. Modelde
bilinçli bir değişiklik yapıldığında dosya `npm run golden:update` ile yenilenir, fark
`git diff tests/golden` ile incelenir ve `CHANGELOG.md`'ye yazılır.

## Yayınlama

Derlenmiş site `docs/` klasöründe depoya dahil edilmiştir, GitHub tarafında derleme
çalışmaz. Yayınlamak için: **Settings → Pages → Source → Deploy from a branch → Branch:
`main`, klasör: `/docs` → Save**.

Kaynağı değiştirdikten sonra yeniden derleyip çıktıyı da göndermen gerekir:

```bash
npm run build     # docs/ klasörünü yazar
git add -A && git commit -m "yeniden derleme" && git push
```

Depo adını değiştirirsen `vite.config.js` içindeki `REPO` değerini yeni adla güncelleyip
yeniden derle — yoksa yayınlanan sayfa boş açılır, çünkü dosya yolları tutmaz.

## Kapsam ve sınırlar

Bu araç tasarım prosedürünü öğrenmek ve uygulamak için yazılmıştır; endüstriyel bir tasarım
programının yerini tutmaz ve **bir transformatörü üretime vermek için uygun değildir.**
Özellikle:

- ampirik katsayılar yayımlanmış genel değerlerdir, belirli bir fabrikanın üretim ve test
  kayıtlarına göre kalibre edilmemiştir; bunlara bağlı büyüklükler (yapı faktörü, eddy ve
  dağınık kayıp katsayıları, ısıl korelasyonlar) yaklaşıktır;
- standart nüve kademe konfigürasyonları uygulanmamıştır — çap sürekli aranır, dönen kesitin
  en yakın standart konfigürasyonla değiştirilmesi gerekir;
- garanti kayıp limitleri bir verimlilik sınıfından türetilmez, elle girilir;
- ön tasarım önerisi garanti edilen empedansı hedeflemez; önerinin verdiği Uk kontrol
  edilmeli, sargı boyu / nüve çapı ayarlanmalı (veya optimizasyon kullanılmalı);
- bara eğilme gerilmesinde her paralel baranın kuvvetin tamamını taşıdığı varsayılır (ihtiyatlı);
- yıldırım darbe ve uygulanan gerilim seviyeleri gerilim sınıfından türetilmez; bunlara
  dayanan dielektrik tasarım kapsam dışıdır;
- iletken yalnızca akım yoğunluğundan boyutlandırılır, stok listesi kısıtı yoktur;
- dalga duvarların kazanın dört kenarında da olduğu varsayılır;
- maliyet **yalnızca hammadde maliyetidir** — her malzemenin kütlesi çarpı kilogram fiyatı —
  işçilik, yalıtım malzemeleri, aksesuar ve genel giderler dahil değildir.

Formüller açık literatürdeki transformatör tasarım kaynaklarından alınmıştır; bu depoda
üreticiye özel hiçbir veri, çizim veya tasarım belgesi yoktur ve örnek tasarım gerçek bir
projeye karşılık gelmeyen, yuvarlak anma değerlerinden oluşan jenerik bir settir.

## Nasıl geliştirildi

Uygulama bir yapay zekâ kodlama asistanı yardımıyla, asistan bir geliştirme aracı olarak
kullanılarak yazılmıştır. Formüllerin seçimi, hesap modelinin tanımlanması, hangi
büyüklüklerin gösterileceğine karar verilmesi ve sonuçların yukarıdaki kaynaklara karşı
doğrulanması yazara aittir.

## Lisans

MIT — bkz. [LICENSE](LICENSE).
