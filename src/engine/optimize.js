/* Izgara araması (grid search) optimizasyonu — saf fonksiyon, arayüz kodu yok.
 * Çekirdek çapı d (±%15, 5 mm adım) ve AG sipir sayısı T2 (±%25, 1 adım)
 * taranır; garantileri ve tüm kısıtları sağlayan adaylar ham malzeme
 * maliyetine veya (prices.optBy === "toc") toplam sahip olma maliyetine göre
 * sıralanır. Her adayın Ecodesign sonucu da eklenir (eleme yapılmaz). Hem ana iş parçacığında hem Web Worker'da
 * çalışabilir.
 *
 * onProgress(yüzde)  : her `progressEvery` adımda bir çağrılır (isteğe bağlı)
 * isCancelled()      : true dönerse tarama durur ve o ana kadarki sonuç döner */
import { mround } from "./materials.js";
import { computeDesign } from "./computeDesign.js";
import { materialCost, totalOwnershipCost } from "./cost.js";
import { ecodesignCheck } from "./ecodesign.js";
import { getLang } from "../i18n/index.js";

export function optimizeRange(inp) {
  const dStart = mround(inp.d * 0.85, 5);
  const dEnd = mround(inp.d * 1.15, 5);
  const t2Start = Math.max(1, Math.round(inp.T2 * 0.75));
  const t2End = Math.round(inp.T2 * 1.25);
  return { dStart, dEnd, dStep: 5, t2Start, t2End, total: ((dEnd - dStart) / 5 + 1) * (t2End - t2Start + 1) };
}

const shorten = (v) => (v.length > 55 ? v.slice(0, 55) + "…" : v);

/* En sık ihlaller, arayüzün o anki dilinde: [mesaj, adet] listesi */
export function topViolations(out) {
  if (!out.topViolAt || out.lang === getLang()) return out.topViol;
  return out.topViol.map(([text, n], j) => {
    const { d, T2, i } = out.topViolAt[j];
    const v = computeDesign({ ...out.inp, d, T2, AnetOverride: 0, winWoverride: 0 }).viol[i];
    return [v ? shorten(v) : text, n];
  });
}

export function runGridSearch(inp, prices, { onProgress, isCancelled, progressEvery = 15, keep = 10 } = {}) {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const { dStart, dEnd, t2Start, t2End, total } = optimizeRange(inp);
  const valid = [];
  let tried = 0;
  let cancelled = false;
  const fail = { P0: 0, Pk: 0, Z: 0, B: 0, kisit: 0, hata: 0 };
  const violCounts = {}, violAt = {};

  outer:
  for (let d = dStart; d <= dEnd; d += 5) {
    for (let T2 = t2Start; T2 <= t2End; T2++) {
      tried++;
      if (onProgress && tried % progressEvery === 0) onProgress((tried / total) * 100);
      if (isCancelled && isCancelled()) { cancelled = true; break outer; }
      // d taranırken tek bir tasarıma bağlı elle geometri değerleri (net kesit,
      // pencere eni) serbest bırakılır — yoksa her aday aynı sabit değerle
      // tutarsızlaşır ve hiçbir aday geçemez. Diğer elle alanlar korunur.
      const testInp = { ...inp, d, T2, AnetOverride: 0, winWoverride: 0 };
      let res;
      try {
        res = computeDesign(testInp);
      } catch {
        fail.hata++;
        continue;
      }
      const okP0 = res.P0 <= inp.P0g * (1 + (inp.P0Tol ?? 0.15));
      const okPk = res.Pk <= inp.Pkg * (1 + (inp.PkTol ?? 0.15));
      const okZ = Math.abs(res.Z - inp.Zg) <= inp.Zg * (inp.Ztol ?? 0.10);
      const okB = res.B <= inp.Bmax && res.B >= 1.2;
      if (okP0 && okPk && okZ && okB && res.feasible) {
        const eco = ecodesignCheck(testInp, res).design;
        valid.push({ d, T2, res, cost: materialCost(res, prices), toc: totalOwnershipCost(res, prices), eco: eco ? eco.ok : null });
      } else {
        if (!okP0) fail.P0++;
        if (!okPk) fail.Pk++;
        if (!okZ) fail.Z++;
        if (!okB) fail.B++;
        if (!res.feasible) {
          fail.kisit++;
          for (const [i, v] of res.viol.entries()) {
            const key = shorten(v);
            violCounts[key] = (violCounts[key] || 0) + 1;
            violAt[key] ??= { d, T2, i };
          }
        }
      }
    }
  }
  const byToc = prices.optBy === "toc";
  valid.sort((a, b) => (byToc ? a.toc - b.toc : a.cost - b.cost));
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const topViol = Object.entries(violCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return {
    top: valid.slice(0, keep),
    time: t1 - t0,
    totalFound: valid.length,
    tried,
    total,
    cancelled,
    fail,
    topViol,
    // Her ihlalin görüldüğü ilk aday: dil değişince mesaj buradan yeniden üretilir
    topViolAt: topViol.map(([key]) => violAt[key]),
    lang: getLang(),
    // Optimizasyonun hangi girdiyle yapıldığı saklanır; isterler sonradan
    // değişirse arayüz sonucu "eski" olarak işaretleyebilir.
    inp,
    by: byToc ? "toc" : "cost",
  };
}
