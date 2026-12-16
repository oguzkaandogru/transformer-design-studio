/* Faz 3 model düzeltmeleri: kitap (Nair 2021) ve IEC 60076-1 / -5 kuralları. */
import { describe, it, expect } from "vitest";
import * as E from "../src/engine/index.js";

const ex = E.buildExample();

describe("IEC 60076-1 toleransları", () => {
  it("toplam kayıp +%10'u aşınca ihlal, bileşenler +%15 içinde olsa bile", () => {
    const r0 = E.computeDesign(ex);
    // Garantileri, P0 ve Pk her biri garantinin %13 üstünde kalacak şekilde ayarla
    const inp = { ...ex, P0g: r0.P0 / 1.13, Pkg: r0.Pk / 1.13 };
    const r = E.computeDesign(inp);
    expect(r.viol.some((v) => /Toplam kayıp/.test(v))).toBe(true);
    expect(r.viol.some((v) => /^P0 =|^Pk =/.test(v))).toBe(false);
    const off = E.computeDesign({ ...inp, iecTol: false });
    expect(off.viol.some((v) => /Toplam kayıp/.test(v))).toBe(false);
  });
  it("Uk ≥ %10 için tolerans ±%7.5 ile sınırlanır", () => {
    expect(E.computeDesign({ ...ex, Zg: 12, Ztol: 0.10 }).ZtolUsed).toBeCloseTo(0.075, 10);
    expect(E.computeDesign({ ...ex, Zg: 7, Ztol: 0.10 }).ZtolUsed).toBeCloseTo(0.10, 10);
    expect(E.computeDesign({ ...ex, Zg: 12, Ztol: 0.05 }).ZtolUsed).toBeCloseTo(0.05, 10);
    expect(E.computeDesign({ ...ex, Zg: 12, Ztol: 0.10, iecTol: false }).ZtolUsed).toBeCloseTo(0.10, 10);
  });
  it("oran toleransı min(%0.5, Uk/10)", () => {
    const r = E.computeDesign(ex);
    expect(r.ratioTol).toBeCloseTo(Math.min(0.5, 0.1 * r.Z), 10);
  });
  it("LpA garantisi aşılırsa ihlal", () => {
    const r0 = E.computeDesign(ex);
    const r = E.computeDesign({ ...ex, LPAg: Math.floor(r0.LpA) - 1 });
    expect(r.LpaOK).toBe(false);
    expect(r.feasible).toBe(false);
    expect(r.viol.some((v) => /LpA/.test(v))).toBe(true);
  });
});

describe("kitaba göre düzeltmeler (Nair 2021)", () => {
  // θ1 = θ0 + 2(θ0 + c) / (k / (J²t) − 1), θ0 = ortam + sargı ısınması
  const th = (th0, J, t, k, c) => th0 + (2 * (th0 + c)) / (k / (J * J * t) - 1);
  it("KD sıcaklığı Al: c = 225, k = 45700 (Denk. 14.3)", () => {
    const r = E.computeDesign(ex);
    const th0 = ex.ta + ex.dtw;
    expect(r.th2).toBeCloseTo(th(th0, r.J2, ex.tSC, 45700, 225), 9);
    expect(r.th1).toBeCloseTo(th(th0, r.J1, ex.tSC, 45700, 225), 9);
  });
  it("KD sıcaklığı Cu: c = 235, k = 106000 (Denk. 14.2)", () => {
    const inp = { ...ex, lvMat: "Cu", hvMat: "Cu" };
    const r = E.computeDesign(inp);
    const th0 = inp.ta + inp.dtw;
    expect(r.th2).toBeCloseTo(th(th0, r.J2, inp.tSC, 106000, 235), 9);
  });
  it("gaz yastığı genleşmesi ortam sıcaklığıyla artar, sargı ısınmasından bağımsızdır (Denk. 13.4)", () => {
    const base = { ...ex, exp: "gaz" };
    const a = E.computeDesign(base), b = E.computeDesign({ ...base, ta: base.ta + 10 });
    expect(b.dP).toBeGreaterThan(a.dP);
    const c = E.computeDesign({ ...base, dtw: base.dtw + 5, gOverride: 30 });
    expect(c.dP).toBeCloseTo(a.dP, 10);
  });
  it("hoop gerilmesi iletken malzemesinin özdirencinden bağımsız (aynı geometri)", () => {
    const al = E.computeDesign(ex);
    const cu = E.computeDesign({ ...ex, lvMat: "Cu", hvMat: "Cu" });
    // Kuvvet akım ve geometriye bağlı; Uk malzemeyle az değiştiği için yakın olmalı
    const k = (cu.Z / al.Z) ** 2;
    expect(al.hoop2 / (cu.hoop2 * k)).toBeCloseTo(1, 6);
  });
});
