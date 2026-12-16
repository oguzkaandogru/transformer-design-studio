/* İsterlerden ön tasarım önerisi.
 * Trafo Tasarım Stüdyosu — hesap motoru. Arayüz kodu içermez. */
import { mround, CORE_MATS } from "./materials.js";
import { coreSection } from "./geometry.js";
import { computeDesign } from "./computeDesign.js";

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

export { suggestPreDesign };
