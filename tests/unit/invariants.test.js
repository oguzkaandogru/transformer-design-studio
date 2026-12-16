import { describe, it, expect } from "vitest";
import * as E from "../../src/engine/index.js";

describe("computeDesign on buildExample() — physics invariants", () => {
  const ex = E.buildExample();
  const r = E.computeDesign(ex);

  it("buildExample() produces a feasible baseline design with no violations", () => {
    expect(r.viol).toEqual([]);
    expect(r.feasible).toBe(true);
  });

  it("B equals Vt / (4.44 * f * Anet) using the engine's mm^2 -> m^2 unit conversion", () => {
    const AnetM2 = r.Anet * 1e-6; // r.Anet is in mm^2
    const expectedB = r.Vt / (4.44 * ex.f * AnetM2);
    expect(r.B).toBeCloseTo(expectedB, 10);

    // Also close to exact sinusoidal constant sqrt(2)*pi = 4.44288... within 0.1%
    const exactSinusoidalB = r.Vt / (Math.SQRT2 * Math.PI * ex.f * AnetM2);
    expect(Math.abs(r.B - exactSinusoidalB) / exactSinusoidalB).toBeLessThan(0.001);
  });

  it("Vt equals LV phase voltage divided by T2", () => {
    // buildExample() uses Dyn11: LV is Star-connected (yn), so V2ph = U2 / sqrt(3)
    const expectedV2ph = ex.U2 / Math.sqrt(3);
    expect(r.V2ph).toBeCloseTo(expectedV2ph, 8);
    expect(r.Vt).toBeCloseTo(r.V2ph / ex.T2, 10);
  });

  it("turns ratio T1r / T2 is consistent with U1 / U2 and Dyn connection (and 3-phase VA balance)", () => {
    expect(ex.group).toMatch(/^Dyn/);
    // Delta HV: V1ph = U1; Star LV: V2ph = U2 / sqrt(3) => ideal phase turns ratio = sqrt(3) * U1 / U2
    expect(r.V1ph).toBeCloseTo(ex.U1, 8);
    const idealTurnsRatio = (Math.sqrt(3) * ex.U1) / ex.U2;
    const actualTurnsRatio = r.T1r / ex.T2;

    // Integer rounding of T1r changes T1r / T2 by at most 0.5 / T2
    expect(Math.abs(actualTurnsRatio - idealTurnsRatio)).toBeLessThanOrEqual(0.5 / ex.T2 + 1e-12);
    expect(r.maxRatioErr).toBeLessThanOrEqual(0.5);

    // Dyn5 has the same Delta-HV / Star-LV phase voltage ratio
    const rDyn5 = E.computeDesign({ ...ex, group: "Dyn5" });
    expect(rDyn5.T1r / ex.T2).toBeCloseTo(actualTurnsRatio, 10);

    // Apparent power balance across both windings: 3 * Vph * Iph = S (in VA)
    expect(3 * r.V1ph * r.I1ph).toBeCloseTo(ex.S * 1000, 6);
    expect(3 * r.V2ph * r.I2ph).toBeCloseTo(ex.S * 1000, 6);
  });

  /* Genuine invariant limitation for non-Dyn vector groups:
   * src/engine/computeDesign.js stores `r.group = group` (UI only offers Dyn11 / Dyn5)
   * and unconditionally computes `r.V1ph = U1` and `r.V2ph = U2 / Math.sqrt(3)`.
   * When `group` is set to `"Yyn0"` (Star HV / Star LV) on buildExample() (U1=30000 V,
   * U2=15000 V, T2=296), the physical phase turns ratio should be U1 / U2 = 2.0 (T1r = 592),
   * whereas computeDesign still returns V1ph = 30000 V, T1r = 1025, T1r / T2 = 3.4628. */
  it.skip("turns ratio adapts to non-Dyn connection groups such as Yyn0 (fails: computeDesign hardcodes Delta-HV / Star-LV)", () => {
    const rYyn0 = E.computeDesign({ ...ex, group: "Yyn0" });
    const idealYynRatio = ex.U1 / ex.U2; // 2.0 for Star-Star
    expect(Math.abs(rYyn0.T1r / ex.T2 - idealYynRatio)).toBeLessThanOrEqual(0.5 / ex.T2 + 1e-12);
  });

  it("load loss Pk is at least the 3-phase I^2*R ohmic sum and equals I^2*R + eddy + stray losses", () => {
    const p1Ohmic = 3 * r.I1ph ** 2 * r.R1;
    const p2Ohmic = 3 * r.I2ph ** 2 * r.R2;
    const i2rSum = p1Ohmic + p2Ohmic;

    expect(r.P1R).toBeCloseTo(p1Ohmic, 8);
    expect(r.P2R).toBeCloseTo(p2Ohmic, 8);
    expect(r.We1).toBeGreaterThan(0);
    expect(r.We2).toBeGreaterThan(0);
    expect(r.Pstray).toBeGreaterThan(0);

    expect(r.Pk).toBeGreaterThanOrEqual(i2rSum);
    expect(r.Pk).toBeGreaterThan(i2rSum);
    expect(r.Pk).toBeCloseTo(i2rSum + r.We1 + r.We2 + r.Pstray, 8);
  });

  it("percentage impedance satisfies Z^2 = X^2 + Rpct^2 with Rpct = Pk / (10 * S)", () => {
    expect(r.Rpct).toBeDefined();
    expect(r.Rpct).toBeCloseTo(r.Pk / (10 * ex.S), 10);
    expect(r.Z ** 2).toBeCloseTo(r.X ** 2 + r.Rpct ** 2, 10);
    expect(r.Z).toBeGreaterThan(r.X);
    expect(r.Z).toBeGreaterThan(r.Rpct);
  });

  it("all active, structural, cooling, and oil masses are finite and strictly positive", () => {
    for (const variant of [ex, { ...ex, cool: "rad" }, { ...ex, exp: "gaz" }]) {
      const res = E.computeDesign(variant);
      for (const field of ["Gfe", "Gcu1", "Gcu1r", "Gcu2", "Gcu", "Goil", "Gtank", "Grad"]) {
        expect(Number.isFinite(res[field]), `${field} must be finite`).toBe(true);
        expect(res[field], `${field} must be positive`).toBeGreaterThan(0);
      }
      expect(res.Gcu).toBeCloseTo(res.Gcu1 + res.Gcu2, 8);
      expect(res.Gcu1).toBeGreaterThanOrEqual(res.Gcu1r);
    }
  });
});
