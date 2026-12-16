/* AB Ecodesign kayıp sınırları — Komisyon Tüzüğü (AB) 548/2014, 2019/1783 ile
 * değişik hali. Yalnızca üç fazlı, yağlı (sıvıya daldırılmış) trafolar.
 * Trafo Tasarım Stüdyosu — hesap motoru. Arayüz kodu içermez.
 *
 * Kapsam (Madde 2, 2019/1783):
 *   orta güç  : tüm sargılar ≤ 3150 kVA ve 1.1 kV < Um ≤ 36 kV → Tablo I.1 (+ I.3a düzeltmeleri)
 *   büyük güç : bir sargı > 3150 kVA veya Um > 36 kV             → Tablo I.7 (en düşük PEI)
 * Tablo aralarındaki güçler için doğrusal ara değer alınır (tüzük metni).
 * Çift gerilimli sargılar (Tablo I.3b) ve direk tipi trafolar (Tablo I.6)
 * modellenmez. PEI formülünde soğutma gücü (Pc0, Pck) ONAN için sıfırdır. */

// Tablo I.1 — [kVA, Tier1 Pk, Tier1 P0, Tier2 Pk, Tier2 P0] (W)
const TABLE_I1 = [
  [25, 900, 70, 600, 63], [50, 1100, 90, 750, 81], [100, 1750, 145, 1250, 130],
  [160, 2350, 210, 1750, 189], [250, 3250, 300, 2350, 270], [315, 3900, 360, 2800, 324],
  [400, 4600, 430, 3250, 387], [500, 5500, 510, 3900, 459], [630, 6500, 600, 4600, 540],
  [800, 8400, 650, 6000, 585], [1000, 10500, 770, 7600, 693], [1250, 11000, 950, 9500, 855],
  [1600, 14000, 1200, 12000, 1080], [2000, 18000, 1450, 15000, 1305], [2500, 22000, 1750, 18500, 1575],
  [3150, 27500, 2200, 23000, 1980],
];

// Tablo I.7 — [MVA, Tier1 PEI %, Tier2 PEI %]
const TABLE_I7 = [
  [0.025, 97.742, 98.251], [0.05, 98.584, 98.891], [0.1, 98.867, 99.093], [0.16, 99.012, 99.191],
  [0.25, 99.112, 99.283], [0.315, 99.154, 99.32], [0.4, 99.209, 99.369], [0.5, 99.247, 99.398],
  [0.63, 99.295, 99.437], [0.8, 99.343, 99.473], [1, 99.36, 99.484], [1.25, 99.418, 99.487],
  [1.6, 99.424, 99.494], [2, 99.426, 99.502], [2.5, 99.441, 99.514], [3.15, 99.444, 99.518],
  [4, 99.465, 99.532], [5, 99.483, 99.548], [6.3, 99.51, 99.571], [8, 99.535, 99.593],
  [10, 99.56, 99.615], [12.5, 99.588, 99.64], [16, 99.615, 99.663], [20, 99.639, 99.684],
  [25, 99.657, 99.7], [31.5, 99.671, 99.712], [40, 99.684, 99.724], [50, 99.696, 99.734],
  [63, 99.709, 99.745], [80, 99.723, 99.758], [100, 99.737, 99.77], [125, 99.737, 99.78],
  [160, 99.737, 99.79], [200, 99.737, 99.797],
];

// IEC 60038 / IEC 60071 standart Um değerleri (kV)
const STD_UM = [1.1, 3.6, 7.2, 12, 17.5, 24, 36, 52, 72.5, 100, 123, 145, 170, 245, 300, 362, 420, 550, 800];

const ECO_TIERS = ["tier2", "tier1", "off"];

/* Anma gerilimi (V) için en küçük standart Um (kV). auto.js'teki umOf açıklık
 * tablosu için 36 kV'ta durur; bu sürüm 36 kV üstünü de tanır (büyük güç kapsamı). */
function ecoUmOf(volts) {
  const kv = Number(volts) / 1000;
  if (!(kv > 0)) return NaN;
  return STD_UM.find((u) => u >= kv - 1e-9) ?? kv;
}

/* Tablo satırları arasında doğrusal ara değer; uçlarda tablo sınır değeri. */
function interp(table, x, col) {
  if (x <= table[0][0]) return table[0][col];
  const last = table[table.length - 1];
  if (x >= last[0]) return last[col];
  for (let i = 1; i < table.length; i++) {
    const [x1] = table[i];
    if (x <= x1) {
      const [x0] = table[i - 1];
      const y0 = table[i - 1][col], y1 = table[i][col];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return last[col];
}

/* Peak Efficiency Index (%). Pc0 = Pck = 0 (ONAN):
 * PEI = 1 − 2·P0 / (Sr·√(P0/Pk)) = 1 − 2·√(P0·Pk) / Sr ; kPEI = √(P0/Pk) */
function peakEfficiencyIndex(S_kVA, P0, Pk) {
  if (!(S_kVA > 0) || !(P0 > 0) || !(Pk > 0)) return NaN;
  return (1 - (2 * Math.sqrt(P0 * Pk)) / (S_kVA * 1000)) * 100;
}

/* Bir kayıp çifti (P0, Pk) için sınırlar ve sonuç.
 * opts: { S (kVA), U1, U2 (V), tier, umHV, umLV (kV; 0/boş = otomatik) } */
function ecodesignLimits({ S, U1, U2, tier = "tier2", umHV = 0, umLV = 0 }) {
  if (tier === "off" || !ECO_TIERS.includes(tier)) return { scope: "off", tier };
  const s = Number(S);
  const uh = Number(umHV) > 0 ? Number(umHV) : ecoUmOf(Math.max(Number(U1), Number(U2)));
  const ul = Number(umLV) > 0 ? Number(umLV) : ecoUmOf(Math.min(Number(U1), Number(U2)));
  if (!(s > 0) || !Number.isFinite(uh) || !Number.isFinite(ul)) return { scope: "unknown", tier };
  const base = { tier, UmHV: uh, UmLV: ul, S: s };
  if (uh <= 1.1) return { ...base, scope: "small" };
  const t2 = tier === "tier2";
  if (s <= 3150 && uh <= 36) {
    // Tablo I.3a (yağlı): Um ≤ 24 kV / ≤ 3.6 kV düzeltmesiz; diğer birleşimler Pk +%10, P0 +%15
    const special = !(uh <= 24 && ul <= 3.6);
    const kPk = special ? 1.10 : 1, kP0 = special ? 1.15 : 1;
    return {
      ...base, scope: "medium", special,
      PkMax: interp(TABLE_I1, s, t2 ? 3 : 1) * kPk,
      P0Max: interp(TABLE_I1, s, t2 ? 4 : 2) * kP0,
      kPk, kP0,
    };
  }
  return { ...base, scope: "large", PEImin: interp(TABLE_I7, s / 1000, t2 ? 2 : 1) };
}

/* Sınırlara göre bir kayıp çiftini değerlendirir. */
function ecodesignAssess(lim, P0, Pk) {
  if (!lim || (lim.scope !== "medium" && lim.scope !== "large")) return { ...lim, ok: null };
  const PEI = peakEfficiencyIndex(lim.S, P0, Pk);
  if (lim.scope === "medium") {
    const okP0 = P0 <= lim.P0Max + 1e-9, okPk = Pk <= lim.PkMax + 1e-9;
    return { ...lim, P0, Pk, PEI, okP0, okPk, ok: okP0 && okPk };
  }
  return { ...lim, P0, Pk, PEI, ok: Number.isFinite(PEI) && PEI >= lim.PEImin - 1e-9 };
}

/* Girdiler ve hesap sonucu için: tasarım değerleri ve garanti (ister) değerleri. */
function ecodesignCheck(inp, r) {
  const lim = ecodesignLimits({ S: inp.S, U1: inp.U1, U2: inp.U2, tier: inp.ecoTier ?? "tier2", umHV: inp.ecoUmHV, umLV: inp.ecoUmLV });
  const design = r ? ecodesignAssess(lim, r.P0, r.Pk) : null;
  const req = ecodesignAssess(lim, Number(inp.P0g), Number(inp.Pkg));
  return { ...lim, design, req };
}

export { ECO_TIERS, STD_UM, ecoUmOf, peakEfficiencyIndex, ecodesignLimits, ecodesignAssess, ecodesignCheck };
