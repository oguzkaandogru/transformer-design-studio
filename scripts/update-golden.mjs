/* Golden dosyasını mevcut motorla yeniden üretir.
 * Yalnızca bilinçli bir model değişikliğinden sonra çalıştırın:
 *   npm run golden:update
 * Önce `git diff tests/golden` ile farkı inceleyin ve CHANGELOG'a yazın. */
import fs from "node:fs";
import * as E from "../src/engine/index.js";
import { makeFixtures, serialize } from "../tests/fixtures.js";

const out = {};
for (const [k, inp] of Object.entries(makeFixtures(E))) {
  const r = E.computeDesign(inp);
  out[k] = serialize({ inp, r, cost: E.materialCost(r, E.PRICE_DEFAULTS) });
}
out.__preDesign = serialize(E.suggestPreDesign({ ...E.DEFAULTS }));
out.__blank = serialize(E.BLANK);
fs.writeFileSync(new URL("../tests/golden/engine.json", import.meta.url), JSON.stringify(out));
console.log(`${Object.keys(out).length} kayıt yazıldı`);
