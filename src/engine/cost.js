/* Ham malzeme maliyeti.
 * Trafo Tasarım Stüdyosu — hesap motoru. Arayüz kodu içermez. */

const matPriceKey = (m) => (m === "Cu" ? "cu" : "al");
const materialCost = (r, p) => r.Gfe * p.fe + r.Gcu2 * p[matPriceKey(r.lvMat)] + r.Gcu1 * p[matPriceKey(r.hvMat)] + r.Goil * p.oil + r.Gtank * p.steel + r.Grad * p.rad;

// cur: para birimi simgesi (yalnızca gösterim; hesaba girmez)
const PRICE_DEFAULTS = { fe: 2.5, al: 6.25, cu: 17.5, oil: 4, steel: 5, rad: 5, cur: "$" };
const CURRENCIES = ["$", "€", "₺", "£"];

export { matPriceKey, materialCost, PRICE_DEFAULTS, CURRENCIES };
