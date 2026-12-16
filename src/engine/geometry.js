/* Kademeli / oval nüve kesiti ve sargı yerleşimi (saf geometri).
 * Trafo Tasarım Stüdyosu — hesap motoru. Arayüz kodu içermez. */
import { STEP_FACTORS, mround } from "./materials.js";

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

export { coreSection, windingBuild };
