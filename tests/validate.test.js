import { describe, it, expect } from "vitest";
import * as E from "../src/engine/index.js";
import { makeFixtures } from "./fixtures.js";

describe("girdi doğrulaması", () => {
  it("örnek tasarım hatasız", () => {
    expect(E.validateInputs(E.buildExample())).toEqual({});
  });
  it("boş form zorunlu alanları işaretler", () => {
    const e = E.validateInputs(E.BLANK);
    for (const k of ["S", "U1", "U2", "d", "T2", "lvHw", "P0g", "Pkg", "Zg"]) expect(e[k]).toBeTruthy();
  });
  it("izoleli ölçü çıplaktan küçükse hata", () => {
    const ex = E.buildExample();
    expect(E.validateInputs({ ...ex, lvType: "rect", lvW: 10, lvWi: 9 }).lvWi).toMatch(/küçük/);
  });
  it("kanat hatvesi 0 ise hata (eskiden sekme çöküyordu)", () => {
    expect(E.validateInputs({ ...E.buildExample(), cool: "fin", finPitch: 0 }).finPitch).toBeTruthy();
  });
  it("tolerans oran olmalı", () => {
    expect(E.validateInputs({ ...E.buildExample(), PkTol: 15 }).PkTol).toBeTruthy();
  });
  it("ön tasarım için asgari isterler", () => {
    expect(Object.keys(E.validatePreDesign(E.BLANK)).sort()).toEqual(["S", "U1", "U2"]);
  });
  it("golden vakaların çoğu doğrulamadan geçer", () => {
    const F = makeFixtures(E);
    const failing = Object.entries(F).filter(([, i]) => Object.keys(E.validateInputs(i)).length);
    expect(failing.map(([k, i]) => [k, E.validateInputs(i)])).toEqual([]);
  });
});

describe("girdi doğrulaması — ikinci inceleme bulguları", () => {
  const ex = E.buildExample();
  it("boşaltılan ortam sıcaklığı / kademe sayısı yakalanır (metin birleştirme hatası)", () => {
    expect(E.validateInputs({ ...ex, ta: "" }).ta).toBeTruthy();
    expect(E.validateInputs({ ...ex, tapsPlus: "" }).tapsPlus).toBeTruthy();
  });
  it("elle açıklık modunda boş açıklıklar yakalanır", () => {
    const e = E.validateInputs({ ...ex, autoGeom: false, cy: "", hG: "" });
    expect(e.cy).toBeTruthy();
    expect(e.hG).toBeTruthy();
  });
  it("boolean değer sayı yerine kabul edilmez", () => {
    expect(E.validateInputs({ ...ex, S: true }).S).toBeTruthy();
  });
  it("folyo AG'de görünmeyen paralel sayısı engel olmaz", () => {
    expect(E.validateInputs({ ...ex, lvType: "foil", lvFoilT: 1.2, lvPar: "" }).lvPar).toBeUndefined();
  });
  it("oranlar 0–1, güç faktörü 0–1", () => {
    expect(E.validateInputs({ ...ex, coverHV: 0 }).coverHV).toBeTruthy();
    expect(E.validateInputs({ ...ex, pf: 1.2 }).pf).toBeTruthy();
  });
});
