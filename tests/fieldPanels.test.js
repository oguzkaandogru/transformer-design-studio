/* Arayüzdeki her girdi alanı, hata rozetleri için doğru bölüme bağlı olmalı. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { FIELD_PANEL, countByPanel } from "../src/ui/fieldPanels.js";
import * as E from "../src/engine/index.js";

const src = readFileSync(new URL("../src/TrafoTasarimStudyosu.jsx", import.meta.url), "utf8");
const parts = src.split(/\{panel === "(\w+)" && \(/);

describe("alan → bölüm eşlemesi", () => {
  it("her bind() alanı bulunduğu bölüme eşlenmiş", () => {
    const wrong = [];
    const seen = new Set();
    for (let i = 1; i < parts.length; i += 2) {
      for (const m of parts[i + 1].matchAll(/bind\("(\w+)"\)/g)) {
        // Bir alan birden çok bölümde görünürse ilk göründüğü bölüm esas alınır
        if (seen.has(m[1])) continue;
        seen.add(m[1]);
        if (FIELD_PANEL[m[1]] !== parts[i]) wrong.push(`${m[1]}: ${FIELD_PANEL[m[1]]} ≠ ${parts[i]}`);
      }
    }
    expect(seen.size).toBeGreaterThan(100);
    expect(wrong).toEqual([]);
  });
  it("doğrulamanın denetlediği her alan bir bölüme bağlı", () => {
    const e = E.validateInputs({ ...E.BLANK, S: 1000, autoGeom: false, autoEmp: false, baraEnabled: true });
    const missing = Object.keys(e).filter((k) => !FIELD_PANEL[k]);
    expect(missing).toEqual([]);
  });
  it("hataları bölüm başına sayar", () => {
    expect(countByPanel({ S: "x", U1: "y", d: "z", yok: "w" })).toEqual({ ister: 2, nuve: 1 });
  });
});
