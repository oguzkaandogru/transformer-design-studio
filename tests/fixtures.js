/* Golden test vakaları.
 * Her vaka motorun farklı bir dalını çalıştırır (iletken tipleri, oval/asimetrik
 * nüve, soğutma ve genleşme tipleri, bara, elle geçersiz kılmalar...).
 * Vakalar motorun kendi DEFAULTS / buildExample değerlerinden türetilir; böylece
 * hiçbir gerçek projeye ait veri içermez. `E` motor modülüdür. */
export function makeFixtures(E) {
  const D = E.DEFAULTS;
  const ex = E.buildExample();
  const pre = (req) => {
    const base = { ...D, ...req };
    const out = { ...base, ...E.suggestPreDesign(base) };
    const hw = Math.round((2.65 * out.d) / 5) * 5;
    out.lvHw = hw; out.Hw = hw;
    return out;
  };
  return {
    defaults: { ...D },
    example: ex,
    "example-cu": { ...ex, lvMat: "Cu", hvMat: "Cu" },
    "example-rad": { ...ex, cool: "rad" },
    "example-gaz": { ...ex, exp: "gaz" },
    "example-duvar": { ...ex, exp: "duvar" },
    "example-fin-manual": { ...ex, finAuto: false, finD: 300 },
    "example-fin-olcu": { ...ex, finSizeMode: "olcu" },
    "example-oval-dar": { ...ex, coreShape: "oval", ovalGenis: ex.d + 60, ovalYerlesim: "dar" },
    "example-oval-genis": { ...ex, coreShape: "oval", ovalGenis: ex.d + 60, ovalYerlesim: "genis" },
    "example-asym": { ...ex, coreSym: "asim" },
    "example-nobara": { ...ex, baraEnabled: false },
    "example-bara-hv": { ...ex, baraWinding: "hv", baraMat: "Al", baraN: 2 },
    "example-manual-geom": { ...ex, autoGeom: false, autoEmp: false },
    "example-eddy-kitap": { ...ex, eddyModel: "kitap" },
    "example-taplist": { ...ex, tapMode: "list", tapListStr: "33000, 31500, 30000, 28500" },
    "example-overrides": { ...ex, AnetOverride: 800, winWoverride: 420, LLoverride: 1300, T1override: 0 },
    "example-steps": { ...ex, stepWidthsManual: "300, 280, 250, 210, 160, 100" },
    "example-fans": { ...ex, fanCount: 4 },
    "example-ester": { ...ex, oilType: Object.keys(E.OILS)[Object.keys(E.OILS).length - 1] },
    "example-hi-b": { ...ex, coreMat: Object.keys(E.CORE_MATS)[0] },
    "example-custom-core": { ...ex, coreMat: "Özel (elle gir)" },
    "pre-250kva-cu-foil": pre({ S: 250, U1: 11000, U2: 400, group: "Dyn11", P0g: 425, Pkg: 3250, Zg: 4, LPAg: 0, lvMat: "Cu", hvMat: "Cu", lvType: "foil", hvType: "round" }),
    "pre-1000kva-al-foil": pre({ S: 1000, U1: 33000, U2: 400, group: "Dyn11", P0g: 1100, Pkg: 10500, Zg: 6, LPAg: 0, lvType: "foil" }),
    "pre-2500kva-round-lv": pre({ S: 2500, U1: 20000, U2: 690, group: "Dyn11", P0g: 2500, Pkg: 22000, Zg: 6, LPAg: 0, lvType: "round" }),
    "pre-ges": pre({ S: 3150, U1: 34500, U2: 800, group: "Dyn11", P0g: 3000, Pkg: 28000, Zg: 7, LPAg: 0, gesTip: true }),
  };
}

/* Golden karşılaştırması için sonucu JSON'a güvenli biçime çevirir
 * (NaN / Infinity JSON'da yoktur). */
export function serialize(v) {
  return JSON.parse(JSON.stringify(v, (_k, x) => {
    if (typeof x === "number" && !Number.isFinite(x)) return `__${String(x)}__`;
    return x;
  }));
}
