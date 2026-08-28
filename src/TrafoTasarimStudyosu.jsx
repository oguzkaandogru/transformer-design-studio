import React, { useState, useMemo, useRef, useCallback, useEffect } from "react";
/*
================================================================
TRAFO TASARIM STÜDYOSU
Yağlı tip dağıtım transformatörleri için elektriksel ve mekanik
tasarım hesap aracı. Tek dosyalık React bileşeni: saf hesap
motoru (computeDesign) + canlı arayüz.

Kapsam: kademeli nüve geometrisi, sipir/indüksiyon, iletken
boyutlandırma, boşta ve yükte kayıplar, kaçak reaktans ve kısa
devre empedansı, ısınma ve kazan/soğutma boyutlandırması, kısa
devre kuvvetleri, ses seviyesi, ağırlık ve malzeme maliyeti.

Formüller açık literatürdeki transformatör tasarım kaynaklarından
alınmıştır; ampirik katsayılar genel yayımlanmış değerlerdir ve
üreticiye özel kalibrasyon içermez. Ayrıntı ve sınırlar için
README dosyasına bakınız.
================================================================
*/
const INK = "#16283C", PAPER = "#F2F5F7", CARD = "#FFFFFF", LINE = "#D4DCE3";
const COPPER = "#A85B22", STEEL = "#5C6C7C", OK = "#1F7A5C", BAD = "#B3372E";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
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
function coreLossAtB(matKey, B) {
  const m = CORE_MATS[matKey];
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
const matLabel = (m) => (m === "Cu" ? "Bakır" : "Alüminyum");
function umOf(kV) {
  if (kV <= 1.1) return 1.1;
  if (kV <= 3.6) return 3.6;
  if (kV <= 7.2) return 7.2;
  if (kV <= 12) return 12;
  if (kV <= 17.5) return 17.5;
  if (kV <= 24) return 24;
  return 36;
}
const pick = (tbl, um) => tbl[um] ?? tbl[36];
function autoClearances(U1, U2) {
  const umH = umOf(U1 / 1000), umL = umOf(U2 / 1000);
  return {
    aCoreLV: pick({ 1.1: 4.5, 3.6: 6, 7.2: 8, 12: 10, 17.5: 15, 24: 18, 36: 22 }, umL),
    gHVLV: pick({ 3.6: 8, 7.2: 9, 12: 10, 17.5: 11, 24: 12, 36: 13 }, umH),
    cpp: pick({ 7.2: 10, 12: 12, 17.5: 14, 24: 16, 36: 22 }, umH),
    cy: pick({ 7.2: 50, 12: 60, 17.5: 70, 24: 80, 36: 94 }, umH),
    edge: pick({ 12: 30, 17.5: 40, 24: 50, 36: 60 }, umH),
    cts: pick({ 12: 30, 17.5: 40, 24: 55, 36: 85 }, umH),
    ctl: pick({ 12: 40, 17.5: 45, 24: 45, 36: 50 }, umH),
    hE: pick({ 12: 160, 17.5: 170, 24: 175, 36: 180 }, umH),
    hG: 60,
    hgas: pick({ 12: 190, 36: 250 }, umH),
  };
}
function autoEmpirical(S) {
  const tot = 900 * (S / 1000) ** 0.45;
  return { Ptank: 0.55 * tot, Pbush: 0.05 * tot, Plead: 0.40 * tot };
}
/*
 * Oval (obround / "stadyum") çekirdek yaklaşımı — sanayi pratiğinde yaygın
 * "daire + dikdörtgen" yöntemi: yuvarlak-uçlu iki yarım daire arasına, en
 * geniş basamağın (Wmax) genişliğinde düz bir paket eklenir. flatLen=0
 * verildiğinde tüm formüller cebirsel olarak orijinal yuvarlak tasarıma
 * indirgenir; yani bu, mevcut yuvarlak modelin bir genellemesidir, ayrı
 * bir hesap dalı değildir.
 */
function coreSection(d, nSteps, ksf, flatLen = 0, opts = {}) {
  const { t = 0, stepLap = false, customWidths = null, stepLapN = 5, stepLapSheets = 1 } = opts;
  // "Kitap" (book) kalınlığı = step-lap kademesi × sac dizimi × lam. kalınlığı.
  // Kullanıcının üretim tablosundaki "Paket Sayısı" ile doğrulandı: 320mm
  // kademede yığın kalınlığı / kitap kalınlığı oranı kadar kitap dizilir.
  const bookT = stepLap ? Math.max(stepLapN, 1) * Math.max(stepLapSheets, 1) * t : t;
  let widths;
  if (customWidths && customWidths.length) {
    // Üretimde gerçekten kullanılan (kalıp/bıçak setine göre yuvarlanmış) kademe
    // genişlikleri — formülden değil, doğrudan kullanıcının belgesinden.
    widths = [...new Set(customWidths.map((w) => Math.round(w)))].filter((w) => w > 0 && w <= d).sort((a, b) => b - a);
  } else {
    const f = STEP_FACTORS[nSteps] || STEP_FACTORS[11];
    widths = [...new Set(f.map((k) => mround(d * k, 10)))].sort((a, b) => b - a);
  }
  /* Kitap  — kademe kesit alanı: her kademenin "yığın kalınlığı"
   * idealize daireden (depth farkı) hesaplanır, sonra GERÇEK sac kalınlığına göre
   * tam laminasyon sayısına yuvarlanır ("sayı en yakın alt tam sayıya yuvarlanır").
   * Step-lap'te en geniş (orta) kademe dışındaki kademeler üstte/altta eşit
   * bölündüğü için laminasyon sayısı ÇİFT olmak zorundadır . */
  let gross = 0, prev = 0;
  widths.forEach((w, i) => {
    const depth = Math.sqrt(Math.max(d * d - w * w, 0));
    let band = depth - prev;
    if (t > 0 && bookT > 0) {
      // Orta (en geniş, i=0) kademe bölünmez → herhangi bir tam "kitap" sayısı olur.
      // Diğer kademeler üst/alt eşit bölündüğü için ÇİFT sayıda kitap zorunlu.
      const quantum = i > 0 ? 2 * bookT : bookT;
      band = Math.floor(band / quantum + 1e-9) * quantum;
    }
    gross += w * band;
    prev += band;
  });
  const flatArea = widths[0] * flatLen;
  const grossTotal = gross + flatArea;
  return { Agross: grossTotal, Anet: grossTotal * ksf, Wmax: widths[0], widths, flatLen };
}
function windingBuild(type, T, Hw, p) {
  if (type === "foil") {
    const area = Hw * p.foilT;
    const radial = T * (p.foilT + p.inter) * p.kComp + p.nDuct * p.wDuct;
    return { area, tpl: 1, tplU: 1, nLay: T, hAx: Hw, radial, tE: p.foilT, roundK: 1 };
  }
  if (type === "round") {
    const area = (Math.PI * p.dia * p.dia / 4) * p.par;
    const axPer = p.diaIns * p.par;
    const tpl = Math.max(1, Math.floor(Hw / axPer));
    const nLay = Math.ceil(T / tpl);
    const tplU = Math.min(tpl, Math.ceil(T / nLay)); // fiilen kattaki sipir sayısı
    const hAx = tplU * axPer;
    const radial = nLay * p.diaIns + (nLay - 1) * p.inter + p.nDuct * p.wDuct;
    return { area, tpl, tplU, nLay, hAx, radial, tE: p.dia, roundK: 0.49 };
  }
  const corner = p.w >= 2 && p.t >= 2 ? 0.55 : 0.3;
  const area = (p.w * p.t - corner) * p.par;
  const axPer = p.wIns * p.par;
  const tpl = Math.max(1, Math.floor(Hw / axPer));
  const nLay = Math.ceil(T / tpl);
  const tplU = Math.min(tpl, Math.ceil(T / nLay)); // fiilen kattaki sipir sayısı
  const hAx = tplU * axPer;
  const radial = nLay * p.tIns + (nLay - 1) * p.inter + p.nDuct * p.wDuct;
  return { area, tpl, tplU, nLay, hAx, radial, tE: p.t, roundK: 1 };
}
/* ---------------- TASARIM MOTORU ---------------- */
function computeDesign(inp) {
  const r = {};
  const auto = inp.autoGeom ? autoClearances(inp.U1, inp.U2) : null;
  const emp = inp.autoEmp ? autoEmpirical(inp.S) : null;
  const g_ = (k) => (auto ? auto[k] : inp[k]);

  const {
    S, f, U1, U2, group, tapMode, tapStep, tapsPlus, tapsMinus, tapListStr, P0g,
    Pkg, Zg, Ztol, LPAg, ta, dto, dtw, gOverride, tminAmb, lvMat, hvMat, coreMat, wSpManual,
    kbf, kcorn, nSteps, VAspManual, oilType, cool, exp, d, T2, T1override, Hw,
    coreShape, ovalGenis,
    lvType, lvFoilT, lvDia, lvDiaIns, lvPar, lvW, lvT, lvWi, lvTi, i2, nd2, wd2,
    kComp, hvType, hvDia, hvDiaIns, hvPar, hvW, hvT, hvWi, hvTi, i1lay, nd1, wd1,
    radW, KV, vRadPanel, radKgPanel, finAuto, finD, finPitch, finT, finCover,
    coverHV, coverLV, tSC, sigmaMax, Bmax, tFill, K1n, K2n, K3n, P1n, P2n, dLwLp, pf,
  } = inp;

  const rhoLV = inp.lvRhoOverride > 0 ? inp.lvRhoOverride : RHO75[lvMat];
  const rhoHV = inp.hvRhoOverride > 0 ? inp.hvRhoOverride : RHO75[hvMat];
  const ksf = CORE_MATS[coreMat] ? (CORE_MATS[coreMat].t <= 0.23 ? 0.965 : 0.97) : inp.ksf;

  const aCoreLV = g_("aCoreLV"), gHVLV = g_("gHVLV"), cpp = g_("cpp"), cy = g_("cy"),
        edge = g_("edge"), cts = g_("cts"), ctl = g_("ctl"), hE = g_("hE"),
        hG = g_("hG"), hgas = g_("hgas");

  const Ptank = emp ? emp.Ptank : inp.Ptank, Pbush = emp ? emp.Pbush : inp.Pbush,
        Plead = emp ? emp.Plead : inp.Plead;

  // Radyal yapı ayrıntıları — "kalıp silindiri + kanal"
  // ve "kanal + bariyer + kanal" ayrıştırmasına göre. Bu ayrıştırma yalnızca BİLGİ
  // amaçlıdır: aCoreLV ve gHVLV toplamlarını değiştirmez, sadece nasıl dağıldığını gösterir.
  r.aCoreLV = aCoreLV; r.gHVLV = gHVLV;
  r.coreLvCylinder = Math.min(Math.max(inp.coreLvCylinder || 0, 0), aCoreLV);
  r.coreLvDuct = Math.max(0, aCoreLV - r.coreLvCylinder);
  r.hvLvWrap = Math.min(Math.max(inp.hvLvWrap || 0, 0), gHVLV);
  r.hvLvDuct1 = Math.max(0, (gHVLV - r.hvLvWrap) / 2);
  r.hvLvDuct2 = r.hvLvDuct1;
  // Başlangıç/çıkış barası radyal payı — kapalı bir formülü yoktur; elle girilen
  // bir paydır. Oval modda bara
  // bobinin DÜZ (geniş) tarafına oturur: sadece geniş yön ölçüsünü kalınlığı kadar
  // büyütür, dar yön değişmez. Yuvarlak modda eski simetrik davranış korunur.
  const leadStartLV = inp.leadStartLV || 0;
  const leadEndLV = inp.leadEndLV || 0;
  r.leadStartLV = leadStartLV; r.leadEndLV = leadEndLV;

  r.group = group;
  r.V1ph = U1;
  r.V2ph = U2 / Math.sqrt(3);
  r.I1L = (S * 1000) / (Math.sqrt(3) * U1);
  r.I2L = (S * 1000) / (Math.sqrt(3) * U2);
  r.I1ph = r.I1L / Math.sqrt(3);
  r.I2ph = r.I2L;

  // Oval modda "d" alanı doğrudan dar uzunluk (yuvarlak uçların çapı) olarak kullanılır;
  // kullanıcı ayrıca geniş uzunluğu (ovalGenis) girer, flatLen ikisi arasındaki farktır.
  const flatLen = coreShape === "oval" ? Math.max(0, ovalGenis - d) : 0;
  r.flatLen = flatLen;
  r.coreShape = coreShape;

  /* ---- SİMETRİK / ASİMETRİK NÜVE ----
   * Asimetrik: baranın geçtiği (AG) taraf, bara kalınlığına yer açmak için daha
   * az kademeli dizilir. Girdi, YARIM kesitteki kademe sayısıdır (ana kademe dahil;
   * örn. üretim dosyasındaki YG 5 kademe / AG 4 kademe). Hesap, her yarım için
   * eşdeğer simetrik kesitin (2n−1 kademe) yarısı alınarak yapılır. */
  const isAsym = inp.coreSym === "asim";
  const nHalf = (n) => STEP_FACTORS[2 * Math.round(n) - 1] ? 2 * Math.round(n) - 1 : nSteps;
  // Sac kalınlığı ve birleşim tipi kesit alanına da girer (laminasyon sayısı
  // yuvarlaması) — bkz. coreSection notu. Aynı değerler daha aşağıda r.lamT /
  // r.stepLap için tekrar kullanılır.
  const lamT = CORE_MATS[coreMat]?.t ?? (inp.lamTManual > 0 ? inp.lamTManual : 0);
  const stepLap = (inp.stepLapJoint || "steplap") !== "normal";
  // Kademe genişlikleri elle girilebilir: üretimde kullanılan gerçek (kalıp
  // setine göre yuvarlanmış) genişlikler, formülden türeyen 10mm'lik
  // yuvarlamadan farklı olabilir. Liste geniş→dar sıralanır; asimetrik modda
  // AG tarafı listenin sadece geniş uçtaki nStepsAG kadarını (en küçük/dar
  // kademe(ler) hariç) kullanır — yaygın uygulamadaki "YG'de bir kademe fazla"
  // yapısıyla birebir örtüşür.
  const manualWidthsAll = String(inp.stepWidthsManual || "").split(/[,;\s]+/).map(Number).filter((v) => v > 0).sort((a, b) => b - a);
  const useManualWidths = manualWidthsAll.length > 0;
  // Laminasyon-sayısı yuvarlaması SADECE elle kademe genişlikleri girildiğinde
  // devreye girer — formülden türeyen (varsayılan) yol, geriye dönük uyum için
  // önceki sürümlerle bire bir aynı (yuvarlamasız) sonucu üretmeye devam eder.
  const csOpts = (n) => ({
    t: useManualWidths ? lamT : 0, stepLap, customWidths: useManualWidths ? manualWidthsAll.slice(0, n) : null,
    stepLapN: inp.stepLapN || 5, stepLapSheets: inp.stepLapSheets || 1,
  });
  const csA = isAsym ? coreSection(d, nHalf(inp.nStepsAG || 6), ksf, flatLen, csOpts(inp.nStepsAG || 6)) : null;
  const csY = isAsym ? coreSection(d, nHalf(inp.nStepsYG || 6), ksf, flatLen, csOpts(inp.nStepsYG || 6)) : null;
  const cs = isAsym
    ? { Agross: (csA.Agross + csY.Agross) / 2, Anet: (csA.Anet + csY.Anet) / 2,
        Wmax: Math.max(csA.Wmax, csY.Wmax), widths: csY.widths, flatLen }
    : coreSection(d, nSteps, ksf, flatLen, {
        t: useManualWidths ? lamT : 0, stepLap, customWidths: useManualWidths ? manualWidthsAll : null,
        stepLapN: inp.stepLapN || 5, stepLapSheets: inp.stepLapSheets || 1,
      });
  // Net kesit elle girilebilir (0 = kademe modelinden hesapla). Üretim dosyasındaki
  // gerçek kademe×dizim tablosu, idealize daire-basamaklama modelinden (özellikle
  // küçük çaplarda, 10 mm yuvarlama nedeniyle) belirgin farklı çıkabilir; B, nüve
  // ağırlığı ve P0 doğrudan bu kesitten türediği için elle giriş önemlidir.
  r.Anet = inp.AnetOverride > 0 ? inp.AnetOverride : cs.Anet;
  r.AnetAuto = cs.Anet;
  r.Wmax = cs.Wmax;
  r.stepWidths = cs.widths;
  r.stepWidthsAG = isAsym ? csA.widths : cs.widths;
  r.stepWidthsYG = isAsym ? csY.widths : cs.widths;
  r.coreSym = isAsym ? "asim" : "sim";
  r.dCore = d;

  const AnetM2 = r.Anet / 1e6;
  r.Vt = r.V2ph / T2;
  r.B = r.Vt / (4.44 * f * AnetM2);

  r.T1r = T1override > 0 ? Math.round(T1override) : Math.round(r.V1ph / r.Vt);

  let tapLineVolts = [];
  if (tapMode === "list")
    tapLineVolts = String(tapListStr).split(/[,;\s]+/).map(Number).filter((v) => v > 0);

  if (tapLineVolts.length === 0)
    for (let k = 0; k < tapsPlus + tapsMinus + 1; k++)
      tapLineVolts.push(U1 * (1 + tapStep * (tapsPlus - k)));

  r.taps = tapLineVolts.map((uL) => {
    const v = uL;
    const t = Math.round(v / r.Vt);
    return { uL, v, t, err: (Math.abs(t * r.Vt - v) / v) * 100 };
  });

  r.T1max = Math.max(...r.taps.map((t) => t.t));
  r.maxRatioErr = Math.max(...r.taps.map((t) => t.err));

  /* ---- BOY MODELİ: İnşa boyu ORTAK, AG belirler ----
   * Kullanıcının belge mantığı: AG sargısı inşa boyunu sabitler; YG'nin kata
   * sığan sipiri, mekanik ve manyetik boyu bu ortak inşa boyundan türetilir.
   *  - Folyo AG:  girilen boy = folyo genişliği (Mek = Man); İnşa = boy + 2·kenar bandı.
   *  - Emaye AG:  girilen boy = sarıma ayrılan boy; İnşa = fiili sarılan boy + 2·kenar.
   *  - Yassı AG:  girilen boy = İNŞA boyunun kendisi; sarım (İnşa − 2·kenar) içine sığar.
   * YG için kullanılabilir boy = İnşa − 2·YG kenar şeridi. */
  const kenar2 = Math.max(0, inp.lvKenar || 0), kenar1 = Math.max(0, inp.hvKenar || 0);
  const HwAG = inp.lvHw > 0 ? inp.lvHw : Hw;
  const availLV = lvType === "rect" ? Math.max(HwAG - 2 * kenar2, 1) : HwAG;
  const lvB = windingBuild(lvType, T2, availLV, {
    foilT: lvFoilT, dia: lvDia, diaIns: lvDiaIns, par: lvPar, w: lvW, t: lvT, wIns: lvWi, tIns: lvTi, inter: i2, nDuct: nd2, wDuct: wd2, kComp,
  });
  // Ortak inşa boyu — AG'den türetilir; YG'ye kalan boy = inşa − 2·YG kenarı
  const hIns = lvType === "rect" ? HwAG : lvB.hAx + 2 * kenar2;
  const availHV = Math.max(hIns - 2 * kenar1, 1);
  const hvB = windingBuild(hvType, r.T1max, availHV, {
    dia: hvDia, diaIns: hvDiaIns, par: hvPar, w: hvW, t: hvT, wIns: hvWi, tIns: hvTi, inter: i1lay, nDuct: nd1, wDuct: wd1, kComp: 1,
  });

  r.A2 = lvB.area; r.d2 = r.I2ph / r.A2;
  r.A1 = hvB.area; r.d1 = r.I1ph / r.A1;
  r.lvLay = lvB.nLay; r.hvLay = hvB.nLay;
  r.hvTpl = hvB.tpl; r.lvTpl = lvB.tpl;
  r.hLV = lvB.hAx; r.hHV = hvB.hAx;
  r.nd2 = nd2; r.wd2 = wd2; r.nd1 = nd1; r.wd1 = wd1;

  /* ---- ÖNERİLEN KAT İZOLASYONU (canlı) ----
   * Sarım yönü tersine döndüğünde üst üste gelen iki telin arasındaki gerilim
   * farkı ≈ Vt × 2 × (kattaki sipir sayısı) olur (yaygın pratiğin basitleştirilmiş
   * hâli — daha tam formüller ayrıca test/anma gerilimi oranı ve iletken
   * yalıtımı payı da içerir, K=4500–5500 V/mm aralığında; burada kullanıcının
   * kendi işletme pratiğindeki basit gerilim/katsayı kuralı uygulanıyor).
   * Bu SADECE bilgilendirici bir ÖNERİ — i2/hvLay girdilerini otomatik DEĞİŞTİRMEZ,
   * kullanıcı gerçek (elle girilen) değerle karşılaştırıp isterse günceller. */
  const kIzoDiv = inp.kIzoDiv > 0 ? inp.kIzoDiv : 6500;
  r.i2Rec = Math.max(0.15, (2 * r.Vt * (r.lvTpl || 0)) / kIzoDiv);
  r.i1layRec = Math.max(0.15, (2 * r.Vt * (r.hvTpl || 0)) / kIzoDiv);

  /* ---- BOYLAR: İnşa / Mekanik / Manyetik (kullanıcının belge formülasyonu) ----
   * Folyo:      Mekanik = Manyetik = sarılan yükseklik; İnşa = Mekanik + 2·kenar bandı.
   * Emaye tel:  Mekanik = Manyetik = sarılan yükseklik; İnşa = Mekanik + 2·kenar şeridi.
   * Yassı tel:  silindire açıyla sarıldığı için İnşa = Hw (silindir boyu),
   *             Mekanik = İnşa − 2·kenar şeridi,
   *             Manyetik = (kattaki sipir − 1) × iletken genişliği (izoleli) × paralel sayısı.
   * Manyetik boy, reaktans/kaçak alan hesaplarında (hAvg, Bl, KR, Delta) kullanılır. */
  const windHeights = (type, b, avail, wIns, par) => {
    if (type === "rect") {
      const man = Math.max((b.tplU - 1) * wIns * par, wIns * par);
      return { mek: avail, man };
    }
    return { mek: b.hAx, man: b.hAx };
  };
  const bh2 = windHeights(lvType, lvB, availLV, lvWi, lvPar);
  const bh1 = windHeights(hvType, hvB, availHV, hvWi, hvPar);
  // İnşa boyu iki sargı için ortaktır (AG belirler)
  r.hIns2 = hIns; r.hMek2 = bh2.mek; r.hMan2 = bh2.man;
  r.hIns1 = hIns; r.hMek1 = bh1.mek; r.hMan1 = bh1.man;

  /* ---- RADYAL ZİNCİR (dar / geniş yön ayrı takip edilir) ----
   * Kullanıcının referans tasarım belgesindeki konvansiyon:
   *  - Her kalem, o YÖNDEKİ TOPLAM büyümedir (iki tarafın toplamı).
   *  - Çekirdek–AG boşluğu geniş ve dar yönde FARKLI olabilir (örn. 12/6).
   *  - Başlangıç/çıkış baraları düz (geniş) tarafa tek taraflı oturur:
   *    sadece geniş ölçüyü kalınlığı kadar büyütür.
   *  - AG/YG sargıları dar yönde 2×radyal büyütür; geniş yönde buna ek bir
   *    "ek pay" (lvGenisExtra/hvGenisExtra, örn. geçiş/transpozisyon) binebilir.
   * Yuvarlak modda eski tek-taraf alanları (aCoreLV, gHVLV, lead simetrik)
   * kullanılır; iki yön daima eşit kalır (flat=0) ve eski davranış korunur.
   * Açık kaynaklarda oval sargı geometrisi için kapalı bir zincir bulunmadığından, bu sıralama referans
   * belgesindeki yapıya göre kurulmuştur. */
  const isOval = coreShape === "oval";
  const gapG = isOval ? Math.max(0, inp.gapCoreLvGenis || 0) : 2 * aCoreLV;
  const gapD = isOval ? Math.max(0, inp.gapCoreLvDar || 0) : 2 * aCoreLV;
  const hvGap = isOval ? Math.max(0, (inp.hvLvKanal || 0) + (inp.hvAltIzol || 0)) : 2 * gHVLV;
  const gHVLVeff = hvGap / 2; // reaktans için tek taraf eşdeğer boşluk
  const startG = isOval ? leadStartLV : 2 * leadStartLV;
  const startD = isOval ? 0 : 2 * leadStartLV;
  const endG = isOval ? leadEndLV : 2 * leadEndLV;
  const endD = isOval ? 0 : 2 * leadEndLV;
  const lvExtraG = isOval ? Math.max(0, inp.lvGenisExtra || 0) : 0;
  const hvExtraG = isOval ? Math.max(0, inp.hvGenisExtra || 0) : 0;

  // Kalıp silindiri + kanal — Başlangıç Barası ile AG Radyal arasında
  // AYRI/İLAVE bir satır olabilir (aCoreLV/gapCoreLv'nin dışında, ona ek olarak).
  // Bu, "coreLvCylinder" ile KARIŞTIRILMAMALI: coreLvCylinder salt bilgi amaçlı
  // bir alt-ayrıştırmadır (mevcut boşluğun ne kadarının silindir olduğunu
  // gösterir, toplamı değiştirmez — ayrıştırma). Buradaki kalıp ise
  // boşluğa ek bir gerçek radyal katmandır; oval ve yuvarlak modda ayrı
  // alanlarla girilir (varsayılan 0 = yok, geriye dönük uyumu bozmaz).
  const kalip = Math.max(0, (isOval ? inp.kalipSilindir : inp.kalipEkstraRound) || 0);

  // Radyal kalınlıklar elle de girilebilir (0 = iletkenlerden hesapla) — referans
  // tasarım belgesindeki radyal yapıyı birebir kurmak için. Elle girilen değer
  // yalnızca geometriyi (çaplar, reaktans, sarım uzunlukları) etkiler; iletken
  // kesiti/direnç yine iletken ölçülerinden hesaplanır.
  r.W2r = inp.lvRadyal > 0 ? inp.lvRadyal : lvB.radial;
  r.W1r = inp.hvRadyal > 0 ? inp.hvRadyal : hvB.radial;
  r.W2rAuto = lvB.radial; r.W1rAuto = hvB.radial;
  let dar = d, gen = d + flatLen;
  dar += gapD; gen += gapG;            // çekirdek–AG boşluğu
  const darGap = dar, genGap = gen;
  dar += startD; gen += startG;        // başlangıç barası (oval: sadece geniş)
  const darStart = dar, genStart = gen;
  dar += kalip; gen += kalip;          // kalıp silindiri + kanal
  r.DlvI = dar; r.flatLvI = gen - dar;
  dar += 2 * r.W2r; gen += 2 * r.W2r + lvExtraG; // AG radyal
  const darLvWind = dar, genLvWind = gen;        // sargı biter (çıkış barası öncesi)
  dar += endD; gen += endG;            // çıkış barası + PSP (oval: sadece geniş)
  r.DlvO = dar; r.flatLvO = gen - dar;
  dar += hvGap; gen += hvGap;          // AG–YG kanal + YG alt izolasyon
  r.DhvI = dar; r.flatHvI = gen - dar;
  dar += 2 * r.W1r; gen += 2 * r.W1r + hvExtraG; // YG radyal
  r.DhvO = dar; r.flatHvO = gen - dar;

  // Ovallik oranı = geniş/dar (yuvarlak modda veya düz kenar yoksa 1.00)
  r.ovalityCore = d > 0 ? (d + flatLen) / d : 1;
  r.ovalityLV = r.DlvO > 0 ? (r.DlvO + r.flatLvO) / r.DlvO : 1;
  r.ovalityHV = r.DhvO > 0 ? (r.DhvO + r.flatHvO) / r.DhvO : 1;

  // Radyal yapı tablosu (içten dışa) — üretim föylerindeki satır düzeniyle
  const rr = [];
  rr.push({ label: "Çekirdek Çapı", addG: null, addD: null, dar: d, gen: d + flatLen, note: null });
  rr.push({ label: "Çekirdek–AG Boşluğu", addG: gapG, addD: gapD, dar: darGap, gen: genGap,
            note: isOval ? "yön başına toplam büyüme" : `≈ ${r.coreLvCylinder.toFixed(1)}mm kalıp silindiri + ${r.coreLvDuct.toFixed(1)}mm kanal (taraf başına)` });
  if (leadStartLV > 0) rr.push({ label: "Başlangıç Barası", addG: startG, addD: startD, dar: darStart, gen: genStart,
            note: isOval ? "düz tarafa tek taraflı" : "elle girilen pay" });
  if (kalip > 0) rr.push({ label: "Kalıp Silindiri + Kanal", addG: kalip, addD: kalip, dar: r.DlvI, gen: r.DlvI + r.flatLvI, note: "her iki yöne eşit" });
  rr.push({ label: "AG Radyal", addG: 2 * r.W2r + lvExtraG, addD: 2 * r.W2r, dar: darLvWind, gen: genLvWind,
            note: lvExtraG > 0 ? `2×${r.W2r.toFixed(1)} + ${lvExtraG.toFixed(1)} geniş yön ek payı` : null });
  if (leadEndLV > 0) rr.push({ label: "Çıkış Barası + PSP / AG Dış Çap", addG: endG, addD: endD, dar: r.DlvO, gen: r.DlvO + r.flatLvO,
            note: isOval ? "düz tarafa tek taraflı" : "elle girilen pay" });
  if (isOval) {
    const kan = Math.max(0, inp.hvLvKanal || 0), izo = Math.max(0, inp.hvAltIzol || 0);
    rr.push({ label: "AG–YG Arası Kanal", addG: kan, addD: kan, dar: r.DlvO + kan, gen: r.DlvO + r.flatLvO + kan, note: null });
    rr.push({ label: "YG (Alt İzol. K. / İç Çap)", addG: izo, addD: izo, dar: r.DhvI, gen: r.DhvI + r.flatHvI, note: null });
  } else {
    rr.push({ label: "AG–YG Arası Kanal 1", addG: 2 * r.hvLvDuct1, addD: 2 * r.hvLvDuct1, dar: r.DlvO + 2 * r.hvLvDuct1, gen: r.DlvO + 2 * r.hvLvDuct1, note: null });
    rr.push({ label: "AG Üst İzolasyon (bariyer)", addG: 2 * r.hvLvWrap, addD: 2 * r.hvLvWrap, dar: r.DlvO + 2 * r.hvLvDuct1 + 2 * r.hvLvWrap, gen: r.DlvO + 2 * r.hvLvDuct1 + 2 * r.hvLvWrap, note: null });
    rr.push({ label: "AG–YG Arası Kanal 2 / YG İç Çap", addG: 2 * r.hvLvDuct2, addD: 2 * r.hvLvDuct2, dar: r.DhvI, gen: r.DhvI, note: null });
  }
  rr.push({ label: "YG Radyal K. / YG Dış Çap", addG: 2 * r.W1r + hvExtraG, addD: 2 * r.W1r, dar: r.DhvO, gen: r.DhvO + r.flatHvO,
            note: hvExtraG > 0 ? `2×${r.W1r.toFixed(1)} + ${hvExtraG.toFixed(1)} geniş yön ek payı` : null });
  r.radialRows = rr;

  // Oval sargılarda düz kenar artık katmana göre değişebilir (tek taraflı bara
  // ve yön başına farklı boşluklar nedeniyle) — her katmanın çevresi kendi
  // yerel düz kenarıyla hesaplanır: çevre = π·D + 2·flat_yerel.
  const Lm2 = (Math.PI * (r.DlvI + r.DlvO) / 2 + r.flatLvI + r.flatLvO) / 1000;
  const Lm1 = (Math.PI * (r.DhvI + r.DhvO) / 2 + r.flatHvI + r.flatHvO) / 1000;

  const densLV = DENS[lvMat];
  const densHV = DENS[hvMat];
  r.len2 = T2 * Lm2; r.len1 = r.T1max * Lm1;
  r.R2 = (rhoLV * T2 * Lm2) / r.A2;
  r.R1 = (rhoHV * r.T1r * Lm1) / r.A1;

  r.Gcu2 = (3 * T2 * Lm2 * r.A2 * densLV) / 1000;
  r.Gcu1 = (3 * r.T1max * Lm1 * r.A1 * densHV) / 1000;
  r.Gcu1r = (3 * r.T1r * Lm1 * r.A1 * densHV) / 1000;
  r.Gcu = r.Gcu2 + r.Gcu1;

  r.P2R = 3 * r.I2ph ** 2 * r.R2;
  r.P1R = 3 * r.I1ph ** 2 * r.R1;

  const hAvg = (r.hMan2 + r.hMan1) / 2; // manyetik boyların ortalaması
  const Bl = ((1.78 * r.I2ph * T2) / hAvg) * 1e-3;
  const kELV = lvMat === "Cu" ? 9 : 19;
  const kEHV = hvMat === "Cu" ? 9 : 19;
  const kDistr = (inp.eddyModel ?? "ortalama") === "ortalama" ? 1 / 3 : 1;

  r.We2 = kELV * f ** 2 * Bl ** 2 * lvB.tE ** 2 * lvB.roundK * kDistr * r.Gcu2 * 1e-3;
  r.We1 = kEHV * f ** 2 * Bl ** 2 * hvB.tE ** 2 * hvB.roundK * kDistr * r.Gcu1r * 1e-3;

  const tankStrayK = cool === "fin" ? 0.70 : 1;
  r.Pstray = Ptank * tankStrayK + Pbush + Plead;
  r.Pk = r.P2R + r.P1R + r.We2 + r.We1 + r.Pstray;

  const L1c = (Math.PI * (r.DlvI + r.DlvO)) / 2 + r.flatLvI + r.flatLvO;
  const L2c = (Math.PI * (r.DlvO + r.DhvI)) / 2 + r.flatLvO + r.flatHvI;
  const L3c = (Math.PI * (r.DhvI + r.DhvO)) / 2 + r.flatHvI + r.flatHvO;
  const KR = 1 - (r.W2r + gHVLVeff + r.W1r) / (Math.PI * hAvg);
  const Delta = (r.W2r * L1c / 3 + gHVLVeff * L2c + r.W1r * L3c / 3) / hAvg;

  r.X = 8 * Math.PI ** 2 * f * (r.I2ph / r.V2ph) * T2 ** 2 * KR * Delta * 1e-8;
  r.Rpct = r.Pk / (10 * S);
  r.Z = Math.sqrt(r.X ** 2 + r.Rpct ** 2);

  const wSp = CORE_MATS[coreMat] ? coreLossAtB(coreMat, r.B) : wSpManual;
  const VAsp = CORE_MATS[coreMat] ? CORE_MATS[coreMat].va : VAspManual;
  const kbfUsed = CORE_MATS[coreMat]?.kbf ?? kbf;

  r.wSpUsed = wSp; r.lamT = lamT > 0 ? lamT : null;
  r.stepWidthsManualOn = useManualWidths;
  // Bobin yerleşimi: komşu bobinler hangi yön boyunca dizili?
  //  "genis": geniş taraf bacak ekseni boyunca (eski davranış)
  //  "dar"  : dar taraf bacak ekseni boyunca (oval bobin tank derinliğine uzar)
  // AWF = bobinler arası boşluk (faz–faz, cpp). A(ES) = iki bobin merkezinin
  // uzaklığı = sol yarıçap + AWF + sağ yarıçap = dizilim yönündeki dış ölçü + AWF.
  const alongRow = isOval && inp.ovalYerlesim === "dar" ? r.DhvO : r.DhvO + r.flatHvO;
  const acrossRow = isOval && inp.ovalYerlesim === "dar" ? r.DhvO + r.flatHvO : r.DhvO;
  r.alongRow = alongRow; r.acrossRow = acrossRow;
  r.cts = cts; r.ctl = ctl;
  r.AWF = cpp;
  r.AES = alongRow + cpp;
  r.ovalYerlesim = inp.ovalYerlesim || "genis";
  // Pencere yüksekliği: en uzun İNŞA boyu + bobin alt/üst takozları.
  // Takoz boyları girilmemişse (0) boyun mesafesi (cy) kullanılır.
  const takoz = Math.max(0, inp.takozAlt || 0) + Math.max(0, inp.takozUst || 0);
  r.takozAlt = Math.max(0, inp.takozAlt || 0); r.takozUst = Math.max(0, inp.takozUst || 0);
  r.presBarT = Math.max(0, inp.presBarT || 0); // sıkıştırma demiri — sadece görsel, ağırlık/hacim hesaplarına girmez
  r.tieRodN = Math.max(0, Math.round(inp.tieRodN || 0)); r.tieRodD = Math.max(0, inp.tieRodD || 0); // dikey tij — sadece görsel
  // Pencere ölçüleri elle de girilebilir (0 = otomatik türet). Elle girilen değer
  // gereken minimumun altındaysa ihlal olarak raporlanır ama hesap girilenle yapılır.
  const LLmin = Math.max(r.hIns2, r.hIns1) + (takoz > 0 ? takoz : cy);
  r.LLmin = LLmin;
  r.LL = inp.LLoverride > 0 ? inp.LLoverride : LLmin;
  /* ---- NÜVE PENCERE BOYUTLARI (karşıdan görünüm, üretim çizimi terminolojisi) ----
   * Karşıdan bakışta bacak/boyunduruk genişliği = ana kademe genişliği (Wmax);
   * oval "geniş taraf" (toplam paket kalınlığı) sayfa düzlemine dik uzanır.
   * Geniş taraf bacak ekseni boyunca dizilmişse karşıdan görünen bacak
   * genişliği paket kalınlığıdır (d + düz kısım). */
  const limbFront = isOval && (inp.ovalYerlesim || "genis") !== "dar" ? d + flatLen : cs.Wmax;
  r.limbFront = limbFront;
  // İç pencere eni elle girilirse bacak aralığı CL = pencere eni + bacak genişliği olur;
  // fiili bobinler arası boşluk (AWF) buna göre yeniden hesaplanır.
  r.CL = inp.winWoverride > 0 ? Math.round(inp.winWoverride + limbFront) : Math.round(r.AES);
  r.AWF = inp.winWoverride > 0 ? r.CL - alongRow : cpp;
  r.AES = r.CL;
  r.winW = r.CL - limbFront;          // İç Pencere Eni
  r.ortEni = r.CL;                    // Ort. Pencere Eni (bacak eksenleri arası)
  r.ortBoyu = r.LL + cs.Wmax;         // Ort. Pencere Boyu (boyunduruk eksenleri arası)
  r.coreH = r.LL + 2 * cs.Wmax;       // Dış Pencere Boyu
  r.coreW = 2 * r.CL + limbFront;     // Dış Pencere Eni

  const AeffCm2 = r.Anet / 100;
  const Wal = (3 * r.LL + 4 * (r.CL - cs.Wmax)) * 7.65 * AeffCm2 * 1e-4;
  const Wac = 7.65 * 6 * cs.Wmax * AeffCm2 * 1e-4;
  r.Gfe = (Wal + Wac) * kcorn;
  /* ---- STEP-LAP ETKİSİ  ----
   * P0: step-lap birleşimde yapı faktörü, normal (bindirmeli/mitred) birleşime
   *     göre %12–15 düşüktür. CORE_MATS'taki kbf değerleri step-lap kabulüyle
   *     kalibre edilmiştir; "normal" seçilirse ×1.15 uygulanır.
   * I0: uyartım katsayısı K (uyartım yapı faktörü) çekirdek çapına göre
   *     3.0 (≤130) / 2.5 (130–250) / 2.0 (>250); step-lap için bunun %60'ı. */
  const kbfJoint = stepLap ? kbfUsed : kbfUsed * 1.15;
  const KexcBase = d <= 130 ? 3.0 : d <= 250 ? 2.5 : 2.0;
  r.Kexc = KexcBase * (stepLap ? 0.6 : 1.0);
  r.stepLap = stepLap;
  r.P0 = r.Gfe * wSp * kbfJoint;
  r.I0 = (r.Gfe * VAsp * r.Kexc) / (10 * S);

  // Tank boyu bacak aralığından (fiili pitch) türetilir; pencere eni elle
  // girildiyse CL, girilmediyse otomatik aralık (alongRow + cpp) kullanılır.
  const pitchTL = inp.winWoverride > 0 ? r.CL : alongRow + cpp;
  r.TL = ceilTo(2 * pitchTL + alongRow + 2 * cts, 5);
  r.TW = ceilTo(acrossRow + 2 * ctl, 5);
  r.Hoil = hG + 2 * cs.Wmax + r.LL + hE;
  r.TH = r.Hoil + (exp === "gaz" ? hgas : 100);
  r.gLimit = gOverride > 0 ? gOverride : dtw - 0.8 * dto;

  const Ac1 = (2 + 2 * nd1) * Lm1 * ((r.hMek1 + edge) / 1000) * 3 * coverHV;
  const Ac2 = (2 + 2 * nd2) * Lm2 * ((r.hMek2 + edge) / 1000) * 3 * coverLV;

  r.g1 = 0.075 * ((r.P1R + r.We1) / Ac1) ** 0.75;
  r.g2 = 0.095 * ((r.P2R + r.We2) / Ac2) ** 0.75;

  const oil = OILS[oilType] || OILS["Mineral yağ (genel, IEC 60296)"];
  r.oilInfo = oil;
  const Ptot = r.Pk + r.P0;
  const thM = dto - 2;
  const At = (r.TL / 1000 + r.TW / 1000) * 2 * (r.Hoil / 1000);

  r.nRad = 0; r.finN = 0; r.finCap = 0; r.Grad = 0; r.coolMargin = null; r.finDUsed = null;

  if (cool === "fin") {
    const hFin = Math.max(r.Hoil - 300, 300);
    // Dalga duvar sayısı iki yöntemle hesaplanabilir (Soğutma & Tank panelinden
    // seçilir, varsayılan "oran" — geriye dönük tam uyum):
    //  - "oran": TÜM çevreden (2·(TL+TW)) soyut bir kaplama oranıyla (finCover)
    //    — eski/orijinal yöntem, sayısal çıktı önceki sürümlerle birebir aynı.
    //  - "olcu": ÜRETİM SAYFASINDAKİ gibi her kenar ayrı: (kenar boyu − 2×çerçeve
    //    payı)/pitch + 1. Ölçü bazlı, ama formül farklı olduğu için Grad/finCap
    //    sayısal çıktısı "oran" yöntemine göre değişir — kasıtlı, kullanıcı onayıyla.
    const finSizeMode = inp.finSizeMode || "oran";
    let finN, finNLong, finNShort;
    if (finSizeMode === "olcu") {
      const F = Math.max(0, inp.finFrame || 0);
      finNLong = Math.max(0, Math.floor((r.TL - 2 * F) / finPitch) + 1);
      finNShort = Math.max(0, Math.floor((r.TW - 2 * F) / finPitch) + 1);
      finN = 2 * finNLong + 2 * finNShort;
    } else {
      const per = 2 * (r.TL + r.TW) * finCover;
      finN = Math.floor(per / finPitch);
      const sidesSum = r.TL + r.TW;
      finNLong = sidesSum > 0 ? Math.round((finN * r.TL) / (2 * sidesSum)) : 0;
      finNShort = sidesSum > 0 ? Math.round((finN * r.TW) / (2 * sidesSum)) : 0;
    }
    r.finN = finN; r.finNLong = finNLong; r.finNShort = finNShort;
    r.finSizeMode = finSizeMode; r.finFrame = Math.max(0, inp.finFrame || 0);
    const cap = (D) => 11 * thM * At + 7.95 * D ** -0.2 * thM ** 1.2 * (2 * D * hFin * r.finN * 1e-6);
    let D = finD;
    if (finAuto) {
      const list = [100, 150, 200, 240, 300, 400];
      D = list.find((x) => cap(x) >= Ptot * 1.05) ?? 400;
    }
    r.finDUsed = D; r.finH = hFin; r.finCap = cap(D);
    r.coolMargin = ((r.finCap - Ptot) / Ptot) * 100;
    r.Grad = 2 * D * hFin * r.finN * finT * 7850 * 1e-9;
    r.finPitch = finPitch; r.finT = finT; r.finCoverUsed = finCover;
  } else {
    const qTank = At * 12 * thM;
    r.nRad = Math.max(0, Math.ceil((Ptot - qTank) / (radW * KV) / 2) * 2);
    r.Grad = r.nRad * radKgPanel;
  }

  const kAux = S / 1000;
  const Vdisp = r.Gfe / 7.65 + r.Gcu2 / densLV + r.Gcu1 / densHV + (110 * kAux) / 1.1 + (45 * kAux) / 7.85 + (38 * kAux) / 1.2 + (28 * kAux) / 7.85;
  r.Voil = (r.TL * r.TW * r.Hoil) / 1e6 - Vdisp + (cool === "fin" ? r.finN * (r.finDUsed ?? finD) * (r.finH ?? 0) * 6e-6 : r.nRad * vRadPanel);
  r.Goil = r.Voil * oil.rho;
  r.dP = null; r.Vcons = null;

  if (exp === "gaz") {
    const V1g = (hgas * r.TW * r.TL) / 1e6;
    const dV = oil.alpha * r.Voil * (dtw + 0.8 * dto - tFill);
    r.P2abs = ((1 * V1g) / (273 + tFill)) * ((273 + ta + dto) / (V1g - dV));
    r.dP = r.P2abs - 1;
  } else if (exp === "depo") {
    const dV = oil.alpha * r.Voil * (ta + dto - tminAmb);
    r.Vcons = 1.25 * dV;
    r.Goil += r.Vcons * 0.4 * oil.rho;
  }

  // Tank sac kalınlığı — önceden 5mm sabitti, artık girilebilir (üretim
  // belgesindeki gerçek tank kalınlığına göre kalibre etmek için).
  const tankPlateT = inp.tankPlateT > 0 ? inp.tankPlateT : 5;
  const wSide = (2 * (r.TW / 1000 + r.TL / 1000) * (r.TH / 1000) * 7850 * tankPlateT) / 1000;
  r.tankPlateT = tankPlateT;
  r.Gtank = wSide * (1 + 225 / 213) + (exp === "depo" ? 0.8 * (r.Vcons ?? 0) : 0);

  /* ---- BOYANACAK ALAN (m²) ----
   * Tank zarfı (4 duvar + üst kapak + taban) düz yüzey olarak hesaplanır.
   * Dalga duvarlı (cool="fin") modda, kıvrımdan gelen EK gelişmiş yüzey de
   * eklenir: kapasite hesabında kullanılan "2×finD×finH×finN" terimi temel
   * alınıp, elle kalibre edilebilen bir çarpanla (paintDevMult) ölçeklenir —
   * gerçek bir üretim örneğinde (dalga profili, 240mm fin, 45mm adım) bu
   * çarpanın ~6–7 civarı olduğu görüldü (basit iki-yüzeyli varsayımdan çok
   * daha fazla gelişmiş yüzey var), ama bu TEK örnekten kalibre edildi —
   * kesin bir standart formül değil, elle ayarlanabilir bir yaklaşım. */
  const envelopeArea = (2 * (r.TL + r.TW) * r.TH + 2 * r.TL * r.TW) / 1e6;
  const paintDevMult = Math.max(0, inp.paintDevMult ?? 1);
  const finPaintExtra = cool === "fin" ? (paintDevMult * 2 * r.finDUsed * r.finH * r.finN) / 1e6 : 0;
  const radPaintExtra = cool === "rad" ? Math.max(0, inp.radPanelArea || 0) * r.nRad : 0;
  let consPaintExtra = 0;
  if (exp === "depo") {
    const Ccons = (inp.consD > 0 && inp.consL > 0)
      ? (Math.PI / 4) * (inp.consD / 1000) ** 2 * (inp.consL / 1000) * 1000
      : Math.max(3 * (r.Vcons ?? 0), 20);
    const cD = inp.consD > 0 ? inp.consD : 400;
    const cL = inp.consL > 0 ? inp.consL : Math.max((Ccons * 1e6) / ((Math.PI / 4) * cD * cD), 300);
    consPaintExtra = (Math.PI * cD * cL + 2 * (Math.PI / 4) * cD * cD) / 1e6;
  }
  r.paintArea = envelopeArea + finPaintExtra + radPaintExtra + consPaintExtra;
  r.paintAreaEnvelope = envelopeArea; r.paintAreaFin = finPaintExtra; r.paintAreaCons = consPaintExtra;

  const th0 = ta + dtw;
  const kSCLV = lvMat === "Cu" ? 106000 : 45700;
  const kSCHV = hvMat === "Cu" ? 106000 : 45700;
  const scT = (J, kSC) => th0 + (2 * (th0 + 235)) / (kSC / (J * J * tSC) - 1);

  r.Isc2 = (r.I2ph * 100) / r.Z; r.J2 = r.Isc2 / r.A2; r.th2 = scT(r.J2, kSCLV);
  r.Isc1 = (r.I1ph * 100) / r.Z; r.J1 = r.Isc1 / r.A1; r.th1 = scT(r.J1, kSCHV);

  r.hoop2 = (0.031 * r.I2ph ** 2 * r.R2 * 1e5) / (r.Z ** 2 * r.hMek2);
  r.hoop1 = (0.031 * r.I1ph ** 2 * r.R1 * 1e5) / (r.Z ** 2 * r.hMek1);

  // Tepe asimetrik KD akımı — standart yaklaşım: Isc(tepe) = K√2 × Iph×100/Z.
  // K√2, X/R oranından IEC 60909 tipi κ=1.02+0.98·e^(-3R/X) yaklaşımıyla hesaplanıyor;
  // bu yaklaşım referans tablodaki uç noktalarla (X/R=1000→2.828, X/R=1→1.509)
  // doğrulandı.
  const RoverX = r.X > 0 ? r.Rpct / r.X : 1;
  const kappa = 1.02 + 0.98 * Math.exp(-3 * RoverX);
  r.kFactor = kappa * Math.SQRT2;
  r.IscPeak2 = r.kFactor * r.Isc2;
  r.IscPeak1 = r.kFactor * r.Isc1;

  // ---- BARA (BUS BAR) — standart bara hesabı ----
  // 30.31 (ısıl), 30.32 (doğal frekans), 30.33 (KD kuvveti), 30.34 (eğilme gerilmesi)
  // referans bir sayısal örnekle (<%1 fark) doğrulandı. İzin verilen akım
  // formülünün OCR metni güvenilir şekilde ayrıştırılamadığı için, onun yerine açıkça
  // "yaklaşık" etiketlenmiş bir akım yoğunluğu kuralı kullanılıyor — bkz. sohbetteki not.
  // Bara hesabı isteğe bağlıdır; "Bara" sekmesinden tamamen kapatılabilir.
  r.bara = null;
  if (inp.baraEnabled) {
    const bB = inp.baraB / 10, bT = inp.baraT / 10; // cm
    const bS = bB * bT; // cm² (tek bara)
    const bN = Math.max(1, inp.baraN || 1);
    const bIsHV = inp.baraWinding === "hv";
    const bMat = inp.baraMat;
    const bRho = bMat === "Cu" ? 2.1e-6 : 3.12e-6;
    const bDens = bMat === "Cu" ? 8.9 : 2.7;
    const bC = bMat === "Cu" ? 0.091 : 0.230;
    const bScLim = bMat === "Cu" ? 250 : 200;
    const bStressLim = bMat === "Cu" ? 1200 : 500;
    const bIrated = inp.baraIOverride > 0 ? inp.baraIOverride : (bIsHV ? r.I1ph : r.I2ph);
    const bIscRms = bIsHV ? r.Isc1 : r.Isc2;
    const bIscPk = bIsHV ? r.IscPeak1 : r.IscPeak2;
    const bK1 = bN === 1 ? 1 : bN === 2 ? 1.65 + 1.24 * (bT / bB) : 2.40 + 1.9 * (bT / bB);
    const bK2 = { nonvent: 0.75, onan: 1.0, onaf: 1.55 }[inp.baraK2Mode] ?? 1.0;
    const bTheta = inp.baraTheta > 0 ? inp.baraTheta : dto;
    // İzin verilen akım — kapalı form doğrulanamadığı için akım
    // yoğunluğu kuralı kullanılıyor. Trafo TANKI İÇİNDE yağa daldırılmış baralar,
    // açık havadaki pano baralarından belirgin daha yüksek yoğunluk taşır:
    // tipik ~3–4 A/mm² (Cu) / ~2.5–3 A/mm² (Al). baraJ girdisiyle üreticinin
    // bara tablosuna göre kalibre edilebilir (0 = malzemeye göre otomatik).
    const bJlim = inp.baraJ > 0 ? inp.baraJ : bMat === "Cu" ? 3.5 : 2.8;
    const bIperm = bJlim * (inp.baraB * inp.baraT) * bK1 * bK2;
    const bJreq = bIrated / (inp.baraB * inp.baraT * bN); // gereken ortalama yoğunluk

    const bThetaSC = ta + bTheta + (0.24 * bRho * bIscRms ** 2 * tSC) / (bC * bDens * (bN * bS) ** 2);

    const bE = bMat === "Cu" ? 1.3e6 : 0.67e6; // kg/cm²
    const bMass = bB * bT * bDens * 1e-3; // kg/cm (tek bara)
    const bL = inp.baraL / 10; // cm
    const bI = (bB * bT ** 3) / 12; // cm4 (tek bara, dikdörtgen kesit)
    const bFn = 112 * Math.sqrt((bE * bI) / (bMass * bL ** 4));

    const bD = inp.baraD / 10; // cm
    const bF = 2 * (bL / bD) * bIscPk ** 2 * 1e-8; // kg
    const bFs = (bF * bL * bT) / (24 * bI); // kg/cm²

    r.bara = {
      winding: bIsHV ? "YG" : "AG", mat: bMat, n: bN,
      Irated: bIrated, Iperm: bIperm, permOK: bIperm >= bIrated, J: bJlim, Jreq: bJreq,
      IscRms: bIscRms, IscPeak: bIscPk,
      thetaSC: bThetaSC, scLim: bScLim, scOK: bThetaSC <= bScLim,
      fn: bFn, freqOK: Math.abs(bFn - f) > 0.15 * f && Math.abs(bFn - 2 * f) > 0.15 * (2 * f),
      F: bF, fs: bFs, stressLim: bStressLim, stressOK: bFs <= bStressLim,
    };
  }

  /* ---- SES GÜCÜ (standart ses gücü bağıntıları) ----
   * eq 30.28'de sargı ses gücüne yük akımına bağlı bir düzeltme terimi var:
   * LWAwinding = P1 + P2·log10(kVA) + 40·log10(I/Ir). Anma yükte (I=Ir) bu terim
   * sıfırlanır, o yüzden r.LwWind/r.LwA (anma değerleri) önceki sürümle birebir
   * aynı kalıyor — ama artık kısmi/aşırı yükte ses seviyesi de hesaplanabiliyor
   * (r.noiseByLoad). eq 30.29 (fan sesi) de isteğe bağlı olarak eklendi: fanCount=0
   * ise (varsayılan) hiçbir etkisi yok, geriye dönük uyum korunuyor. */
  const LwCore = K1n * Math.log10(Math.max(r.Gfe, 1)) + K2n * r.B + K3n;
  const LwWind = P1n + P2n * Math.log10(S); // I=Ir (anma yük) → 40·log10(1)=0
  const fanCount = Math.max(0, Math.round(inp.fanCount || 0));
  const LWAFan = fanCount > 0 ? inp.fanLwa0 + 10 * Math.log10(fanCount) : null;
  const fanLin = LWAFan != null ? 10 ** (LWAFan / 10) : 0;
  r.LwA = 10 * Math.log10(10 ** (LwCore / 10) + 10 ** (LwWind / 10) + fanLin);
  r.LpA = r.LwA - dLwLp;
  r.LwCore = LwCore; r.LwWind = LwWind; r.LWAFan = LWAFan; r.fanCount = fanCount;
  r.noiseByLoad = [1.25, 1, 0.75, 0.5, 0.25].map((k) => {
    const lwW = P1n + P2n * Math.log10(S) + 40 * Math.log10(k);
    const lwA = 10 * Math.log10(10 ** (LwCore / 10) + 10 ** (lwW / 10) + fanLin);
    return { k, LwWind: lwW, LwA: lwA, LpA: lwA - dLwLp };
  });

  const sin = Math.sqrt(Math.max(1 - pf * pf, 0));
  r.reg = r.Rpct * pf + r.X * sin + (r.X * pf - r.Rpct * sin) ** 2 / 200;
  r.eff = [1.25, 1, 0.75, 0.5, 0.25].map((k) => {
    const out = S * 1000 * k * pf;
    return { k, eta: (100 * out) / (out + r.P0 + r.Pk * k * k) };
  });

  r.lvMat = lvMat; r.hvMat = hvMat;
  const scLimLV = lvMat === "Cu" ? 250 : 200;
  const scLimHV = hvMat === "Cu" ? 250 : 200;
  const hoopLimLV = lvMat === "Cu" ? sigmaMax : Math.min(sigmaMax, 550);
  const hoopLimHV = hvMat === "Cu" ? sigmaMax : Math.min(sigmaMax, 550);
  r.scLimLV = scLimLV; r.scLimHV = scLimHV; r.hoopLimLV = hoopLimLV; r.hoopLimHV = hoopLimHV;

  r.viol = [];
  if (inp.LLoverride > 0 && r.LL < r.LLmin - 0.01)
    r.viol.push(`Pencere boyu elle ${r.LL.toFixed(0)} mm < gereken ${r.LLmin.toFixed(0)} mm (inşa boyu + takoz/boyun)`);
  if (inp.winWoverride > 0 && r.AWF < cpp - 0.01)
    r.viol.push(`Pencere eni elle girildi: bobinler arası boşluk ${r.AWF.toFixed(1)} mm < faz–faz mesafesi ${cpp} mm`);
  if (r.P0 > P0g * (1 + (inp.P0Tol ?? 0.15)))
    r.viol.push(`P0 = ${r.P0.toFixed(0)} W > ${P0g} W +%${((inp.P0Tol ?? 0.15) * 100).toFixed(0)} tolerans`);
  if (r.Pk > Pkg * (1 + (inp.PkTol ?? 0.15)))
    r.viol.push(`Pk = ${r.Pk.toFixed(0)} W > ${Pkg} W +%${((inp.PkTol ?? 0.15) * 100).toFixed(0)} tolerans`);
  if (Math.abs(r.Z - Zg) > Ztol * Zg)
    r.viol.push(`Uk = ${r.Z.toFixed(2)}% tolerans dışı (${Zg}% ±${(Ztol * 100).toFixed(0)}%)`);
  if (r.B > Bmax)
    r.viol.push(`B = ${r.B.toFixed(3)} T > ${Bmax} T`);
  if (r.g1 > r.gLimit)
    r.viol.push(`YG gradyanı ${r.g1.toFixed(1)} K > izin ${r.gLimit.toFixed(1)} K`);
  if (r.g2 > r.gLimit)
    r.viol.push(`AG gradyanı ${r.g2.toFixed(1)} K > izin ${r.gLimit.toFixed(1)} K`);
  if (r.th2 > scLimLV)
    r.viol.push(`AG KD sıcaklığı ${r.th2.toFixed(0)}°C > ${scLimLV}°C (${lvMat})`);
  if (r.th1 > scLimHV)
    r.viol.push(`YG KD sıcaklığı ${r.th1.toFixed(0)}°C > ${scLimHV}°C (${hvMat})`);
  if (r.hoop2 > hoopLimLV)
    r.viol.push(`AG hoop gerilmesi ${r.hoop2.toFixed(0)} > ${hoopLimLV} kg/cm² (${lvMat})`);
  if (r.hoop1 > hoopLimHV)
    r.viol.push(`YG hoop gerilmesi ${r.hoop1.toFixed(0)} > ${hoopLimHV} kg/cm² (${hvMat})`);
  if (r.maxRatioErr > 0.5)
    r.viol.push(`Oran hatası ${r.maxRatioErr.toFixed(2)}% > 0.5%`);
  if (r.hHV > r.hIns1 - 2 * (inp.hvKenar || 0) + 1)
    r.viol.push("YG sargısı inşa boyuna sığmıyor");
  if (r.hLV > r.hIns2 - 2 * (inp.lvKenar || 0) + 1)
    r.viol.push("AG sargısı inşa boyuna sığmıyor");
  if (exp === "gaz" && r.dP > 0.5)
    r.viol.push(`Basınç artışı ${r.dP.toFixed(2)} > 0.5 kg/cm²`);
  if (cool === "fin" && !finAuto && r.finCap < Ptot)
    r.viol.push(`Dalga duvar yetersiz (${r.finCap.toFixed(0)} W < ${Ptot.toFixed(0)} W)`);
  if (cool === "fin" && finAuto && r.finCap < Ptot)
    r.viol.push("Dalga duvar 400 mm kanatla dahi yetersiz");
  if (r.bara && !r.bara.permOK)
    r.viol.push(`Bara (${r.bara.winding}) akım kapasitesi yetersiz: ${r.bara.Irated.toFixed(0)} A > ~${r.bara.Iperm.toFixed(0)} A (yaklaşık limit)`);
  if (r.bara && !r.bara.scOK)
    r.viol.push(`Bara KD sonrası sıcaklığı ${r.bara.thetaSC.toFixed(0)}°C > ${r.bara.scLim}°C (${r.bara.mat})`);
  if (r.bara && !r.bara.freqOK)
    r.viol.push(`Bara doğal frekansı ${r.bara.fn.toFixed(0)} Hz, ${f} veya ${2 * f} Hz'e (±%15) çok yakın`);
  if (r.bara && !r.bara.stressOK)
    r.viol.push(`Bara eğilme gerilmesi ${r.bara.fs.toFixed(0)} kg/cm² > ${r.bara.stressLim} kg/cm² (${r.bara.mat})`);

  r.feasible = r.viol.length === 0;
  r.LpaOK = LPAg > 0 ? r.LpA <= LPAg : null;
  return r;
}
const matPriceKey = (m) => (m === "Cu" ? "cu" : "al");
const materialCost = (r, p) => r.Gfe * p.fe + r.Gcu2 * p[matPriceKey(r.lvMat)] + r.Gcu1 * p[matPriceKey(r.hvMat)] + r.Goil * p.oil + r.Gtank * p.steel + r.Grad * p.rad;

/* ---------------- ÖN TASARIM ÖNERİSİ (İsterlerden başlangıç seti) ----------------
 * Tasarım akışının ilk adımlarını (nüve çapı varsayımı → kademe seçimi →
 * kesit → volt/turn (ilk) → AG sipir → gerçek B → YG sipir → akım yoğunluğu →
 * iletken kesiti) sadece İsterler sekmesinden başlayarak DETERMİNİSTİK olarak
 * (arama değil, doğrudan iteratif hesap) türetir.
 * Bseed/JsAl/JsCu SERT SINIR DEĞİL — kullanıcının netleştirdiği gibi sadece
 * başlangıç varsayımı/tercihidir; hesap sonunda gerçek B, Bmax gibi asıl
 * garanti/kısıtlarla computeDesign içindeki r.viol üzerinden ayrıca kontrol
 * edilir — burada hiçbir ihlal bayrağı üretilmez, sadece makul bir başlangıç
 * noktası önerilir.
 * NOT: Üreticiye özel standart kademe tablosu kullanılmadığı için, kademe sayısı sabit tutulup (inp.nSteps) çap
 * sürekli/iteratif aranıyor — tablo netleşince ayrık (discrete) arama eklenip
 * bu iteratif yaklaşık yöntemin yerini alabilir. Oval/bara-kademe-atma ilişkisi
 * de aynı sebeple burada otomatikleştirilmedi — d (dar çap) önerilir, ovallik
 * kararı kullanıcıya bırakılır. */
function suggestPreDesign(inp) {
  const { S, f, U1, U2, lvMat, hvMat, coreMat, nSteps, stepLapJoint, stepLapN, stepLapSheets, gesTip } = inp;
  const Bseed = inp.Bseed > 0 ? inp.Bseed : 1.6;
  const JsAl = inp.JsAl > 0 ? inp.JsAl : 2.3;
  const JsCu = inp.JsCu > 0 ? inp.JsCu : 4.3;
  const V2ph = U2 / Math.sqrt(3);
  const ksf = CORE_MATS[coreMat] ? (CORE_MATS[coreMat].t <= 0.23 ? 0.965 : 0.97) : (inp.ksf || 0.97);
  const stepLap = (stepLapJoint || "steplap") !== "normal";
  const csOpts = { stepLap, stepLapN: stepLapN || 5, stepLapSheets: stepLapSheets || 1 };

  // Çekirdek çapını, gerçek B ≈ Bseed olacak şekilde iteratif ara (yuvarlak/düz kesit
  // modeliyle — oval ise kullanıcı sonradan flatLen/ovalGenis ekler).
  let d = Math.max(80, inp.d || 250);
  let T2 = 1, Vt = 1, Bact = Bseed;
  for (let i = 0; i < 60; i++) {
    const cs = coreSection(d, nSteps || 11, ksf, 0, csOpts);
    const AnetM2 = cs.Anet / 1e6;
    if (!(AnetM2 > 0)) { d *= 1.1; continue; }
    const VtGuess = 4.44 * f * Bseed * AnetM2;
    T2 = Math.max(1, Math.round(V2ph / VtGuess));
    Vt = V2ph / T2;
    Bact = Vt / (4.44 * f * AnetM2);
    if (Math.abs(Bact - Bseed) < 0.002) break;
    d = Math.min(1200, Math.max(60, d * Math.sqrt(Bact / Bseed)));
  }
  d = mround(d, 5);

  // Akımlar (basit yaklaşık — vektör grubu ayrımı olmadan nominal faz akımı)
  const I2L = (S * 1000) / (Math.sqrt(3) * U2);
  const I1L = (S * 1000) / (Math.sqrt(3) * U1);
  const I2ph = I2L, I1ph = I1L / Math.sqrt(3);

  const J2 = lvMat === "Cu" ? JsCu : JsAl;
  const J1 = hvMat === "Cu" ? JsCu : JsAl;
  const A2 = I2ph / J2, A1 = I1ph / J1;

  // Basit bir en/boy oranıyla (yassı iletken varsayımı, w:t≈3.2:1 — kesin bir
  // kural değil, sadece makul bir başlangıç şekli) iletken boyutu öner.
  const suggestRect = (A) => {
    const t = Math.max(1.5, Math.round((Math.sqrt(A / 3.2)) * 10) / 10);
    const w = Math.max(t, Math.round((A / t) * 10) / 10);
    return { w, t };
  };
  const suggestRound = (A) => ({ dia: Math.max(1, Math.round(Math.sqrt((4 * A) / Math.PI) * 100) / 100) });

  const out = { d, T2 };
  if (inp.lvType === "rect") {
    const { w, t } = suggestRect(A2 / Math.max(1, inp.lvPar || 1));
    out.lvW = w; out.lvT = t; out.lvWi = Math.round((w + 0.5) * 10) / 10; out.lvTi = Math.round((t + 0.5) * 10) / 10;
  } else if (inp.lvType === "round") {
    const { dia } = suggestRound(A2 / Math.max(1, inp.lvPar || 1));
    out.lvDia = dia; out.lvDiaIns = Math.round((dia + 0.2) * 100) / 100;
  } // folyo: genişlik serbest bir tasarım değişkeni değil (sarım yüksekliğine bağlı), otomatik önerilmiyor

  if (inp.hvType === "rect") {
    const { w, t } = suggestRect(A1 / Math.max(1, inp.hvPar || 1));
    out.hvW = w; out.hvT = t; out.hvWi = Math.round((w + 0.5) * 10) / 10; out.hvTi = Math.round((t + 0.5) * 10) / 10;
  } else if (inp.hvType === "round") {
    const { dia } = suggestRound(A1 / Math.max(1, inp.hvPar || 1));
    out.hvDia = dia; out.hvDiaIns = Math.round((dia + 0.2) * 100) / 100;
  }

  // Kenar bandı — gerilime kaba orantılı bir başlangıç önerisi. Sabit bir üs (ör. karekök)
  // yerine, kullanıcının verdiği İKİ referans noktasından (AG 400V→10mm, YG 33000V→35mm)
  // türetilen bir kuvvet-yasası üssü kullanılıyor: kenar = ref * (U/Uref)^p, p = ln(3.5)/ln(82.5) ≈ 0.284.
  // Bu, iki uç noktayı tam tutturuyor ve aradaki gerilimlerde (ör. 15.8kV) karekökten çok
  // daha ölçülü bir değer veriyor (önceki karekök formülü 15.8kV'ta ~63mm gibi gerçekçi olmayan
  // bir sonuç üretiyordu). Yine de kesin bir formül değil — sadece başlangıç, kullanıcı serbestçe düzeltir.
  const kenarP = Math.log(3.5) / Math.log(82.5); // ≈ 0.284
  const lvKenarRef = gesTip ? 15 : 10;
  out.lvKenar = Math.round(Math.max(8, lvKenarRef * Math.pow(U2 / 400, kenarP)) * 2) / 2;
  out.hvKenar = Math.round(Math.max(10, 35 * Math.pow(U1 / 33000, kenarP)) * 2) / 2;

  // YG katman arası yalıtım — boşsa yaygın bir başlangıç değeri; gerçek değer
  // Sargılar sekmesindeki canlı öneriden (r.i1layRec) okunarak düzeltilebilir.
  if (!(inp.i1lay > 0)) out.i1lay = 0.3;

  // İnşa boyu — pencere yüksekliği / çekirdek çapı için tipik oran; sadece
  // alan boşsa önerilir, girilmiş bir değer korunur.
  if (!(inp.lvHw > 0)) { const hw = Math.round((2.65 * d) / 5) * 5; out.lvHw = hw; out.Hw = hw; }

  // AG kat arası yalıtım tercihi — GES ise kalın (0.26mm), değilse orta (0.18mm).
  // YG için canlı öneri zaten computeDesign içinde (r.i1layRec) gerçek kattaki
  // sipir sayısından hesaplanıyor — bu ön tasarım adımında i1lay'a dokunulmuyor.
  out.i2 = gesTip ? 0.26 : 0.18;

  return out;
}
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
  i1lay: 0.35, nd1: 3, wd1: 5, aCoreLV: 15, gHVLV: 11, cpp: 14, cts: 40, ctl: 45, cy: 70, hgas: 250, hE: 170,
  hG: 60, Ptank: 1100, Pbush: 100, Plead: 800, radW: 358, KV: 0.85, vRadPanel: 3.12, radKgPanel: 9.55,
  finAuto: true, finD: 240, finPitch: 45, finT: 1.5, finCover: 0.95, coverHV: 0.685, coverLV: 0.75, tSC: 2,
  sigmaMax: 800, Bmax: 1.75, tFill: 30, K1n: 18, K2n: 22, K3n: -31, P1n: 25, P2n: 10, dLwLp: 16,
  pf: 1.0, eddyModel: "ortalama",
};
const PRICE_DEFAULTS = { fe: 2.5, al: 6.25, cu: 17.5, oil: 4, steel: 5, rad: 5 };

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

/* ---------------- UI PARÇALARI ---------------- */
const fmt = (v, n = 1) => (v == null || isNaN(v) ? "–" : Number(v).toFixed(n));
function Num({ label, unit, value, onChange, step = 1, note, w = "6.5rem" }) {
  return (
    <label className="flex items-center justify-between gap-2 py-1" title={note || ""}>
      <span className="text-xs" style={{ color: STEEL }}>{label}</span>
      <div>
        <input type="number" step={step} value={value} onChange={(e) => onChange(e.target.value === "" ? "" : +e.target.value)}
               className="rounded border px-2 py-1 text-right text-xs outline-none"
               style={{ width: w, borderColor: LINE, fontFamily: MONO, color: INK, background: "#FBFCFD" }} />
        <span className="text-xs w-10 inline-block pl-2" style={{ color: STEEL }}>{unit}</span>
      </div>
    </label>
  );
}
function Txt({ label, value, onChange, note, w = "13rem" }) {
  return (
    <label className="flex items-center justify-between gap-2 py-1" title={note || ""}>
      <span className="text-xs" style={{ color: STEEL }}>{label}</span>
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)}
             className="rounded border px-2 py-1 text-right text-xs outline-none"
             style={{ width: w, borderColor: LINE, fontFamily: MONO, color: INK, background: "#FBFCFD" }} />
    </label>
  );
}
function Sel({ label, value, onChange, options }) {
  return (
    <label className="flex items-center justify-between gap-2 py-1">
      <span className="text-xs" style={{ color: STEEL }}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}
              className="rounded border px-2 py-1 text-xs max-w-[11rem]"
              style={{ borderColor: LINE, color: INK, background: "#FBFCFD" }}>
        {options.map((o, idx) => <option key={idx} value={o.v}>{o.t}</option>)}
      </select>
    </label>
  );
}
function Chk({ label, value, onChange, note }) {
  return (
    <label className="flex items-center justify-between gap-2 py-1" title={note || ""}>
      <span className="text-xs" style={{ color: STEEL }}>{label}</span>
      <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
function TR({ a, b, c, tone }) {
  return (
    <tr className="border-t" style={{ borderColor: "#E7ECF0" }}>
      <td className="py-0.5 pr-2" style={{ color: STEEL }}>{a}</td>
      <td className="py-0.5 text-right" style={{ fontFamily: MONO, color: tone || INK }}>{b}</td>
      {c !== undefined && <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: tone || INK }}>{c}</td>}
    </tr>
  );
}
function SubHeader({ children }) {
  return <p className="text-[11px] font-bold uppercase tracking-wider mt-3 mb-1 first:mt-0" style={{ color: COPPER }}>{children}</p>;
}
function SectionCard({ title, children }) {
  return (
    <div className="p-3 border rounded" style={{ borderColor: LINE, background: CARD }}>
      <p className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: STEEL }}>{title}</p>
      <table className="w-full text-xs">
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
/* ---- RADYAL YAPI TABLOSU (içten dışa) ----
 * Satırlar motorda (computeDesign → r.radialRows) belge konvansiyonuyla üretilir:
 * "Ekleme" sütunu o yöndeki TOPLAM büyümedir (geniş/dar farklıysa "G/D" olarak
 * gösterilir, örn. 12/6); "Dar" ve "Geniş" o satır işlendikten sonraki dış
 * ölçülerdir. Sonda AWF (bobinler arası boşluk = faz–faz) ve A(ES) (iki bobin
 * merkezinin uzaklığı = yarıçap + AWF + yarıçap) hesaplanmış olarak gösterilir.
 */
function RadialTable({ manual }) {
  if (!manual || !manual.radialRows) return null;
  const oval = manual.coreShape === "oval";
  const addCell = (row) => {
    if (row.addG == null && row.addD == null) return "–";
    if (row.addG === row.addD) return fmt(row.addG, 1);
    return `${fmt(row.addG, 1)} / ${fmt(row.addD, 1)}`;
  };
  return (
    <div className="p-3 border rounded" style={{ borderColor: LINE, background: CARD }}>
      <p className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: STEEL }}>Radyal Yapı (İçten Dışa)</p>
      <table className="w-full text-xs">
        <thead>
          <tr>
            <td className="pb-1 text-[10px]" style={{ color: STEEL }}>Öğe</td>
            <td className="pb-1 text-right text-[10px] pl-3" style={{ color: STEEL }}>{oval ? "Ekleme G/D (mm)" : "Ekleme (mm)"}</td>
            <td className="pb-1 text-right text-[10px] pl-3" style={{ color: STEEL }}>{oval ? "Dar taraf (mm)" : "Çap (mm)"}</td>
            {oval && <td className="pb-1 text-right text-[10px] pl-3" style={{ color: STEEL }}>Geniş taraf (mm)</td>}
          </tr>
        </thead>
        <tbody>
          {manual.radialRows.map((row, i) => (
            <tr key={i} className="border-t align-top" style={{ borderColor: "#E7ECF0" }}>
              <td className="py-0.5 pr-2" style={{ color: STEEL }}>
                {row.label}
                {row.note && <div className="text-[9px] opacity-70">{row.note}</div>}
              </td>
              <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{addCell(row)}</td>
              <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{row.dar != null ? fmt(row.dar, 0) : "–"}</td>
              {oval && <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{row.gen != null ? fmt(row.gen, 0) : "–"}</td>}
            </tr>
          ))}
          <tr className="border-t align-top" style={{ borderColor: "#E7ECF0" }}>
            <td className="py-0.5 pr-2" style={{ color: STEEL }}>
              AWF
              <div className="text-[9px] opacity-70">bobinler arası boşluk (= faz–faz mesafesi)</div>
            </td>
            <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{fmt(manual.AWF, 1)}</td>
            <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>–</td>
            {oval && <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>–</td>}
          </tr>
          <tr className="border-t align-top" style={{ borderColor: "#E7ECF0" }}>
            <td className="py-0.5 pr-2" style={{ color: STEEL }}>
              A(ES)
              <div className="text-[9px] opacity-70">bobin merkezleri arası = yarıçap + AWF + yarıçap{oval ? ` (${manual.ovalYerlesim === "dar" ? "dar" : "geniş"} taraf dizilim yönünde)` : ""}</div>
            </td>
            <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>–</td>
            <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{fmt(manual.AES, 0)}</td>
            {oval && <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{fmt(manual.AES, 0)}</td>}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
/* ---- DİNAMİK KESİT (SVG) BİLEŞENİ ----
 * flatLen=0 olduğunda "hap/stadyum" (pill/obround) şekiller matematiksel
 * olarak tam bir daireye eşdeğerdir — bu yüzden yuvarlak ve oval için ayrı
 * bir çizim dalı yok, tek bir genel çizim flatLen ile parametrize edilmiş.
 * Yağ kanalları: her sargının radyal kalınlığı, kanal sayısı/genişliğine göre
 * ardışık "paket / kanal / paket / ..." segmentlerine bölünüp ayrı renkte çizilir.
 */
function ductSegments(Dinner, totalRadial, nDuct, wDuct) {
  const n = Math.max(0, Math.round(nDuct || 0));
  const w = Math.max(0, wDuct || 0);
  const ductTotal = Math.min(n * w, totalRadial * 0.9);
  const packTotal = totalRadial - ductTotal;
  const nPacks = n + 1;
  const packEach = packTotal / nPacks;
  const segs = [];
  let rInner = Dinner / 2;
  for (let i = 0; i < nPacks; i++) {
    segs.push({ rMean: rInner + packEach / 2, thick: Math.max(packEach, 0.6), isDuct: false });
    rInner += packEach;
    if (i < n) {
      segs.push({ rMean: rInner + w / 2, thick: Math.max(w, 0.6), isDuct: true });
      rInner += w;
    }
  }
  return segs;
}
const DUCT_COLOR = "#38BDF8";
function CrossSectionDraw({ manual }) {
  if (!manual) return null;
  const fl = manual.flatLen || 0;
  const svgMax = (manual.DhvO + (manual.flatHvO ?? fl)) / 2 + 40;
  // Her katmanın kendi yerel düz kenarı (tek taraflı bara ve yön başına farklı
  // boşluklar dıştaki katmanların düz kenarını büyütür). Çizim simetriktir —
  // baranın tek tarafa oturması şematik olarak gösterilmez.
  const pill = (Dmean, thick, color, opacity, flat = fl) => (
    <rect
      x={-(Dmean / 2 + flat / 2)} y={-Dmean / 2}
      width={Dmean + flat} height={Dmean}
      rx={Dmean / 2} ry={Dmean / 2}
      fill="none" stroke={color} strokeWidth={thick} opacity={opacity}
    />
  );
  const lerpFlat = (rMean, r0, r1, f0, f1) =>
    r1 > r0 ? f0 + (f1 - f0) * Math.min(1, Math.max(0, (rMean - r0) / (r1 - r0))) : f0;
  const lvSegs = ductSegments(manual.DlvI, manual.W2r, manual.nd2, manual.wd2);
  const hvSegs = ductSegments(manual.DhvI, manual.W1r, manual.nd1, manual.wd1);
  const lvFlat = (s) => lerpFlat(s.rMean, manual.DlvI / 2, manual.DlvO / 2, manual.flatLvI ?? fl, manual.flatLvO ?? fl);
  const hvFlat = (s) => lerpFlat(s.rMean, manual.DhvI / 2, manual.DhvO / 2, manual.flatHvI ?? fl, manual.flatHvO ?? fl);

  return (
    <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
      <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>AKTİF KESİT (ÜSTTEN GÖRÜNÜM)</p>
      <svg viewBox={`-${svgMax} -${svgMax} ${svgMax * 2} ${svgMax * 2}`} className="w-full max-w-xs" style={{ maxHeight: "260px" }}>
        <line x1={-svgMax} y1="0" x2={svgMax} y2="0" stroke="#E2E8F0" strokeWidth="2" />
        <line x1="0" y1={-svgMax} x2="0" y2={svgMax} stroke="#E2E8F0" strokeWidth="2" />
        {manual.stepWidths && manual.stepWidths.map((w, idx) => {
          const h = Math.sqrt(Math.max(manual.dCore ** 2 - w ** 2, 0));
          return <rect key={`step-${idx}`} x={-(w / 2 + fl / 2)} y={-h / 2} width={w + fl} height={h} fill="#94A3B8" opacity={0.8} />;
        })}
        <rect x={-(manual.dCore / 2 + fl / 2)} y={-manual.dCore / 2} width={manual.dCore + fl} height={manual.dCore}
              rx={manual.dCore / 2} ry={manual.dCore / 2} fill="none" stroke="#64748B" strokeDasharray="5 5" strokeWidth="2" />
        {lvSegs.map((s, i) => (
          <React.Fragment key={`lv-${i}`}>{pill(2 * s.rMean, s.thick, s.isDuct ? DUCT_COLOR : "#F59E0B", s.isDuct ? 0.9 : 0.85, lvFlat(s))}</React.Fragment>
        ))}
        {hvSegs.map((s, i) => (
          <React.Fragment key={`hv-${i}`}>{pill(2 * s.rMean, s.thick, s.isDuct ? DUCT_COLOR : "#DC2626", s.isDuct ? 0.9 : 0.75, hvFlat(s))}</React.Fragment>
        ))}
      </svg>
      <div className="flex flex-wrap justify-center gap-3 mt-3 text-[10px] font-mono">
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-[#94A3B8] inline-block"></span> Nüve (d={manual.dCore}mm{fl > 0 ? `, düz=${fl.toFixed(0)}mm` : ""})</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-[#F59E0B] inline-block"></span> AG ({matLabel(manual.lvMat)}, kalınlık={manual.W2r.toFixed(1)}mm{manual.nd2 > 0 ? `, ${manual.nd2}×${manual.wd2}mm kanal` : ""})</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-[#DC2626] inline-block"></span> YG ({matLabel(manual.hvMat)}, kalınlık={manual.W1r.toFixed(1)}mm{manual.nd1 > 0 ? `, ${manual.nd1}×${manual.wd1}mm kanal` : ""})</span>
        {(manual.nd1 > 0 || manual.nd2 > 0) && <span className="flex items-center gap-1"><span className="w-3 h-3 inline-block" style={{ background: DUCT_COLOR }}></span> Yağ kanalı</span>}
      </div>
    </div>
  );
}
/* ---- NÜVE KARŞIDAN GÖRÜNÜM (SVG) ----
 * Üretim çizimindeki 3-bacaklı çerçeve: 45° eğik (mitred) köşe birleşimleri,
 * orta bacakta V-uçlar, kılavuz eksen çizgileri ve delikler. Tüm ölçüler canlı:
 * İç/Ort/Dış Pencere Eni-Boyu, motorun LL / CL / Wmax / limbFront değerlerinden.
 * Bobin alt/üst takozları girilmişse pencere içinde gösterilir.
 */
function GettingStarted({ onLoadExample }) {
  return (
    <div className="p-6 border rounded" style={{ borderColor: LINE, background: CARD }}>
      <p className="text-sm font-bold uppercase tracking-wider mb-3" style={{ color: COPPER }}>
        Başlamak için
      </p>
      <p className="text-xs leading-relaxed mb-3" style={{ color: INK }}>
        Uygulama boş bir formla açılır. Hesabın çalışması için önce bir tasarımı tanımlayan
        asgari alanlar gereklidir: <b>güç, frekans, YG ve AG anma gerilimi</b> (İsterler sekmesi)
        ile <b>çekirdek çapı, AG sarım sayısı ve inşa boyu</b> (Sargılar sekmesi).
      </p>
      <ol className="text-xs leading-relaxed mb-4 pl-4 list-decimal" style={{ color: STEEL }}>
        <li><b>İsterler</b> sekmesini doldurun (güç, gerilimler, bağlantı grubu, garanti değerleri).</li>
        <li>Aynı sekmedeki <b>“Ön Tasarım Öner”</b> butonuna basın — çekirdek çapı, sarım sayısı,
            iletken ölçüleri ve yalıtım kalınlıkları isterlerden türetilir.</li>
        <li>Sonuçlar sağda anında görünür; <b>Sargılar</b>, <b>Nüve</b> ve <b>Soğutma &amp; Tank</b>{" "}
            sekmelerinden ince ayar yapın.</li>
      </ol>
      <button onClick={onLoadExample} className="w-full py-2 rounded text-xs font-bold"
              style={{ background: COPPER, color: "#fff" }}>
        Örnek tasarımı yükle
      </button>
      <p className="text-[10px] mt-2" style={{ color: STEEL }}>
        Örnek, yuvarlak anma değerlerinden (5000 kVA, 30000/15000 V, Dyn11) türetilmiş jenerik bir
        başlangıçtır; gerçek bir projeye ait değildir.
      </p>
    </div>
  );
}

/* ---- TASARIM KİMLİK KARTI (yazdırılabilir özet) ----
 * Üretim föylerindeki "tasarım belgesi" başlık tablosuna benzer özet kart
 * formatına benzer, tek bakışta garanti/hesap/tolerans/sapma özeti. "Yazdır"
 * butonu yalnızca bu kartı yazdırır (id="print-card" + @media print kuralı). */
function DesignIdCard({ manual, inp }) {
  if (!manual) return null;
  const sapma = (hesap, garanti) => (garanti > 0 ? ((hesap - garanti) / garanti) * 100 : null);
  const rows = [
    ["P0 (W)", inp.P0g, manual.P0, `%${((inp.P0Tol ?? 0.15) * 100).toFixed(0)}`, sapma(manual.P0, inp.P0g)],
    ["Pk (W)", inp.Pkg, manual.Pk, `%${((inp.PkTol ?? 0.15) * 100).toFixed(0)}`, sapma(manual.Pk, inp.Pkg)],
    ["Uk (%)", inp.Zg, manual.Z, `%${(inp.Ztol * 100).toFixed(0)}`, sapma(manual.Z, inp.Zg)],
    ["LpA (dB)", inp.LPAg > 0 ? inp.LPAg : null, manual.LpA, "–", inp.LPAg > 0 ? sapma(manual.LpA, inp.LPAg) : null],
  ];
  return (
    <div id="print-card" className="p-4 border rounded" style={{ borderColor: LINE, background: CARD }}>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-bold uppercase tracking-wider" style={{ color: COPPER }}>Tasarım Kimlik Kartı</p>
        <button onClick={() => window.print()} className="text-[10px] px-2 py-1 rounded border no-print" style={{ borderColor: LINE, color: STEEL }}>Yazdır</button>
      </div>
      <table className="w-full text-[11px] mb-2">
        <tbody>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>Güç / Gerilim</td><td className="py-0.5 font-mono">{inp.S} kVA — {inp.U1}/{inp.U2} V, {inp.group}</td></tr>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>Sargı</td><td className="py-0.5 font-mono">AG {matLabel(manual.lvMat)} T={inp.T2} / YG {matLabel(manual.hvMat)} T={manual.T1r}</td></tr>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>Çekirdek</td><td className="py-0.5 font-mono">{inp.coreMat}, d={inp.d}mm, Anet={fmt(manual.Anet / 100, 1)}cm², B={fmt(manual.B, 3)}T</td></tr>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>Kazan</td><td className="py-0.5 font-mono">{fmt(manual.TL, 0)}×{fmt(manual.TW, 0)}×{fmt(manual.TH, 0)} mm, {inp.cool === "fin" ? "dalga duvarlı" : "radyatörlü"}</td></tr>
        </tbody>
      </table>
      <table className="w-full text-[10px]">
        <thead>
          <tr style={{ color: STEEL }}>
            <td className="pb-1">Değer</td><td className="pb-1 text-right">Garanti</td><td className="pb-1 text-right">Hesap</td><td className="pb-1 text-right">Tolerans</td><td className="pb-1 text-right">Sapma</td>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, g, h, tol, s], i) => (
            <tr key={i}>
              <td className="py-0.5" style={{ color: STEEL }}>{label}</td>
              <td className="py-0.5 text-right font-mono">{g != null ? fmt(g, 2) : "–"}</td>
              <td className="py-0.5 text-right font-mono">{fmt(h, 2)}</td>
              <td className="py-0.5 text-right font-mono">{tol}</td>
              <td className="py-0.5 text-right font-mono" style={{ color: s != null && Math.abs(s) > 15 ? BAD : OK }}>{s != null ? `%${s.toFixed(1)}` : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <style>{`@media print {
        body * { visibility: hidden; }
        #print-card, #print-card * { visibility: visible; }
        #print-card { position: absolute; top: 0; left: 0; width: 100%; }
        .no-print { display: none; }
      }`}</style>
    </div>
  );
}
/* ---- AKTİF ELLE DEĞERLER (geçersiz kılınan otomatik hesaplar) ----
 * Girdilerin çoğu "0 = otomatik" kuralıyla çalışıyor; bu panel şu an hangi
 * elle değerin devrede olduğunu, onun yerine geçtiği otomatik değeri ve
 * hangi çıktıları etkilediğini tek bakışta gösterir.
 */
function ActiveOverrides({ manual, inp }) {
  if (!manual) return null;
  const rows = [
    { on: inp.AnetOverride > 0, label: "Net kesit (Anet)", used: `${fmt(manual.Anet, 0)} mm²`, auto: `${fmt(manual.AnetAuto, 0)} mm²`, affects: "B, Gfe, P0, I0 — geometriyi (Wmax, pencere) ETKİLEMEZ" },
    { on: !inp.AnetOverride && manual.stepWidthsManualOn, label: "Kademe genişlikleri", used: "elle liste + sac yuvarlaması", auto: "formülden (10mm yuvarlama)", affects: "Anet, Wmax → Gfe, P0, pencere/nüve boyutları" },
    { on: inp.LLoverride > 0, label: "İç pencere boyu (LL)", used: `${fmt(manual.LL, 0)} mm`, auto: `${fmt(manual.LLmin, 0)} mm`, affects: "Gfe, Hoil, TH, nüve yüksekliği" },
    { on: inp.winWoverride > 0, label: "İç pencere eni / CL", used: `${fmt(manual.CL, 0)} mm`, auto: `${fmt(manual.AES, 0)} mm`, affects: "AWF, Gfe, TL, nüve genişliği — sargı çaplarını ETKİLEMEZ" },
    { on: inp.lvRadyal > 0, label: "AG radyal (W2r)", used: `${fmt(manual.W2r, 1)} mm`, auto: `${fmt(manual.W2rAuto, 1)} mm`, affects: "DlvO, DhvI/DhvO, reaktans, hoop — iletken kesiti/direnci ETKİLEMEZ" },
    { on: inp.hvRadyal > 0, label: "YG radyal (W1r)", used: `${fmt(manual.W1r, 1)} mm`, auto: `${fmt(manual.W1rAuto, 1)} mm`, affects: "DhvO, reaktans, hoop — iletken kesiti/direnci ETKİLEMEZ" },
    { on: manual.coreShape !== "oval" && (inp.kalipEkstraRound || 0) > 0, label: "Ek kalıp silindiri (yuvarlak)", used: `${fmt(inp.kalipEkstraRound, 1)} mm ilave`, auto: "0 mm (yok)", affects: "DlvI/DlvO/DhvI/DhvO, reaktans, Gcu, hoop" },
    { on: inp.lvHw > 0 && inp.lvHw !== inp.Hw, label: "İnşa boyu (AG'den, lvHw)", used: `${fmt(inp.lvHw, 0)} mm`, auto: `${fmt(inp.Hw, 0)} mm (eski Hw alanı)`, affects: "Ortak inşa boyu, YG'ye kalan boy, LL" },
    { on: inp.gOverride > 0, label: "Gradyan limiti", used: `${fmt(manual.gLimit, 1)} K`, auto: `${fmt(inp.dtw - 0.8 * inp.dto, 1)} K (dtw−0.8·dto)`, affects: "Sadece kısıt kontrolü (soğutma boyutlamasını değiştirmez)" },
    { on: inp.tankPlateT > 0 && inp.tankPlateT !== 5, label: "Tank sac kalınlığı", used: `${fmt(manual.tankPlateT, 1)} mm`, auto: "5 mm", affects: "Gtank, dolaylı olarak Goil (yer değişimi)" },
    { on: !inp.autoGeom, label: "Elektriksel boşluklar", used: "elle (panel)", auto: "IEC/Um tablosundan", affects: "aCoreLV/gHVLV (yuvarlak), cpp, cy, edge, cts, ctl, hE, hG, hgas" },
    { on: !inp.autoEmp, label: "Kaçak kayıplar", used: "elle (panel)", auto: "S bazlı ampirik formül", affects: "Ptank, Pbush, Plead → Pstray, Pk" },
  ].filter((row) => row.on);
  if (rows.length === 0) return null;
  return (
    <div className="p-3 border rounded" style={{ borderColor: "#D4A017", background: "#FFFBEB" }}>
      <p className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: "#92700C" }}>Aktif Elle Değerler ({rows.length})</p>
      <table className="w-full text-[11px]">
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="align-top" style={{ borderTop: i > 0 ? "1px solid #F1E2B0" : "none" }}>
              <td className="py-1 pr-2 font-bold" style={{ color: "#7A5C0A", whiteSpace: "nowrap" }}>{row.label}</td>
              <td className="py-1 pr-2" style={{ fontFamily: MONO, color: INK }}>{row.used}<div className="text-[9px] opacity-60" style={{ fontFamily: "inherit" }}>otomatik olsaydı: {row.auto}</div></td>
              <td className="py-1" style={{ color: STEEL }}>{row.affects}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function CoreFrontView({ manual, inp }) {
  if (!manual || !(manual.coreW > 0) || !(manual.coreH > 0)) return null;
  const W = manual.coreW, H = manual.coreH;
  const yw = manual.Wmax, lw = manual.limbFront, LL = manual.LL, winW = manual.winW;
  const xc = W / 2;
  const pad = Math.max(W, H) * 0.16;
  const fs = Math.max(W, H) * 0.026;           // yazı boyu
  const holeR = Math.min(yw, lw) * 0.09;
  const YOKE = "#5B6B7B", LIMB = "#96A6B4", JOINT = "#3B4A58";
  const dim = (x1, y1, x2, y2, label, opts = {}) => {
    const vert = Math.abs(x2 - x1) < 1e-6;
    const tx = (x1 + x2) / 2, ty = (y1 + y2) / 2;
    return (
      <g stroke={INK} strokeWidth={fs * 0.06} fill={INK}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        {vert ? (<>
          <line x1={x1 - fs * 0.4} y1={y1} x2={x1 + fs * 0.4} y2={y1} />
          <line x1={x2 - fs * 0.4} y1={y2} x2={x2 + fs * 0.4} y2={y2} />
          <text x={tx - fs * 0.35} y={ty} fontSize={fs} textAnchor="middle" stroke="none"
                transform={`rotate(-90 ${tx - fs * 0.35} ${ty})`}>{label}</text>
        </>) : (<>
          <line x1={x1} y1={y1 - fs * 0.4} x2={x1} y2={y1 + fs * 0.4} />
          <line x1={x2} y1={y2 - fs * 0.4} x2={x2} y2={y2 + fs * 0.4} />
          <text x={tx} y={ty - fs * 0.35} fontSize={fs} textAnchor="middle" stroke="none">{label}</text>
        </>)}
      </g>
    );
  };
  const winRects = [[lw, yw], [lw + winW + lw, yw]]; // iki pencerenin sol-üst köşeleri
  const takA = manual.takozAlt || 0, takU = manual.takozUst || 0;
  const presT = manual.presBarT || 0; // sıkıştırma demiri (görsel amaçlı, ağırlığa dahil değil)
  const tieN = manual.tieRodN || 0, tieD = manual.tieRodD || 0; // dikey tij (görsel amaçlı)
  const rodR = Math.max(fs * 0.35, tieD * 0.06);
  // Tijler pencerelerin dışında, boyunduruk/bacak genişliği içinde eşit aralıklı yerleştirilir
  const tieXs = tieN > 0 ? Array.from({ length: tieN }, (_, i) => {
    const slot = i % 4; // 0:sol dış,1:orta-sol,2:orta-sağ,3:sağ dış — 4'ten fazlaysa tekrar döner
    const base = [lw * 0.5, xc - lw * 0.25, xc + lw * 0.25, W - lw * 0.5][slot];
    return base;
  }) : [];
  return (
    <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
      <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>NÜVE (KARŞIDAN GÖRÜNÜM)</p>
      <svg viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}`} className="w-full max-w-md" style={{ maxHeight: "320px" }}>
        {/* boyunduruklar (üst-alt, orta bacak V'si etrafında iki parça) */}
        <polygon points={`0,0 ${xc},0 ${xc - lw / 2},${yw} ${lw},${yw}`} fill={YOKE} />
        <polygon points={`${xc},0 ${W},0 ${W - lw},${yw} ${xc + lw / 2},${yw}`} fill={YOKE} />
        <polygon points={`0,${H} ${xc},${H} ${xc - lw / 2},${H - yw} ${lw},${H - yw}`} fill={YOKE} />
        <polygon points={`${xc},${H} ${W},${H} ${W - lw},${H - yw} ${xc + lw / 2},${H - yw}`} fill={YOKE} />
        {/* bacaklar */}
        <polygon points={`0,0 ${lw},${yw} ${lw},${H - yw} 0,${H}`} fill={LIMB} />
        <polygon points={`${W},0 ${W - lw},${yw} ${W - lw},${H - yw} ${W},${H}`} fill={LIMB} />
        <polygon points={`${xc},0 ${xc + lw / 2},${yw} ${xc + lw / 2},${H - yw} ${xc},${H} ${xc - lw / 2},${H - yw} ${xc - lw / 2},${yw}`} fill={LIMB} />
        {/* birleşim çizgileri */}
        <g stroke={JOINT} strokeWidth={fs * 0.08} fill="none">
          <line x1="0" y1="0" x2={lw} y2={yw} /><line x1={W} y1="0" x2={W - lw} y2={yw} />
          <line x1="0" y1={H} x2={lw} y2={H - yw} /><line x1={W} y1={H} x2={W - lw} y2={H - yw} />
          <line x1={xc - lw / 2} y1={yw} x2={xc} y2="0" /><line x1={xc} y1="0" x2={xc + lw / 2} y2={yw} />
          <line x1={xc - lw / 2} y1={H - yw} x2={xc} y2={H} /><line x1={xc} y1={H} x2={xc + lw / 2} y2={H - yw} />
        </g>
        {/* takozlar */}
        {takU > 0 && winRects.map(([wx], i) => (
          <rect key={`tu-${i}`} x={wx + winW * 0.15} y={yw} width={winW * 0.7} height={takU} fill="#A16207" opacity="0.55" />
        ))}
        {takA > 0 && winRects.map(([wx], i) => (
          <rect key={`ta-${i}`} x={wx + winW * 0.15} y={yw + LL - takA} width={winW * 0.7} height={takA} fill="#A16207" opacity="0.55" />
        ))}
        {/* sıkıştırma demiri (presbant) — takozun hemen dışında, tüm genişlik boyunca */}
        {presT > 0 && (<>
          <rect x={lw * 0.4} y={yw - presT} width={W - lw * 0.8} height={presT} fill="#2B3644" opacity="0.85" />
          <rect x={lw * 0.4} y={yw + LL} width={W - lw * 0.8} height={presT} fill="#2B3644" opacity="0.85" />
        </>)}
        {/* dikey tij — alt ve üst sıkıştırma demirini birbirine bağlar, aktif kısmın
            rijitliğini sağlar; uçlarda cıvata/somun sembolü */}
        {presT > 0 && tieN > 0 && tieXs.map((x, i) => (
          <g key={`tie-${i}`}>
            <line x1={x} y1={yw} x2={x} y2={yw + LL} stroke="#8A94A0" strokeWidth={rodR * 1.6} opacity="0.85" />
            <rect x={x - rodR} y={yw - presT * 0.6} width={rodR * 2} height={presT * 0.5} fill="#3B4A58" />
            <rect x={x - rodR} y={yw + LL + presT * 0.1} width={rodR * 2} height={presT * 0.5} fill="#3B4A58" />
          </g>
        ))}
        {/* eksen çizgileri + delikler */}
        <g stroke={JOINT} strokeWidth={fs * 0.05} strokeDasharray={`${fs * 0.5} ${fs * 0.35}`}>
          {[lw / 2, xc, W - lw / 2].map((x, i) => <line key={`v${i}`} x1={x} y1="0" x2={x} y2={H} />)}
          {[yw / 2, H - yw / 2].map((y, i) => <line key={`h${i}`} x1="0" y1={y} x2={W} y2={y} />)}
        </g>
        <g fill={PAPER} stroke={JOINT} strokeWidth={fs * 0.05}>
          {[lw / 2, xc, W - lw / 2].flatMap((x) => [yw + LL * 0.28, yw + LL * 0.72].map((y, j) => <circle key={`hl-${x}-${j}`} cx={x} cy={y} r={holeR} />))}
          {[(lw / 2 + xc) / 2, (xc + W - lw / 2) / 2].flatMap((x) => [yw / 2, H - yw / 2].map((y, j) => <circle key={`hy-${x}-${j}`} cx={x} cy={y} r={holeR} />))}
        </g>
        {/* ölçüler */}
        {dim(-pad * 0.62, 0, -pad * 0.62, H, `Dış Pencere Boyu ${fmt(H, 0)}`)}
        {dim(-pad * 0.22, yw / 2, -pad * 0.22, H - yw / 2, `Ort. ${fmt(manual.ortBoyu, 0)}`)}
        {dim(lw + winW * 0.5, yw, lw + winW * 0.5, yw + LL, `İç Pencere Boyu ${fmt(LL, 0)}`)}
        {dim(xc, -pad * 0.5, W - lw / 2, -pad * 0.5, `Ort. Pencere Eni ${fmt(manual.ortEni, 0)}`)}
        {dim(lw + winW + lw, yw + LL * 0.55, lw + winW + lw + winW, yw + LL * 0.55, `İç ${fmt(winW, 0)}`)}
        {dim(0, H + pad * 0.5, W, H + pad * 0.5, `Dış Pencere Eni ${fmt(W, 0)}`)}
      </svg>
      <div className="flex flex-wrap justify-center gap-3 mt-2 text-[10px] font-mono" style={{ color: STEEL }}>
        <span>Bacak/boyunduruk = {fmt(lw, 0)}/{fmt(yw, 0)} mm</span>
        <span>{manual.stepLap ? `Step-lap ${inp.stepLapN}×${inp.stepLapSheets} · kaydırma ${inp.stepLapShift} mm` : "Normal bindirmeli birleşim"}</span>
        {manual.coreSym === "asim" && <span>Asimetrik kesit: AG {inp.nStepsAG} / YG {inp.nStepsYG} kademe</span>}
        {(takA > 0 || takU > 0) && <span>Takoz alt/üst = {fmt(takA, 0)}/{fmt(takU, 0)} mm</span>}
        {presT > 0 && <span style={{ color: "#2B3644" }}>Sıkıştırma demiri (presbant) = {fmt(presT, 0)} mm (görsel, ağırlığa dahil değil)</span>}
        {presT > 0 && tieN > 0 && <span style={{ color: "#3B4A58" }}>{tieN} adet Ø{fmt(tieD, 0)}mm dikey tij (alt-üst presbant bağlantısı, görsel)</span>}
      </div>
    </div>
  );
}
/* ---- KAZAN ÜSTTEN GÖRÜNÜM (SVG) ----
 * Üç bacak/bobin, tank içinde üstten bakış. Gösterir: AWF (bobinler arası
 * boşluk — komşu bobinlerin dış yüzeyleri arası, faz–faz mesafesi cpp),
 * A(ES)/CL (bacak ekseni aralığı), cts (tank–sargı, uzunluk yönünde uç
 * boşluğu) ve ctl (tank–bacak, genişlik/derinlik yönünde yan boşluk).
 * Oval bobinlerde düz kenar, dizilim yönüne (ovalYerlesim) göre otomatik
 * doğru eksende çizilir — flatLen=0 olduğunda tüm şekiller daireye iner.
 */
function TankTopView({ manual }) {
  if (!manual || !(manual.TL > 0) || !(manual.TW > 0)) return null;
  const { TL, TW, CL, AWF, cts, ctl, alongRow, acrossRow, ovalYerlesim } = manual;
  const dimsFor = (D, flat) => (ovalYerlesim === "dar" ? { wx: D, wy: D + flat } : { wx: D + flat, wy: D });
  const core = dimsFor(manual.dCore, manual.flatLen);
  const ag = dimsFor(manual.DlvO, manual.flatLvO);
  const yg = dimsFor(manual.DhvO, manual.flatHvO);
  const pad = Math.max(TL, TW) * 0.14;
  const fs = Math.max(TL, TW) * 0.024;
  const legX = [0, 1, 2].map((i) => cts + alongRow / 2 + i * CL);
  const cy = TW / 2;
  const ovalRect = (cxp, cyp, wx, wy, color, fill, opacity) => (
    <rect x={cxp - wx / 2} y={cyp - wy / 2} width={wx} height={wy}
          rx={Math.min(wx, wy) / 2} ry={Math.min(wx, wy) / 2}
          fill={fill} opacity={opacity} stroke={color} strokeWidth={fs * 0.1} />
  );
  const dim = (x1, y1, x2, y2, label, color = INK) => {
    const vert = Math.abs(x2 - x1) < 1e-6;
    const tx = (x1 + x2) / 2, ty = (y1 + y2) / 2;
    return (
      <g stroke={color} strokeWidth={fs * 0.07} fill={color}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        {vert ? (<>
          <line x1={x1 - fs * 0.4} y1={y1} x2={x1 + fs * 0.4} y2={y1} />
          <line x1={x2 - fs * 0.4} y1={y2} x2={x2 + fs * 0.4} y2={y2} />
          <text x={tx - fs * 0.35} y={ty} fontSize={fs} textAnchor="middle" stroke="none" transform={`rotate(-90 ${tx - fs * 0.35} ${ty})`}>{label}</text>
        </>) : (<>
          <line x1={x1} y1={y1 - fs * 0.4} x2={x1} y2={y1 + fs * 0.4} />
          <line x1={x2} y1={y2 - fs * 0.4} x2={x2} y2={y2 + fs * 0.4} />
          <text x={tx} y={ty - fs * 0.35} fontSize={fs} textAnchor="middle" stroke="none">{label}</text>
        </>)}
      </g>
    );
  };
  return (
    <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
      <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>KAZAN (ÜSTTEN GÖRÜNÜM)</p>
      <svg viewBox={`${-pad} ${-pad * 1.3} ${TL + 2 * pad} ${TW + 2.3 * pad}`} className="w-full max-w-lg" style={{ maxHeight: "300px" }}>
        <rect x="0" y="0" width={TL} height={TW} fill="none" stroke={INK} strokeWidth={fs * 0.12} />
        {legX.map((x, i) => (
          <React.Fragment key={i}>
            {ovalRect(x, cy, core.wx, core.wy, "#64748B", "#94A3B8", 0.55)}
            {ovalRect(x, cy, ag.wx, ag.wy, "#B45309", "none", 0.9)}
            {ovalRect(x, cy, yg.wx, yg.wy, "#B91C1C", "none", 0.85)}
            {i < 2 && dim(x + yg.wx / 2, cy, legX[i + 1] - yg.wx / 2, cy, `AWF ${fmt(AWF, 0)}`, "#B91C1C")}
            {i < 2 && dim(x, cy + yg.wy / 2 + fs * 1.6, legX[i + 1], cy + yg.wy / 2 + fs * 1.6, `A(ES) ${fmt(CL, 0)}`)}
          </React.Fragment>
        ))}
        {dim(0, cy - yg.wy / 2 - fs * 2.6, legX[0] - yg.wx / 2, cy - yg.wy / 2 - fs * 2.6, `cts ${fmt(cts, 0)}`, "#1F7A5C")}
        {dim(-fs * 2.2, cy - yg.wy / 2, -fs * 2.2, cy - TW / 2, `ctl ${fmt(ctl, 0)}`, "#1F7A5C")}
        {dim(0, TW + pad * 0.6, TL, TW + pad * 0.6, `Tank Uzunluğu (TL) ${fmt(TL, 0)}`)}
        {dim(-pad * 0.85, 0, -pad * 0.85, TW, `TW ${fmt(TW, 0)}`)}
        {/* Bara çıkışı — hangi sargıdan (AG/YG) çıktığı ve anma akımı, en dıştaki
            bacağın kenarından şematik olarak işaretlenir (gerçek yönlendirme değil,
            bilgilendirme amaçlı) */}
        {manual.bara && (() => {
          const isHV = manual.bara.winding === "YG";
          const bColor = isHV ? "#B91C1C" : "#B45309";
          const outer = isHV ? yg : ag;
          const bx = legX[2], by = cy - outer.wy / 2;
          return (
            <g>
              <circle cx={bx} cy={by} r={fs * 0.5} fill={bColor} />
              <line x1={bx} y1={by} x2={bx} y2={by - fs * 2.2} stroke={bColor} strokeWidth={fs * 0.15} />
              <text x={bx} y={by - fs * 2.6} fontSize={fs} textAnchor="middle" fill={bColor}>
                {`${manual.bara.winding} Bara Çıkışı — I=${fmt(manual.bara.Irated, 0)}A, ${manual.bara.n}×kesit`}
              </text>
            </g>
          );
        })()}
      </svg>
      <div className="flex flex-wrap justify-center gap-3 mt-2 text-[10px] font-mono" style={{ color: STEEL }}>
        <span style={{ color: "#B91C1C" }}>AWF = bobinler arası boşluk (dış yüzey–dış yüzey, = faz–faz cpp)</span>
        <span>A(ES) = bacak ekseni aralığı</span>
        <span style={{ color: "#1F7A5C" }}>cts = tank–sargı (uzunluk yönü uç boşluğu)</span>
        <span style={{ color: "#1F7A5C" }}>ctl = tank–bacak (genişlik/derinlik yön yan boşluğu)</span>
        {manual.bara && <span style={{ color: COPPER }}>Bara çıkışı şematiktir — gerçek yönlendirme üretim çizimine göre değişir</span>}
      </div>
    </div>
  );
}

/* ---- KAZAN YANDAN GÖRÜNÜM + DALGA DUVAR PANELLERİ ----
 * Üretim belgesindeki "Dalga Duvar Üretim Sayfası" formatına benzer: kazan
 * yandan görünümü (yağ seviyesi + dalga duvar kuşağı) üstte, uzun/kısa kenar
 * panel detayları (fin sayısı, adımı, derinliği, yüksekliği ölçülü) altta.
 * Sadece cool==="fin" (dalga duvarlı kazan) modunda ve finN>0 iken görünür.
 * Girdi panelindeki finD/finPitch/finT/finCover override'ları buradaki
 * çizimi DE besler — yani ölçüleri değiştirince çizim canlı güncellenir. */
function CoolingTankView({ manual }) {
  if (!manual || !(manual.finN > 0) || !(manual.TL > 0)) return null;
  const { TL, TW, TH, Hoil, finH, finDUsed, finPitch, finT, finNLong, finNShort, finSizeMode, finFrame } = manual;

  const dimH = (x1, y1, x2, y2, label, color = INK, fs = 10) => (
    <g stroke={color} strokeWidth={fs * 0.08} fill={color}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <line x1={x1} y1={y1 - fs * 0.4} x2={x1} y2={y1 + fs * 0.4} />
      <line x1={x2} y1={y2 - fs * 0.4} x2={x2} y2={y2 + fs * 0.4} />
      <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - fs * 0.4} fontSize={fs} textAnchor="middle" stroke="none">{label}</text>
    </g>
  );

  // Yandan görünüm (kazan zarfı + yağ seviyesi + dalga duvar kuşağı)
  const sfs = Math.max(TL, TH) * 0.026;
  const spad = sfs * 3;
  const skirt = Math.min(finH, TH);

  // Panel detayları — bir panelde N fin, marginX ortalar
  const panelSvg = (length, n, keyBase) => {
    const h = finH;
    // "olcu" modunda gerçek çerçeve payı kullanılır (üretim sayfasındaki gibi);
    // "oran" modunda çizim için ortalanmış bir pay yaklaşımı kullanılır.
    const marginX = finSizeMode === "olcu" ? Math.max(0, finFrame || 0)
      : Math.max(0, (length - (n > 0 ? (n - 1) * finPitch + finDUsed : 0)) / 2);
    const fs = Math.max(length, h) * 0.028;
    const pad = fs * 3;
    return (
      <svg key={keyBase} viewBox={`${-pad} ${-pad * 1.4} ${length + 2 * pad} ${h + pad * 2.8}`} className="w-full" style={{ maxHeight: "170px" }}>
        <rect x={0} y={0} width={length} height={h} fill="none" stroke={LINE} strokeWidth={fs * 0.06} />
        {Array.from({ length: n }, (_, i) => (
          <rect key={i} x={marginX + i * finPitch} y={0} width={finDUsed} height={h} fill="#94A3B8" opacity={0.75} stroke={INK} strokeWidth={fs * 0.05} />
        ))}
        {n >= 2 && dimH(marginX, -fs * 0.8, marginX + finPitch, -fs * 0.8, `adım ${fmt(finPitch, 0)}`, "#B45309", fs)}
        {n >= 1 && dimH(marginX, h + fs * 1.4, marginX + finDUsed, h + fs * 1.4, `derinlik ${fmt(finDUsed, 0)}`, COPPER, fs)}
        {dimH(0, h + fs * 2.6, length, h + fs * 2.6, `${n} adet — panel boyu ${fmt(length, 0)} mm`, INK, fs)}
        <text x={-fs * 0.6} y={h / 2} fontSize={fs} textAnchor="end" fill={STEEL} transform={`rotate(-90 ${-fs * 0.6} ${h / 2})`}>{`Fin yük. ${fmt(h, 0)}`}</text>
      </svg>
    );
  };

  return (
    <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
      <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>SOĞUTMA KAZANI (YANDAN) + DALGA DUVAR PANELLERİ</p>
      <svg viewBox={`${-spad} ${-spad} ${TL + 2 * spad} ${TH + spad * 2.2}`} className="w-full max-w-lg" style={{ maxHeight: "220px" }}>
        <rect x={0} y={0} width={TL} height={TH} fill="none" stroke={INK} strokeWidth={sfs * 0.12} />
        <rect x={0} y={TH - Hoil} width={TL} height={Hoil} fill="#B45309" opacity={0.08} />
        <line x1={0} y1={TH - Hoil} x2={TL} y2={TH - Hoil} stroke="#B45309" strokeWidth={sfs * 0.09} strokeDasharray={`${sfs * 0.6},${sfs * 0.4}`} />
        <rect x={0} y={TH - skirt} width={TL} height={skirt} fill="none" stroke="#5C6C7C" strokeWidth={sfs * 0.07} strokeDasharray={`${sfs * 0.3},${sfs * 0.3}`} />
        {/* taban rayı — aktif kısmın (alt sıkıştırma demiri) kazan tabanına
            cıvatalandığı kaide (fotoğraftaki delikli ray) */}
        <rect x={TL * 0.06} y={TH - sfs * 1.2} width={TL * 0.88} height={sfs * 1.0} fill="#3B4A58" opacity="0.85" />
        {Array.from({ length: 8 }, (_, i) => (
          <circle key={`rh-${i}`} cx={TL * 0.1 + i * (TL * 0.8 / 7)} cy={TH - sfs * 0.7} r={sfs * 0.16} fill={PAPER} stroke="#1B222C" strokeWidth={sfs * 0.04} />
        ))}
        <text x={TL + sfs * 0.5} y={TH - sfs * 0.7} fontSize={sfs} fill="#3B4A58">Taban rayı (cıvatalı)</text>
        <text x={TL + sfs * 0.5} y={TH - Hoil} fontSize={sfs} fill="#B45309">{`Yağ seviyesi (Hoil ${fmt(Hoil, 0)})`}</text>
        <text x={TL + sfs * 0.5} y={TH - skirt / 2} fontSize={sfs} fill={STEEL}>{`Dalga duvar kuşağı (${fmt(skirt, 0)})`}</text>
        {dimH(0, TH + sfs * 1.6, TL, TH + sfs * 1.6, `Tank Uzunluğu (TL) ${fmt(TL, 0)}`, INK, sfs)}
        <g transform={`translate(${-sfs * 2.4} 0) rotate(-90 ${-sfs * 2.4 + TH/2} ${TH/2})`} />
        <text x={-sfs * 1.6} y={TH / 2} fontSize={sfs} textAnchor="middle" transform={`rotate(-90 ${-sfs * 1.6} ${TH / 2})`}>{`TH ${fmt(TH, 0)}`}</text>
      </svg>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full mt-2">
        <div>
          <p className="text-[10px] font-semibold mb-1" style={{ color: STEEL }}>Uzun Kenar (×2)</p>
          {panelSvg(TL, finNLong, "long")}
        </div>
        <div>
          <p className="text-[10px] font-semibold mb-1" style={{ color: STEEL }}>Kısa Kenar (×2)</p>
          {panelSvg(TW, finNShort, "short")}
        </div>
      </div>
      <p className="text-[9px] mt-2 text-center" style={{ color: STEEL }}>
        Toplam {manual.finN} dalga duvar payı, Soğutma & Tank panelindeki "Dalga duvar genişliği / adımı / sac kalınlığı" girdilerinden canlı hesaplanır
        (uzun/kısa kenar dağılımı TL/TW oranına göredir, yalnızca çizim amaçlıdır — kapasite ve ağırlık hesabı toplam fin sayısını kullanır).
      </p>
    </div>
  );
}

/* ---- GENLEŞME / GAZ YASTIĞI ŞEMASI ----
 * "depo" (genleşme deposu): yatay silindir şeklinde bir konservatör şeması,
 * dolum seviyesi + genleşme payı (Vcons) gösterilir. Kapasite için kapalı bir form
 * bulunmadığından kalibre edilmemiş bir kural kullanılır (Ccons ≈ 3×Vcons, açıkça
 * etiketli) — sadece şematik/bilgilendirici.
 * "gaz" (hermetik, gaz yastıklı): tank üstündeki gaz boşluğu (hgas) ve
 * basınç değerleri (P2abs/dP) gösterilir. "duvar" (tam dolu) modunda boşluk yok. */
function ExpansionView({ manual, inp }) {
  if (!manual || !(manual.TL > 0)) return null;
  const exp = inp.exp;
  if (exp === "duvar") {
    return (
      <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50 text-center" style={{ borderColor: LINE }}>
        <p className="text-xs font-bold mb-2" style={{ color: STEEL }}>GENLEŞME</p>
        <p className="text-[11px]" style={{ color: STEEL }}>Hermetik (tam dolu) tip seçili — ayrı bir genleşme boşluğu/deposu yok, tank tamamen yağla dolu kabul edilir.</p>
      </div>
    );
  }
  if (exp === "gaz") {
    const W = manual.TL, H = Math.max(manual.hgas ?? 250, 80) * 1.6;
    const fs = W * 0.03, pad = fs * 3;
    const gasFrac = Math.min(0.9, Math.max(0.1, ((manual.hgas ?? 250)) / H));
    return (
      <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
        <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>HERMETİK — GAZ YASTIĞI</p>
        <svg viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${H + 2.4 * pad}`} className="w-full max-w-md" style={{ maxHeight: "180px" }}>
          <rect x={0} y={0} width={W} height={H} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
          <rect x={0} y={0} width={W} height={H * gasFrac} fill="#7DA6C9" opacity={0.35} />
          <rect x={0} y={H * gasFrac} width={W} height={H * (1 - gasFrac)} fill="#B45309" opacity={0.12} />
          <line x1={0} y1={H * gasFrac} x2={W} y2={H * gasFrac} stroke="#B45309" strokeWidth={fs * 0.09} strokeDasharray={`${fs * 0.5},${fs * 0.35}`} />
          <text x={W / 2} y={H * gasFrac * 0.5 + fs * 0.4} fontSize={fs} textAnchor="middle" fill="#2B5A80">{`Gaz yastığı ≈ ${fmt(manual.hgas ?? 250, 0)} mm`}</text>
          <text x={W / 2} y={H * gasFrac + (H * (1 - gasFrac)) * 0.5 + fs * 0.4} fontSize={fs} textAnchor="middle" fill="#B45309">Yağ</text>
        </svg>
        <div className="flex flex-wrap justify-center gap-3 mt-2 text-[10px] font-mono" style={{ color: STEEL }}>
          <span>İşletme basıncı (dP): {manual.dP != null ? `${fmt(manual.dP, 2)} kg/cm²` : "–"}</span>
          <span>Mutlak basınç (P2abs): {manual.P2abs != null ? fmt(manual.P2abs, 2) : "–"}</span>
        </div>
      </div>
    );
  }
  // exp === "depo": yatay silindir konservatör şeması
  const Vcons = manual.Vcons ?? 0;
  const Ccons = (inp.consD > 0 && inp.consL > 0)
    ? (Math.PI / 4) * (inp.consD / 1000) ** 2 * (inp.consL / 1000) * 1000
    : Math.max(3 * Vcons, 20); // litre — kalibre edilmemiş yaklaşım, bkz. not
  const D = inp.consD > 0 ? inp.consD : 400; // mm, görsel varsayılan
  const L = inp.consL > 0 ? inp.consL : Math.max((Ccons * 1e6) / (Math.PI / 4 * D * D), 300); // mm
  const fillFrac = Ccons > 0 ? Math.min(0.95, Math.max(0.05, (0.5 * Ccons + Vcons / 2) / Ccons)) : 0.5;
  const fs = Math.max(L, D) * 0.03, pad = fs * 3;
  const r0 = D / 2;
  return (
    <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
      <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>GENLEŞME DEPOSU (KONSERVATÖR) — ŞEMATİK</p>
      <svg viewBox={`${-pad} ${-pad} ${L + 2 * pad} ${D + 2.4 * pad}`} className="w-full max-w-md" style={{ maxHeight: "200px" }}>
        <rect x={r0} y={0} width={Math.max(L - D, 1)} height={D} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
        <circle cx={r0} cy={r0} r={r0} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
        <circle cx={L - r0} cy={r0} r={r0} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
        <rect x={0} y={D * (1 - fillFrac)} width={L} height={D * fillFrac} fill="#B45309" opacity={0.25} clipPath="none" />
        <line x1={0} y1={D * (1 - fillFrac)} x2={L} y2={D * (1 - fillFrac)} stroke="#B45309" strokeWidth={fs * 0.08} strokeDasharray={`${fs * 0.5},${fs * 0.35}`} />
        <text x={L / 2} y={-fs * 0.6} fontSize={fs} textAnchor="middle" fill={STEEL}>{`Ø${fmt(D, 0)} × L${fmt(L, 0)} mm — kapasite ≈ ${fmt(Ccons, 0)} L`}</text>
        <text x={L / 2} y={D + fs * 1.4} fontSize={fs} textAnchor="middle" fill="#B45309">{`Genleşme payı (Vcons) ≈ ${fmt(Vcons, 1)} L`}</text>
      </svg>
      <p className="text-[9px] mt-1 text-center" style={{ color: STEEL }}>
        Ø ve L, "Soğutma & Tank" panelindeki "Konservatör çapı/boyu" girdilerinden (0=otomatik) canlı besleniyor.
        Kapasite kuralı (Ccons≈3×Vcons) yaklaşık ve şematiktir; gerçek konservatör seçimi üreticiye göre değişir.
      </p>
    </div>
  );
}

/* ---- AĞIRLIK / MALİYET PASTA GRAFİĞİ ---- */
function WeightCostPie({ items, title, unit }) {
  const total = items.reduce((s, it) => s + Math.max(0, it.v || 0), 0);
  if (!(total > 0)) return null;
  const R = 46, cx = 60, cy = 56;
  let acc = -90;
  const arcs = items.filter((it) => it.v > 0).map((it) => {
    const frac = it.v / total;
    const a0 = acc, a1 = acc + frac * 360;
    acc = a1;
    const toXY = (a) => [cx + R * Math.cos((a * Math.PI) / 180), cy + R * Math.sin((a * Math.PI) / 180)];
    const [x0, y0] = toXY(a0), [x1, y1] = toXY(a1);
    const large = frac > 0.5 ? 1 : 0;
    return { ...it, frac, d: `M${cx},${cy} L${x0},${y0} A${R},${R} 0 ${large} 1 ${x1},${y1} Z` };
  });
  return (
    <div className="p-3 border rounded" style={{ borderColor: LINE, background: CARD }}>
      <p className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: COPPER }}>{title}</p>
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 120 112" className="w-28 flex-shrink-0">
          {arcs.map((a, i) => <path key={i} d={a.d} fill={a.color} stroke={CARD} strokeWidth="1" />)}
        </svg>
        <div className="flex flex-col gap-1 text-[10px]" style={{ color: INK }}>
          {arcs.map((a, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: a.color }} />
              <span style={{ color: STEEL }}>{a.label}</span>
              <span className="font-mono">{fmt(a.v, 0)}{unit} (%{(a.frac * 100).toFixed(0)})</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
/* ---------------- GİRDİ PANELİ SEKME TANIMI ---------------- */
const INPUT_TABS = [
  { id: "ister", t: "İsterler" },
  { id: "sargi", t: "Sargılar" },
  { id: "nuve", t: "Nüve & Boşluk" },
  { id: "sogutma", t: "Soğutma & Tank" },
  { id: "kademe", t: "Kademe & Diğer" },
  { id: "bara", t: "Bara" },
  { id: "fiyat", t: "Fiyatlar" },
];
/* ---------------- ANA UYGULAMA ---------------- */
export default function TrafoTasarimStudyosu() {
  const [mode, setMode] = useState("tasarim");
  const [panel, setPanel] = useState("ister");
  const [inp, setInp] = useState({ ...BLANK });
  const [prices, setPrices] = useState({ ...PRICE_DEFAULTS });

  const [running, setRunning] = useState(false);
  const [prog, setProg] = useState(0);
  const [optOut, setOptOut] = useState(null);
  const cancelRef = useRef(false);

  const set = (k) => (v) => setInp((s) => ({ ...s, [k]: v }));
  const setP = (k) => (v) => setPrices((s) => ({ ...s, [k]: v }));

  /* ---- Sürüklenebilir bölme çubuğu (sol girdi paneli / sağ çıktı paneli) ----
     Geniş ekranda düzen, viewport genişliğinin tamamını kullanır ve iki panel
     arasındaki çubuk fare ile sürüklenerek sol panelin genişliği ayarlanabilir.
     Dar ekranda (xl altı) eski davranış korunur: paneller alt alta diziler. */
  const LEFT_MIN = 260, LEFT_MAX = 760, LEFT_DEF = 380;
  const [leftW, setLeftW] = useState(LEFT_DEF);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1280px)");
    const onChange = () => setWide(mq.matches);
    onChange();
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", onChange);
      else mq.removeListener(onChange);
    };
  }, []);

  const startDrag = useCallback((e) => {
    e.preventDefault();
    const startX = (e.touches ? e.touches[0].clientX : e.clientX);
    const startW = leftW;
    const move = (ev) => {
      const x = (ev.touches ? ev.touches[0].clientX : ev.clientX);
      setLeftW(Math.min(LEFT_MAX, Math.max(LEFT_MIN, startW + x - startX)));
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", up);
  }, [leftW]);

  /* Hesap, bir tasarımı tanımlayan asgari alanlar girilmeden çalıştırılmaz;
     aksi halde boş formda anlamsız (NaN) çıktılar görünürdü. */
  const ready = ["S", "f", "U1", "U2", "d", "T2", "lvHw"].every((k) => Number(inp[k]) > 0);
  const manual = useMemo(() => {
    if (!ready) return null;
    try {
      const r = computeDesign(inp);
      return r && isFinite(r.Vt) ? r : null;
    } catch { return null; }
  }, [inp, ready]);

  const manualCost = manual ? materialCost(manual, prices) : null;
  const costFe = manual ? manual.Gfe * prices.fe : null;
  const costLVcond = manual ? manual.Gcu2 * prices[matPriceKey(manual.lvMat)] : null;
  const costHVcond = manual ? manual.Gcu1 * prices[matPriceKey(manual.hvMat)] : null;
  const costOil = manual ? manual.Goil * prices.oil : null;
  const costSteel = manual ? manual.Gtank * prices.steel : null;
  const costRad = manual ? manual.Grad * prices.rad : null;

  /* ---- Optimizasyon Modülü (Grid Search) ---- */
  const runOptimize = useCallback(async () => {
    setRunning(true); setProg(0); setOptOut(null); cancelRef.current = false;
    const t0 = performance.now();
    const d_start = mround(inp.d * 0.85, 5);
    const d_end = mround(inp.d * 1.15, 5);
    const T2_start = Math.max(1, Math.round(inp.T2 * 0.75));
    const T2_end = Math.round(inp.T2 * 1.25);
    let validDesigns = [];
    let totalSteps = ((d_end - d_start) / 5 + 1) * (T2_end - T2_start + 1);
    let currentStep = 0;
    const fail = { P0: 0, Pk: 0, Z: 0, B: 0, kisit: 0, hata: 0 };
    const violCounts = {};
    for (let test_d = d_start; test_d <= d_end; test_d += 5) {
      for (let test_T2 = T2_start; test_T2 <= T2_end; test_T2++) {
        currentStep++;
        if (currentStep % 15 === 0) {
          await new Promise(r => setTimeout(r, 0));
          setProg((currentStep / totalSteps) * 100);
        }
        if (cancelRef.current) break;
        // d taranırken tek bir tasarıma bağlı elle geometri değerleri (net kesit,
        // pencere eni) serbest bırakılır — yoksa her aday aynı sabit değerle
        // tutarsızlaşır ve hiçbir aday geçemez. Diğer elle alanlar korunur.
        let testInp = { ...inp, d: test_d, T2: test_T2, AnetOverride: 0, winWoverride: 0 };
        let res;
        try {
          res = computeDesign(testInp);
        } catch (e) { fail.hata++; continue; }
        const tolPk = inp.PkTol ?? 0.15;
        const tolP0 = inp.P0Tol ?? 0.15;
        const tolZ = inp.Ztol ?? 0.10;
        const okP0 = res.P0 <= inp.P0g * (1 + tolP0);
        const okPk = res.Pk <= inp.Pkg * (1 + tolPk);
        const okZ = Math.abs(res.Z - inp.Zg) <= (inp.Zg * tolZ);
        const okB = res.B <= inp.Bmax && res.B >= 1.2;
        if (okP0 && okPk && okZ && okB && res.feasible) {
          const cost = materialCost(res, prices);
          validDesigns.push({ d: test_d, T2: test_T2, res, cost });
        } else {
          if (!okP0) fail.P0++;
          if (!okPk) fail.Pk++;
          if (!okZ) fail.Z++;
          if (!okB) fail.B++;
          if (!res.feasible) {
            fail.kisit++;
            for (const v of res.viol) {
              const key = v.length > 55 ? v.slice(0, 55) + "…" : v;
              violCounts[key] = (violCounts[key] || 0) + 1;
            }
          }
        }
      }
      if (cancelRef.current) break;
    }
    validDesigns.sort((a, b) => a.cost - b.cost);
    const top = validDesigns.slice(0, 10);
    const topViol = Object.entries(violCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
    setOptOut({ top, time: performance.now() - t0, totalFound: validDesigns.length, tried: currentStep, fail, topViol });
    setRunning(false);
    setProg(100);
  }, [inp, prices]);

  const loadToManual = (item) => {
    if (item) {
      setInp((v) => ({ ...v, d: item.d, T2: item.T2 }));
      setMode("tasarim");
      setPanel("nuve");
    }
  };

  const TabBtn = ({ id, children }) => (
    <button onClick={() => setMode(id)}
            className="px-4 py-2 text-xs font-bold tracking-widest uppercase rounded-t-md border border-b-0 transition-colors"
            style={{ borderColor: mode === id ? LINE : "transparent", background: mode === id ? PAPER : "transparent", color: mode === id ? COPPER : "#B9C4CD" }}>
      {children}
    </button>
  );

  const PanelChip = ({ id, children }) => (
    <button onClick={() => setPanel(id)}
            className="px-3 py-1.5 text-[11px] font-bold tracking-wide uppercase rounded border transition-colors"
            style={{
              borderColor: panel === id ? COPPER : LINE,
              background: panel === id ? INK : CARD,
              color: panel === id ? "#F2E7DC" : STEEL,
            }}>
      {children}
    </button>
  );

  return (
    <div className="min-h-screen pb-20" style={{ background: PAPER, color: INK }}>
      <header className="border-b px-4 py-3" style={{ borderColor: LINE, background: INK }}>
        <p className="text-xs tracking-widest uppercase" style={{ color: "#8FA1B3" }}>
          Yağlı tip dağıtım transformatörleri · elektriksel ve mekanik tasarım hesabı
        </p>
        <h1 className="text-xl font-bold tracking-wide" style={{ color: "#F2E7DC" }}>
          TRAFO TASARIM STÜDYOSU <span className="text-sm font-normal" style={{ color: COPPER }}>Oval Çekirdek &amp; Karma İletken</span>
        </h1>
      </header>

      <div className="flex flex-wrap gap-1 px-4 mt-4 border-b" style={{ borderColor: LINE }}>
        <TabBtn id="tasarim">Tasarım Stüdyosu</TabBtn>
        <TabBtn id="optimizasyon">Optimizasyon</TabBtn>
      </div>

      <div className="p-4">
        {mode === "tasarim" && (
          <div
            className="w-full"
            style={wide
              ? { display: "grid", gridTemplateColumns: `${leftW}px 12px minmax(0,1fr)`, gap: "1rem", alignItems: "start" }
              : { display: "flex", flexDirection: "column", gap: "1rem" }}
          >
            {/* SOL: GİRDİ PANELİ (sekmeler değişse de sağ panel her zaman görünür ve canlı).
                xl ekranlarda bağımsız kaydırılabilir: bir parametreyi değiştirip sağdaki
                çıktıyı görmek için ileri geri kaydırmaya gerek kalmasın diye, bu sütun
                kendi scrollbar'ıyla (xl:overflow-y-auto) viewport yüksekliğine sabitlenir
                (xl:sticky + xl:max-h). Mobil/tablet'te normal sayfa akışında kalır. */}
            <div className="flex flex-col gap-2 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto xl:pr-1">
              <div className="flex flex-wrap gap-1">
                {INPUT_TABS.map((t) => <PanelChip key={t.id} id={t.id}>{t.t}</PanelChip>)}
              </div>

              <div className="p-4 border rounded" style={{ borderColor: LINE, background: CARD }}>
                {panel === "ister" && (
                  <>
                    <SubHeader>Anma Değerleri</SubHeader>
                    <Num label="Güç" unit="kVA" value={inp.S} onChange={set("S")} />
                    <Num label="Frekans" unit="Hz" value={inp.f} onChange={set("f")} />
                    <Num label="YG nominal (hat)" unit="V" value={inp.U1} onChange={set("U1")} />
                    <Num label="AG nominal (hat)" unit="V" value={inp.U2} onChange={set("U2")} />
                    <Sel label="Bağlantı grubu" value={inp.group} onChange={set("group")} options={[{ v: "Dyn11", t: "Dyn11" }, { v: "Dyn5", t: "Dyn5" }]} />

                    <SubHeader>Garanti Değerleri</SubHeader>
                    <Num label="P0 garantisi" unit="W" value={inp.P0g} onChange={set("P0g")} />
                    <Num label="P0 toleransı" unit="oran" value={inp.P0Tol} onChange={set("P0Tol")} step={0.01} />
                    <Num label="Pk garantisi (75°C)" unit="W" value={inp.Pkg} onChange={set("Pkg")} />
                    <Num label="Pk toleransı" unit="oran" value={inp.PkTol} onChange={set("PkTol")} step={0.01} />
                    <Num label="Uk garantisi" unit="%" value={inp.Zg} onChange={set("Zg")} step={0.1} />
                    <Num label="Uk toleransı" unit="oran" value={inp.Ztol} onChange={set("Ztol")} step={0.01} />
                    <Num label="Ses basıncı garantisi" unit="dB" value={inp.LPAg} onChange={set("LPAg")} note="0 girilirse denetlenmez" />

                    <SubHeader>Tip Seçimleri</SubHeader>
                    <Sel label="AG iletken tipi" value={inp.lvType} onChange={set("lvType")} options={[{ v: "rect", t: "Yassı" }, { v: "foil", t: "Folyo" }, { v: "round", t: "Emaye" }]} />
                    <Sel label="YG iletken tipi" value={inp.hvType} onChange={set("hvType")} options={[{ v: "rect", t: "Yassı" }, { v: "round", t: "Emaye" }]} />
                    <Sel label="Nüve sacı" value={inp.coreMat} onChange={set("coreMat")} options={Object.keys(CORE_MATS).map((k) => ({ v: k, t: k }))} />
                    <Sel label="Kazan soğutması" value={inp.cool} onChange={set("cool")} options={[{ v: "fin", t: "Dalga duvarlı" }, { v: "rad", t: "Radyatörlü" }]} />
                    <Sel label="Genleşme Tipi" value={inp.exp} onChange={set("exp")} options={[{ v: "depo", t: "Genleşme Depolu" }, { v: "gaz", t: "Hermetik (Gaz Yastıklı)" }, { v: "duvar", t: "Hermetik (Tam Dolu)" }]} />

                    <SubHeader>Ön Tasarım (İsterlerden başlangıç öner)</SubHeader>
                    <Num label="B varsayımı (başlangıç)" unit="T" value={inp.Bseed} onChange={set("Bseed")} step={0.01} note="Sert sınır DEĞİL — sadece nüve çapını bulmak için ilk varsayım. Gerçek B, Bmax ile ayrıca (İsterler'deki garanti) kontrol edilir" />
                    <Num label="J varsayımı — Al" unit="A/mm²" value={inp.JsAl} onChange={set("JsAl")} step={0.05} note="Tercih/başlangıç değeri, sert sınır değil" />
                    <Num label="J varsayımı — Cu" unit="A/mm²" value={inp.JsCu} onChange={set("JsCu")} step={0.05} note="Tercih/başlangıç değeri, sert sınır değil" />
                    <Num label="Kat izolasyonu katsayısı" unit="V/mm" value={inp.kIzoDiv} onChange={set("kIzoDiv")} step={100} note="Vt×2×kattaki sipir bu katsayıya bölünüp önerilen kat izolasyonu bulunur (Sargılar sekmesinde canlı gösterilir). Tipik aralık 4500–6500 V/mm" />
                    <Chk label="GES trafosu" value={inp.gesTip} onChange={set("gesTip")} note="Açıksa AG yalıtımı ve kenar bandı önerisi daha kalın seçilir (GES trafoları daha fazla strese maruz kalıyor)" />
                    <button
                      onClick={() => setInp((v) => ({ ...v, ...suggestPreDesign(v) }))}
                      className="w-full mt-2 py-2 rounded text-xs font-bold"
                      style={{ background: COPPER, color: "#fff" }}
                    >
                      Ön Tasarım Öner (d, T2, iletkenler, kenar bandı, AG yalıtımı)
                    </button>
                    <p className="text-[10px] mt-1" style={{ color: STEEL }}>
                      Sadece İsterler doluyken de çalışır — tasarım akışının ilk adımlarını (çap→kesit→volt/turn→sipir→akım yoğunluğu→iletken) deterministik olarak uygulayıp Sargılar/Nüve sekmelerini doldurur.
                      Standart kademe tablosu kullanılmadığından çap sürekli aranır (yaklaşık); oval kesit ve bara-kademe kararı elle verilir. Doldurduktan sonra "Optimizasyon" sekmesiyle ince ayar yapabilirsin.
                    </p>
                  </>
                )}

                {panel === "sargi" && (
                  <>
                    <SubHeader>Sarım Sayıları ve Boy</SubHeader>
                    <Num label="AG sarım sayısı (T2)" unit="tur" value={inp.T2} onChange={set("T2")} note="B = Vt/(4.44·f·Anet) ve Vt = V2/T2 olduğundan B, T2 ile TERS orantılı. T2 azaldıkça B artar — bu yüzden Bmax, T2 için bir ALT sınır belirler: T2 ≥ V2/(4.44·f·Bmax·Anet), aksi halde B garanti edilen Bmax'ı aşar (bkz. Sargılar sekmesindeki B üst sınırı ve Özet'teki B çıktısı)" />
                    <Num label="YG sarım sayısı (elle, ops.)" unit="tur" value={inp.T1override} onChange={set("T1override")} note="0 = otomatik hesap (T2 × U1/U2 oranından, tap kademeleri dahil)" />
                    <Num
                      label={inp.lvType === "rect" ? "İnşa boyu (AG silindiri)" : inp.lvType === "foil" ? "AG folyo genişliği" : "AG sarıma ayrılan boy"}
                      unit="mm" value={inp.lvHw} onChange={set("lvHw")} step={5}
                      note={inp.lvType === "rect"
                        ? "İnşa boyunu AG belirler; kenar şeritleri bunun içindedir. YG buna göre hesaplanır"
                        : inp.lvType === "foil"
                        ? "Mekanik = Manyetik boy. İnşa boyu = bu + 2×kenar bandı; YG buna göre hesaplanır"
                        : "Üst sınır; İnşa boyu = fiili sarılan boy + 2×kenar. YG buna göre hesaplanır"} />
                    {manual && (
                      <p className="text-[10px] py-1" style={{ color: STEEL }}>
                        İnşa boyu (ortak): <b style={{ fontFamily: MONO }}>{fmt(manual.hIns2, 0)} mm</b> — YG'ye kalan sarım boyu: <b style={{ fontFamily: MONO }}>{fmt(manual.hIns1 - 2 * (inp.hvKenar || 0), 0)} mm</b>
                      </p>
                    )}

                    <SubHeader>AG Sargısı (LV)</SubHeader>
                    <Sel label="AG iletken malzemesi" value={inp.lvMat} onChange={set("lvMat")} options={[{ v: "Al", t: "Alüminyum" }, { v: "Cu", t: "Bakır" }]} />
                    {inp.lvType === "foil" && <Num label="AG folyo kalınlığı" unit="mm" value={inp.lvFoilT} onChange={set("lvFoilT")} step={0.1} />}
                    {inp.lvType === "round" && ( <>
                      <Num label="AG tel Ø izolesiz" unit="mm" value={inp.lvDia} onChange={set("lvDia")} step={0.05} />
                      <Num label="AG tel Ø izoleli" unit="mm" value={inp.lvDiaIns} onChange={set("lvDiaIns")} step={0.05} />
                      <Num label="AG paralel tel sayısı" unit="" value={inp.lvPar} onChange={set("lvPar")} />
                    </>)}
                    {inp.lvType === "rect" && ( <>
                      <Num label="AG iletken w izolesiz" unit="mm" value={inp.lvW} onChange={set("lvW")} step={0.1} />
                      <Num label="AG t izolesiz" unit="mm" value={inp.lvT} onChange={set("lvT")} step={0.1} />
                      <Num label="AG w izoleli" unit="mm" value={inp.lvWi} onChange={set("lvWi")} step={0.1} />
                      <Num label="AG t izoleli" unit="mm" value={inp.lvTi} onChange={set("lvTi")} step={0.1} />
                      <Num label="AG paralel iletken" unit="" value={inp.lvPar} onChange={set("lvPar")} />
                    </>)}
                    <Num label="AG kat arası yalıtım" unit="mm" value={inp.i2} onChange={set("i2")} step={0.1}
                         note={manual ? `Önerilen (canlı, Vt×2×kattaki sipir/${inp.kIzoDiv||6500}): ${fmt(manual.i2Rec, 2)} mm — pratikte 0.13–0.26mm arası, katlar/maliyete göre serbestçe seçilir` : undefined} />
                    <Num label="AG kanal sayısı" unit="" value={inp.nd2} onChange={set("nd2")} />
                    <Num label="AG kanal genişliği" unit="mm" value={inp.wd2} onChange={set("wd2")} />
                    <Num label="AG kenar şeridi/bandı" unit="mm" value={inp.lvKenar} onChange={set("lvKenar")} step={0.5} note="Üst ve alt uçtaki kenar bandı (tek uç değeri). Folyo/emaye: İnşa = Mekanik + 2×kenar. Yassı: Mekanik = İnşa − 2×kenar" />
                    <Num label="AG radyal (elle)" unit="mm" value={inp.lvRadyal} onChange={set("lvRadyal")} step={0.1} note="0 = iletkenlerden hesapla. Bilinen bir radyal yapıyı birebir kurmak için; sadece geometriyi etkiler, kesit/direnç iletkenden gelir" />
                    <Num label="Folyo sıkıştırma faktörü" unit="" value={inp.kComp} onChange={set("kComp")} step={0.01} note="Sadece folyo AG için etkili" />

                    <SubHeader>YG Sargısı (HV)</SubHeader>
                    <Sel label="YG iletken malzemesi" value={inp.hvMat} onChange={set("hvMat")} options={[{ v: "Al", t: "Alüminyum" }, { v: "Cu", t: "Bakır" }]} />
                    {inp.hvType === "round" && ( <>
                      <Num label="YG tel Ø izolesiz" unit="mm" value={inp.hvDia} onChange={set("hvDia")} step={0.05} />
                      <Num label="YG tel Ø izoleli" unit="mm" value={inp.hvDiaIns} onChange={set("hvDiaIns")} step={0.05} />
                      <Num label="YG paralel tel sayısı" unit="" value={inp.hvPar} onChange={set("hvPar")} />
                    </>)}
                    {inp.hvType === "rect" && ( <>
                      <Num label="YG iletken w izolesiz" unit="mm" value={inp.hvW} onChange={set("hvW")} step={0.1} />
                      <Num label="YG t izolesiz" unit="mm" value={inp.hvT} onChange={set("hvT")} step={0.1} />
                      <Num label="YG w izoleli" unit="mm" value={inp.hvWi} onChange={set("hvWi")} step={0.1} />
                      <Num label="YG t izoleli" unit="mm" value={inp.hvTi} onChange={set("hvTi")} step={0.1} />
                      <Num label="YG paralel iletken" unit="" value={inp.hvPar} onChange={set("hvPar")} />
                    </>)}
                    <Num label="YG katman arası yalıtım" unit="mm" value={inp.i1lay} onChange={set("i1lay")} step={0.05}
                         note={manual ? `Önerilen (canlı): ${fmt(manual.i1layRec, 2)} mm — 3–7×0.1mm aralığında (0.3–0.7mm), tipik ortalama ~0.5mm kullanılıyor. İlk kat için gerekmez (AG-YG boşluğu zaten izole eder)` : undefined} />
                    <Num label="YG kanal sayısı" unit="" value={inp.nd1} onChange={set("nd1")} />
                    <Num label="YG kanal genişliği" unit="mm" value={inp.wd1} onChange={set("wd1")} />
                    <Num label="YG kenar şeridi/bandı" unit="mm" value={inp.hvKenar} onChange={set("hvKenar")} step={0.5} note="Tek uç değeri. YG'nin kata sığan sarımı = ortak inşa boyu − 2×bu değer" />
                    <Num label="YG radyal (elle)" unit="mm" value={inp.hvRadyal} onChange={set("hvRadyal")} step={0.1} note="0 = iletkenlerden hesapla" />

                    <SubHeader>Radyal Yapı Detayları</SubHeader>
                    {inp.coreShape === "oval" ? ( <>
                      <Num label="Çekirdek–AG boşluğu (geniş yön)" unit="mm" value={inp.gapCoreLvGenis} onChange={set("gapCoreLvGenis")} step={0.5} note="O yöndeki TOPLAM büyüme (iki taraf toplamı)" />
                      <Num label="Çekirdek–AG boşluğu (dar yön)" unit="mm" value={inp.gapCoreLvDar} onChange={set("gapCoreLvDar")} step={0.5} note="O yöndeki TOPLAM büyüme (iki taraf toplamı)" />
                      <Num label="Başlangıç barası" unit="mm" value={inp.leadStartLV} onChange={set("leadStartLV")} step={0.5} note="Düz (geniş) tarafa tek taraflı oturur; sadece geniş ölçüyü büyütür. 0 = yok" />
                      <Num label="Kalıp silindiri + kanal" unit="mm" value={inp.kalipSilindir} onChange={set("kalipSilindir")} step={0.5} note="Başlangıç barası ile AG radyal arasındaki satır; her iki yöne eşit eklenir. 0 = yok" />
                      <Num label="AG geniş yön ek payı" unit="mm" value={inp.lvGenisExtra} onChange={set("lvGenisExtra")} step={0.5} note="AG radyalın geniş yönde dar yönden fazla büyüdüğü miktar (örn. 76/68 → 8)" />
                      <Num label="Çıkış barası + PSP" unit="mm" value={inp.leadEndLV} onChange={set("leadEndLV")} step={0.5} note="Düz (geniş) tarafa tek taraflı; sadece geniş ölçüyü büyütür. 0 = yok" />
                      <Num label="AG–YG arası kanal" unit="mm" value={inp.hvLvKanal} onChange={set("hvLvKanal")} step={0.5} note="Her iki yönde TOPLAM büyüme (taraf başına yarısı)" />
                      <Num label="YG alt izolasyon" unit="mm" value={inp.hvAltIzol} onChange={set("hvAltIzol")} step={0.5} note="Her iki yönde TOPLAM büyüme; sonrası YG iç çapıdır" />
                      <Num label="YG geniş yön ek payı" unit="mm" value={inp.hvGenisExtra} onChange={set("hvGenisExtra")} step={0.5} note="YG radyalın geniş yönde fazlası (örn. 162/154 → 8)" />
                      <Sel label="Bobin dizilim yönü" value={inp.ovalYerlesim} onChange={set("ovalYerlesim")}
                           options={[{ v: "genis", t: "Geniş taraf yan yana" }, { v: "dar", t: "Dar taraf yan yana" }]}
                           note="Komşu bobinler hangi yön boyunca dizili? A(ES), bacak aralığı ve tank boyutları buna göre hesaplanır" />
                    </> ) : ( <>
                      <Num label="Kalıp silindiri payı (bilgi)" unit="mm" value={inp.coreLvCylinder} onChange={set("coreLvCylinder")} step={0.5} note="Çekirdek-AG boşluğunun (aCoreLV) NE KADARI silindir — salt bilgi amaçlı alt-ayrıştırma, toplam boşluğu DEĞİŞTİRMEZ" />
                      <Num label="Ek kalıp silindiri + kanal" unit="mm" value={inp.kalipEkstraRound} onChange={set("kalipEkstraRound")} step={0.5} note="Yukarıdakinden farklı: boşluğa (aCoreLV) İLAVE, gerçek bir radyal katman. Nüve-AG boşluğu ile AG radyal arasında ayrı bir katman varsa buraya gir. 0 = yok" />
                      <Num label="AG-YG bariyer/sarma kalınlığı" unit="mm" value={inp.hvLvWrap} onChange={set("hvLvWrap")} step={0.5} note="AG-YG boşluğunun ne kadarı bariyer (kalanı iki kanala eşit bölünür)" />
                      <Num label="Başlangıç barası payı" unit="mm" value={inp.leadStartLV} onChange={set("leadStartLV")} step={0.5} note="0 = modellenmiyor; elle girilen pay" />
                      <Num label="Çıkış barası + PSP payı" unit="mm" value={inp.leadEndLV} onChange={set("leadEndLV")} step={0.5} note="0 = modellenmiyor; elle girilen pay" />
                    </> )}
                  </>
                )}

                {panel === "nuve" && (
                  <>
                    <SubHeader>Nüve / Bobin Şekli</SubHeader>
                    <Sel label="Kesit şekli" value={inp.coreShape} onChange={set("coreShape")} options={[{ v: "round", t: "Yuvarlak" }, { v: "oval", t: "Oval (uzatılmış)" }]} />
                    <Num label={inp.coreShape === "oval" ? "Dar uzunluk (d)" : "Çekirdek dairesi d"} unit="mm" value={inp.d} onChange={set("d")} note={inp.coreShape === "oval" ? "Yuvarlak uçların çapı" : ""} />
                    {inp.coreShape === "oval" && (
                      <Num label="Geniş uzunluk" unit="mm" value={inp.ovalGenis} onChange={set("ovalGenis")} note="Dar uzunluk + düz kısım. Geniş < dar girilirse düz kısım 0 kabul edilir" />
                    )}

                    <SubHeader>Nüve Paketi</SubHeader>
                    <Sel label="Kesit simetrisi" value={inp.coreSym} onChange={set("coreSym")}
                         options={[{ v: "sim", t: "Simetrik" }, { v: "asim", t: "Asimetrik (baralı taraf az kademeli)" }]}
                         note="Bara geçen (AG) tarafta, bara kalınlığına yer açmak için daha az kademe dizilir" />
                    {inp.coreSym === "asim" ? ( <>
                      <Sel label="AG tarafı kademe sayısı" value={inp.nStepsAG} onChange={(v) => set("nStepsAG")(+v)} options={[3, 4, 5, 6].map((n) => ({ v: n, t: `${n} kademe (yarım kesit)` }))} />
                      <Sel label="YG tarafı kademe sayısı" value={inp.nStepsYG} onChange={(v) => set("nStepsYG")(+v)} options={[3, 4, 5, 6].map((n) => ({ v: n, t: `${n} kademe (yarım kesit)` }))} />
                    </> ) : (
                      <Sel label="Basamak sayısı" value={inp.nSteps} onChange={(v) => set("nSteps")(+v)} options={[5, 7, 9, 11].map((n) => ({ v: n, t: `${n} basamak` }))} />
                    )}
                    <Txt label="Kademe genişlikleri (elle)" value={inp.stepWidthsManual} onChange={set("stepWidthsManual")}
                         note={`Geniş→dar, virgülle: "200,180,160,140,120". Boşsa formülden (10mm yuvarlanmış) türetilir. Asimetrikte AG tarafı listenin ilk (en geniş) N tanesini kullanır — YG'deki fazladan dar kademe otomatik düşer, tıpkı üretim tablondaki gibi`} />
                    <Num label="Net kesit (elle, son çare)" unit="mm²" value={inp.AnetOverride} onChange={set("AnetOverride")} step={100}
                         note="0 = kademe modelinden (yukarıdaki genişlikler + sac kalınlığına göre laminasyon yuvarlaması ile) otomatik" />
                    <SubHeader>Step-Lap & Takozlar</SubHeader>
                    <Sel label="Birleşim tipi" value={inp.stepLapJoint} onChange={set("stepLapJoint")}
                         options={[{ v: "steplap", t: "Step-lap" }, { v: "normal", t: "Normal (bindirmeli mitred)" }]}
                         note="Step-lap birleşimde P0 yapı faktörü ~%12–15, I0 uyartım faktörü ~%40 düşer" />
                    {inp.stepLapJoint === "steplap" && ( <>
                      <Sel label="Step-lap kademesi" value={inp.stepLapN} onChange={(v) => set("stepLapN")(+v)} options={[3, 5, 7].map((n) => ({ v: n, t: `${n} step-lap` }))}
                           note="Kayıp, kademe sayısı azaldıkça artar (7 < 5 < 3)" />
                      <Sel label="Sac dizimi" value={inp.stepLapSheets} onChange={(v) => set("stepLapSheets")(+v)}
                           options={[{ v: 1, t: "Tek sac (1)" }, { v: 2, t: "Çift sac (2)" }]}
                           note="Tek sac dizimi daha iyi yapı faktörü verir; 3×2 = 3 step-lap çift sac" />
                      <Num label="Step-lap kaydırma" unit="mm" value={inp.stepLapShift} onChange={set("stepLapShift")} step={0.5}
                           note="Birleşme noktalarındaki grup kayması (çizimde gösterilir; kayıp etkisi birleşim tipiyle modellenir)" />
                    </>)}
                    <Num label="Alt takoz boyu" unit="mm" value={inp.takozAlt} onChange={set("takozAlt")} step={1}
                         note="Bobin altındaki tahta takoz. 0 girilirse pencere boyu, boyun mesafesi (cy) ile hesaplanır" />
                    <Num label="Üst takoz boyu" unit="mm" value={inp.takozUst} onChange={set("takozUst")} step={1}
                         note="Bobin üstündeki tahta takoz. Alt+üst girilirse pencere boyu = inşa boyu + alt + üst" />
                    <Num label="Sıkıştırma demiri (presbant)" unit="mm" value={inp.presBarT} onChange={set("presBarT")} step={1}
                         note="0 = çizimde gösterilmez. Sadece Nüve (Karşıdan Görünüm) çiziminde görsel — ağırlık/hacim hesabına girmez" />
                    <Num label="Dikey tij sayısı" unit="adet" value={inp.tieRodN} onChange={set("tieRodN")}
                         note="0 = çizimde gösterilmez. Alt/üst sıkıştırma demirini birbirine bağlayan tijler (görsel, presbant>0 gerektirir)" />
                    <Num label="Dikey tij çapı" unit="mm" value={inp.tieRodD} onChange={set("tieRodD")} step={1} />
                    <SubHeader>Pencere Ölçüleri (isteğe bağlı elle)</SubHeader>
                    <Num label="İç pencere boyu (elle)" unit="mm" value={inp.LLoverride} onChange={set("LLoverride")} step={5}
                         note="0 = otomatik (inşa boyu + takoz/boyun). Elle girilirse nüve ağırlığı, yağ yüksekliği vb. buna göre; gerekenden küçükse ihlal uyarısı verir" />
                    <Num label="İç pencere eni (elle)" unit="mm" value={inp.winWoverride} onChange={set("winWoverride")} step={5}
                         note="0 = otomatik. Elle girilirse bacak aralığı CL = eni + bacak genişliği olur; bobinler arası boşluk (AWF) yeniden hesaplanır, faz–faz mesafesinin altına düşerse ihlal verir. Ort./Dış pencere ölçüleri bunlardan türer" />
                    {!CORE_MATS[inp.coreMat] && ( <>
                      <Num label="Özel sac kalınlığı" unit="mm" value={inp.lamTManual} onChange={set("lamTManual")} step={0.01}
                           note="Bilgi/görünüm amaçlı — hesapta kalınlığın etkisi dolgu faktörü (ksf) üzerinden girilir: 0.23 ve altı için ~0.965, 0.27–0.30 için ~0.97" />
                      <Num label="Özel dolgu faktörü (ksf)" unit="" value={inp.ksf} onChange={set("ksf")} step={0.001} />
                      <Num label="Özel özgül kayıp" unit="W/kg" value={inp.wSpManual} onChange={set("wSpManual")} step={0.01} />
                      <Num label="Özel özgül VA" unit="VA/kg" value={inp.VAspManual} onChange={set("VAspManual")} step={0.1} />
                      <Num label="Yapı faktörü (kbf)" unit="" value={inp.kbf} onChange={set("kbf")} step={0.01} />
                    </>)}
                    <Num label="Köşe katsayısı (kcorn)" unit="" value={inp.kcorn} onChange={set("kcorn")} step={0.005} />
                    <Num label="B üst sınırı" unit="T" value={inp.Bmax} onChange={set("Bmax")} step={0.01} />

                    <SubHeader>Elektriksel Boşluklar</SubHeader>
                    {inp.coreShape === "oval" && (
                      <p className="text-[10px] py-1" style={{ color: STEEL }}>
                        Oval modda Nüve–AG ve AG–YG boşlukları Sargılar sekmesindeki
                        "Radyal Yapı Detayları" alanlarından (geniş/dar yön ayrı) alınır.
                      </p>
                    )}
                    <Chk label="Boşlukları otomatik türet" value={inp.autoGeom} onChange={set("autoGeom")} note="Um sınıfına göre IEC tablolarından" />
                    {!inp.autoGeom && ( <>
                      {inp.coreShape !== "oval" && ( <>
                        <Num label="Nüve–AG mesafesi" unit="mm" value={inp.aCoreLV} onChange={set("aCoreLV")} />
                        <Num label="AG–YG kanalı" unit="mm" value={inp.gHVLV} onChange={set("gHVLV")} />
                      </>)}
                      <Num label="Faz–faz mesafesi (AWF)" unit="mm" value={inp.cpp} onChange={set("cpp")} note="Bobinler arası boşluk — radyal tablodaki AWF budur" />
                      <Num label="Boyun mesafesi (cy)" unit="mm" value={inp.cy} onChange={set("cy")} />
                      <Num label="Kenar payı (edge)" unit="mm" value={inp.edge} onChange={set("edge")} />
                      <Num label="Tank–sargı (cts)" unit="mm" value={inp.cts} onChange={set("cts")} />
                      <Num label="Tank–bacak (ctl)" unit="mm" value={inp.ctl} onChange={set("ctl")} />
                      <Num label="Üst yalıtım (hE)" unit="mm" value={inp.hE} onChange={set("hE")} />
                      <Num label="Alt takoz (hG)" unit="mm" value={inp.hG} onChange={set("hG")} />
                      <Num label="Gaz yastığı yük. (hgas)" unit="mm" value={inp.hgas} onChange={set("hgas")} />
                    </>)}
                    <Num label="Gradyan limiti (elle, ops.)" unit="K" value={inp.gOverride} onChange={set("gOverride")} note="0 = dtw − 0.8·dto" />
                  </>
                )}

                {panel === "sogutma" && (
                  <>
                    <SubHeader>Yağ & Isıl</SubHeader>
                    <Sel label="Yağ tipi" value={inp.oilType} onChange={set("oilType")} options={Object.keys(OILS).map((k) => ({ v: k, t: k }))} />
                    {OILS[inp.oilType] && (
                      <p className="text-[10px] py-1" style={{ color: STEEL }}>
                        ρ={OILS[inp.oilType].rho} g/cm³ · {OILS[inp.oilType].tip}
                        {OILS[inp.oilType].standart ? ` · ${OILS[inp.oilType].standart}` : ""}
                        {OILS[inp.oilType].pourC != null && (
                          <> · akma noktası {OILS[inp.oilType].pourC}°C{inp.tminAmb < OILS[inp.oilType].pourC && (
                            <b style={{ color: BAD }}> — min. ortam ({inp.tminAmb}°C) akma noktasının altında, yağ akışkanlığını kaybedebilir!</b>
                          )}</>
                        )}
                      </p>
                    )}
                    <Num label="Ortam sıcaklığı (ta)" unit="°C" value={inp.ta} onChange={set("ta")} />
                    <Num label="Min. ortam (tminAmb)" unit="°C" value={inp.tminAmb} onChange={set("tminAmb")} />
                    <Num label="Yağ üst sıcaklık artışı (dto)" unit="K" value={inp.dto} onChange={set("dto")} />
                    <Num label="Sargı sıcaklık artışı (dtw)" unit="K" value={inp.dtw} onChange={set("dtw")} />
                    <Num label="Doldurma sıcaklığı (tFill)" unit="°C" value={inp.tFill} onChange={set("tFill")} />
                    {inp.exp === "depo" && ( <>
                      <Num label="Konservatör çapı" unit="mm" value={inp.consD} onChange={set("consD")} step={10} note="0 = otomatik (çizimde 400mm varsayılan gösterilir). Sadece 'Genleşme Deposu' çizimini besler, ağırlık/maliyete girmez" />
                      <Num label="Konservatör boyu" unit="mm" value={inp.consL} onChange={set("consL")} step={10} note="0 = otomatik (kapasite ≈ 3×Vcons kuralından türetilir)" />
                    </>)}

                    <Num label="Tank sac kalınlığı" unit="mm" value={inp.tankPlateT} onChange={set("tankPlateT")} step={0.5}
                         note="0 = 5mm varsayılan. Tank ağırlığı (Gtank) ve dolayısıyla yağ hacminin bir kısmı buna bağlı" />
                    <Num label="Dalga duvar gelişmiş yüzey çarpanı" unit="" value={inp.paintDevMult} onChange={set("paintDevMult")} step={0.1}
                         note="Boyanacak alan hesabında dalga duvarın kıvrımdan gelen ek yüzeyi için. Varsayılan 1 = basit (2×derinlik×yükseklik); gerçek geometriye göre kalibre edilmelidir" />
                    {inp.cool === "rad" && <Num label="Radyatör panel boya alanı" unit="m²/panel" value={inp.radPanelArea} onChange={set("radPanelArea")} step={0.1} />}
                    <SubHeader>Kaçak / Ek Kayıplar</SubHeader>
                    <Chk label="Kaçak kayıpları otomatik" value={inp.autoEmp} onChange={set("autoEmp")} />
                    {!inp.autoEmp && ( <>
                      <Num label="Tank kaçak kaybı" unit="W" value={inp.Ptank} onChange={set("Ptank")} />
                      <Num label="Buşing kaçak kaybı" unit="W" value={inp.Pbush} onChange={set("Pbush")} />
                      <Num label="Uç bağlantı kaybı" unit="W" value={inp.Plead} onChange={set("Plead")} />
                    </>)}

                    <SubHeader>Soğutma Donanımı</SubHeader>
                    {inp.cool === "fin" ? ( <>
                      <Chk label="Dalga duvar genişliği otomatik" value={inp.finAuto} onChange={set("finAuto")} />
                      {!inp.finAuto && <Num label="Dalga duvar genişliği" unit="mm" value={inp.finD} onChange={set("finD")} step={10} />}
                      <Num label="Dalga adımı (pitch)" unit="mm" value={inp.finPitch} onChange={set("finPitch")} />
                      <Num label="Sac kalınlığı" unit="mm" value={inp.finT} onChange={set("finT")} step={0.1} />
                      <Sel label="Dalga sayısı hesap yöntemi" value={inp.finSizeMode} onChange={set("finSizeMode")}
                           options={[{ v: "oran", t: "Kaplama oranı (eski/varsayılan)" }, { v: "olcu", t: "Ölçü bazlı (çerçeve payı)" }]}
                           note="'Ölçü bazlı' seçilirse Grad/finCap sayıları değişir — üretim sayfandaki gibi her kenar (kenar boyu−2×çerçeve)/pitch ile hesaplanır" />
                      {inp.finSizeMode === "olcu" ? (
                        <Num label="Çerçeve payı" unit="mm" value={inp.finFrame} onChange={set("finFrame")} step={5} note="Panelin iki ucundaki fin içermeyen kenar payı (üretim sayfanda 80mm)" />
                      ) : (
                        <Num label="Çevre kaplama oranı" unit="" value={inp.finCover} onChange={set("finCover")} step={0.01} />
                      )}
                    </> ) : ( <>
                      <Num label="Radyatör panel gücü" unit="W" value={inp.radW} onChange={set("radW")} />
                      <Num label="Konveksiyon katsayısı (KV)" unit="" value={inp.KV} onChange={set("KV")} step={0.01} />
                      <Num label="Panel yağ hacmi" unit="L" value={inp.vRadPanel} onChange={set("vRadPanel")} step={0.01} />
                      <Num label="Panel ağırlığı" unit="kg" value={inp.radKgPanel} onChange={set("radKgPanel")} step={0.01} />
                    </>)}
                    <Num label="YG soğutma kapama oranı" unit="" value={inp.coverHV} onChange={set("coverHV")} step={0.005} />
                    <Num label="AG soğutma kapama oranı" unit="" value={inp.coverLV} onChange={set("coverLV")} step={0.005} />
                  </>
                )}

                {panel === "kademe" && (
                  <>
                    <SubHeader>Kademe (Tap) Ayarı</SubHeader>
                    <Sel label="Kademe modu" value={inp.tapMode} onChange={set("tapMode")} options={[{ v: "step", t: "Adım (±%)" }, { v: "list", t: "Gerilim listesi" }]} />
                    {inp.tapMode === "step" ? ( <>
                      <Num label="Kademe adımı" unit="oran" value={inp.tapStep} onChange={set("tapStep")} step={0.001} />
                      <Num label="Artı kademe sayısı" unit="" value={inp.tapsPlus} onChange={set("tapsPlus")} />
                      <Num label="Eksi kademe sayısı" unit="" value={inp.tapsMinus} onChange={set("tapsMinus")} />
                    </> ) : (
                      <Txt label="Gerilim listesi (V, virgülle)" value={inp.tapListStr} onChange={set("tapListStr")} />
                    )}

                    <SubHeader>Kısa Devre & Mekanik</SubHeader>
                    <Num label="AG özdirenç override" unit="Ω·mm²/m" value={inp.lvRhoOverride} onChange={set("lvRhoOverride")} step={0.0001} note="0 = malzemeye göre otomatik" />
                    <Num label="YG özdirenç override" unit="Ω·mm²/m" value={inp.hvRhoOverride} onChange={set("hvRhoOverride")} step={0.0001} note="0 = malzemeye göre otomatik" />
                    <Num label="KD süresi (tSC)" unit="s" value={inp.tSC} onChange={set("tSC")} step={0.5} />
                    <Num label="İzin verilen hoop gerilmesi" unit="kg/cm²" value={inp.sigmaMax} onChange={set("sigmaMax")} step={10} />

                    <SubHeader>Akustik Model</SubHeader>
                    <Num label="K1 (nüve sabiti)" unit="" value={inp.K1n} onChange={set("K1n")} />
                    <Num label="K2 (B katsayısı)" unit="" value={inp.K2n} onChange={set("K2n")} />
                    <Num label="K3 (nüve sabiti)" unit="" value={inp.K3n} onChange={set("K3n")} />
                    <Num label="P1 (sargı sabiti)" unit="" value={inp.P1n} onChange={set("P1n")} />
                    <Num label="P2 (güç katsayısı)" unit="" value={inp.P2n} onChange={set("P2n")} />
                    <Num label="Lw→Lp farkı" unit="dB" value={inp.dLwLp} onChange={set("dLwLp")} />
                    <Num label="Fan sayısı" unit="adet" value={inp.fanCount} onChange={set("fanCount")} note="0 = fansız (ONAN)" />
                    <Num label="Tek fan ses gücü (LWAo)" unit="dB" value={inp.fanLwa0} onChange={set("fanLwa0")} note="Fan sayısı > 0 ise etkili" />
                    <Num label="Güç faktörü (pf)" unit="" value={inp.pf} onChange={set("pf")} step={0.01} />
                    <Sel label="Eddy dağılım modeli" value={inp.eddyModel} onChange={set("eddyModel")} options={[{ v: "ortalama", t: "Ortalama (1/3)" }, { v: "tam", t: "Tam (1)" }]} />
                  </>
                )}

                {panel === "bara" && (
                  <>
                    <SubHeader>Bara (Bus Bar) Tanımı</SubHeader>
                    <Chk label="Bara hesabını dahil et" value={inp.baraEnabled} onChange={set("baraEnabled")} note="Kapatırsan bara ile ilgili hiçbir hesap/uyarı yapılmaz" />
                    {!inp.baraEnabled && (
                      <p className="text-[10px] mt-2 opacity-70" style={{ color: STEEL }}>
                        Bara hesabı kapalı — aşağıdaki alanlar ve çıktı panelindeki Bara kartı gizli.
                      </p>
                    )}
                    {inp.baraEnabled && ( <>
                      <Sel label="Hangi sargı" value={inp.baraWinding} onChange={set("baraWinding")} options={[{ v: "lv", t: "AG" }, { v: "hv", t: "YG" }]} />
                      <Sel label="Bara malzemesi" value={inp.baraMat} onChange={set("baraMat")} options={[{ v: "Cu", t: "Bakır" }, { v: "Al", t: "Alüminyum" }]} />
                      <Num label="Bara genişliği (B)" unit="mm" value={inp.baraB} onChange={set("baraB")} />
                      <Num label="Bara kalınlığı (T)" unit="mm" value={inp.baraT} onChange={set("baraT")} step={0.5} />
                      <Sel label="Paralel bara sayısı" value={inp.baraN} onChange={(v) => set("baraN")(+v)} options={[1, 2, 3].map((n) => ({ v: n, t: `${n} adet/faz` }))} />
                      <Num label="Anma akımı override" unit="A" value={inp.baraIOverride} onChange={set("baraIOverride")} note="0 = seçili sargının faz akımı" />
                      <Num label="İzin verilen sıcaklık artışı" unit="K" value={inp.baraTheta} onChange={set("baraTheta")} note="0 = üst yağ sıcaklık artışı (dto)" />
                      <Num label="İzin verilen akım yoğunluğu (J)" unit="A/mm²" value={inp.baraJ} onChange={set("baraJ")} step={0.1} note="0 = otomatik: yağ içi bara için Cu 3.5 / Al 2.8. Üreticinin bara tablosuna göre kalibre edebilirsin" />
                      <Sel label="Soğutma tipi (k2)" value={inp.baraK2Mode} onChange={set("baraK2Mode")} options={[{ v: "nonvent", t: "Havalandırmasız" }, { v: "onan", t: "Doğal yağ (ONAN)" }, { v: "onaf", t: "Zorlanmış yağ (ONAF)" }]} />
                      <Num label="Destek arası mesafe (l)" unit="mm" value={inp.baraL} onChange={set("baraL")} step={10} />
                      <Num label="Faz merkez mesafesi (d)" unit="mm" value={inp.baraD} onChange={set("baraD")} step={10} />
                      <p className="text-[10px] mt-3 opacity-70" style={{ color: STEEL }}>
                        Isıl dayanım, doğal frekans, kısa devre kuvveti ve eğilme gerilmesi standart bara
                        bağıntılarıyla hesaplanır. İzin verilen akım için kapalı form yerine yaklaşık bir akım
                        yoğunluğu kuralı kullanılır — çıktıda "yaklaşık" olarak işaretlidir.
                      </p>
                    </>)}
                  </>
                )}

                {panel === "fiyat" && (
                  <>
                    <SubHeader>Malzeme Birim Fiyatları</SubHeader>
                    <Num label="CRGO çekirdek" unit="$/kg" value={prices.fe} onChange={setP("fe")} step={0.1} />
                    <Num label="Alüminyum iletken" unit="$/kg" value={prices.al} onChange={setP("al")} step={0.1} />
                    <Num label="Bakır iletken" unit="$/kg" value={prices.cu} onChange={setP("cu")} step={0.1} />
                    <Num label="Trafo yağı" unit="$/kg" value={prices.oil} onChange={setP("oil")} step={0.05} />
                    <Num label="Tank çeliği" unit="$/kg" value={prices.steel} onChange={setP("steel")} step={0.1} />
                    <Num label="Radyatör/kanat" unit="$/kg" value={prices.rad} onChange={setP("rad")} step={0.1} />
                  </>
                )}
              </div>
            </div>

            {/* BÖLME ÇUBUĞU: fare (veya dokunma) ile sürüklenerek sol panelin genişliği
                ayarlanır. Çift tıklama varsayılan genişliğe döndürür. Sadece geniş
                ekranda görünür; dar ekranda paneller zaten alt alta diziliyor. */}
            {wide && (
              <div
                onMouseDown={startDrag}
                onTouchStart={startDrag}
                onDoubleClick={() => setLeftW(LEFT_DEF)}
                title="Sürükleyerek panel genişliğini ayarlayın (çift tıklama: varsayılan)"
                className="rounded"
                style={{
                  position: "sticky", top: "1rem", height: "calc(100vh - 2rem)",
                  cursor: "col-resize", background: LINE,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}
              >
                <div style={{ width: 2, height: 34, background: STEEL, borderRadius: 1, opacity: 0.7 }} />
              </div>
            )}

            {/* SAĞ: CANLI TASARIM ÇIKTISI — her zaman görünür, seçili girdi sekmesinden bağımsız.
                Normal sayfa akışıyla kayar (kendi scrollbar'ı yok) — yalnızca soldaki girdi
                paneli bağımsız kaydırılıyor (bkz. yukarıdaki xl:sticky sütun). */}
            <div className="flex flex-col gap-4 min-w-0">
              {manual && !manual.feasible && (
                <div className="p-3 rounded font-bold text-xs" style={{ background: BAD, color: "#fff" }}>
                  UYARI: Kısıt ihlalleri var
                  <div className="font-normal mt-1">
                    {manual.viol.map((v, i) => <div key={i}>· {v}</div>)}
                  </div>
                </div>
              )}
              {manual && manual.feasible && (
                <div className="p-2 rounded font-bold text-xs text-center" style={{ background: OK, color: "#fff" }}>
                  Tüm garanti ve kısıtlar sağlanıyor
                </div>
              )}
              {!manual && <GettingStarted onLoadExample={() => setInp(buildExample())} />}

              {manual && <DesignIdCard manual={manual} inp={inp} />}
              {manual && <ActiveOverrides manual={manual} inp={inp} />}

              {manual && <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
                <CrossSectionDraw manual={manual} />
                <CoreFrontView manual={manual} inp={inp} />
                <TankTopView manual={manual} />
                <CoolingTankView manual={manual} />
                <ExpansionView manual={manual} inp={inp} />

                <div className="p-3 border rounded flex flex-col justify-center" style={{ borderColor: LINE, background: CARD }}>
                  <p className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: COPPER }}>Özet</p>
                  <table className="w-full text-xs">
                    <tbody>
                      <TR a="Toplam malzeme maliyeti" b={manualCost != null ? `$${manualCost.toFixed(2)}` : "–"} tone={COPPER} />
                      <TR a="Aktif kısım ağırlığı (nüve+iletken)" b={manual ? `${(manual.Gfe + manual.Gcu).toFixed(0)} kg` : "–"} />
                      <TR a="Toplam trafo ağırlığı" b={manual ? `${(manual.Gfe + manual.Gcu + manual.Goil + manual.Gtank + manual.Grad).toFixed(0)} kg` : "–"} />
                      <TR a="P0 hesap / garanti" b={manual ? `${manual.P0.toFixed(0)} W` : "–"} c={`${inp.P0g} W`} />
                      <TR a="Pk hesap / garanti" b={manual ? `${manual.Pk.toFixed(0)} W` : "–"} c={`${inp.Pkg} W`} />
                      <TR a="Uk hesap / garanti" b={manual ? `%${manual.Z.toFixed(2)}` : "–"} c={`%${inp.Zg}`} />
                      <TR a="İndüksiyon B" b={manual ? `${manual.B.toFixed(3)} T` : "–"} />
                      <TR a="Ovallik oranı (nüve/AG/YG)" b={manual ? `${fmt(manual.ovalityCore, 2)} / ${fmt(manual.ovalityLV, 2)} / ${fmt(manual.ovalityHV, 2)}` : "–"} c={manual && manual.ovalityCore <= 1.001 ? "yuvarlak" : "genis/dar"} />
                      {manual && manual.paintArea != null && <TR a="Boyanacak alan" b={`${fmt(manual.paintArea, 1)} m²`} />}
                    </tbody>
                  </table>
                </div>
              </div>}

              {manual && <RadialTable manual={manual} />}

              {manual && (
                <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
                  <SectionCard title="Elektriksel Özet">
                    <TR a="Bağlantı grubu" b={manual.group} />
                    <TR a="V1 (faz)" b={`${fmt(manual.V1ph, 0)} V`} />
                    <TR a="V2 (faz)" b={`${fmt(manual.V2ph, 1)} V`} />
                    <TR a="I1 hat / faz" b={`${fmt(manual.I1L, 2)} A`} c={`${fmt(manual.I1ph, 2)} A`} />
                    <TR a="I2 hat / faz" b={`${fmt(manual.I2L, 2)} A`} c={`${fmt(manual.I2ph, 2)} A`} />
                    <TR a="V / tur" b={`${fmt(manual.Vt, 4)} V`} />
                    <TR a="AG tur (T2)" b={`${inp.T2}`} />
                    <TR a="YG tur (nominal / maks kademe)" b={`${manual.T1r}`} c={`${manual.T1max}`} />
                    <TR a="Maks. oran hatası" b={`%${fmt(manual.maxRatioErr, 3)}`} />
                  </SectionCard>

                  <SectionCard title="Kademe (Tap) Tablosu">
                    <tr><td className="pb-1 text-[10px]" style={{ color: STEEL }}>Hat V</td><td className="pb-1 text-right text-[10px]" style={{ color: STEEL }}>Tur</td><td className="pb-1 text-right text-[10px] pl-3" style={{ color: STEEL }}>Hata %</td></tr>
                    {manual.taps.map((tp, i) => (
                      <TR key={i} a={`${fmt(tp.uL, 0)} V`} b={`${tp.t}`} c={`%${fmt(tp.err, 3)}`} />
                    ))}
                  </SectionCard>

                  <SectionCard title="Nüve">
                    <TR a="Kesit şekli" b={manual.flatLen > 0 ? "Oval (obround)" : "Yuvarlak"} />
                    {manual.flatLen > 0 && <TR a="Dar (ana kademe) / Geniş (toplam paket)" b={`${fmt(manual.dCore, 0)} mm`} c={`${fmt(manual.dCore + manual.flatLen, 0)} mm`} />}
                    {manual.flatLen > 0 && <TR a="Düz kısım uzunluğu" b={`${fmt(manual.flatLen, 0)} mm`} />}
                    <TR a="Uç dairesi (d)" b={`${manual.dCore} mm`} />
                    {manual.coreSym === "asim" && <TR a="Kesit" b="Asimetrik" c={`AG ${inp.nStepsAG} / YG ${inp.nStepsYG} kademe`} />}
                    <TR a="Net kesit (Anet)" b={`${fmt(manual.Anet, 0)} mm²`}
                        c={inp.AnetOverride > 0 ? `tamamen elle (hesap: ${fmt(manual.AnetAuto, 0)})` : manual.stepWidthsManualOn ? "elle kademe genişlikleri + sac yuvarlaması" : ""} />
                    <TR a="Ana kademe genişliği (Wmax)" b={`${manual.Wmax} mm`} />
                    <TR a="Pencere yüksekliği (LL)" b={`${fmt(manual.LL, 0)} mm`} />
                    <TR a="Bacak eksen aralığı (CL)" b={`${fmt(manual.CL, 0)} mm`} />
                    <TR a="Nüve yüksekliği (≈)" b={`${fmt(manual.coreH, 0)} mm`} />
                    <TR a="Nüve genişliği (≈)" b={`${fmt(manual.coreW, 0)} mm`} />
                    <TR a="Nüve ağırlığı (Gfe)" b={`${fmt(manual.Gfe, 0)} kg`} />
                    <TR a="Özgül kayıp (kullanılan)" b={manual.wSpUsed != null ? `${fmt(manual.wSpUsed, 3)} W/kg` : "–"} />
                    <TR a="Sac kalınlığı" b={manual.lamT != null ? `${manual.lamT} mm` : "elle"} />
                    <TR a="Birleşim / uyartım faktörü (Kexc)" b={manual.stepLap ? "Step-lap" : "Normal"} c={fmt(manual.Kexc, 2)} />
                    <TR a="Boşta akım (I0)" b={`%${fmt(manual.I0, 2)}`} />
                  </SectionCard>

                  <SectionCard title={`AG Sargısı (LV) — ${matLabel(manual.lvMat)}`}>
                    <TR a="Tur / kesit" b={`${inp.T2}`} c={`${fmt(manual.A2, 1)} mm²`} />
                    <TR a="Akım yoğunluğu" b={`${fmt(manual.d2, 2)} A/mm²`} />
                    <TR a="İç Ø / Dış Ø (uç dairesi)" b={`${fmt(manual.DlvI, 0)} mm`} c={`${fmt(manual.DlvO, 0)} mm`} />
                    <TR a="Radyal kalınlık" b={`${fmt(manual.W2r, 1)} mm`} c={inp.lvRadyal > 0 ? `elle (hesap: ${fmt(manual.W2rAuto, 1)})` : ""} />
                    <TR a="Radyal döküm" b={inp.lvType === "foil"
                        ? `${inp.T2}×(${inp.lvFoilT}+${inp.i2})×${inp.kComp} + ${inp.nd2}×${inp.wd2} kanal`
                        : `${manual.lvLay} kat×${inp.lvType === "round" ? inp.lvDiaIns : inp.lvTi} + ${manual.lvLay - 1}×${inp.i2} izol + ${inp.nd2}×${inp.wd2} kanal`}
                        c={`= ${fmt(manual.W2rAuto, 1)} mm`} />
                    <TR a="İnşa / Mekanik boy" b={`${fmt(manual.hIns2, 0)} mm`} c={`${fmt(manual.hMek2, 0)} mm`} />
                    <TR a="Manyetik boy" b={`${fmt(manual.hMan2, 0)} mm`} />
                    <TR a="Katman / kat başı tur" b={`${manual.lvLay}`} c={`${manual.lvTpl}`} />
                    <TR a="Ort. sarım uzunluğu" b={`${fmt(manual.len2, 1)} m`} />
                    <TR a="Direnç (R2, 75°C)" b={`${fmt(manual.R2 * 1000, 3)} mΩ`} />
                    <TR a="İletken ağırlığı (Gcu2)" b={`${fmt(manual.Gcu2, 0)} kg`} />
                  </SectionCard>

                  <SectionCard title={`YG Sargısı (HV) — ${matLabel(manual.hvMat)}`}>
                    <TR a="Tur (nom/maks) / kesit" b={`${manual.T1r}/${manual.T1max}`} c={`${fmt(manual.A1, 1)} mm²`} />
                    <TR a="Akım yoğunluğu" b={`${fmt(manual.d1, 2)} A/mm²`} />
                    <TR a="İç Ø / Dış Ø (uç dairesi)" b={`${fmt(manual.DhvI, 0)} mm`} c={`${fmt(manual.DhvO, 0)} mm`} />
                    <TR a="Radyal kalınlık" b={`${fmt(manual.W1r, 1)} mm`} c={inp.hvRadyal > 0 ? `elle (hesap: ${fmt(manual.W1rAuto, 1)})` : ""} />
                    <TR a="Radyal döküm" b={`${manual.hvLay} kat×${inp.hvType === "round" ? inp.hvDiaIns : inp.hvTi} + ${manual.hvLay - 1}×${inp.i1lay} izol + ${inp.nd1}×${inp.wd1} kanal`}
                        c={`= ${fmt(manual.W1rAuto, 1)} mm`} />
                    <TR a="İnşa / Mekanik boy" b={`${fmt(manual.hIns1, 0)} mm`} c={`${fmt(manual.hMek1, 0)} mm`} />
                    <TR a="Manyetik boy" b={`${fmt(manual.hMan1, 0)} mm`} />
                    <TR a="Katman / kat başı tur" b={`${manual.hvLay}`} c={`${manual.hvTpl}`} />
                    <TR a="Ort. sarım uzunluğu" b={`${fmt(manual.len1, 1)} m`} />
                    <TR a="Direnç (R1, 75°C)" b={`${fmt(manual.R1 * 1000, 3)} mΩ`} />
                    <TR a="İletken ağırlığı (Gcu1)" b={`${fmt(manual.Gcu1, 0)} kg`} />
                  </SectionCard>

                  <SectionCard title="Kayıplar (75°C)">
                    <TR a="AG bakır/al kaybı (P2R)" b={`${fmt(manual.P2R, 0)} W`} />
                    <TR a="YG bakır/al kaybı (P1R)" b={`${fmt(manual.P1R, 0)} W`} />
                    <TR a="AG eddy kaybı (We2)" b={`${fmt(manual.We2, 0)} W`} />
                    <TR a="YG eddy kaybı (We1)" b={`${fmt(manual.We1, 0)} W`} />
                    <TR a="Dağınık kayıp (Pstray)" b={`${fmt(manual.Pstray, 0)} W`} />
                    <TR a="Toplam yük kaybı (Pk)" b={`${fmt(manual.Pk, 0)} W`} tone={manual.Pk > inp.Pkg * 1.15 ? BAD : OK} />
                    <TR a="Boşta kayıp (P0)" b={`${fmt(manual.P0, 0)} W`} tone={manual.P0 > inp.P0g * 1.15 ? BAD : OK} />
                    <TR a="Toplam kayıp (Pk+P0)" b={`${fmt(manual.Pk + manual.P0, 0)} W`} />
                  </SectionCard>

                  <SectionCard title="Empedans & Kısa Devre">
                    <TR a="Reaktans (X) / Direnç (Rpct)" b={`%${fmt(manual.X, 2)}`} c={`%${fmt(manual.Rpct, 2)}`} />
                    <TR a="Empedans (Uk / garanti)" b={`%${fmt(manual.Z, 2)}`} c={`%${inp.Zg}`} />
                    <TR a="Gerilim regülasyonu" b={`%${fmt(manual.reg, 2)}`} />
                    <TR a="KD akımı Isc (AG/YG, RMS)" b={`${fmt(manual.Isc2, 0)} A`} c={`${fmt(manual.Isc1, 0)} A`} />
                    <TR a="KD tepe akımı (AG/YG, asimetrik)" b={`${fmt(manual.IscPeak2, 0)} A`} c={`${fmt(manual.IscPeak1, 0)} A`} />
                    <TR a="Asimetri çarpanı (K√2, X/R'den)" b={`${fmt(manual.kFactor, 2)}`} />
                    <TR a="KD akım yoğunluğu (AG/YG)" b={`${fmt(manual.J2, 1)} A/mm²`} c={`${fmt(manual.J1, 1)} A/mm²`} />
                    <TR a="KD sıcaklığı (AG/YG)" b={`${fmt(manual.th2, 0)}°C`} c={`${fmt(manual.th1, 0)}°C`} tone={(manual.th2 > manual.scLimLV || manual.th1 > manual.scLimHV) ? BAD : OK} />
                    <TR a="KD sıcaklık limiti (AG/YG)" b={`${manual.scLimLV}°C`} c={`${manual.scLimHV}°C`} />
                    <TR a="Hoop gerilmesi (AG/YG)" b={`${fmt(manual.hoop2, 0)} kg/cm²`} c={`${fmt(manual.hoop1, 0)} kg/cm²`} tone={(manual.hoop2 > manual.hoopLimLV || manual.hoop1 > manual.hoopLimHV) ? BAD : OK} />
                  </SectionCard>

                  <SectionCard title="Isıl Gradyan & Ebatlar">
                    <TR a="YG / AG gradyanı" b={`${fmt(manual.g1, 1)} K`} c={`${fmt(manual.g2, 1)} K`} tone={Math.max(manual.g1, manual.g2) > manual.gLimit ? BAD : OK} />
                    <TR a="Gradyan limiti" b={`${fmt(manual.gLimit, 1)} K`} />
                    <TR a="Sargı+boşluk boyu (LL)" b={`${fmt(manual.LL, 0)} mm`} />
                    <TR a="Bacak merkez mesafesi (CL)" b={`${fmt(manual.CL, 0)} mm`} />
                    <TR a="Tank iç boy / en" b={`${fmt(manual.TL, 0)} mm`} c={`${fmt(manual.TW, 0)} mm`} />
                    <TR a="Yağ yüksekliği / tank yük." b={`${fmt(manual.Hoil, 0)} mm`} c={`${fmt(manual.TH, 0)} mm`} />
                  </SectionCard>

                  <SectionCard title="Soğutma / Yağ / Tank">
                    <TR a="Soğutma tipi" b={inp.cool === "fin" ? "Dalga duvarlı" : "Radyatörlü"} />
                    {inp.cool === "fin" ? ( <>
                      <TR a="Dalga sayısı / genişliği" b={`${manual.finN}`} c={`${manual.finDUsed} mm`} />
                      <TR a="Uzun/kısa kenar payı (×2)" b={`${manual.finNLong}`} c={`${manual.finNShort}`} />
                      <TR a="Hesap yöntemi" b={manual.finSizeMode === "olcu" ? "Ölçü bazlı" : "Kaplama oranı"} c={manual.finSizeMode === "olcu" ? `çerçeve ${fmt(manual.finFrame, 0)}mm` : `oran ${manual.finCoverUsed}`} />
                      <TR a="Soğutma kapasitesi / marj" b={`${fmt(manual.finCap, 0)} W`} c={manual.coolMargin != null ? `%${fmt(manual.coolMargin, 1)}` : "–"} tone={manual.coolMargin != null && manual.coolMargin < 0 ? BAD : OK} />
                    </> ) : ( <>
                      <TR a="Radyatör panel sayısı" b={`${manual.nRad}`} />
                    </>)}
                    <TR a="Soğutucu ağırlığı (Grad)" b={`${fmt(manual.Grad, 0)} kg`} />
                    <TR a="Yağ hacmi (Voil)" b={`${fmt(manual.Voil, 0)} L`} />
                    <TR a="Yağ ağırlığı (Goil)" b={`${fmt(manual.Goil, 0)} kg`} c={manual.oilInfo ? `ρ=${manual.oilInfo.rho} g/cm³` : ""} />
                    <TR a="Tank ağırlığı (Gtank)" b={`${fmt(manual.Gtank, 0)} kg`} c={`${fmt(manual.tankPlateT, 1)}mm sac`} />
                    {inp.exp === "gaz" && <TR a="Basınç artışı (dP)" b={manual.dP != null ? `${fmt(manual.dP, 2)} kg/cm²` : "–"} tone={manual.dP > 0.5 ? BAD : OK} />}
                    {inp.exp === "depo" && <TR a="Genleşme hacmi (Vcons)" b={manual.Vcons != null ? `${fmt(manual.Vcons, 1)} L` : "–"} />}
                    <TR a="Boyanacak alan (toplam)" b={`${fmt(manual.paintArea, 1)} m²`} c={`zarf ${fmt(manual.paintAreaEnvelope, 1)} + ek ${fmt(manual.paintAreaFin + manual.paintAreaCons, 1)}`} />
                  </SectionCard>

                  <SectionCard title="Gürültü (Ses)">
                    <TR a="Nüve / sargı ses gücü" b={`${fmt(manual.LwCore, 1)} dB`} c={`${fmt(manual.LwWind, 1)} dB`} />
                    {manual.LWAFan != null && <TR a={`Fan sesi (${manual.fanCount} adet)`} b={`${fmt(manual.LWAFan, 1)} dB`} />}
                    <TR a="Toplam ses gücü (LwA, %100 yük)" b={`${fmt(manual.LwA, 1)} dB`} />
                    <TR a="Ses basıncı (LpA) / garanti" b={`${fmt(manual.LpA, 1)} dB`} c={inp.LPAg > 0 ? `${inp.LPAg} dB` : "–"} tone={manual.LpaOK === false ? BAD : OK} />
                    <tr><td className="pb-1 pt-1 text-[10px]" style={{ color: STEEL }}>Yük</td><td className="pb-1 pt-1 text-right text-[10px]" style={{ color: STEEL }}>LwA (dB)</td><td className="pb-1 pt-1 text-right text-[10px]" style={{ color: STEEL }}>LpA (dB)</td></tr>
                    {manual.noiseByLoad.map((n, i) => (
                      <TR key={i} a={`%${(n.k * 100).toFixed(0)} yük`} b={`${fmt(n.LwA, 1)}`} c={`${fmt(n.LpA, 1)}`} />
                    ))}
                    <p className="text-[9px] mt-1" style={{ color: STEEL }}>LWA(sargı) = P1 + P2·log(kVA) + 40·log(I/Ir) — yük arttıkça sargı sesi belirgin artar (katsayı 40 olduğu için %125 yükte ~+3.9 dB).</p>
                  </SectionCard>

                  <SectionCard title="Verim Tablosu (pf sabit)">
                    <tr><td className="pb-1 text-[10px]" style={{ color: STEEL }}>Yük</td><td className="pb-1 text-right text-[10px]" style={{ color: STEEL }}>Verim (%)</td></tr>
                    {manual.eff.map((e, i) => (
                      <TR key={i} a={`%${(e.k * 100).toFixed(0)} yük`} b={`%${fmt(e.eta, 3)}`} />
                    ))}
                  </SectionCard>

                  <SectionCard title="Ağırlık & Maliyet Dökümü">
                    <TR a="Nüve (Gfe) × fiyat" b={`${fmt(manual.Gfe, 0)} kg`} c={costFe != null ? `$${costFe.toFixed(0)}` : "–"} />
                    <TR a={`AG iletken (${matLabel(manual.lvMat)}) × fiyat`} b={`${fmt(manual.Gcu2, 0)} kg`} c={costLVcond != null ? `$${costLVcond.toFixed(0)}` : "–"} />
                    <TR a={`YG iletken (${matLabel(manual.hvMat)}) × fiyat`} b={`${fmt(manual.Gcu1, 0)} kg`} c={costHVcond != null ? `$${costHVcond.toFixed(0)}` : "–"} />
                    <TR a="Yağ (Goil) × fiyat" b={`${fmt(manual.Goil, 0)} kg`} c={costOil != null ? `$${costOil.toFixed(0)}` : "–"} />
                    <TR a="Tank (Gtank) × fiyat" b={`${fmt(manual.Gtank, 0)} kg`} c={costSteel != null ? `$${costSteel.toFixed(0)}` : "–"} />
                    <TR a="Soğutucu (Grad) × fiyat" b={`${fmt(manual.Grad, 0)} kg`} c={costRad != null ? `$${costRad.toFixed(0)}` : "–"} />
                    <TR a="TOPLAM MALİYET" b="" c={manualCost != null ? `$${manualCost.toFixed(2)}` : "–"} tone={COPPER} />
                  </SectionCard>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <WeightCostPie title="Ağırlık Dağılımı" unit=" kg" items={[
                      { label: "Nüve", v: manual.Gfe, color: "#5C6C7C" },
                      { label: "AG iletken", v: manual.Gcu2, color: "#B45309" },
                      { label: "YG iletken", v: manual.Gcu1, color: "#B91C1C" },
                      { label: "Yağ", v: manual.Goil, color: "#7DA6C9" },
                      { label: "Tank", v: manual.Gtank, color: "#2B3644" },
                      { label: "Soğutucu", v: manual.Grad, color: "#1F7A5C" },
                    ]} />
                    {manualCost != null && (
                      <WeightCostPie title="Maliyet Dağılımı" unit="$" items={[
                        { label: "Nüve", v: costFe, color: "#5C6C7C" },
                        { label: "AG iletken", v: costLVcond, color: "#B45309" },
                        { label: "YG iletken", v: costHVcond, color: "#B91C1C" },
                        { label: "Yağ", v: costOil, color: "#7DA6C9" },
                        { label: "Tank", v: costSteel, color: "#2B3644" },
                        { label: "Soğutucu", v: costRad, color: "#1F7A5C" },
                      ]} />
                    )}
                  </div>

                  {manual.bara && (
                    <SectionCard title={`Bara (Bus Bar) — ${manual.bara.winding}, ${matLabel(manual.bara.mat)}`}>
                      <TR a="Boyut / paralel sayı" b={`${inp.baraB}×${inp.baraT} mm`} c={`${manual.bara.n} adet/faz`} />
                      <TR a="Anma akımı (bara)" b={`${fmt(manual.bara.Irated, 0)} A`} />
                      <TR a="İzin verilen akım (yaklaşık*)" b={`${fmt(manual.bara.Iperm, 0)} A`} tone={manual.bara.permOK ? OK : BAD} />
                      <TR a="Akım yoğunluğu (kullanılan / gereken)" b={`${fmt(manual.bara.J, 2)} A/mm²`} c={`${fmt(manual.bara.Jreq, 2)} A/mm²`} />
                      <TR a="KD akımı (RMS / tepe)" b={`${fmt(manual.bara.IscRms, 0)} A`} c={`${fmt(manual.bara.IscPeak, 0)} A`} />
                      <TR a="KD sonrası sıcaklık / limit" b={`${fmt(manual.bara.thetaSC, 0)}°C`} c={`${manual.bara.scLim}°C`} tone={manual.bara.scOK ? OK : BAD} />
                      <TR a="Doğal frekans (fn)" b={`${fmt(manual.bara.fn, 0)} Hz`} tone={manual.bara.freqOK ? OK : BAD} />
                      <TR a="KD kuvveti / eğilme gerilmesi" b={`${fmt(manual.bara.F, 0)} kg`} c={`${fmt(manual.bara.fs, 0)} kg/cm²`} tone={manual.bara.stressOK ? OK : BAD} />
                      <TR a="Gerilme limiti" b={`${manual.bara.stressLim} kg/cm²`} />
                    </SectionCard>
                  )}
                  {manual.bara && (
                    <p className="text-[10px] opacity-60 md:col-span-2" style={{ color: STEEL }}>
                      * İzin verilen akım, kapalı bir form yerine akım yoğunluğu kuralıyla hesaplanır: yağa daldırılmış trafo içi bara varsayımıyla Cu 3.5 / Al 2.8 A/mm² (Bara sekmesindeki J alanından kalibre edilebilir). Diğer bara satırları standart bağıntılardan gelir.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {mode === "optimizasyon" && (
          <div className="flex flex-col gap-4 max-w-3xl">
            <div className="p-4 border rounded" style={{ borderColor: LINE, background: CARD }}>
              <p className="text-sm font-bold mb-2">Maliyet Optimizasyonu (Grid Search)</p>
              <p className="text-xs text-gray-600 mb-4">
                Belirttiğiniz fiyatlar üzerinden, nüve çapı (d) ve AG sarım sayısı (T2)
                değiştirilerek garanti değerlerini sağlayan en düşük maliyetli tasarım aranır.
                Nüve/bobin şekli (yuvarlak/oval) ve AG/YG malzemesi mevcut girdilerden sabit alınır.
              </p>
              <button
                onClick={running ? () => { cancelRef.current = true; } : runOptimize}
                className="px-4 py-2 rounded text-white text-xs font-bold w-full transition-colors"
                style={{ background: running ? BAD : OK }}
              >
                {running ? `İptal Ediliyor... / Aranıyor (%${prog.toFixed(0)})` : "Optimizasyonu Başlat"}
              </button>
            </div>
            {optOut && (
              <div className="p-4 border rounded" style={{ borderColor: LINE, background: CARD }}>
                <p className="text-sm font-bold mb-2">Sonuçlar ({optOut.totalFound} uygun tasarım bulundu)</p>
                {optOut.totalFound > 0 ? (
                  <div className="flex flex-col gap-2">
                    {optOut.top.map((item, idx) => (
                      <button
                        key={idx}
                        onClick={() => loadToManual(item)}
                        className={`text-left p-2 border rounded text-xs hover:bg-blue-50 bg-gray-50 transition-colors`}
                      >
                        <div className="flex justify-between font-bold">
                          <span>#{idx + 1} - Maliyet: ${item.cost.toFixed(2)}</span>
                          <span style={{ color: COPPER }}>Seç ve Tasarımı Görüntüle</span>
                        </div>
                        <div className="grid grid-cols-4 mt-1 text-gray-600 gap-2">
                          <span>d: {item.d} mm</span>
                          <span>T2: {item.T2} tur</span>
                          <span>P0: {item.res.P0.toFixed(0)} W</span>
                          <span>Pk: {item.res.Pk.toFixed(0)} W</span>
                          <span>Uk: %{item.res.Z.toFixed(2)}</span>
                          <span>B: {item.res.B.toFixed(3)} T</span>
                          <span>Ağırlık: {(item.res.Gfe + item.res.Gcu + item.res.Gtank + item.res.Goil).toFixed(0)} kg</span>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs" style={{ color: BAD }}>
                    <p className="font-bold mb-1">Uygun tasarım bulunamadı — denenen {optOut.tried} adayın elenme nedenleri:</p>
                    {optOut.fail && (
                      <p className="mb-1" style={{ color: STEEL }}>
                        {[
                          optOut.fail.P0 > 0 && `P0 garantisi aşıldı: ${optOut.fail.P0}`,
                          optOut.fail.Pk > 0 && `Pk garantisi aşıldı: ${optOut.fail.Pk}`,
                          optOut.fail.Z > 0 && `Z toleransı dışı: ${optOut.fail.Z}`,
                          optOut.fail.B > 0 && `B sınır dışı: ${optOut.fail.B}`,
                          optOut.fail.kisit > 0 && `kısıt ihlali: ${optOut.fail.kisit}`,
                          optOut.fail.hata > 0 && `hesap hatası: ${optOut.fail.hata}`,
                        ].filter(Boolean).join(" · ") || "neden kaydedilmedi"}
                      </p>
                    )}
                    {optOut.topViol && optOut.topViol.length > 0 && (
                      <div style={{ color: STEEL }}>
                        <p className="font-bold text-[10px] uppercase tracking-wider">En sık ihlaller</p>
                        {optOut.topViol.map(([v, n], i) => <div key={i} className="text-[11px]">· {v} — {n} adayda</div>)}
                      </div>
                    )}
                    <p className="mt-1" style={{ color: STEEL }}>
                      Bir aday tüm sekmelerdeki KISITLARIN tamamını (bara, pencere, hoop, sığma…) ve İsterler'deki
                      P0/Pk/Z garantilerini birlikte sağlamak zorunda. Yukarıdaki en sık nedeni giderin (örn. garanti
                      değerlerini tasarıma göre güncelleyin veya ilgili kısıtı gevşetin) ve tekrar deneyin.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
