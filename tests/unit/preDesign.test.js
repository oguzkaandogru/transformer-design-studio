import { describe, it, expect } from "vitest";
import * as E from "../../src/engine/index.js";

describe("suggestPreDesign — initial design sizing", () => {
  const RATINGS_KVA = [250, 1000, 5000];

  it("returns finite positive d and integer T2 for 250, 1000, and 5000 kVA from BLANK distribution requirements", () => {
    let prevLvArea = 0;
    let prevHvArea = 0;

    for (const S of RATINGS_KVA) {
      const req = {
        ...E.BLANK,
        S,
        f: 50,
        U1: 33000,
        U2: 400,
        group: "Dyn11",
        P0g: S * 1.2,
        Pkg: S * 10,
        Zg: 6,
        LPAg: 0,
      };
      const pre = E.suggestPreDesign(req);

      expect(Number.isFinite(pre.d)).toBe(true);
      expect(pre.d).toBeGreaterThan(0);
      expect(Number.isFinite(pre.T2)).toBe(true);
      expect(pre.T2).toBeGreaterThan(0);
      expect(Number.isInteger(pre.T2)).toBe(true);

      // Conductor cross-section suggested by pre-design should be positive and grow with S
      const lvArea = pre.lvW * pre.lvT;
      const hvArea = pre.hvW * pre.hvT;
      expect(lvArea).toBeGreaterThan(prevLvArea);
      expect(hvArea).toBeGreaterThanOrEqual(prevHvArea);
      prevLvArea = lvArea;
      prevHvArea = hvArea;

      // Merged into computeDesign, produces finite positive flux density near Bseed (1.6 T)
      const r = E.computeDesign({ ...req, ...pre });
      expect(Number.isFinite(r.B)).toBe(true);
      expect(r.B).toBeGreaterThan(1.2);
      expect(r.B).toBeLessThan(1.9);
    }
  });

  it("returns finite positive d and T2 for 250, 1000, and 5000 kVA across DEFAULTS and round/foil winding types", () => {
    for (const S of RATINGS_KVA) {
      for (const windingCfg of [
        { lvType: "rect", hvType: "rect" },
        { lvType: "foil", hvType: "round" },
        { lvType: "round", hvType: "round" },
      ]) {
        const inp = { ...E.DEFAULTS, ...windingCfg, S, d: 0, lvHw: 0 };
        const pre = E.suggestPreDesign(inp);

        expect(Number.isFinite(pre.d)).toBe(true);
        expect(pre.d).toBeGreaterThan(0);
        expect(Number.isFinite(pre.T2)).toBe(true);
        expect(pre.T2).toBeGreaterThan(0);
        expect(Number.isInteger(pre.T2)).toBe(true);
      }
    }
  });
});
