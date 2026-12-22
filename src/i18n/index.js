/* Dil desteği. Kaynak dil Türkçedir: metinler kodda Türkçe yazılır ve tr("…")
 * ile sarılır; İngilizce karşılıkları en.js sözlüğündedir.
 *
 *   tr("Uk = {0}% tolerans dışı", x)  : metni seçili dilde döner, {0} {1}… yerine
 *                                       sıradaki değerler gelir
 *   msg("…")                          : modül düzeyindeki sabitler için işaret;
 *                                       metni değiştirmez, gösterilirken tr() gerekir
 *
 * Varsayılan dil Türkçedir; hesap motoru dil seçilmeden çağrılırsa (testler,
 * komut satırı) Türkçe mesaj üretir. Sözlükte olmayan metin Türkçe kalır;
 * tests/i18n.test.js eksik çeviri bırakılmasını engeller. */
import EN from "./en.js";

export const LANGS = ["tr", "en"];
const LANG_KEY = "tds:lang";
let current = "tr";

export const getLang = () => current;
export function setLang(l) {
  if (LANGS.includes(l)) current = l;
  return current;
}

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const show = (v) => (v == null || v === false || v === true ? "" : String(v));

export function tr(text, ...args) {
  const s = current === "en" && own(EN, text) ? EN[text] : text;
  return args.length ? s.replace(/\{(\d+)\}/g, (m, i) => (i < args.length ? show(args[i]) : m)) : s;
}
export const msg = (text) => text;

/* Yüzde yazımı: Türkçede %12.5, İngilizcede 12.5% */
export const pct = (v) => (current === "en" ? `${v}%` : `%${v}`);

/* İlk açılış: kayıtlı seçim, yoksa tarayıcı dili (Türkçe değilse İngilizce). */
export function detectLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (LANGS.includes(saved)) return saved;
  } catch { /* gizli mod */ }
  const nav = typeof navigator !== "undefined" ? navigator.language || "" : "tr";
  return /^tr\b/i.test(nav) ? "tr" : "en";
}
export function saveLang(l) {
  try { localStorage.setItem(LANG_KEY, l); } catch { /* gizli mod */ }
}
