/* Sonuç alanı: sekmelere ayrılmış tasarım çıktısı.
 * Kart içerikleri önceki tek sayfalık düzenden olduğu gibi taşındı; yalnızca
 * gruplama ve yerleşim değişti. Hesap motoruna dokunulmaz. */
import React from "react";
import { matLabel, matPriceKey } from "../engine/index.js";
import { INK, STEEL, LINE, ACCENT, OK, BAD, BAD_BG } from "./theme.js";
import { fmt, TR, SectionCard, Card } from "./controls.jsx";
import {
  RadialTable, CrossSectionDraw, DesignIdCard, ActiveOverrides, CoreFrontView,
  TankTopView, CoolingTankView, ExpansionView, WeightCostPie,
} from "./views.jsx";
import { EcodesignCard, TocCard } from "./Economics.jsx";

export const RESULT_TABS = [
  { id: "ozet", t: "Özet" },
  { id: "cizim", t: "Çizimler" },
  { id: "elektrik", t: "Elektriksel" },
  { id: "nuve", t: "Nüve ve sargılar" },
  { id: "isil", t: "Isıl ve tank" },
  { id: "maliyet", t: "Maliyet" },
  { id: "bara", t: "Bara", when: (m) => !!m.bara },
];

const GRID = "grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4 items-start";

export function ResultTabBar({ manual, tab, setTab, extra = [] }) {
  const tabs = [...RESULT_TABS.filter((t) => !t.when || t.when(manual)), ...extra.map((t, i) => ({ ...t, sep: i === 0 }))];
  return (
    <div role="tablist" aria-label="Sonuç bölümleri" className="no-scrollbar flex gap-1 overflow-x-auto border-b -mb-px" style={{ borderColor: LINE }}>
      {tabs.map((t) => {
        const on = tab === t.id;
        return (
          <React.Fragment key={t.id}>
          {t.sep && <span className="self-center w-px h-4 mx-2" style={{ background: LINE }} />}
          <button type="button" role="tab" aria-selected={on} onClick={() => setTab(t.id)}
                  className="px-3 py-2 text-[13px] whitespace-nowrap border-b-2 transition-colors"
                  style={{ borderColor: on ? ACCENT : "transparent", color: on ? INK : STEEL, fontWeight: on ? 600 : 400 }}>
            {t.t}
            {t.id === "ozet" && !manual.feasible && (
              <span className="ml-1.5 inline-block min-w-[1.25rem] px-1 rounded-full text-[11px] text-white" style={{ background: BAD }}>
                {manual.viol.length}
              </span>
            )}
          </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function Violations({ manual }) {
  if (manual.feasible) return null;
  return (
    <Card title={`${manual.viol.length} kısıt ihlali`} tone={{ bg: BAD_BG, line: "#F2C4C0", ink: BAD }}>
      <ul className="text-[13px] list-disc pl-5 space-y-0.5" style={{ color: INK }}>
        {manual.viol.map((v, i) => <li key={i}>{v}</li>)}
      </ul>
    </Card>
  );
}

export default function Results({ manual, inp, prices, cur, manualCost, eco, tocOn, tab, onJump }) {
  const costFe = manual.Gfe * prices.fe;
  const costLVcond = manual.Gcu2 * prices[matPriceKey(manual.lvMat)];
  const costHVcond = manual.Gcu1 * prices[matPriceKey(manual.hvMat)];
  const costOil = manual.Goil * prices.oil;
  const costSteel = manual.Gtank * prices.steel;
  const costRad = manual.Grad * prices.rad;
  const active = RESULT_TABS.find((t) => t.id === tab && (!t.when || t.when(manual))) ? tab : "ozet";

  return (
    <div role="tabpanel" className="flex flex-col gap-4 pt-4">
      {active === "ozet" && (
        <>
          <Violations manual={manual} />
          <div className="grid grid-cols-1 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4 items-start">
            <DesignIdCard manual={manual} inp={inp} />
            <SectionCard title="Genel bakış">
              <TR a="Toplam malzeme maliyeti" b={manualCost != null ? `${cur}${manualCost.toFixed(2)}` : "–"} />
              <TR a="Aktif kısım ağırlığı (nüve+iletken)" b={`${(manual.Gfe + manual.Gcu).toFixed(0)} kg`} />
              <TR a="Toplam trafo ağırlığı" b={`${(manual.Gfe + manual.Gcu + manual.Goil + manual.Gtank + manual.Grad).toFixed(0)} kg`} />
              <TR a="İndüksiyon B" b={`${manual.B.toFixed(3)} T`} />
              <TR a="Ovallik oranı (nüve/AG/YG)" b={`${fmt(manual.ovalityCore, 2)} / ${fmt(manual.ovalityLV, 2)} / ${fmt(manual.ovalityHV, 2)}`} c={manual.ovalityCore <= 1.001 ? "yuvarlak" : "geniş/dar"} />
              <TR a="Tank iç boy × en × yükseklik" b={`${fmt(manual.TL, 0)}×${fmt(manual.TW, 0)}×${fmt(manual.TH, 0)} mm`} />
              {manual.paintArea != null && <TR a="Boyanacak alan" b={`${fmt(manual.paintArea, 1)} m²`} />}
            </SectionCard>
          </div>
          <EcodesignCard eco={eco} onJump={onJump} />
          <ActiveOverrides manual={manual} inp={inp} onJump={onJump} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <CrossSectionDraw manual={manual} />
            <CoreFrontView manual={manual} inp={inp} />
          </div>
        </>
      )}

      {active === "cizim" && (
        <div className={GRID}>
          <CrossSectionDraw manual={manual} />
          <CoreFrontView manual={manual} inp={inp} />
          <TankTopView manual={manual} />
          <CoolingTankView manual={manual} />
          <ExpansionView manual={manual} inp={inp} />
        </div>
      )}

      {active === "elektrik" && (
        <div className={GRID}>
          <SectionCard title="Elektriksel Özet">
            <TR a="Bağlantı grubu" b={manual.group} />
            <TR a="V1 (faz)" b={`${fmt(manual.V1ph, 0)} V`} />
            <TR a="V2 (faz)" b={`${fmt(manual.V2ph, 1)} V`} />
            <TR a="I1 hat / faz" b={`${fmt(manual.I1L, 2)} A`} c={`${fmt(manual.I1ph, 2)} A`} />
            <TR a="I2 hat / faz" b={`${fmt(manual.I2L, 2)} A`} c={`${fmt(manual.I2ph, 2)} A`} />
            <TR a="V / tur" b={`${fmt(manual.Vt, 4)} V`} />
            <TR a="AG tur (T2)" b={`${inp.T2}`} />
            <TR a="YG tur (nominal / maks kademe)" b={`${manual.T1r}`} c={`${manual.T1max}`} />
            <TR a="Maks. oran hatası" b={`%${fmt(manual.maxRatioErr, 3)}`} />
          </SectionCard>
          <SectionCard title="Kayıplar (75°C)">
            <TR a="AG bakır/al kaybı (P2R)" b={`${fmt(manual.P2R, 0)} W`} />
            <TR a="YG bakır/al kaybı (P1R)" b={`${fmt(manual.P1R, 0)} W`} />
            <TR a="AG eddy kaybı (We2)" b={`${fmt(manual.We2, 0)} W`} />
            <TR a="YG eddy kaybı (We1)" b={`${fmt(manual.We1, 0)} W`} />
            <TR a="Dağınık kayıp (Pstray)" b={`${fmt(manual.Pstray, 0)} W`} />
            <TR a="Toplam yük kaybı (Pk)" b={`${fmt(manual.Pk, 0)} W`} tone={manual.Pk > inp.Pkg * (1 + (inp.PkTol ?? 0.15)) ? BAD : OK} />
            <TR a="Boşta kayıp (P0)" b={`${fmt(manual.P0, 0)} W`} tone={manual.P0 > inp.P0g * (1 + (inp.P0Tol ?? 0.15)) ? BAD : OK} />
            <TR a="Toplam kayıp (Pk+P0)" b={`${fmt(manual.Pk + manual.P0, 0)} W`} />
          </SectionCard>
          <SectionCard title="Empedans & Kısa Devre">
            <TR a="Reaktans (X) / Direnç (Rpct)" b={`%${fmt(manual.X, 2)}`} c={`%${fmt(manual.Rpct, 2)}`} />
            <TR a="Empedans (Uk / garanti)" b={`%${fmt(manual.Z, 2)}`} c={`%${inp.Zg}`} />
            <TR a="Gerilim regülasyonu" b={`%${fmt(manual.reg, 2)}`} />
            <TR a="KD akımı Isc (AG/YG, RMS)" b={`${fmt(manual.Isc2, 0)} A`} c={`${fmt(manual.Isc1, 0)} A`} />
            <TR a="KD tepe akımı (AG/YG, asimetrik)" b={`${fmt(manual.IscPeak2, 0)} A`} c={`${fmt(manual.IscPeak1, 0)} A`} />
            <TR a="Asimetri çarpanı (K√2, X/R'den)" b={`${fmt(manual.kFactor, 2)}`} />
            <TR a="KD akım yoğunluğu (AG/YG)" b={`${fmt(manual.J2, 1)} A/mm²`} c={`${fmt(manual.J1, 1)} A/mm²`} />
            <TR a="KD sıcaklığı (AG/YG)" b={`${fmt(manual.th2, 0)}°C`} c={`${fmt(manual.th1, 0)}°C`} tone={(manual.th2 > manual.scLimLV || manual.th1 > manual.scLimHV) ? BAD : OK} />
            <TR a="KD sıcaklık limiti (AG/YG)" b={`${manual.scLimLV}°C`} c={`${manual.scLimHV}°C`} />
            <TR a="Hoop gerilmesi (AG/YG)" b={`${fmt(manual.hoop2, 0)} kg/cm²`} c={`${fmt(manual.hoop1, 0)} kg/cm²`} tone={(manual.hoop2 > manual.hoopLimLV || manual.hoop1 > manual.hoopLimHV) ? BAD : OK} />
          </SectionCard>
          <SectionCard title="Verim Tablosu (pf sabit)">
            <tr><td className="pb-1 text-[11px]" style={{ color: STEEL }}>Yük</td><td className="pb-1 text-right text-[11px]" style={{ color: STEEL }}>Verim (%)</td></tr>
            {manual.eff.map((e, i) => (
              <TR key={i} a={`%${(e.k * 100).toFixed(0)} yük`} b={`%${fmt(e.eta, 3)}`} />
            ))}
          </SectionCard>
          <SectionCard title="Kademe (Tap) Tablosu">
            <tr><td className="pb-1 text-[11px]" style={{ color: STEEL }}>Hat V</td><td className="pb-1 text-right text-[11px]" style={{ color: STEEL }}>Tur</td><td className="pb-1 text-right text-[11px] pl-3" style={{ color: STEEL }}>Hata %</td></tr>
            {manual.taps.map((tp, i) => (
              <TR key={i} a={`${fmt(tp.uL, 0)} V`} b={`${tp.t}`} c={`%${fmt(tp.err, 3)}`} />
            ))}
          </SectionCard>
        </div>
      )}

      {active === "nuve" && (
        <>
          <div className={GRID}>
          <SectionCard title="Nüve">
            <TR a="Kesit şekli" b={manual.flatLen > 0 ? "Oval (obround)" : "Yuvarlak"} />
            {manual.flatLen > 0 && <TR a="Dar (ana kademe) / Geniş (toplam paket)" b={`${fmt(manual.dCore, 0)} mm`} c={`${fmt(manual.dCore + manual.flatLen, 0)} mm`} />}
            {manual.flatLen > 0 && <TR a="Düz kısım uzunluğu" b={`${fmt(manual.flatLen, 0)} mm`} />}
            <TR a="Uç dairesi (d)" b={`${manual.dCore} mm`} />
            {manual.coreSym === "asim" && <TR a="Kesit" b="Asimetrik" c={`AG ${inp.nStepsAG} / YG ${inp.nStepsYG} kademe`} />}
            <TR a="Net kesit (Anet)" b={`${fmt(manual.Anet, 0)} mm²`}
                c={inp.AnetOverride > 0 ? `tamamen elle (hesap: ${fmt(manual.AnetAuto, 0)})` : manual.stepWidthsManualOn ? "elle kademe genişlikleri + sac yuvarlaması" : ""} />
            <TR a="Ana kademe genişliği (Wmax)" b={`${manual.Wmax} mm`} />
            <TR a="Pencere yüksekliği (LL)" b={`${fmt(manual.LL, 0)} mm`} />
            <TR a="Bacak eksen aralığı (CL)" b={`${fmt(manual.CL, 0)} mm`} />
            <TR a="Nüve yüksekliği (≈)" b={`${fmt(manual.coreH, 0)} mm`} />
            <TR a="Nüve genişliği (≈)" b={`${fmt(manual.coreW, 0)} mm`} />
            <TR a="Nüve ağırlığı (Gfe)" b={`${fmt(manual.Gfe, 0)} kg`} />
            <TR a="Özgül kayıp (kullanılan)" b={manual.wSpUsed != null ? `${fmt(manual.wSpUsed, 3)} W/kg` : "–"} />
            <TR a="Sac kalınlığı" b={manual.lamT != null ? `${manual.lamT} mm` : "elle"} />
            <TR a="Birleşim / uyartım faktörü (Kexc)" b={manual.stepLap ? "Step-lap" : "Normal"} c={fmt(manual.Kexc, 2)} />
            <TR a="Boşta akım (I0)" b={`%${fmt(manual.I0, 2)}`} />
          </SectionCard>
          <SectionCard title={`AG Sargısı (LV) — ${matLabel(manual.lvMat)}`}>
            <TR a="Tur / kesit" b={`${inp.T2}`} c={`${fmt(manual.A2, 1)} mm²`} />
            <TR a="Akım yoğunluğu" b={`${fmt(manual.d2, 2)} A/mm²`} />
            <TR a="İç Ø / Dış Ø (uç dairesi)" b={`${fmt(manual.DlvI, 0)} mm`} c={`${fmt(manual.DlvO, 0)} mm`} />
            <TR a="Radyal kalınlık" b={`${fmt(manual.W2r, 1)} mm`} c={inp.lvRadyal > 0 ? `elle (hesap: ${fmt(manual.W2rAuto, 1)})` : ""} />
            <TR a="Radyal döküm" b={inp.lvType === "foil"
                ? `${inp.T2}×(${inp.lvFoilT}+${inp.i2})×${inp.kComp} + ${inp.nd2}×${inp.wd2} kanal`
                : `${manual.lvLay} kat×${inp.lvType === "round" ? inp.lvDiaIns : inp.lvTi} + ${manual.lvLay - 1}×${inp.i2} izol + ${inp.nd2}×${inp.wd2} kanal`}
                c={`= ${fmt(manual.W2rAuto, 1)} mm`} />
            <TR a="İnşa / Mekanik boy" b={`${fmt(manual.hIns2, 0)} mm`} c={`${fmt(manual.hMek2, 0)} mm`} />
            <TR a="Manyetik boy" b={`${fmt(manual.hMan2, 0)} mm`} />
            <TR a="Katman / kat başı tur" b={`${manual.lvLay}`} c={`${manual.lvTpl}`} />
            <TR a="Ort. sarım uzunluğu" b={`${fmt(manual.len2, 1)} m`} />
            <TR a="Direnç (R2, 75°C)" b={`${fmt(manual.R2 * 1000, 3)} mΩ`} />
            <TR a="İletken ağırlığı (Gcu2)" b={`${fmt(manual.Gcu2, 0)} kg`} />
          </SectionCard>
          <SectionCard title={`YG Sargısı (HV) — ${matLabel(manual.hvMat)}`}>
            <TR a="Tur (nom/maks) / kesit" b={`${manual.T1r}/${manual.T1max}`} c={`${fmt(manual.A1, 1)} mm²`} />
            <TR a="Akım yoğunluğu" b={`${fmt(manual.d1, 2)} A/mm²`} />
            <TR a="İç Ø / Dış Ø (uç dairesi)" b={`${fmt(manual.DhvI, 0)} mm`} c={`${fmt(manual.DhvO, 0)} mm`} />
            <TR a="Radyal kalınlık" b={`${fmt(manual.W1r, 1)} mm`} c={inp.hvRadyal > 0 ? `elle (hesap: ${fmt(manual.W1rAuto, 1)})` : ""} />
            <TR a="Radyal döküm" b={`${manual.hvLay} kat×${inp.hvType === "round" ? inp.hvDiaIns : inp.hvTi} + ${manual.hvLay - 1}×${inp.i1lay} izol + ${inp.nd1}×${inp.wd1} kanal`}
                c={`= ${fmt(manual.W1rAuto, 1)} mm`} />
            <TR a="İnşa / Mekanik boy" b={`${fmt(manual.hIns1, 0)} mm`} c={`${fmt(manual.hMek1, 0)} mm`} />
            <TR a="Manyetik boy" b={`${fmt(manual.hMan1, 0)} mm`} />
            <TR a="Katman / kat başı tur" b={`${manual.hvLay}`} c={`${manual.hvTpl}`} />
            <TR a="Ort. sarım uzunluğu" b={`${fmt(manual.len1, 1)} m`} />
            <TR a="Direnç (R1, 75°C)" b={`${fmt(manual.R1 * 1000, 3)} mΩ`} />
            <TR a="İletken ağırlığı (Gcu1)" b={`${fmt(manual.Gcu1, 0)} kg`} />
          </SectionCard>
          </div>
          <RadialTable manual={manual} />
        </>
      )}

      {active === "isil" && (
        <div className={GRID}>
          <SectionCard title="Isıl Gradyan & Ebatlar">
            <TR a="YG / AG gradyanı" b={`${fmt(manual.g1, 1)} K`} c={`${fmt(manual.g2, 1)} K`} tone={Math.max(manual.g1, manual.g2) > manual.gLimit ? BAD : OK} />
            <TR a="Gradyan limiti" b={`${fmt(manual.gLimit, 1)} K`} />
            <TR a="Sargı+boşluk boyu (LL)" b={`${fmt(manual.LL, 0)} mm`} />
            <TR a="Bacak merkez mesafesi (CL)" b={`${fmt(manual.CL, 0)} mm`} />
            <TR a="Tank iç boy / en" b={`${fmt(manual.TL, 0)} mm`} c={`${fmt(manual.TW, 0)} mm`} />
            <TR a="Yağ yüksekliği / tank yük." b={`${fmt(manual.Hoil, 0)} mm`} c={`${fmt(manual.TH, 0)} mm`} />
          </SectionCard>
          <SectionCard title="Soğutma / Yağ / Tank">
            <TR a="Soğutma tipi" b={inp.cool === "fin" ? "Dalga duvarlı" : "Radyatörlü"} />
            {inp.cool === "fin" ? ( <>
              <TR a="Dalga sayısı / genişliği" b={`${manual.finN}`} c={`${manual.finDUsed} mm`} />
              <TR a="Uzun/kısa kenar payı (×2)" b={`${manual.finNLong}`} c={`${manual.finNShort}`} />
              <TR a="Hesap yöntemi" b={manual.finSizeMode === "olcu" ? "Ölçü bazlı" : "Kaplama oranı"} c={manual.finSizeMode === "olcu" ? `çerçeve ${fmt(manual.finFrame, 0)}mm` : `oran ${manual.finCoverUsed}`} />
              <TR a="Soğutma kapasitesi / marj" b={`${fmt(manual.finCap, 0)} W`} c={manual.coolMargin != null ? `%${fmt(manual.coolMargin, 1)}` : "–"} tone={manual.coolMargin != null && manual.coolMargin < 0 ? BAD : OK} />
            </> ) : ( <>
              <TR a="Radyatör panel sayısı" b={`${manual.nRad}`} />
            </>)}
            <TR a="Soğutucu ağırlığı (Grad)" b={`${fmt(manual.Grad, 0)} kg`} />
            <TR a="Yağ hacmi (Voil)" b={`${fmt(manual.Voil, 0)} L`} />
            <TR a="Yağ ağırlığı (Goil)" b={`${fmt(manual.Goil, 0)} kg`} c={manual.oilInfo ? `ρ=${manual.oilInfo.rho} g/cm³` : ""} />
            <TR a="Tank ağırlığı (Gtank)" b={`${fmt(manual.Gtank, 0)} kg`} c={`${fmt(manual.tankPlateT, 1)}mm sac`} />
            {inp.exp === "gaz" && <TR a="Basınç artışı (dP)" b={manual.dP != null ? `${fmt(manual.dP, 2)} kg/cm²` : "–"} tone={manual.dP > 0.5 ? BAD : OK} />}
            {inp.exp === "depo" && <TR a="Genleşme hacmi (Vcons)" b={manual.Vcons != null ? `${fmt(manual.Vcons, 1)} L` : "–"} />}
            <TR a="Boyanacak alan (toplam)" b={`${fmt(manual.paintArea, 1)} m²`} c={`zarf ${fmt(manual.paintAreaEnvelope, 1)} + ek ${fmt(manual.paintAreaFin + manual.paintAreaCons, 1)}`} />
          </SectionCard>
          <SectionCard title="Gürültü (Ses)">
            <TR a="Nüve / sargı ses gücü" b={`${fmt(manual.LwCore, 1)} dB`} c={`${fmt(manual.LwWind, 1)} dB`} />
            {manual.LWAFan != null && <TR a={`Fan sesi (${manual.fanCount} adet)`} b={`${fmt(manual.LWAFan, 1)} dB`} />}
            <TR a="Toplam ses gücü (LwA, %100 yük)" b={`${fmt(manual.LwA, 1)} dB`} />
            <TR a="Ses basıncı (LpA) / garanti" b={`${fmt(manual.LpA, 1)} dB`} c={inp.LPAg > 0 ? `${inp.LPAg} dB` : "–"} tone={manual.LpaOK === false ? BAD : OK} />
            <tr><td className="pb-1 pt-1 text-[11px]" style={{ color: STEEL }}>Yük</td><td className="pb-1 pt-1 text-right text-[11px]" style={{ color: STEEL }}>LwA (dB)</td><td className="pb-1 pt-1 text-right text-[11px]" style={{ color: STEEL }}>LpA (dB)</td></tr>
            {manual.noiseByLoad.map((n, i) => (
              <TR key={i} a={`%${(n.k * 100).toFixed(0)} yük`} b={`${fmt(n.LwA, 1)}`} c={`${fmt(n.LpA, 1)}`} />
            ))}
            <tr><td colSpan={3} className="text-[10px] pt-1" style={{ color: STEEL }}>LWA(sargı) = P1 + P2·log(kVA) + 40·log(I/Ir) — yük arttıkça sargı sesi belirgin artar (katsayı 40 olduğu için %125 yükte ~+3.9 dB).</td></tr>
          </SectionCard>
        </div>
      )}

      {active === "maliyet" && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
          <SectionCard title="Ağırlık & Maliyet Dökümü">
            <TR a="Nüve (Gfe) × fiyat" b={`${fmt(manual.Gfe, 0)} kg`} c={costFe != null ? `${cur}${costFe.toFixed(0)}` : "–"} />
            <TR a={`AG iletken (${matLabel(manual.lvMat)}) × fiyat`} b={`${fmt(manual.Gcu2, 0)} kg`} c={costLVcond != null ? `${cur}${costLVcond.toFixed(0)}` : "–"} />
            <TR a={`YG iletken (${matLabel(manual.hvMat)}) × fiyat`} b={`${fmt(manual.Gcu1, 0)} kg`} c={costHVcond != null ? `${cur}${costHVcond.toFixed(0)}` : "–"} />
            <TR a="Yağ (Goil) × fiyat" b={`${fmt(manual.Goil, 0)} kg`} c={costOil != null ? `${cur}${costOil.toFixed(0)}` : "–"} />
            <TR a="Tank (Gtank) × fiyat" b={`${fmt(manual.Gtank, 0)} kg`} c={costSteel != null ? `${cur}${costSteel.toFixed(0)}` : "–"} />
            <TR a="Soğutucu (Grad) × fiyat" b={`${fmt(manual.Grad, 0)} kg`} c={costRad != null ? `${cur}${costRad.toFixed(0)}` : "–"} />
            <TR a="TOPLAM MALİYET" b="" c={manualCost != null ? `${cur}${manualCost.toFixed(2)}` : "–"} tone={ACCENT} />
          </SectionCard>
          {tocOn && <TocCard manual={manual} prices={prices} cur={cur} cost={manualCost} />}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <WeightCostPie title="Ağırlık Dağılımı" unit=" kg" items={[
              { label: "Nüve", v: manual.Gfe, color: "#5C6C7C" },
              { label: "AG iletken", v: manual.Gcu2, color: "#B45309" },
              { label: "YG iletken", v: manual.Gcu1, color: "#B91C1C" },
              { label: "Yağ", v: manual.Goil, color: "#7DA6C9" },
              { label: "Tank", v: manual.Gtank, color: "#2B3644" },
              { label: "Soğutucu", v: manual.Grad, color: "#1F7A5C" },
            ]} />
            {manualCost != null && (
              <WeightCostPie title="Maliyet Dağılımı" unit={cur} items={[
                { label: "Nüve", v: costFe, color: "#5C6C7C" },
                { label: "AG iletken", v: costLVcond, color: "#B45309" },
                { label: "YG iletken", v: costHVcond, color: "#B91C1C" },
                { label: "Yağ", v: costOil, color: "#7DA6C9" },
                { label: "Tank", v: costSteel, color: "#2B3644" },
                { label: "Soğutucu", v: costRad, color: "#1F7A5C" },
              ]} />
            )}
          </div>
        </div>
      )}

      {active === "bara" && manual.bara && (
        <div className={GRID}>
          {manual.bara && (
            <SectionCard title={`Bara (Bus Bar) — ${manual.bara.winding}, ${matLabel(manual.bara.mat)}`}>
              <TR a="Boyut / paralel sayı" b={`${inp.baraB}×${inp.baraT} mm`} c={`${manual.bara.n} adet/faz`} />
              <TR a="Anma akımı (bara)" b={`${fmt(manual.bara.Irated, 0)} A`} />
              <TR a="İzin verilen akım (yaklaşık*)" b={`${fmt(manual.bara.Iperm, 0)} A`} tone={manual.bara.permOK ? OK : BAD} />
              <TR a="Akım yoğunluğu (kullanılan / gereken)" b={`${fmt(manual.bara.J, 2)} A/mm²`} c={`${fmt(manual.bara.Jreq, 2)} A/mm²`} />
              <TR a="KD akımı (RMS / tepe)" b={`${fmt(manual.bara.IscRms, 0)} A`} c={`${fmt(manual.bara.IscPeak, 0)} A`} />
              <TR a="KD sonrası sıcaklık / limit" b={`${fmt(manual.bara.thetaSC, 0)}°C`} c={`${manual.bara.scLim}°C`} tone={manual.bara.scOK ? OK : BAD} />
              <TR a="Doğal frekans (fn)" b={`${fmt(manual.bara.fn, 0)} Hz`} tone={manual.bara.freqOK ? OK : BAD} />
              <TR a="KD kuvveti / eğilme gerilmesi" b={`${fmt(manual.bara.F, 0)} kg`} c={`${fmt(manual.bara.fs, 0)} kg/cm²`} tone={manual.bara.stressOK ? OK : BAD} />
              <TR a="Gerilme limiti" b={`${manual.bara.stressLim} kg/cm²`} />
            </SectionCard>
          )}
          {manual.bara && (
            <p className="text-[11px] opacity-60 md:col-span-2" style={{ color: STEEL }}>
              * İzin verilen akım, kapalı bir form yerine akım yoğunluğu kuralıyla hesaplanır: yağa daldırılmış trafo içi bara varsayımıyla Cu 3.5 / Al 2.8 A/mm² (Bara sekmesindeki J alanından kalibre edilebilir). Diğer bara satırları standart bağıntılardan gelir.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
