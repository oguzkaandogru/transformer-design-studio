/* Girdi doğrulaması — hesaptan ÖNCE çalışır.
 * Dönen nesne { alanAnahtarı: "Türkçe hata mesajı" } biçimindedir; boşsa
 * girdiler hesaplanabilir. Kurallar yalnızca fiziksel olarak tanımsız veya
 * hesabı çökerten değerleri yakalar (boş, sıfır, negatif, izoleli < çıplak);
 * mühendislik sınırları (garantiler, sıcaklıklar) motorun ihlal listesindedir. */

import { DEFAULTS, BLANK_KEYS } from "./defaults.js";
import { tr, msg } from "../i18n/index.js";

// Yalnızca gerçek sayılar kabul edilir: "" / boolean / metin → NaN
const num = (v) => (typeof v === "number" ? v : NaN);

/* Alan adları (sağ paneldeki hata listesinde görünür) */
const LABELS = {
  f: msg("Frekans"), tapStep: msg("Kademe adımı"), tapsPlus: msg("Artı kademe sayısı"), tapsMinus: msg("Eksi kademe sayısı"),
  ta: msg("Ortam sıcaklığı"), tminAmb: msg("Min. ortam sıcaklığı"), dto: msg("Yağ sıcaklık artışı"), dtw: msg("Sargı sıcaklık artışı"),
  aCoreLV: msg("Nüve–AG mesafesi"), gHVLV: msg("AG–YG kanalı"), cpp: msg("Faz–faz mesafesi"), cy: msg("Boyun mesafesi"),
  edge: msg("Kenar payı"), cts: msg("Tank–sargı mesafesi"), ctl: msg("Tank–bacak mesafesi"), hE: msg("Üst yalıtım"), hG: msg("Alt takoz"),
  hgas: msg("Gaz yastığı yüksekliği"), Ptank: msg("Tank kaçak kaybı"), Pbush: msg("Buşing kaçak kaybı"), Plead: msg("Uç bağlantı kaybı"),
  coverHV: msg("YG soğutma kapama oranı"), coverLV: msg("AG soğutma kapama oranı"), finCover: msg("Çevre kaplama oranı"),
  kComp: msg("Folyo sıkıştırma faktörü"), pf: msg("Güç faktörü"), nSteps: msg("Kademe sayısı"), wd1: msg("YG kanal genişliği"),
  wd2: msg("AG kanal genişliği"), sigmaMax: msg("İzin verilen hoop gerilmesi"), kbf: msg("Yapı faktörü"), kcorn: msg("Köşe katsayısı"),
  ksf: msg("Dolgu faktörü"), tFill: msg("Doldurma sıcaklığı"),
};
const labelOf = (k) => (LABELS[k] ? tr(LABELS[k]) : tr("\"{0}\" alanı", k));
// Negatif olabilen sayısal alanlar
const MAY_BE_NEGATIVE = new Set(["ta", "tminAmb", "tFill", "K1n", "K2n", "K3n", "P1n", "P2n", "dLwLp"]);
const BLANKABLE = new Set(BLANK_KEYS);

export function validateInputs(inp) {
  const e = {};
  const req = (k, label, { min = 0, strict = true, integer = false } = {}) => {
    const v = num(inp[k]);
    if (!Number.isFinite(v)) e[k] = tr("{0} girilmeli", label);
    else if (strict ? v <= min : v < min) e[k] = tr("{0} {1} {2} olmalı", label, strict ? ">" : "≥", min);
    else if (integer && !Number.isInteger(v)) e[k] = tr("{0} tam sayı olmalı", label);
  };
  const ge = (kBig, kSmall, msg) => {
    if (!e[kBig] && !e[kSmall] && num(inp[kBig]) < num(inp[kSmall])) e[kBig] = msg;
  };
  const frac = (k, label) => {
    const v = num(inp[k]);
    if (!Number.isFinite(v) || v < 0 || v > 1) e[k] = tr("{0} 0 ile 1 arasında bir oran olmalı (ör. 0.15)", label);
  };

  // Anma değerleri ve garantiler
  req("S", tr("Güç"));
  req("f", tr("Frekans"));
  req("U1", tr("YG gerilimi"));
  req("U2", tr("AG gerilimi"));
  req("P0g", tr("P0 garantisi"));
  req("Pkg", tr("Pk garantisi"));
  req("Zg", tr("Uk garantisi"));
  frac("P0Tol", tr("P0 toleransı"));
  frac("PkTol", tr("Pk toleransı"));
  frac("Ztol", tr("Uk toleransı"));

  // Nüve ve sargı ana ölçüleri
  req("d", tr("Nüve çapı"));
  req("T2", tr("AG sarım sayısı"), { integer: true });
  req("lvHw", tr("İnşa boyu"));
  req("Bmax", tr("B üst sınırı"));
  if (inp.coreShape === "oval") {
    req("ovalGenis", tr("Oval geniş ölçü"));
    if (!e.ovalGenis && !e.d && num(inp.ovalGenis) < num(inp.d)) e.ovalGenis = tr("Oval geniş ölçü nüve çapından küçük olamaz");
  }

  // AG iletkeni
  if (inp.lvType !== "foil") req("lvPar", tr("AG paralel iletken sayısı"), { min: 1, strict: false, integer: true });
  if (inp.lvType === "rect") {
    req("lvW", tr("AG iletken eni")); req("lvT", tr("AG iletken kalınlığı"));
    req("lvWi", tr("AG izoleli en")); req("lvTi", tr("AG izoleli kalınlık"));
    ge("lvWi", "lvW", tr("AG izoleli en, çıplak enden küçük olamaz"));
    ge("lvTi", "lvT", tr("AG izoleli kalınlık, çıplak kalınlıktan küçük olamaz"));
  } else if (inp.lvType === "foil") {
    req("lvFoilT", tr("AG folyo kalınlığı"));
  } else if (inp.lvType === "round") {
    req("lvDia", tr("AG tel çapı")); req("lvDiaIns", tr("AG izoleli tel çapı"));
    ge("lvDiaIns", "lvDia", tr("AG izoleli çap, çıplak çaptan küçük olamaz"));
  }

  // YG iletkeni
  req("hvPar", tr("YG paralel iletken sayısı"), { min: 1, strict: false, integer: true });
  if (inp.hvType === "rect") {
    req("hvW", tr("YG iletken eni")); req("hvT", tr("YG iletken kalınlığı"));
    req("hvWi", tr("YG izoleli en")); req("hvTi", tr("YG izoleli kalınlık"));
    ge("hvWi", "hvW", tr("YG izoleli en, çıplak enden küçük olamaz"));
    ge("hvTi", "hvT", tr("YG izoleli kalınlık, çıplak kalınlıktan küçük olamaz"));
  } else if (inp.hvType === "round") {
    req("hvDia", tr("YG tel çapı")); req("hvDiaIns", tr("YG izoleli tel çapı"));
    ge("hvDiaIns", "hvDia", tr("YG izoleli çap, çıplak çaptan küçük olamaz"));
  }

  // Kat yalıtımları ve kanallar (sıfır olabilir, negatif olamaz)
  for (const [k, l] of [["i2", tr("AG kat yalıtımı")], ["i1lay", tr("YG kat yalıtımı")], ["nd1", tr("YG kanal sayısı")], ["nd2", tr("AG kanal sayısı")]])
    req(k, l, { min: 0, strict: false });

  // Isıl ve kısa devre
  req("dto", tr("Yağ ısınması"), { min: 5 });
  req("dtw", tr("Sargı ısınması"), { min: 5 });
  req("tSC", tr("Kısa devre süresi"));
  if (inp.cool === "fin") {
    req("finPitch", tr("Kanat hatvesi"), { min: 10, strict: false });
    req("finT", tr("Kanat sac kalınlığı"));
    if (!inp.finAuto) req("finD", tr("Kanat derinliği"));
  } else if (inp.cool === "rad") {
    req("radW", tr("Radyatör dilim kapasitesi"));
    req("KV", tr("Radyatör düzeltme katsayısı"));
  }
  if (inp.exp === "gaz") req("tFill", tr("Dolum sıcaklığı"), { min: -50, strict: false });

  // Ecodesign: Um elle girilirse (0 = otomatik) negatif olamaz
  if (inp.ecoTier !== "off") for (const [k, l] of [["ecoUmHV", tr("YG Um")], ["ecoUmLV", tr("AG Um")]]) req(k, l, { min: 0, strict: false });

  // Bara
  if (inp.baraEnabled) {
    req("baraB", tr("Bara eni")); req("baraT", tr("Bara kalınlığı"));
    req("baraN", tr("Paralel bara sayısı"), { min: 1, strict: false, integer: true });
    req("baraL", tr("Bara mesnet aralığı")); req("baraD", tr("Baralar arası mesafe"));
  }
  // Oranlar ve katsayılar
  for (const k of ["coverHV", "coverLV", "finCover"]) {
    const v = num(inp[k]);
    if (!e[k] && Number.isFinite(v) && (v <= 0 || v > 1)) e[k] = tr("{0} 0'dan büyük ve en fazla 1 olmalı", labelOf(k));
  }
  if (inp.lvType === "foil") req("kComp", tr("Folyo sıkıştırma faktörü"));
  { const v = num(inp.pf); if (!e.pf && Number.isFinite(v) && (v <= 0 || v > 1)) e.pf = tr("Güç faktörü 0'dan büyük ve en fazla 1 olmalı"); }
  for (const k of ["tapsPlus", "tapsMinus"]) req(k, labelOf(k), { min: 0, strict: false, integer: true });
  req("tapStep", tr("Kademe adımı"), { min: 0, strict: false });
  if (!e.tapStep && num(inp.tapStep) * (num(inp.tapsMinus) || 0) >= 1) e.tapStep = tr("Kademe adımı × eksi kademe sayısı 1'den küçük olmalı");
  req("nSteps", tr("Kademe sayısı"), { min: 1, strict: false, integer: true });
  if (inp.tapMode === "list") {
    const vals = String(inp.tapListStr ?? "").split(/[,;\s]+/).filter(Boolean).map(Number);
    if (!vals.length || vals.some((v) => !(v > 0))) e.tapListStr = tr("Gerilim listesi virgülle ayrılmış pozitif sayılar içermeli");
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
    if (!Number.isFinite(v)) e[k] = tr("{0} girilmeli", labelOf(k));
    else if (v < 0 && !MAY_BE_NEGATIVE.has(k)) e[k] = tr("{0} negatif olamaz", labelOf(k));
  }
  // Boş bırakılabilen (isteğe bağlı) sayısal alanlar: boş veya sayı olmalı
  for (const k of BLANK_KEYS) {
    if (e[k] || inp[k] === "" || inp[k] == null || typeof DEFAULTS[k] !== "number") continue;
    if (typeof inp[k] !== "number" || !Number.isFinite(inp[k])) e[k] = tr("{0} sayı olmalı", labelOf(k));
    else if (inp[k] < 0) e[k] = tr("{0} negatif olamaz", labelOf(k));
  }
  return e;
}

/* Ön tasarım önerisi için gereken asgari isterler. */
export function validatePreDesign(inp) {
  const e = {};
  for (const [k, l] of [["S", tr("Güç")], ["f", tr("Frekans")], ["U1", tr("YG gerilimi")], ["U2", tr("AG gerilimi")]])
    if (!(num(inp[k]) > 0)) e[k] = tr("{0} girilmeli", l);
  return e;
}
