/* Girdi doğrulaması — hesaptan ÖNCE çalışır.
 * Dönen nesne { alanAnahtarı: "Türkçe hata mesajı" } biçimindedir; boşsa
 * girdiler hesaplanabilir. Kurallar yalnızca fiziksel olarak tanımsız veya
 * hesabı çökerten değerleri yakalar (boş, sıfır, negatif, izoleli < çıplak);
 * mühendislik sınırları (garantiler, sıcaklıklar) motorun ihlal listesindedir. */

import { DEFAULTS, BLANK_KEYS } from "./defaults.js";

// Yalnızca gerçek sayılar kabul edilir: "" / boolean / metin → NaN
const num = (v) => (typeof v === "number" ? v : NaN);

/* Alan adları (sağ paneldeki hata listesinde görünür) */
const LABELS = {
  f: "Frekans", tapStep: "Kademe adımı", tapsPlus: "Artı kademe sayısı", tapsMinus: "Eksi kademe sayısı",
  ta: "Ortam sıcaklığı", tminAmb: "Min. ortam sıcaklığı", dto: "Yağ sıcaklık artışı", dtw: "Sargı sıcaklık artışı",
  aCoreLV: "Nüve–AG mesafesi", gHVLV: "AG–YG kanalı", cpp: "Faz–faz mesafesi", cy: "Boyun mesafesi",
  edge: "Kenar payı", cts: "Tank–sargı mesafesi", ctl: "Tank–bacak mesafesi", hE: "Üst yalıtım", hG: "Alt takoz",
  hgas: "Gaz yastığı yüksekliği", Ptank: "Tank kaçak kaybı", Pbush: "Buşing kaçak kaybı", Plead: "Uç bağlantı kaybı",
  coverHV: "YG soğutma kapama oranı", coverLV: "AG soğutma kapama oranı", finCover: "Çevre kaplama oranı",
  kComp: "Folyo sıkıştırma faktörü", pf: "Güç faktörü", nSteps: "Kademe sayısı", wd1: "YG kanal genişliği",
  wd2: "AG kanal genişliği", sigmaMax: "İzin verilen hoop gerilmesi", kbf: "Yapı faktörü", kcorn: "Köşe katsayısı",
  ksf: "Dolgu faktörü", tFill: "Doldurma sıcaklığı",
};
const labelOf = (k) => LABELS[k] || `"${k}" alanı`;
// Negatif olabilen sayısal alanlar
const MAY_BE_NEGATIVE = new Set(["ta", "tminAmb", "tFill", "K1n", "K2n", "K3n", "P1n", "P2n", "dLwLp"]);
const BLANKABLE = new Set(BLANK_KEYS);

export function validateInputs(inp) {
  const e = {};
  const req = (k, label, { min = 0, strict = true, integer = false } = {}) => {
    const v = num(inp[k]);
    if (!Number.isFinite(v)) e[k] = `${label} girilmeli`;
    else if (strict ? v <= min : v < min) e[k] = `${label} ${strict ? ">" : "≥"} ${min} olmalı`;
    else if (integer && !Number.isInteger(v)) e[k] = `${label} tam sayı olmalı`;
  };
  const ge = (kBig, kSmall, msg) => {
    if (!e[kBig] && !e[kSmall] && num(inp[kBig]) < num(inp[kSmall])) e[kBig] = msg;
  };
  const frac = (k, label) => {
    const v = num(inp[k]);
    if (!Number.isFinite(v) || v < 0 || v > 1) e[k] = `${label} 0 ile 1 arasında bir oran olmalı (ör. 0.15)`;
  };

  // Anma değerleri ve garantiler
  req("S", "Güç");
  req("f", "Frekans");
  req("U1", "YG gerilimi");
  req("U2", "AG gerilimi");
  req("P0g", "P0 garantisi");
  req("Pkg", "Pk garantisi");
  req("Zg", "Uk garantisi");
  frac("P0Tol", "P0 toleransı");
  frac("PkTol", "Pk toleransı");
  frac("Ztol", "Uk toleransı");

  // Nüve ve sargı ana ölçüleri
  req("d", "Nüve çapı");
  req("T2", "AG sarım sayısı", { integer: true });
  req("lvHw", "İnşa boyu");
  req("Bmax", "B üst sınırı");
  if (inp.coreShape === "oval") {
    req("ovalGenis", "Oval geniş ölçü");
    if (!e.ovalGenis && !e.d && num(inp.ovalGenis) < num(inp.d)) e.ovalGenis = "Oval geniş ölçü nüve çapından küçük olamaz";
  }

  // AG iletkeni
  if (inp.lvType !== "foil") req("lvPar", "AG paralel iletken sayısı", { min: 1, strict: false, integer: true });
  if (inp.lvType === "rect") {
    req("lvW", "AG iletken eni"); req("lvT", "AG iletken kalınlığı");
    req("lvWi", "AG izoleli en"); req("lvTi", "AG izoleli kalınlık");
    ge("lvWi", "lvW", "AG izoleli en, çıplak enden küçük olamaz");
    ge("lvTi", "lvT", "AG izoleli kalınlık, çıplak kalınlıktan küçük olamaz");
  } else if (inp.lvType === "foil") {
    req("lvFoilT", "AG folyo kalınlığı");
  } else if (inp.lvType === "round") {
    req("lvDia", "AG tel çapı"); req("lvDiaIns", "AG izoleli tel çapı");
    ge("lvDiaIns", "lvDia", "AG izoleli çap, çıplak çaptan küçük olamaz");
  }

  // YG iletkeni
  req("hvPar", "YG paralel iletken sayısı", { min: 1, strict: false, integer: true });
  if (inp.hvType === "rect") {
    req("hvW", "YG iletken eni"); req("hvT", "YG iletken kalınlığı");
    req("hvWi", "YG izoleli en"); req("hvTi", "YG izoleli kalınlık");
    ge("hvWi", "hvW", "YG izoleli en, çıplak enden küçük olamaz");
    ge("hvTi", "hvT", "YG izoleli kalınlık, çıplak kalınlıktan küçük olamaz");
  } else if (inp.hvType === "round") {
    req("hvDia", "YG tel çapı"); req("hvDiaIns", "YG izoleli tel çapı");
    ge("hvDiaIns", "hvDia", "YG izoleli çap, çıplak çaptan küçük olamaz");
  }

  // Kat yalıtımları ve kanallar (sıfır olabilir, negatif olamaz)
  for (const [k, l] of [["i2", "AG kat yalıtımı"], ["i1lay", "YG kat yalıtımı"], ["nd1", "YG kanal sayısı"], ["nd2", "AG kanal sayısı"]])
    req(k, l, { min: 0, strict: false });

  // Isıl ve kısa devre
  req("dto", "Yağ ısınması", { min: 5 });
  req("dtw", "Sargı ısınması", { min: 5 });
  req("tSC", "Kısa devre süresi");
  if (inp.cool === "fin") {
    req("finPitch", "Kanat hatvesi", { min: 10, strict: false });
    req("finT", "Kanat sac kalınlığı");
    if (!inp.finAuto) req("finD", "Kanat derinliği");
  } else if (inp.cool === "rad") {
    req("radW", "Radyatör dilim kapasitesi");
    req("KV", "Radyatör düzeltme katsayısı");
  }
  if (inp.exp === "gaz") req("tFill", "Dolum sıcaklığı", { min: -50, strict: false });

  // Ecodesign: Um elle girilirse (0 = otomatik) negatif olamaz
  if (inp.ecoTier !== "off") for (const [k, l] of [["ecoUmHV", "YG Um"], ["ecoUmLV", "AG Um"]]) req(k, l, { min: 0, strict: false });

  // Bara
  if (inp.baraEnabled) {
    req("baraB", "Bara eni"); req("baraT", "Bara kalınlığı");
    req("baraN", "Paralel bara sayısı", { min: 1, strict: false, integer: true });
    req("baraL", "Bara mesnet aralığı"); req("baraD", "Baralar arası mesafe");
  }
  // Oranlar ve katsayılar
  for (const k of ["coverHV", "coverLV", "finCover"]) {
    const v = num(inp[k]);
    if (!e[k] && Number.isFinite(v) && (v <= 0 || v > 1)) e[k] = `${labelOf(k)} 0'dan büyük ve en fazla 1 olmalı`;
  }
  if (inp.lvType === "foil") req("kComp", "Folyo sıkıştırma faktörü");
  { const v = num(inp.pf); if (!e.pf && Number.isFinite(v) && (v <= 0 || v > 1)) e.pf = "Güç faktörü 0'dan büyük ve en fazla 1 olmalı"; }
  for (const k of ["tapsPlus", "tapsMinus"]) req(k, labelOf(k), { min: 0, strict: false, integer: true });
  req("tapStep", "Kademe adımı", { min: 0, strict: false });
  if (!e.tapStep && num(inp.tapStep) * (num(inp.tapsMinus) || 0) >= 1) e.tapStep = "Kademe adımı × eksi kademe sayısı 1'den küçük olmalı";
  req("nSteps", "Kademe sayısı", { min: 1, strict: false, integer: true });
  if (inp.tapMode === "list") {
    const vals = String(inp.tapListStr ?? "").split(/[,;\s]+/).filter(Boolean).map(Number);
    if (!vals.length || vals.some((v) => !(v > 0))) e.tapListStr = "Gerilim listesi virgülle ayrılmış pozitif sayılar içermeli";
  }

  // Genel kural: varsayılanı sayı olan ve boş bırakılamayan her alan gerçek bir
  // sayı olmalı (boş alan JavaScript'te metin birleştirmeye yol açar: "" + 60 = "60").
  // Seçili modda kullanılmayan (arayüzde görünmeyen) alanlar bu kuralın dışındadır.
  const unused = new Set([
    ...(inp.lvType === "foil" ? ["lvPar"] : ["kComp"]),
    ...(inp.cool === "fin" ? ["radW", "KV", "vRadPanel", "radKgPanel", "radPanelArea"] : ["finD", "finPitch", "finT", "finCover", "finFrame", "paintDevMult"]),
    ...(inp.baraEnabled ? [] : ["baraB", "baraT", "baraN", "baraIOverride", "baraTheta", "baraL", "baraD", "baraJ"]),
    ...(inp.autoGeom ? ["aCoreLV", "gHVLV", "cpp", "edge", "cts", "ctl", "cy", "hgas", "hE", "hG"] : []),
    ...(inp.autoEmp ? ["Ptank", "Pbush", "Plead"] : []),
  ]);
  for (const [k, d] of Object.entries(DEFAULTS)) {
    if (typeof d !== "number" || BLANKABLE.has(k) || e[k] || unused.has(k)) continue;
    const v = num(inp[k]);
    if (!Number.isFinite(v)) e[k] = `${labelOf(k)} girilmeli`;
    else if (v < 0 && !MAY_BE_NEGATIVE.has(k)) e[k] = `${labelOf(k)} negatif olamaz`;
  }
  // Boş bırakılabilen (isteğe bağlı) sayısal alanlar: boş veya sayı olmalı
  for (const k of BLANK_KEYS) {
    if (e[k] || inp[k] === "" || inp[k] == null || typeof DEFAULTS[k] !== "number") continue;
    if (typeof inp[k] !== "number" || !Number.isFinite(inp[k])) e[k] = `${labelOf(k)} sayı olmalı`;
    else if (inp[k] < 0) e[k] = `${labelOf(k)} negatif olamaz`;
  }
  return e;
}

/* Ön tasarım önerisi için gereken asgari isterler. */
export function validatePreDesign(inp) {
  const e = {};
  for (const [k, l] of [["S", "Güç"], ["f", "Frekans"], ["U1", "YG gerilimi"], ["U2", "AG gerilimi"]])
    if (!(num(inp[k]) > 0)) e[k] = `${l} girilmeli`;
  return e;
}
