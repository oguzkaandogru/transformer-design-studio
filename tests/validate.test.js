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
