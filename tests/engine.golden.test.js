/* Golden (altın) regresyon testi.
 * tests/golden/engine.json, motor modüllere ayrılmadan ÖNCEKİ tek dosyalık
 * sürümün çıktısıdır. Bir değişiklik bu testi bozarsa sayısal davranış
 * değişmiş demektir (sayılar son bit yuvarlamasına toleranslı karşılaştırılır,
 * bkz. fixtures.js goldenDiff): bilinçli bir model düzeltmesiyse golden dosyası
 * `npm run golden:update` ile yenilenir ve fark CHANGELOG'da açıklanır. */
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import * as E from "../src/engine/index.js";
import { makeFixtures, serialize, goldenDiff } from "./fixtures.js";

const G = JSON.parse(fs.readFileSync(new URL("./golden/engine.json", import.meta.url), "utf8"));
const F = makeFixtures(E);

describe("hesap motoru — golden sonuçlar", () => {
  for (const [name, inp] of Object.entries(F)) {
    it(name, () => {
      expect(G[name], `golden dosyasında '${name}' yok`).toBeDefined();
      const r = E.computeDesign(inp);
      const got = serialize({ inp, r, cost: E.materialCost(r, E.PRICE_DEFAULTS) });
      expect(goldenDiff(got, G[name])).toEqual([]);
    });
  }
  it("boş form", () => {
    expect(goldenDiff(serialize(E.BLANK), G.__blank)).toEqual([]);
  });
});

describe("golden karşılaştırıcısı", () => {
  it("son bit yuvarlama farkını kabul eder", () => {
    expect(goldenDiff({ a: 1259.4146304280844 }, { a: 1259.4146304280848 })).toEqual([]);
  });
  it("gerçek sayısal, metin ve yapı farklarını yakalar", () => {
    expect(goldenDiff({ a: 1259.42 }, { a: 1259.41 })).toHaveLength(1);
    expect(goldenDiff({ a: 1e-6 }, { a: 2e-6 })).toHaveLength(1);
    expect(goldenDiff({ s: "Al" }, { s: "Cu" })).toHaveLength(1);
    expect(goldenDiff({ a: 1 }, { a: 1, b: 2 })).toEqual(["b: eksik"]);
    expect(goldenDiff({ a: [1, 2] }, { a: [1, 2, 3] })).toEqual(["a.2: eksik"]);
    expect(goldenDiff({ a: "__NaN__" }, { a: 0 })).toHaveLength(1);
  });
});
