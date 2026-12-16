/* Ham malzeme maliyeti ve toplam sahip olma maliyeti (TOC).
 * Trafo Tasarım Stüdyosu — hesap motoru. Arayüz kodu içermez. */

const matPriceKey = (m) => (m === "Cu" ? "cu" : "al");
const materialCost = (r, p) => r.Gfe * p.fe + r.Gcu2 * p[matPriceKey(r.lvMat)] + r.Gcu1 * p[matPriceKey(r.hvMat)] + r.Goil * p.oil + r.Gtank * p.steel + r.Grad * p.rad;

/* TOC = ilk maliyet + A·P0 + B·Pk  (A, B: para birimi / W, kayıpların bugünkü değeri).
 * İlk maliyet olarak ham malzeme maliyeti kullanılır; uygulama satış fiyatını bilmez. */
const lossCost = (r, p) => (Number(p.capA) || 0) * r.P0 + (Number(p.capB) || 0) * r.Pk;
const totalOwnershipCost = (r, p) => materialCost(r, p) + lossCost(r, p);
const tocEnabled = (p) => (Number(p.capA) || 0) > 0 || (Number(p.capB) || 0) > 0;

/* A ve B katsayıları (para birimi / W):
 *   PV = (1 − (1+i)^−n) / i           (i = 0 ise PV = n)
 *   A  = c · 8760 · PV / 1000          (boşta kayıp yıl boyu sürer)
 *   B  = A · k²                         (yük kaybı, eşdeğer yük oranının karesiyle)
 * c: enerji fiyatı (para birimi/kWh), n: yıl, i: iskonto oranı, k: eşdeğer yük oranı */
function capitalisation({ energyPrice, years, rate, loadFactor }) {
  const c = Number(energyPrice), n = Number(years), i = Number(rate), k = Number(loadFactor);
  if (!(c >= 0) || !(n > 0) || !(i >= 0) || !(k >= 0)) return { A: NaN, B: NaN, PV: NaN };
  const PV = i > 0 ? (1 - Math.pow(1 + i, -n)) / i : n;
  const A = (c * 8760 * PV) / 1000;
  return { A, B: A * k * k, PV };
}

// cur: para birimi simgesi (yalnızca gösterim; hesaba girmez)
// capA, capB: TOC kayıp katsayıları (0 = TOC kapalı); optBy: optimizasyon ölçütü
const PRICE_DEFAULTS = { fe: 2.5, al: 6.25, cu: 17.5, oil: 4, steel: 5, rad: 5, cur: "$", capA: 0, capB: 0, optBy: "cost" };
const CURRENCIES = ["$", "€", "₺", "£"];
const OPT_BY = ["cost", "toc"];

export { matPriceKey, materialCost, lossCost, totalOwnershipCost, tocEnabled, capitalisation, PRICE_DEFAULTS, CURRENCIES, OPT_BY };
