/* Ana hesap motoru: tek bir tasarım girdisinden tüm sonuçlar.
 * Trafo Tasarım Stüdyosu — hesap motoru. Arayüz kodu içermez. */
import { STEP_FACTORS, ceilTo, coreMatOf, coreLossAtB, OILS, RHO75, DENS } from "./materials.js";
import { autoClearances, autoEmpirical } from "./auto.js";
import { coreSection, windingBuild } from "./geometry.js";
import { tr, msg } from "../i18n/index.js";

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
  const ksf = coreMatOf(coreMat) ? (coreMatOf(coreMat).t <= 0.23 ? 0.965 : 0.97) : inp.ksf;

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
  const lamT = coreMatOf(coreMat)?.t ?? (inp.lamTManual > 0 ? inp.lamTManual : 0);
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
  rr.push({ label: tr("Çekirdek Çapı"), addG: null, addD: null, dar: d, gen: d + flatLen, note: null });
  rr.push({ label: tr("Çekirdek–AG Boşluğu"), addG: gapG, addD: gapD, dar: darGap, gen: genGap,
            note: isOval ? tr("yön başına toplam büyüme") : tr("≈ {0}mm kalıp silindiri + {1}mm kanal (taraf başına)", r.coreLvCylinder.toFixed(1), r.coreLvDuct.toFixed(1)) });
  if (leadStartLV > 0) rr.push({ label: tr("Başlangıç Barası"), addG: startG, addD: startD, dar: darStart, gen: genStart,
            note: isOval ? tr("düz tarafa tek taraflı") : tr("elle girilen pay") });
  if (kalip > 0) rr.push({ label: tr("Kalıp Silindiri + Kanal"), addG: kalip, addD: kalip, dar: r.DlvI, gen: r.DlvI + r.flatLvI, note: tr("her iki yöne eşit") });
  rr.push({ label: tr("AG Radyal"), addG: 2 * r.W2r + lvExtraG, addD: 2 * r.W2r, dar: darLvWind, gen: genLvWind,
            note: lvExtraG > 0 ? tr("2×{0} + {1} geniş yön ek payı", r.W2r.toFixed(1), lvExtraG.toFixed(1)) : null });
  if (leadEndLV > 0) rr.push({ label: tr("Çıkış Barası + PSP / AG Dış Çap"), addG: endG, addD: endD, dar: r.DlvO, gen: r.DlvO + r.flatLvO,
            note: isOval ? tr("düz tarafa tek taraflı") : tr("elle girilen pay") });
  if (isOval) {
    const kan = Math.max(0, inp.hvLvKanal || 0), izo = Math.max(0, inp.hvAltIzol || 0);
    rr.push({ label: tr("AG–YG Arası Kanal"), addG: kan, addD: kan, dar: r.DlvO + kan, gen: r.DlvO + r.flatLvO + kan, note: null });
    rr.push({ label: tr("YG (Alt İzol. K. / İç Çap)"), addG: izo, addD: izo, dar: r.DhvI, gen: r.DhvI + r.flatHvI, note: null });
  } else {
    rr.push({ label: tr("AG–YG Arası Kanal 1"), addG: 2 * r.hvLvDuct1, addD: 2 * r.hvLvDuct1, dar: r.DlvO + 2 * r.hvLvDuct1, gen: r.DlvO + 2 * r.hvLvDuct1, note: null });
    rr.push({ label: tr("AG Üst İzolasyon (bariyer)"), addG: 2 * r.hvLvWrap, addD: 2 * r.hvLvWrap, dar: r.DlvO + 2 * r.hvLvDuct1 + 2 * r.hvLvWrap, gen: r.DlvO + 2 * r.hvLvDuct1 + 2 * r.hvLvWrap, note: null });
    rr.push({ label: tr("AG–YG Arası Kanal 2 / YG İç Çap"), addG: 2 * r.hvLvDuct2, addD: 2 * r.hvLvDuct2, dar: r.DhvI, gen: r.DhvI, note: null });
  }
  rr.push({ label: tr("YG Radyal K. / YG Dış Çap"), addG: 2 * r.W1r + hvExtraG, addD: 2 * r.W1r, dar: r.DhvO, gen: r.DhvO + r.flatHvO,
            note: hvExtraG > 0 ? tr("2×{0} + {1} geniş yön ek payı", r.W1r.toFixed(1), hvExtraG.toFixed(1)) : null });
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

  const wSp = coreMatOf(coreMat) ? coreLossAtB(coreMat, r.B) : wSpManual;
  const VAsp = coreMatOf(coreMat) ? coreMatOf(coreMat).va : VAspManual;
  const kbfUsed = coreMatOf(coreMat)?.kbf ?? kbf;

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
  r.hgas = hgas;
  r.gLimit = gOverride > 0 ? gOverride : dtw - 0.8 * dto;

  const Ac1 = (2 + 2 * nd1) * Lm1 * ((r.hMek1 + edge) / 1000) * 3 * coverHV;
  const Ac2 = (2 + 2 * nd2) * Lm2 * ((r.hMek2 + edge) / 1000) * 3 * coverLV;

  r.g1 = 0.075 * ((r.P1R + r.We1) / Ac1) ** 0.75;
  r.g2 = 0.095 * ((r.P2R + r.We2) / Ac2) ** 0.75;

  const oil = (typeof oilType === "string" && Object.prototype.hasOwnProperty.call(OILS, oilType) ? OILS[oilType] : null) || OILS["Mineral yağ (genel, IEC 60296)"];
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
    // Nair Denk. 13.4–13.5 (Ek A.1.10 çözümlü örnek): ortalama yağ sıcaklığı
    // T2 = Ta(maks) + 0.8·Δθyağ;  ΔV = α·Voil·(T2 − Tdolum)
    const dV = oil.alpha * r.Voil * (ta + 0.8 * dto - tFill);
    // Yağ genleşmesi gaz hacmini tamamen tüketiyorsa basınç sınırsızdır.
    r.P2abs = Number.isNaN(V1g - dV) ? NaN : V1g - dV > 0 ? ((1 * V1g) / (273 + tFill)) * ((273 + ta + dto) / (V1g - dV)) : Infinity;
    r.dP = r.P2abs - 1;
  } else if (exp === "depo") {
    const dV = oil.alpha * r.Voil * (ta + dto - tminAmb);
    r.Vcons = 1.25 * dV;
    r.Goil += r.Vcons * 0.4 * oil.rho;
  }

  // Tank sac kalınlığı — girilebilir; boşsa 5 mm kabul edilir.
  const tankPlateT = inp.tankPlateT > 0 ? inp.tankPlateT : 5;
  const wSide = (2 * (r.TW / 1000 + r.TL / 1000) * (r.TH / 1000) * 7850 * tankPlateT) / 1000;
  r.tankPlateT = tankPlateT;
  r.Gtank = wSide * (1 + 225 / 213) + (exp === "depo" ? 0.8 * (r.Vcons ?? 0) : 0);

  /* ---- BOYANACAK ALAN (m²) ----
   * Tank zarfı (4 duvar + üst kapak + taban) düz yüzey olarak hesaplanır.
   * Dalga duvarlı (cool="fin") modda, kıvrımdan gelen EK gelişmiş yüzey de
   * eklenir: kapasite hesabında kullanılan "2×finD×finH×finN" terimi temel
   * alınıp elle ayarlanabilen bir çarpanla (paintDevMult) ölçeklenir. Varsayılan
   * 1 basit iki yüzeyli kabuldür; kesin bir standart formül değildir, gerçek dalga
   * profiline göre kullanıcı belirler. */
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
  // Payda sıfır veya negatifse (J²·t ≥ k) iletken kısa devre süresi içinde
  // erime/sınırsız ısınma bölgesindedir: sonuç ∞ kabul edilir ki sınır
  // kontrolü bunu yakalasın (eskiden negatif °C üretip "uygun" görünüyordu).
  // Nair Denk. 14.2 (Cu: 235, k=106000) ve 14.3 (Al: 225, k=45700) — IEC 60076-5
  const scT = (J, kSC, mat) => {
    const den = kSC / (J * J * tSC) - 1;
    const c = mat === "Cu" ? 235 : 225;
    if (Number.isNaN(den)) return NaN;
    return den > 0 ? th0 + (2 * (th0 + c)) / den : Infinity;
  };

  r.Isc2 = (r.I2ph * 100) / r.Z; r.J2 = r.Isc2 / r.A2; r.th2 = scT(r.J2, kSCLV, lvMat);
  r.Isc1 = (r.I1ph * 100) / r.Z; r.J1 = r.Isc1 / r.A1; r.th1 = scT(r.J1, kSCHV, hvMat);

  // Nair Denk. 14.5–14.6: σ = β·I²·Rdc / (hw·ez²), β "bakır için" verilmiştir.
  // Kısa devre kuvveti iletkenin özdirencine bağlı değildir; Rdc yalnızca
  // amper-sarım/kesit oranını taşıdığı için alüminyumda direnç, bakır
  // özdirencine ölçeklenmiş eşdeğer dirençle kullanılır (mühendislik kabulü).
  const cuEq = (rho) => RHO75.Cu / rho;
  r.hoop2 = (0.031 * r.I2ph ** 2 * r.R2 * cuEq(rhoLV) * 1e5) / (r.Z ** 2 * r.hMek2);
  r.hoop1 = (0.031 * r.I1ph ** 2 * r.R1 * cuEq(rhoHV) * 1e5) / (r.Z ** 2 * r.hMek1);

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
    r.viol.push(tr("Pencere boyu elle {0} mm < gereken {1} mm (inşa boyu + takoz/boyun)", r.LL.toFixed(0), r.LLmin.toFixed(0)));
  if (inp.winWoverride > 0 && r.AWF < cpp - 0.01)
    r.viol.push(tr("Pencere eni elle girildi: bobinler arası boşluk {0} mm < faz–faz mesafesi {1} mm", r.AWF.toFixed(1), cpp));
  if (r.P0 > P0g * (1 + (inp.P0Tol ?? 0.15)))
    r.viol.push(tr("P0 = {0} W > {1} W +%{2} tolerans", r.P0.toFixed(0), P0g, ((inp.P0Tol ?? 0.15) * 100).toFixed(0)));
  if (r.Pk > Pkg * (1 + (inp.PkTol ?? 0.15)))
    r.viol.push(tr("Pk = {0} W > {1} W +%{2} tolerans", r.Pk.toFixed(0), Pkg, ((inp.PkTol ?? 0.15) * 100).toFixed(0)));
  // IEC 60076-1 Tablo 1: Uk ≥ %10 için ±%7.5, aksi halde ±%10 (ana kademe).
  // iecTol açıkken girilen tolerans IEC sınırından geniş olamaz.
  const iec = inp.iecTol !== false;
  const ZtolUsed = iec ? Math.min(Ztol, Zg >= 10 ? 0.075 : 0.10) : Ztol;
  r.ZtolUsed = ZtolUsed;
  if (Math.abs(r.Z - Zg) > ZtolUsed * Zg)
    r.viol.push(tr("Uk = {0}% tolerans dışı ({1}% ±{2}%)", r.Z.toFixed(2), Zg, (ZtolUsed * 100).toFixed(1).replace(/\.0$/, "")));
  // IEC 60076-1 Tablo 1: toplam kayıp +%10 (bileşenler +%15 olsa bile)
  r.PtotLimit = (Number(P0g) + Number(Pkg)) * 1.10;
  if (iec && r.P0 + r.Pk > r.PtotLimit)
    r.viol.push(tr("Toplam kayıp {0} W > {1} W +%10 (IEC 60076-1)", (r.P0 + r.Pk).toFixed(0), (Number(P0g) + Number(Pkg)).toFixed(0)));
  if (r.B > Bmax)
    r.viol.push(`B = ${r.B.toFixed(3)} T > ${Bmax} T`);
  if (r.g1 > r.gLimit)
    r.viol.push(tr("YG gradyanı {0} K > izin {1} K", r.g1.toFixed(1), r.gLimit.toFixed(1)));
  if (r.g2 > r.gLimit)
    r.viol.push(tr("AG gradyanı {0} K > izin {1} K", r.g2.toFixed(1), r.gLimit.toFixed(1)));
  if (r.th2 > scLimLV)
    r.viol.push(Number.isFinite(r.th2) ? tr("AG KD sıcaklığı {0}°C > {1}°C ({2})", r.th2.toFixed(0), scLimLV, lvMat) : tr("AG KD sıcaklığı sınırsız: J²·t ≥ k, AG kesiti {0} s kısa devreye dayanmıyor ({1})", tSC, lvMat));
  if (r.th1 > scLimHV)
    r.viol.push(Number.isFinite(r.th1) ? tr("YG KD sıcaklığı {0}°C > {1}°C ({2})", r.th1.toFixed(0), scLimHV, hvMat) : tr("YG KD sıcaklığı sınırsız: J²·t ≥ k, YG kesiti {0} s kısa devreye dayanmıyor ({1})", tSC, hvMat));
  if (r.hoop2 > hoopLimLV)
    r.viol.push(tr("AG hoop gerilmesi {0} > {1} kg/cm² ({2})", r.hoop2.toFixed(0), hoopLimLV, lvMat));
  if (r.hoop1 > hoopLimHV)
    r.viol.push(tr("YG hoop gerilmesi {0} > {1} kg/cm² ({2})", r.hoop1.toFixed(0), hoopLimHV, hvMat));
  // IEC 60076-1 Tablo 1: oran toleransı ±%0.5 veya Uk'nın 1/10'u, hangisi küçükse
  r.ratioTol = iec ? Math.min(0.5, 0.1 * r.Z) : 0.5;
  if (r.maxRatioErr > r.ratioTol)
    r.viol.push(tr("Oran hatası {0}% > {1}%", r.maxRatioErr.toFixed(2), r.ratioTol.toFixed(2)));
  if (r.hHV > r.hIns1 - 2 * (inp.hvKenar || 0) + 1)
    r.viol.push(tr("YG sargısı inşa boyuna sığmıyor"));
  if (r.hLV > r.hIns2 - 2 * (inp.lvKenar || 0) + 1)
    r.viol.push(tr("AG sargısı inşa boyuna sığmıyor"));
  if (exp === "gaz" && r.dP > 0.5)
    r.viol.push(Number.isFinite(r.dP) ? tr("Basınç artışı {0} > 0.5 kg/cm²", r.dP.toFixed(2)) : tr("Yağ genleşmesi gaz yastığı hacmini aşıyor (basınç sınırsız)"));
  if (cool === "fin" && !finAuto && r.finCap < Ptot)
    r.viol.push(tr("Dalga duvar yetersiz ({0} W < {1} W)", r.finCap.toFixed(0), Ptot.toFixed(0)));
  if (cool === "fin" && finAuto && r.finCap < Ptot)
    r.viol.push(tr("Dalga duvar 400 mm kanatla dahi yetersiz"));
  if (r.bara && !r.bara.permOK)
    r.viol.push(tr("Bara ({0}) akım kapasitesi yetersiz: {1} A > ~{2} A (yaklaşık limit)", tr(r.bara.winding), r.bara.Irated.toFixed(0), r.bara.Iperm.toFixed(0)));
  if (r.bara && !r.bara.scOK)
    r.viol.push(tr("Bara KD sonrası sıcaklığı {0}°C > {1}°C ({2})", r.bara.thetaSC.toFixed(0), r.bara.scLim, r.bara.mat));
  if (r.bara && !r.bara.freqOK)
    r.viol.push(tr("Bara doğal frekansı {0} Hz, {1} veya {2} Hz'e (±%15) çok yakın", r.bara.fn.toFixed(0), f, 2 * f));
  if (r.bara && !r.bara.stressOK)
    r.viol.push(tr("Bara eğilme gerilmesi {0} kg/cm² > {1} kg/cm² ({2})", r.bara.fs.toFixed(0), r.bara.stressLim, r.bara.mat));

  // Tanımsız sonuç denetimi: NaN/∞ içeren bir büyüklük karşılaştırmalarda
  // "false" döndüğü için ihlal olarak görünmezdi; bunları açıkça işaretle.
  const mustBeFinite = {
    [msg("Volt/sipir")]: r.Vt, [msg("B")]: r.B, [msg("P0")]: r.P0, [msg("Pk")]: r.Pk, [msg("Uk")]: r.Z,
    [msg("AG iletken kesiti")]: r.A2, [msg("YG iletken kesiti")]: r.A1,
    [msg("AG gradyanı")]: r.g2, [msg("YG gradyanı")]: r.g1,
    [msg("Nüve ağırlığı")]: r.Gfe, [msg("AG iletken ağırlığı")]: r.Gcu2, [msg("YG iletken ağırlığı")]: r.Gcu1,
    [msg("Yağ ağırlığı")]: r.Goil, [msg("Kazan ağırlığı")]: r.Gtank,
    [msg("AG hoop gerilmesi")]: r.hoop2, [msg("YG hoop gerilmesi")]: r.hoop1,
    [msg("Soğutucu ağırlığı")]: r.Grad, [msg("Oran hatası")]: r.maxRatioErr, [msg("Gradyan sınırı")]: r.gLimit,
  };
  if (cool === "fin") mustBeFinite[msg("Dalga duvar kapasitesi")] = r.finCap;
  if (Number.isNaN(r.th2)) mustBeFinite[msg("AG KD sıcaklığı")] = r.th2;
  if (Number.isNaN(r.th1)) mustBeFinite[msg("YG KD sıcaklığı")] = r.th1;
  if (exp === "gaz" && Number.isNaN(r.dP)) mustBeFinite[msg("Basınç artışı")] = r.dP;
  for (const [label, v] of Object.entries(mustBeFinite)) {
    if (typeof v !== "number" || Number.isNaN(v) || !Number.isFinite(v))
      r.viol.push(tr("{0} hesaplanamadı ({1}) — girdileri kontrol edin", tr(label), String(v)));
  }
  if (r.A2 <= 0) r.viol.push(tr("AG iletken kesiti sıfır veya negatif — iletken ölçülerini kontrol edin"));
  if (r.A1 <= 0) r.viol.push(tr("YG iletken kesiti sıfır veya negatif — iletken ölçülerini kontrol edin"));

  r.LpaOK = LPAg > 0 ? r.LpA <= LPAg : null;
  if (r.LpaOK === false)
    r.viol.push(tr("Ses basıncı LpA {0} dB > garanti {1} dB", r.LpA.toFixed(1), LPAg));
  r.feasible = r.viol.length === 0;
  return r;
}

export { computeDesign };
