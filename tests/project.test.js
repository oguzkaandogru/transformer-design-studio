import { describe, it, expect } from "vitest";
import * as E from "../src/engine/index.js";

describe("proje dosyası", () => {
  const ex = E.buildExample();
  it("kaydet → aç aynı girdileri verir", () => {
    const p = E.parseProject(E.serializeProject(ex, E.PRICE_DEFAULTS));
    expect(p.error).toBeUndefined();
    for (const k of Object.keys(E.BLANK)) expect(p.inp[k]).toEqual(ex[k]);
    expect(p.prices).toEqual(E.PRICE_DEFAULTS);
  });
  it("bilinmeyen ve hatalı türdeki alanlar atılır, eksikler tamamlanır", () => {
    const txt = JSON.stringify({ app: E.PROJECT_APP, schema: 1, inp: { S: 1000, zzz: 1, cool: 5, lvMat: { x: 1 } }, prices: { fe: 3 } });
    const p = E.parseProject(txt);
    expect(p.inp.S).toBe(1000);
    expect(p.inp.zzz).toBeUndefined();
    expect(p.inp.cool).toBe(E.BLANK.cool);
    expect(p.inp.lvMat).toBe(E.BLANK.lvMat);
    expect(p.prices.fe).toBe(3);
    expect(p.prices.cu).toBe(E.PRICE_DEFAULTS.cu);
  });
  it("yabancı / bozuk / yeni sürüm dosyalar reddedilir", () => {
    expect(E.parseProject("{").error).toBeTruthy();
    expect(E.parseProject(JSON.stringify({ app: "x" })).error).toBeTruthy();
    expect(E.parseProject(JSON.stringify({ app: E.PROJECT_APP, schema: 99 })).error).toMatch(/yeni/);
  });
  it("dosya adı", () => {
    expect(E.projectFileName(ex)).toBe("trafo-5000kVA-30000-15000V.json");
    expect(E.projectFileName(E.BLANK)).toBe("trafo-yeni.json");
  });
});

describe("proje dosyası — güvenlik", () => {
  const wrap = (inp, prices = {}, schema = 1) => JSON.stringify({ app: E.PROJECT_APP, schema, inp, prices });
  it("prototip adları ve bilinmeyen seçimler reddedilir", () => {
    const p = E.parseProject(wrap({ coreMat: "toString", oilType: "constructor", cool: "fan" }));
    expect(p.inp.coreMat).toBe(E.BLANK.coreMat);
    expect(p.inp.oilType).toBe(E.BLANK.oilType);
    expect(p.inp.cool).toBe(E.BLANK.cool);
    expect(() => E.computeDesign({ ...E.buildExample(), coreMat: "toString" })).not.toThrow();
  });
  it("sayısal alanlara boolean / metin yazılamaz, fiyatlar negatif olamaz", () => {
    const p = E.parseProject(wrap({ S: true, U1: "30000", lvMat: "" }, { fe: -1, cu: "", cur: "¥" }));
    expect(p.inp.S).toBe(E.BLANK.S);
    expect(p.inp.U1).toBe(E.BLANK.U1);
    expect(p.inp.lvMat).toBe(E.BLANK.lvMat);
    expect(p.prices).toEqual(E.PRICE_DEFAULTS);
  });
  it("geçersiz şema ve çok büyük dosya reddedilir", () => {
    expect(E.parseProject(wrap({}, {}, 0)).error).toBeTruthy();
    expect(E.parseProject(wrap({}, {}, 0.5)).error).toBeTruthy();
    expect(E.parseProject(" ".repeat(E.MAX_PROJECT_BYTES + 1)).error).toMatch(/büyük/);
  });
});
