import { describe, it, expect } from "vitest";
import * as E from "../src/engine/index.js";

describe("ızgara araması", () => {
  const ex = E.buildExample();
  const out = E.runGridSearch(ex, E.PRICE_DEFAULTS);

  it("tüm aralığı tarar", () => {
    expect(out.tried).toBe(out.total);
    expect(out.cancelled).toBe(false);
  });
  it("adaylar uygun ve maliyete göre sıralı", () => {
    expect(out.top.length).toBeGreaterThan(0);
    for (const c of out.top) expect(c.res.feasible).toBe(true);
    for (let i = 1; i < out.top.length; i++) expect(out.top[i].cost).toBeGreaterThanOrEqual(out.top[i - 1].cost);
  });
  it("iptal edilince durur", () => {
    let n = 0;
    const o = E.runGridSearch(ex, E.PRICE_DEFAULTS, { isCancelled: () => ++n > 20 });
    expect(o.cancelled).toBe(true);
    expect(o.tried).toBeLessThan(o.total);
  });
});
