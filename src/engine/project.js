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
import { BLANK, DEFAULTS, BLANK_KEYS } from "./defaults.js";
import { PRICE_DEFAULTS, CURRENCIES, OPT_BY } from "./cost.js";
import { ECO_TIERS } from "./ecodesign.js";
import { CORE_MATS, OILS } from "./materials.js";
import { tr } from "../i18n/index.js";

export const PROJECT_APP = "transformer-design-studio";
export const PROJECT_SCHEMA = 1;

export function serializeProject(inp, prices, now = new Date()) {
  return JSON.stringify({ app: PROJECT_APP, schema: PROJECT_SCHEMA, savedAt: now.toISOString(), inp, prices }, null, 2);
}

export const MAX_PROJECT_BYTES = 2 * 1024 * 1024;

/* Seçim alanlarının izin verilen değerleri. Prototip adları ("toString" vb.)
 * yalnızca tablonun kendi anahtarlarına bakıldığı için geçemez. */
const own = (o) => Object.keys(o);
const ENUMS = {
  group: ["Dyn11", "Dyn5"], lvType: ["rect", "foil", "round"], hvType: ["rect", "round"],
  coreMat: own(CORE_MATS), oilType: own(OILS), cool: ["fin", "rad"], exp: ["depo", "gaz", "duvar"],
  lvMat: ["Al", "Cu"], hvMat: ["Al", "Cu"], baraMat: ["Cu", "Al"], ovalYerlesim: ["genis", "dar"],
  coreShape: ["round", "oval"], coreSym: ["sim", "asim"], stepLapJoint: ["steplap", "normal"],
  finSizeMode: ["oran", "olcu"], tapMode: ["step", "list"], eddyModel: ["ortalama", "tam", "kitap"],
  baraWinding: ["lv", "hv"], baraK2Mode: ["nonvent", "onan", "onaf"], ecoTier: ECO_TIERS,
};
const BLANKABLE = new Set(BLANK_KEYS);

/* Bir alanın türü, motorun DEFAULTS değerinin türüne göre denetlenir. */
function acceptInput(k, v) {
  const d = DEFAULTS[k];
  if (ENUMS[k]) return typeof v === "string" && ENUMS[k].includes(v);
  if (typeof d === "number") return (typeof v === "number" && Number.isFinite(v)) || (v === "" && BLANKABLE.has(k));
  if (typeof d === "boolean") return typeof v === "boolean";
  if (typeof d === "string") return typeof v === "string" && v.length <= 2000;
  return false;
}
function acceptPrice(k, v) {
  if (k === "cur") return typeof v === "string" && CURRENCIES.includes(v);
  if (k === "optBy") return typeof v === "string" && OPT_BY.includes(v);
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

function mergeKnown(base, incoming, accept) {
  const out = { ...base };
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return out;
  for (const k of Object.keys(base)) {
    if (!Object.prototype.hasOwnProperty.call(incoming, k)) continue;
    if (accept(k, incoming[k])) out[k] = incoming[k];
  }
  return out;
}

/* Metni çözer. Başarılıysa { inp, prices, savedAt }, değilse { error } döner. */
export function parseProject(text) {
  if (typeof text !== "string") return { error: tr("Dosya okunamadı.") };
  if (text.length > MAX_PROJECT_BYTES) return { error: tr("Dosya çok büyük (en fazla 2 MB).") };
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return { error: tr("Dosya okunamadı: geçerli bir JSON değil.") };
  }
  if (!obj || obj.app !== PROJECT_APP) return { error: tr("Bu dosya bir Trafo Tasarım Stüdyosu projesi değil.") };
  if (!Number.isInteger(obj.schema) || obj.schema < 1) return { error: tr("Proje dosyasının sürüm bilgisi geçersiz.") };
  if (obj.schema > PROJECT_SCHEMA)
    return { error: tr("Bu proje daha yeni bir sürümle kaydedilmiş; uygulamayı güncelleyin.") };
  return {
    inp: mergeKnown(BLANK, obj.inp, acceptInput),
    prices: mergeKnown(PRICE_DEFAULTS, obj.prices, acceptPrice),
    savedAt: typeof obj.savedAt === "string" ? obj.savedAt : null,
  };
}

/* Dosya adı için güvenli kısa ad: "trafo-5000kVA-30000-15000V.json" */
export function projectFileName(inp) {
  const s = Number(inp.S) > 0 ? `${inp.S}kVA` : tr("yeni");
  const v = Number(inp.U1) > 0 && Number(inp.U2) > 0 ? `-${inp.U1}-${inp.U2}V` : "";
  return `${tr("trafo")}-${s}${v}.json`.replace(/[^\w.-]/g, "_");
}
