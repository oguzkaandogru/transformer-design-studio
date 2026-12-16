/* Proje dosyası: girdileri ve birim fiyatları JSON olarak kaydetme / açma.
 * Saf fonksiyonlardır; tarayıcıya özgü kısım (indirme, localStorage) arayüzdedir.
 *
 * Biçim (schema 1):
 *   { app: "transformer-design-studio", schema: 1, savedAt: ISO tarih,
 *     inp: { ...girdiler }, prices: { ...birim fiyatlar } }
 *
 * Açarken bilinmeyen anahtarlar atılır, eksik anahtarlar boş formdaki
 * değerle tamamlanır; böylece eski sürümde kaydedilmiş bir dosya, yeni
 * sürümde eklenen alanlarla da açılabilir. */
import { BLANK } from "./defaults.js";
import { PRICE_DEFAULTS } from "./cost.js";

export const PROJECT_APP = "transformer-design-studio";
export const PROJECT_SCHEMA = 1;

export function serializeProject(inp, prices, now = new Date()) {
  return JSON.stringify({ app: PROJECT_APP, schema: PROJECT_SCHEMA, savedAt: now.toISOString(), inp, prices }, null, 2);
}

const sameKind = (a, b) => typeof a === typeof b || a === "" || b === "";

function mergeKnown(base, incoming) {
  const out = { ...base };
  if (!incoming || typeof incoming !== "object") return out;
  for (const k of Object.keys(base)) {
    if (!(k in incoming)) continue;
    const v = incoming[k];
    if (v === null || typeof v === "object") continue;
    if (!sameKind(v, base[k]) && !(typeof v === "number" && base[k] === "")) continue;
    out[k] = v;
  }
  return out;
}

/* Metni çözer. Başarılıysa { inp, prices, savedAt }, değilse { error } döner. */
export function parseProject(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return { error: "Dosya okunamadı: geçerli bir JSON değil." };
  }
  if (!obj || obj.app !== PROJECT_APP) return { error: "Bu dosya bir Trafo Tasarım Stüdyosu projesi değil." };
  if (typeof obj.schema !== "number" || obj.schema > PROJECT_SCHEMA)
    return { error: "Bu proje daha yeni bir sürümle kaydedilmiş; uygulamayı güncelleyin." };
  return {
    inp: mergeKnown(BLANK, obj.inp),
    prices: mergeKnown(PRICE_DEFAULTS, obj.prices),
    savedAt: typeof obj.savedAt === "string" ? obj.savedAt : null,
  };
}

/* Dosya adı için güvenli kısa ad: "trafo-5000kVA-30000-15000V.json" */
export function projectFileName(inp) {
  const s = Number(inp.S) > 0 ? `${inp.S}kVA` : "yeni";
  const v = Number(inp.U1) > 0 && Number(inp.U2) > 0 ? `-${inp.U1}-${inp.U2}V` : "";
  return `trafo-${s}${v}.json`.replace(/[^\w.-]/g, "_");
}
