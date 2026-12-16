import { describe, it, expect } from "vitest";
import * as E from "../src/engine/index.js";

describe("Ecodesign (AB 548/2014, 2019/1783)", () => {
  it("standart Um seçimi", () => {
    expect(E.ecoUmOf(400)).toBe(1.1);
    expect(E.ecoUmOf(15800)).toBe(17.5);
    expect(E.ecoUmOf(20000)).toBe(24);
    expect(E.ecoUmOf(31500)).toBe(36);
    expect(E.ecoUmOf(34500)).toBe(36);
  });

  it("Tablo I.1 satır değerleri (Tier 2 ve Tier 1)", () => {
    const t2 = E.ecodesignLimits({ S: 1000, U1: 20000, U2: 400, tier: "tier2" });
    expect(t2.scope).toBe("medium");
    expect(t2.special).toBe(false);
    expect(t2.PkMax).toBe(7600);
    expect(t2.P0Max).toBe(693);
    const t1 = E.ecodesignLimits({ S: 1000, U1: 20000, U2: 400, tier: "tier1" });
    expect(t1.PkMax).toBe(10500);
    expect(t1.P0Max).toBe(770);
  });

  it("satırlar arasında doğrusal ara değer", () => {
    const l = E.ecodesignLimits({ S: 900, U1: 20000, U2: 400 });
    expect(l.PkMax).toBeCloseTo((6000 + 7600) / 2, 6);
    expect(l.P0Max).toBeCloseTo((585 + 693) / 2, 6);
  });

  it("Tablo I.3a düzeltmesi: 36 kV sargı → Pk +%10, P0 +%15", () => {
    const l = E.ecodesignLimits({ S: 630, U1: 33000, U2: 400 });
    expect(l.UmHV).toBe(36);
    expect(l.special).toBe(true);
    expect(l.PkMax).toBeCloseTo(4600 * 1.1, 6);
    expect(l.P0Max).toBeCloseTo(540 * 1.15, 6);
    const lv = E.ecodesignLimits({ S: 630, U1: 20000, U2: 6300 });
    expect(lv.special).toBe(true);
  });

  it("3150 kVA üstü büyük güç: en düşük PEI (Tablo I.7)", () => {
    const l = E.ecodesignLimits({ S: 5000, U1: 31500, U2: 15800 });
    expect(l.scope).toBe("large");
    expect(l.PEImin).toBe(99.548);
    expect(E.ecodesignLimits({ S: 5000, U1: 31500, U2: 15800, tier: "tier1" }).PEImin).toBe(99.483);
    expect(E.ecodesignLimits({ S: 4500, U1: 31500, U2: 400 }).PEImin).toBeCloseTo((99.532 + 99.548) / 2, 6);
    expect(E.ecodesignLimits({ S: 1000, U1: 66000, U2: 400 }).scope).toBe("large");
  });

  it("PEI formülü (ONAN): 1 − 2·√(P0·Pk)/Sr", () => {
    expect(E.peakEfficiencyIndex(5000, 5000, 47000)).toBeCloseTo((1 - (2 * Math.sqrt(5000 * 47000)) / 5e6) * 100, 9);
    const a = E.ecodesignAssess(E.ecodesignLimits({ S: 5000, U1: 31500, U2: 15800 }), 5000, 47000);
    expect(a.ok).toBe(false);
    const b = E.ecodesignAssess(E.ecodesignLimits({ S: 5000, U1: 31500, U2: 15800 }), 2500, 30000);
    expect(b.ok).toBe(true);
  });

  it("kapalı ve kapsam dışı durumlar", () => {
    expect(E.ecodesignLimits({ S: 1000, U1: 20000, U2: 400, tier: "off" }).scope).toBe("off");
    expect(E.ecodesignLimits({ S: 10, U1: 690, U2: 400 }).scope).toBe("small");
    expect(E.ecodesignAssess(E.ecodesignLimits({ S: "", U1: 20000, U2: 400 }), 1, 1).ok).toBe(null);
    const l = E.ecodesignLimits({ S: 1000, U1: 20000, U2: 400, umHV: 36 });
    expect(l.UmHV).toBe(36);
    expect(l.special).toBe(true);
  });

  it("ecodesignCheck tasarım ve garanti değerlerini ayrı değerlendirir", () => {
    const inp = { S: 1000, U1: 20000, U2: 400, P0g: 690, Pkg: 7600, ecoTier: "tier2" };
    const c = E.ecodesignCheck(inp, { P0: 700, Pk: 7000 });
    expect(c.req.ok).toBe(true);
    expect(c.design.ok).toBe(false);
    expect(c.design.okP0).toBe(false);
    expect(c.design.okPk).toBe(true);
  });
});

describe("TOC", () => {
  const r = { Gfe: 100, Gcu2: 10, Gcu1: 10, Goil: 50, Gtank: 40, Grad: 0, lvMat: "Al", hvMat: "Cu", P0: 1000, Pk: 10000 };
  it("TOC = malzeme + A·P0 + B·Pk", () => {
    const p = { ...E.PRICE_DEFAULTS, capA: 8, capB: 2 };
    expect(E.totalOwnershipCost(r, p)).toBeCloseTo(E.materialCost(r, p) + 8 * 1000 + 2 * 10000, 9);
    expect(E.tocEnabled(p)).toBe(true);
    expect(E.tocEnabled(E.PRICE_DEFAULTS)).toBe(false);
    expect(E.totalOwnershipCost(r, E.PRICE_DEFAULTS)).toBe(E.materialCost(r, E.PRICE_DEFAULTS));
  });
  it("A ve B katsayıları", () => {
    const { A, B, PV } = E.capitalisation({ energyPrice: 0.1, years: 25, rate: 0.06, loadFactor: 0.5 });
    expect(PV).toBeCloseTo((1 - Math.pow(1.06, -25)) / 0.06, 9);
    expect(A).toBeCloseTo((0.1 * 8760 * PV) / 1000, 9);
    expect(B).toBeCloseTo(A * 0.25, 9);
    expect(E.capitalisation({ energyPrice: 0.1, years: 10, rate: 0, loadFactor: 1 }).PV).toBe(10);
  });
  it("optimizasyon TOC'a göre sıralar", () => {
    const ex = E.buildExample();
    const p = { ...E.PRICE_DEFAULTS, capA: 10, capB: 2, optBy: "toc" };
    const out = E.runGridSearch(ex, p);
    expect(out.by).toBe("toc");
    expect(out.top.length).toBeGreaterThan(0);
    for (let i = 1; i < out.top.length; i++) expect(out.top[i].toc).toBeGreaterThanOrEqual(out.top[i - 1].toc);
    for (const c of out.top) expect(typeof c.eco === "boolean" || c.eco === null).toBe(true);
  });
  it("proje dosyası yeni fiyat alanlarını denetler", () => {
    const txt = JSON.stringify({ app: E.PROJECT_APP, schema: 1, inp: { ecoTier: "tier9" }, prices: { capA: 5, capB: -1, optBy: "x" } });
    const p = E.parseProject(txt);
    expect(p.prices.capA).toBe(5);
    expect(p.prices.capB).toBe(0);
    expect(p.prices.optBy).toBe("cost");
    expect(p.inp.ecoTier).toBe("tier2");
  });
});
