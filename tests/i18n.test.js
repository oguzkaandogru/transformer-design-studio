import { afterEach, describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as E from "../src/engine/index.js";
import EN from "../src/i18n/en.js";
import { getLang, msg, pct, setLang, tr } from "../src/i18n/index.js";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const files = readdirSync(SRC, { recursive: true }).map(String)
  .filter((f) => /\.jsx?$/.test(f) && !f.includes("i18n")).map((f) => join(SRC, f));

/* Koddaki tr("…") ve msg("…") metinleri + anahtar olarak gösterilen tablo adları */
const used = new Set([
  ...files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\b(?:tr|msg)\(\s*("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1]))),
  ...Object.keys(E.OILS).filter((k) => /genel/.test(k)),
  ...Object.values(E.OILS).map((o) => o.tip),
  ...Object.keys(E.CORE_MATS).filter((k) => !E.CORE_MATS[k]),
]);
const slots = (s) => [...new Set(s.match(/\{\d+\}/g) || [])].sort();
const TURKISH = /[çğıöşüÇĞİÖŞÜ]/;

afterEach(() => { setLang("tr"); });

describe("sözlük", () => {
  it("koddaki her metnin İngilizcesi var", () => {
    expect(used.size).toBeGreaterThan(900);
    expect([...used].filter((k) => !Object.prototype.hasOwnProperty.call(EN, k))).toEqual([]);
  });
  it("seçenek ve sekme adları tr/msg ile sarılı", () => {
    // Türkçe harf içermeyen adlar (ör. "Fiyatlar") gözle kolay kaçar
    const neutral = /^(Dyn\d+|Step-lap|Tier 1 \(2015\)|TOC|\w+ \((mm|T|W|%)\))$/;
    const bare = files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\bt: "([^"]+)"/g)].map((m) => m[1]));
    expect(bare.filter((v) => !neutral.test(v))).toEqual([]);
  });
  it("kullanılmayan çeviri yok", () => {
    expect(Object.keys(EN).filter((k) => !used.has(k))).toEqual([]);
  });
  it("yer tutucular iki dilde aynı", () => {
    expect(Object.entries(EN).filter(([k, v]) => slots(k).join() !== slots(v).join())).toEqual([]);
  });
  it("İngilizce metinlerde Türkçe harf kalmamış", () => {
    expect(Object.values(EN).filter((v) => TURKISH.test(v))).toEqual([]);
  });
});

describe("tr / pct", () => {
  it("varsayılan dil Türkçe", () => {
    expect(getLang()).toBe("tr");
    expect(tr("Nüve")).toBe("Nüve");
    expect(pct("5.0")).toBe("%5.0");
  });
  it("İngilizce metin, değerler ve yüzde yazımı", () => {
    setLang("en");
    expect(tr("Nüve")).toBe("Core");
    expect(tr("YG gradyanı {0} K > izin {1} K", 12, 10)).toBe("HV gradient 12 K > permissible 10 K");
    expect(pct("5.0")).toBe("5.0%");
    expect(tr("sözlükte olmayan")).toBe("sözlükte olmayan");
    expect(msg("Nüve")).toBe("Nüve");
  });
  it("bilinmeyen dil yok sayılır; false/null boş yazılır", () => {
    expect(setLang("xx")).toBe("tr");
    expect(tr("{0}|{1}|{2}", false, null, 0)).toBe("||0");
  });
});

describe("hesap motoru iki dilde", () => {
  const bad = { ...E.buildExample(), P0g: 100, Pkg: 100, Zg: 20, LPAg: 5, baraEnabled: true, baraB: 10, baraT: 2, LLoverride: 100, winWoverride: 50 };
  const numbers = (r) => JSON.parse(JSON.stringify(r, (k, v) => (typeof v === "string" ? undefined : v)));
  it("dil sayıları değiştirmez, mesajlar çevrilir", () => {
    const a = E.computeDesign(bad);
    setLang("en");
    const b = E.computeDesign(bad);
    expect(b.viol.length).toBe(a.viol.length);
    expect(b.viol.length).toBeGreaterThan(5);
    expect(b.viol.filter((v) => TURKISH.test(v))).toEqual([]);
    expect(b.bara.winding).toBe(a.bara.winding);
    expect(numbers(b)).toEqual(numbers(a));
  });
  it("doğrulama ve proje hataları çevrilir", () => {
    setLang("en");
    const e = Object.values(E.validateInputs({ ...E.BLANK, pf: 2, finCover: 3 }));
    expect(e.length).toBeGreaterThan(5);
    expect(e.filter((v) => TURKISH.test(v) || /girilmeli|olmalı|\bAG\b|\bYG\b/.test(v))).toEqual([]);
    expect(E.parseProject("{").error).toMatch(/not valid JSON/);
  });
  it("optimizasyon ihlalleri dil değişince yeniden üretilir", () => {
    const out = E.runGridSearch({ ...bad, LLoverride: 0 }, E.PRICE_DEFAULTS);
    expect(out.topViol.length).toBeGreaterThan(0);
    expect(E.topViolations(out)).toBe(out.topViol);
    setLang("en");
    const en = E.topViolations(out);
    expect(en.map((x) => x[1])).toEqual(out.topViol.map((x) => x[1]));
    expect(en.filter(([v]) => TURKISH.test(v))).toEqual([]);
  });
});
