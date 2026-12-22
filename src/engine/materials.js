/* Malzeme ve nüve sacı verileri, küçük sayısal yardımcılar.
 * Trafo Tasarım Stüdyosu — hesap motoru. Arayüz kodu içermez. */
import { tr } from "../i18n/index.js";

const STEP_FACTORS = {
  5: [0.949, 0.846, 0.707, 0.534, 0.314],
  7: [0.967, 0.901, 0.814, 0.707, 0.581, 0.434, 0.254],
  9: [0.976, 0.929, 0.868, 0.762, 0.707, 0.605, 0.497, 0.37, 0.216],
  11: [0.982, 0.943, 0.893, 0.832, 0.762, 0.707, 0.648, 0.555, 0.45, 0.33, 0.19],
};
const mround = (x, m) => Math.round(x / m) * m;
const ceilTo = (x, m) => Math.ceil(x / m) * m;
const CORE_MATS = {
  "23ZDKH80 · 0.23 Hi-B DR": { t: 0.23, w: { 1.5: 0.50, 1.6: 0.60, 1.7: 0.75 }, va: 1.2, kbf: 1.22 },
  "27ZDKH95 · 0.27 Hi-B DR": { t: 0.27, w: { 1.5: 0.60, 1.6: 0.74, 1.7: 0.95 }, va: 1.3, kbf: 1.20 },
  "30ZH100 · 0.30 Hi-B": { t: 0.30, w: { 1.5: 0.67, 1.6: 0.80, 1.7: 1.00 }, va: 1.5, kbf: 1.18 },
  "M110-27S · 0.27": { t: 0.27, w: { 1.5: 0.90, 1.6: 1.09, 1.7: 1.27 }, va: 1.7, kbf: 1.0 },
  "M080-23Pb · 0.23": { t: 0.23, w: { 1.5: 0.65, 1.6: 0.77, 1.7: 0.98 }, va: 1.25, kbf: 1.15 },
  "M4 · 0.27 CGO": { t: 0.27, w: { 1.5: 0.92, 1.6: 1.12, 1.7: 1.40 }, va: 1.8, kbf: 1.20 },
  "M5 · 0.30 CGO": { t: 0.30, w: { 1.5: 0.99, 1.6: 1.21, 1.7: 1.51 }, va: 1.9, kbf: 1.18 },
  "Özel (elle gir)": null,
};
/* Yalnızca tablonun KENDİ anahtarları ("toString" gibi prototip adları değil) */
const coreMatOf = (key) => (typeof key === "string" && Object.prototype.hasOwnProperty.call(CORE_MATS, key) ? CORE_MATS[key] : null);
function coreLossAtB(matKey, B) {
  const m = coreMatOf(matKey);
  if (!m) return null;
  const b = Math.min(Math.max(B, 1.4), 1.8);
  if (b <= 1.5) return m.w[1.5] * (b / 1.5) ** 2;
  if (b >= 1.7) return m.w[1.7] * (b / 1.7) ** 2;
  const lo = b < 1.6 ? 1.5 : 1.6, hi = lo === 1.5 ? 1.6 : 1.7;
  return m.w[lo] + (m.w[hi] - m.w[lo]) * (b - lo) / 0.1;
}
/* Yoğunluk (g/cm³, 20°C) değerleri kullanıcının yağ sınıflandırma tablosundan
 * (üretici veri sayfaları) — gerçek/ölçülmüş, tahmini değil. Isıl genleşme
 * katsayısı (alpha) tablo'da yoktu; tip bazında literatürdeki tipik değerle
 * (mineral/doğal ester/sentetik ester) atandı — bu kısım tahmini, ürüne özel
 * doğrulanmadı. İlk 3 satır (jenerik tip ortalamaları) geriye dönük uyum için
 * korundu — mevcut tasarımların oilType değeri bunlara işaret ediyor olabilir. */
const OILS = {
  "Mineral yağ (genel, IEC 60296)": { rho: 0.88, alpha: 0.000718, tip: "Mineral" },
  "Doğal ester (genel, IEC 62770)": { rho: 0.92, alpha: 0.00074, tip: "Doğal Ester" },
  "Sentetik ester (genel, IEC 61099)": { rho: 0.97, alpha: 0.00075, tip: "Sentetik Ester" },
  // Marka/model bazlı — kullanıcının yağ veritabanı dosyasından
  "Shell Diala S4 ZX-I": { rho: 0.805, alpha: 0.000718, tip: "Mineral", standart: "IEC 60296 Type A", bkvKV: 78, viskoz: 9.6, flashC: 191, pourC: -42 },
  "ExxonMobil Univolt TO (EU)": { rho: 0.895, alpha: 0.000718, tip: "Mineral", standart: "IEC 60296 Type A", bkvKV: 80, viskoz: 8.06, flashC: 135, pourC: -40 },
  "Hyvolt Poweroil TO 1020 60HX": { rho: 0.828, alpha: 0.000718, tip: "Mineral", standart: "IEC 60296 Type A", bkvKV: 76, viskoz: 8.1, flashC: 135, pourC: -48 },
  "Hyvolt Poweroil 60UX": { rho: 0.875, alpha: 0.000718, tip: "Mineral", standart: "IEC 60296", bkvKV: 74, viskoz: 10.5, flashC: 146, pourC: -48 },
  "Hyvolt Poweroil 60U": { rho: 0.89, alpha: 0.000718, tip: "Mineral", standart: "IEC 60296 Type B", bkvKV: 60, viskoz: 12, flashC: 135, pourC: -40 },
  "Nynas Nytro 10XN (EVO)": { rho: 0.874, alpha: 0.000718, tip: "Mineral", standart: "IEC 60296 Type A", bkvKV: 70, viskoz: 7.6, flashC: 142, pourC: -63 },
  "Nynas Nytro 4000X": { rho: 0.864, alpha: 0.000718, tip: "Mineral", standart: "IEC 60296 Type A", bkvKV: 70, viskoz: 9.2, flashC: 148, pourC: -54 },
  "Nynas Nytro Lyra X": { rho: 0.87, alpha: 0.000718, tip: "Mineral", standart: "IEC 60296", bkvKV: 70, viskoz: 9.3, flashC: 152, pourC: -48 },
  "Nynas Nytro Libra": { rho: 0.875, alpha: 0.000718, tip: "Mineral", standart: "IEC 60296 Type B", bkvKV: 70, viskoz: 9.3, flashC: 150, pourC: -51 },
  "Nynas Nytro Taurus": { rho: 0.868, alpha: 0.000718, tip: "Mineral", standart: "IEC 60296 Type B", bkvKV: 70, viskoz: 9.5, flashC: 150, pourC: -51 },
  "Savita Transol HGPX": { rho: 0.824, alpha: 0.000718, tip: "Mineral", standart: "IEC 60296", bkvKV: 72, viskoz: 8.2, flashC: 148, pourC: -42 },
  "Midel 7131": { rho: 0.97, alpha: 0.00075, tip: "Sentetik Ester", standart: "IEC 61099", bkvKV: 75, viskoz: 29, flashC: 260, pourC: -56 },
  "Midel eN 1204": { rho: 0.92, alpha: 0.00074, tip: "Doğal Ester", standart: "IEC 62770", bkvKV: 30, viskoz: 37, flashC: 260, pourC: -31 },
  "Cargill FR3": { rho: 0.92, alpha: 0.00074, tip: "Doğal Ester", standart: "IEC 62770", bkvKV: 45, viskoz: 32, flashC: 260, pourC: -18 },
};
const RHO75 = { Cu: 0.02135, Al: 0.0344 };
const DENS = { Cu: 8.89, Al: 2.70 };
const matLabel = (m) => (m === "Cu" ? tr("Bakır") : tr("Alüminyum"));

export { coreMatOf, STEP_FACTORS, mround, ceilTo, CORE_MATS, coreLossAtB, OILS, RHO75, DENS, matLabel };
