/* Golden (altın) regresyon testi.
 * tests/golden/engine.json, motor modüllere ayrılmadan ÖNCEKİ tek dosyalık
 * sürümün çıktısıdır. Bir değişiklik bu testi bozarsa sayısal davranış
 * değişmiş demektir: bilinçli bir model düzeltmesiyse golden dosyası
 * `npm run golden:update` ile yenilenir ve fark CHANGELOG'da açıklanır. */
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import * as E from "../src/engine/index.js";
import { makeFixtures, serialize } from "./fixtures.js";

const G = JSON.parse(fs.readFileSync(new URL("./golden/engine.json", import.meta.url), "utf8"));
const F = makeFixtures(E);

describe("hesap motoru — golden sonuçlar", () => {
  for (const [name, inp] of Object.entries(F)) {
    it(name, () => {
      expect(G[name], `golden dosyasında '${name}' yok`).toBeDefined();
      const r = E.computeDesign(inp);
      const got = serialize({ inp, r, cost: E.materialCost(r, E.PRICE_DEFAULTS) });
      expect(got).toEqual(G[name]);
    });
  }
  it("boş form", () => {
    expect(serialize(E.BLANK)).toEqual(G.__blank);
  });
});
