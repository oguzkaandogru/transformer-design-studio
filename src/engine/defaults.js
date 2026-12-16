/* Varsayılan girdiler, boş form ve jenerik örnek.
 * Trafo Tasarım Stüdyosu — hesap motoru. Arayüz kodu içermez. */
import { suggestPreDesign } from "./preDesign.js";

/* ---------------- VARSAYILANLAR ---------------- */
const DEFAULTS = {
  S: 5000, f: 50, U1: 31500, U2: 15800, group: "Dyn5", tapMode: "step", tapStep: 0.0476,
  tapsPlus: 3, tapsMinus: 1, tapListStr: "35998, 34499, 32999, 31500, 30001", P0g: 5000, Pkg: 30000,
  P0Tol: 0.15, PkTol: 0.15, Zg: 7.0, Ztol: 0.10, LPAg: 56, ta: 40, tminAmb: -25, dto: 60, dtw: 65,
  gOverride: 18, lvMat: "Al", hvMat: "Al", lvRhoOverride: 0, hvRhoOverride: 0, coreMat: "M110-27S · 0.27",
  coreLvCylinder: 3, hvLvWrap: 2, leadStartLV: 0, leadEndLV: 0,
  baraWinding: "lv", baraMat: "Cu", baraB: 80, baraT: 8, baraN: 1,
  baraIOverride: 0, baraTheta: 0, baraK2Mode: "onan", baraL: 250, baraD: 150, baraJ: 0,
  lvKenar: 0, hvKenar: 0, lvRadyal: 0, hvRadyal: 0,
  wSpManual: 1.06, VAspManual: 1.7, kbf: 1.18, kcorn: 1.025, nSteps: 11, ksf: 0.97,
  oilType: "Mineral yağ (genel, IEC 60296)", cool: "fin", exp: "depo",
  autoGeom: true, autoEmp: true, d: 336, T2: 296, T1override: 0, Hw: 892, lvHw: 892,
  coreShape: "round", ovalGenis: 440, baraEnabled: true,
  gapCoreLvGenis: 12, gapCoreLvDar: 6, kalipSilindir: 2, kalipEkstraRound: 0, hvLvKanal: 20, hvAltIzol: 5,
  coreSym: "sim", nStepsAG: 6, nStepsYG: 6, lamTManual: 0.27, LLoverride: 0, winWoverride: 0, AnetOverride: 0,
  stepWidthsManual: "", tankPlateT: 0, fanCount: 0, fanLwa0: 65,
  stepLapJoint: "steplap", stepLapN: 5, stepLapSheets: 1, stepLapShift: 5,
  takozAlt: 0, takozUst: 0, presBarT: 0, consD: 0, consL: 0,
  finSizeMode: "oran", finFrame: 80, tieRodN: 0, tieRodD: 16, paintDevMult: 1, radPanelArea: 1.5,
  kIzoDiv: 6500, Bseed: 1.6, JsAl: 2.3, JsCu: 4.3, gesTip: false,
  lvGenisExtra: 0, hvGenisExtra: 0, ovalYerlesim: "dar",
  lvType: "rect", lvFoilT: 1.4, lvDia: 3.15,
  lvDiaIns: 3.35, lvPar: 2, lvW: 11.5, lvT: 4.5, lvWi: 12.0, lvTi: 5.0, i2: 0.5, nd2: 3, wd2: 5, kComp: 0.92,
  hvType: "rect", hvDia: 2.24, hvDiaIns: 2.42, hvPar: 1, hvW: 15.0, hvT: 2.7, hvWi: 15.5, hvTi: 3.2,
  i1lay: 0.35, nd1: 3, wd1: 5, aCoreLV: 15, gHVLV: 11, cpp: 14, edge: 60, cts: 40, ctl: 45, cy: 70, hgas: 250, hE: 170,
  hG: 60, Ptank: 1100, Pbush: 100, Plead: 800, radW: 358, KV: 0.85, vRadPanel: 3.12, radKgPanel: 9.55,
  finAuto: true, finD: 240, finPitch: 45, finT: 1.5, finCover: 0.95, coverHV: 0.685, coverLV: 0.75, tSC: 2,
  sigmaMax: 800, Bmax: 1.75, tFill: 30, K1n: 18, K2n: 22, K3n: -31, P1n: 25, P2n: 10, dLwLp: 16,
  pf: 1.0, eddyModel: "ortalama", iecTol: true, ecoTier: "tier2", ecoUmHV: 0, ecoUmLV: 0,
};

/* ---------------- BOŞ BAŞLANGIÇ ----------------
 * Uygulama boş bir formla açılır. Bir transformatörü TANIMLAYAN alanlar (anma
 * değerleri, garantiler, nüve ve sargı ölçüleri) boştur; model katsayıları ve
 * genel açıklıklar hesap yönteminin parçası olduğu için varsayılan değerlerinde
 * bırakılmıştır. "Örnek tasarımı yükle" butonu, jenerik bir istekler setinden
 * ön tasarım türeterek dolu bir örnek oluşturur. */
const BLANK_KEYS = [
  "S", "U1", "U2", "tapListStr", "P0g", "Pkg", "Zg", "LPAg", "gOverride",
  "d", "T2", "T1override", "Hw", "lvHw", "ovalGenis",
  "lvW", "lvT", "lvWi", "lvTi", "lvDia", "lvDiaIns", "lvFoilT",
  "hvW", "hvT", "hvWi", "hvTi", "hvDia", "hvDiaIns",
  "i2", "i1lay", "lvKenar", "hvKenar", "lvRadyal", "hvRadyal",
  "stepWidthsManual", "AnetOverride", "LLoverride", "winWoverride",
];
/* Sayıya bağlı olmayan yapısal seçimler (paralel iletken sayısı, kanal adedi ve
 * genişliği) boş bırakılırsa hesap tanımsız hâle geleceği için jenerik değerlerde
 * tutulur; bunlar bir tasarımı tanımlamaz, yalnızca yapıyı seçer. */
const GENERIC_BUILD = { lvPar: 1, hvPar: 1, nd2: 0, wd2: 5, nd1: 0, wd1: 5 };
const BLANK = { ...DEFAULTS, ...GENERIC_BUILD };
for (const k of BLANK_KEYS) BLANK[k] = "";

/* Jenerik örnek: gerçek bir projeye ait değildir, yuvarlak anma değerlerinden
 * ön tasarım türetilerek kendi içinde tutarlı bir başlangıç üretir. */
const EXAMPLE_REQ = {
  S: 5000, f: 50, U1: 30000, U2: 15000, group: "Dyn11",
  P0g: 5000, Pkg: 47000, Zg: 7.5, LPAg: 0,
};
function buildExample() {
  const base = { ...DEFAULTS, ...EXAMPLE_REQ };
  const pre = suggestPreDesign(base);
  const out = { ...base, ...pre };
  const hw = Math.round((2.65 * out.d) / 5) * 5;   // tipik pencere/çap oranı
  out.lvHw = hw; out.Hw = hw;
  return out;
}

export { DEFAULTS, BLANK_KEYS, GENERIC_BUILD, BLANK, EXAMPLE_REQ, buildExample };
