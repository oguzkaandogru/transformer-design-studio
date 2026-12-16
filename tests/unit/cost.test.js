import { describe, it, expect } from "vitest";
import * as E from "../../src/engine/index.js";

const ZERO_PRICES = { fe: 0, al: 0, cu: 0, oil: 0, steel: 0, rad: 0 };

const scalePrices = (p, k) =>
  Object.fromEntries(Object.entries(p).map(([key, val]) => [key, val * k]));

const addPrices = (p1, p2) =>
  Object.fromEntries(Object.keys(p1).map((key) => [key, p1[key] + p2[key]]));

describe("materialCost — linearity in unit prices", () => {
  const ex = E.buildExample();
  const rAl = E.computeDesign(ex);
  const rMixed = E.computeDesign({ ...ex, lvMat: "Cu", hvMat: "Al" });

  it("returns 0 when all unit prices are 0", () => {
    expect(E.materialCost(rAl, ZERO_PRICES)).toBe(0);
    expect(E.materialCost(rMixed, ZERO_PRICES)).toBe(0);
  });

  it("is homogeneous under price scaling: cost(k * p) = k * cost(p)", () => {
    const base = E.materialCost(rAl, E.PRICE_DEFAULTS);
    expect(base).toBeGreaterThan(0);

    for (const k of [0, 0.25, 1.5, 3.7, 10]) {
      expect(E.materialCost(rAl, scalePrices(E.PRICE_DEFAULTS, k))).toBeCloseTo(k * base, 8);
      expect(E.materialCost(rMixed, scalePrices(E.PRICE_DEFAULTS, k))).toBeCloseTo(
        k * E.materialCost(rMixed, E.PRICE_DEFAULTS),
        8
      );
    }
  });

  it("is additive and satisfies superposition: cost(a*p1 + b*p2) = a*cost(p1) + b*cost(p2)", () => {
    const p1 = E.PRICE_DEFAULTS;
    const p2 = { fe: 4.1, al: 3.8, cu: 12.2, oil: 2.9, steel: 1.7, rad: 6.4 };

    expect(E.materialCost(rAl, addPrices(p1, p2))).toBeCloseTo(
      E.materialCost(rAl, p1) + E.materialCost(rAl, p2),
      8
    );

    const a = 2.3;
    const b = 0.7;
    const combined = addPrices(scalePrices(p1, a), scalePrices(p2, b));
    expect(E.materialCost(rMixed, combined)).toBeCloseTo(
      a * E.materialCost(rMixed, p1) + b * E.materialCost(rMixed, p2),
      8
    );
  });

  it("unit price basis vectors recover exact component masses and ignore unused conductor price", () => {
    const unit = (key) => ({ ...ZERO_PRICES, [key]: 1 });

    // On Al/Al buildExample(), copper price has zero weight and aluminum price weights Gcu1 + Gcu2
    expect(E.materialCost(rAl, unit("fe"))).toBeCloseTo(rAl.Gfe, 10);
    expect(E.materialCost(rAl, unit("al"))).toBeCloseTo(rAl.Gcu1 + rAl.Gcu2, 10);
    expect(E.materialCost(rAl, unit("cu"))).toBe(0);
    expect(E.materialCost(rAl, unit("oil"))).toBeCloseTo(rAl.Goil, 10);
    expect(E.materialCost(rAl, unit("steel"))).toBeCloseTo(rAl.Gtank, 10);
    expect(E.materialCost(rAl, unit("rad"))).toBeCloseTo(rAl.Grad, 10);

    // On mixed LV=Cu / HV=Al design, cu weights Gcu2 and al weights Gcu1
    expect(E.materialCost(rMixed, unit("cu"))).toBeCloseTo(rMixed.Gcu2, 10);
    expect(E.materialCost(rMixed, unit("al"))).toBeCloseTo(rMixed.Gcu1, 10);
  });
});
