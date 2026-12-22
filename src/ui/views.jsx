/* Sonuç görünümleri: tablolar, kesit/nüve/tank çizimleri, kimlik kartı, pasta grafikleri */
import React from "react";
import { matLabel } from "../engine/index.js";
import { INK, STEEL, MUTED, PAPER, CARD, LINE, LINE_SOFT, ACCENT, OK, BAD, WARN, WARN_BG, WARN_LINE, MONO } from "./theme.js";
import { fmt, TR } from "./controls.jsx";
import { tr, pct } from "../i18n/index.js";

/* ---- RADYAL YAPI TABLOSU (içten dışa) ----
 * Satırlar motorda (computeDesign → r.radialRows) belge konvansiyonuyla üretilir:
 * "Ekleme" sütunu o yöndeki TOPLAM büyümedir (geniş/dar farklıysa "G/D" olarak
 * gösterilir, örn. 12/6); "Dar" ve "Geniş" o satır işlendikten sonraki dış
 * ölçülerdir. Sonda AWF (bobinler arası boşluk = faz–faz) ve A(ES) (iki bobin
 * merkezinin uzaklığı = yarıçap + AWF + yarıçap) hesaplanmış olarak gösterilir.
 */
export function RadialTable({ manual }) {
  if (!manual || !manual.radialRows) return null;
  const oval = manual.coreShape === "oval";
  const addCell = (row) => {
    if (row.addG == null && row.addD == null) return "–";
    if (row.addG === row.addD) return fmt(row.addG, 1);
    return `${fmt(row.addG, 1)} / ${fmt(row.addD, 1)}`;
  };
  return (
    <div className="p-4 border rounded-lg" style={{ borderColor: LINE, background: CARD }}>
      <p className="text-[13px] font-semibold mb-2" style={{ color: INK }}>{tr("Radyal yapı (içten dışa)")}</p>
      <table className="w-full text-xs">
        <thead>
          <tr>
            <td className="pb-1 text-[10px]" style={{ color: STEEL }}>{tr("Öğe")}</td>
            <td className="pb-1 text-right text-[10px] pl-3" style={{ color: STEEL }}>{oval ? tr("Ekleme G/D (mm)") : tr("Ekleme (mm)")}</td>
            <td className="pb-1 text-right text-[10px] pl-3" style={{ color: STEEL }}>{oval ? tr("Dar taraf (mm)") : tr("Çap (mm)")}</td>
            {oval && <td className="pb-1 text-right text-[10px] pl-3" style={{ color: STEEL }}>{tr("Geniş taraf (mm)")}</td>}
          </tr>
        </thead>
        <tbody>
          {manual.radialRows.map((row, i) => (
            <tr key={i} className="border-t align-top" style={{ borderColor: "#E7ECF0" }}>
              <td className="py-0.5 pr-2" style={{ color: STEEL }}>
                {row.label}
                {row.note && <div className="text-[10px] opacity-70">{row.note}</div>}
              </td>
              <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{addCell(row)}</td>
              <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{row.dar != null ? fmt(row.dar, 0) : "–"}</td>
              {oval && <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{row.gen != null ? fmt(row.gen, 0) : "–"}</td>}
            </tr>
          ))}
          <tr className="border-t align-top" style={{ borderColor: "#E7ECF0" }}>
            <td className="py-0.5 pr-2" style={{ color: STEEL }}>
              {tr("AWF")}
              <div className="text-[10px] opacity-70">{tr("bobinler arası boşluk (= faz–faz mesafesi)")}</div>
            </td>
            <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{fmt(manual.AWF, 1)}</td>
            <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>–</td>
            {oval && <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>–</td>}
          </tr>
          <tr className="border-t align-top" style={{ borderColor: "#E7ECF0" }}>
            <td className="py-0.5 pr-2" style={{ color: STEEL }}>
              {tr("A(ES)")}
              <div className="text-[10px] opacity-70">{tr("bobin merkezleri arası = yarıçap + AWF + yarıçap{0}", oval ? tr(" ({0} taraf dizilim yönünde)", manual.ovalYerlesim === "dar" ? "dar" : tr("geniş")) : "")}</div>
            </td>
            <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>–</td>
            <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{fmt(manual.AES, 0)}</td>
            {oval && <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{fmt(manual.AES, 0)}</td>}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
/* ---- DİNAMİK KESİT (SVG) BİLEŞENİ ----
 * flatLen=0 olduğunda "hap/stadyum" (pill/obround) şekiller matematiksel
 * olarak tam bir daireye eşdeğerdir — bu yüzden yuvarlak ve oval için ayrı
 * bir çizim dalı yok, tek bir genel çizim flatLen ile parametrize edilmiş.
 * Yağ kanalları: her sargının radyal kalınlığı, kanal sayısı/genişliğine göre
 * ardışık "paket / kanal / paket / ..." segmentlerine bölünüp ayrı renkte çizilir.
 */
function ductSegments(Dinner, totalRadial, nDuct, wDuct) {
  const n = Math.max(0, Math.round(nDuct || 0));
  const w = Math.max(0, wDuct || 0);
  const ductTotal = Math.min(n * w, totalRadial * 0.9);
  const packTotal = totalRadial - ductTotal;
  const nPacks = n + 1;
  const packEach = packTotal / nPacks;
  const segs = [];
  let rInner = Dinner / 2;
  for (let i = 0; i < nPacks; i++) {
    segs.push({ rMean: rInner + packEach / 2, thick: Math.max(packEach, 0.6), isDuct: false });
    rInner += packEach;
    if (i < n) {
      segs.push({ rMean: rInner + w / 2, thick: Math.max(w, 0.6), isDuct: true });
      rInner += w;
    }
  }
  return segs;
}
const DUCT_COLOR = "#38BDF8";
export function CrossSectionDraw({ manual }) {
  if (!manual) return null;
  const fl = manual.flatLen || 0;
  const svgMax = (manual.DhvO + (manual.flatHvO ?? fl)) / 2 + 40;
  // Her katmanın kendi yerel düz kenarı (tek taraflı bara ve yön başına farklı
  // boşluklar dıştaki katmanların düz kenarını büyütür). Çizim simetriktir —
  // baranın tek tarafa oturması şematik olarak gösterilmez.
  const pill = (Dmean, thick, color, opacity, flat = fl) => (
    <rect
      x={-(Dmean / 2 + flat / 2)} y={-Dmean / 2}
      width={Dmean + flat} height={Dmean}
      rx={Dmean / 2} ry={Dmean / 2}
      fill="none" stroke={color} strokeWidth={thick} opacity={opacity}
    />
  );
  const lerpFlat = (rMean, r0, r1, f0, f1) =>
    r1 > r0 ? f0 + (f1 - f0) * Math.min(1, Math.max(0, (rMean - r0) / (r1 - r0))) : f0;
  const lvSegs = ductSegments(manual.DlvI, manual.W2r, manual.nd2, manual.wd2);
  const hvSegs = ductSegments(manual.DhvI, manual.W1r, manual.nd1, manual.wd1);
  const lvFlat = (s) => lerpFlat(s.rMean, manual.DlvI / 2, manual.DlvO / 2, manual.flatLvI ?? fl, manual.flatLvO ?? fl);
  const hvFlat = (s) => lerpFlat(s.rMean, manual.DhvI / 2, manual.DhvO / 2, manual.flatHvI ?? fl, manual.flatHvO ?? fl);

  return (
    <div className="flex flex-col items-center justify-center p-4 border rounded-lg bg-white" style={{ borderColor: LINE }}>
      <p className="text-[13px] font-semibold mb-3 self-start" style={{ color: INK }}>{tr("Aktif kesit (üstten)")}</p>
      <svg viewBox={`-${svgMax} -${svgMax} ${svgMax * 2} ${svgMax * 2}`} className="w-full max-w-xs" style={{ maxHeight: "260px" }}>
        <line x1={-svgMax} y1="0" x2={svgMax} y2="0" stroke="#E2E8F0" strokeWidth="2" />
        <line x1="0" y1={-svgMax} x2="0" y2={svgMax} stroke="#E2E8F0" strokeWidth="2" />
        {manual.stepWidths && manual.stepWidths.map((w, idx) => {
          const h = Math.sqrt(Math.max(manual.dCore ** 2 - w ** 2, 0));
          return <rect key={`step-${idx}`} x={-(w / 2 + fl / 2)} y={-h / 2} width={w + fl} height={h} fill="#94A3B8" opacity={0.8} />;
        })}
        <rect x={-(manual.dCore / 2 + fl / 2)} y={-manual.dCore / 2} width={manual.dCore + fl} height={manual.dCore}
              rx={manual.dCore / 2} ry={manual.dCore / 2} fill="none" stroke="#64748B" strokeDasharray="5 5" strokeWidth="2" />
        {lvSegs.map((s, i) => (
          <React.Fragment key={`lv-${i}`}>{pill(2 * s.rMean, s.thick, s.isDuct ? DUCT_COLOR : "#F59E0B", s.isDuct ? 0.9 : 0.85, lvFlat(s))}</React.Fragment>
        ))}
        {hvSegs.map((s, i) => (
          <React.Fragment key={`hv-${i}`}>{pill(2 * s.rMean, s.thick, s.isDuct ? DUCT_COLOR : "#DC2626", s.isDuct ? 0.9 : 0.75, hvFlat(s))}</React.Fragment>
        ))}
      </svg>
      <div className="flex flex-wrap justify-center gap-3 mt-3 text-[10px] font-mono">
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-[#94A3B8] inline-block"></span>{" "}{tr("Nüve (d={0}mm{1})", manual.dCore, fl > 0 ? tr(", düz={0}mm", fl.toFixed(0)) : "")}</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-[#F59E0B] inline-block"></span>{" "}{tr("AG ({0}, kalınlık={1}mm{2})", matLabel(manual.lvMat), manual.W2r.toFixed(1), manual.nd2 > 0 ? tr(", {0}×{1}mm kanal", manual.nd2, manual.wd2) : "")}</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-[#DC2626] inline-block"></span>{" "}{tr("YG ({0}, kalınlık={1}mm{2})", matLabel(manual.hvMat), manual.W1r.toFixed(1), manual.nd1 > 0 ? tr(", {0}×{1}mm kanal", manual.nd1, manual.wd1) : "")}</span>
        {(manual.nd1 > 0 || manual.nd2 > 0) && <span className="flex items-center gap-1"><span className="w-3 h-3 inline-block" style={{ background: DUCT_COLOR }}></span>{" "}{tr("Yağ kanalı")}</span>}
      </div>
    </div>
  );
}
/* ---- NÜVE KARŞIDAN GÖRÜNÜM (SVG) ----
 * Üretim çizimindeki 3-bacaklı çerçeve: 45° eğik (mitred) köşe birleşimleri,
 * orta bacakta V-uçlar, kılavuz eksen çizgileri ve delikler. Tüm ölçüler canlı:
 * İç/Ort/Dış Pencere Eni-Boyu, motorun LL / CL / Wmax / limbFront değerlerinden.
 * Bobin alt/üst takozları girilmişse pencere içinde gösterilir.
 */
export function GettingStarted({ onLoadExample }) {
  return (
    <div className="p-6 border rounded-lg" style={{ borderColor: LINE, background: CARD }}>
      <p className="text-base font-semibold mb-3" style={{ color: INK }}>
        {tr("Başlamak için")}
      </p>
      <p className="text-[13px] leading-relaxed mb-3" style={{ color: INK }}>
        {tr("Uygulama boş bir formla açılır. Hesabın çalışması için önce bir tasarımı tanımlayan asgari alanlar gereklidir:")}{" "}<b>{tr("güç, frekans, YG ve AG anma gerilimi")}</b>{" "}{tr("(İsterler bölümü) ile")}{" "}<b>{tr("çekirdek çapı, AG sarım sayısı ve inşa boyu")}</b>{" "}{tr("(Sargılar ve Nüve bölümleri).")}
      </p>
      <ol className="text-[13px] leading-relaxed mb-4 pl-4 list-decimal" style={{ color: STEEL }}>
        <li><b>{tr("İsterler")}</b>{" "}{tr("bölümünü doldurun (güç, gerilimler, bağlantı grubu, garanti değerleri).")}</li>
        <li><b>{tr("Ön tasarım")}</b>{" "}{tr("bölümündeki")}{" "}<b>{tr("“Ön Tasarım Öner”")}</b>{" "}{tr("düğmesine basın — çekirdek çapı, sarım sayısı, iletken ölçüleri ve yalıtım kalınlıkları isterlerden türetilir.")}</li>
        <li>{tr("Sonuçlar sağda anında görünür;")}{" "}<b>{tr("Sargılar")}</b>, <b>{tr("Nüve")}</b>{" "}{tr("ve")}{" "}<b>{tr("Soğutma ve tank")}</b>{" "}{tr("bölümlerinden ince ayar yapın. En ucuz uygun tasarım için")}{" "}<b>{tr("Optimizasyon")}</b>{" "}{tr("sekmesini kullanın.")}</li>
      </ol>
      <button onClick={onLoadExample} className="w-full h-9 rounded-md text-[13px] font-semibold"
              style={{ background: ACCENT, color: "#fff" }}>
        {tr("Örnek tasarımı yükle")}
      </button>
      <p className="text-[10px] mt-2" style={{ color: STEEL }}>
        {tr("Örnek, yuvarlak anma değerlerinden (5000 kVA, 30000/15000 V, Dyn11) türetilmiş jenerik bir başlangıçtır; gerçek bir projeye ait değildir.")}
      </p>
    </div>
  );
}

/* ---- TASARIM KİMLİK KARTI (yazdırılabilir özet) ----
 * Üretim föylerindeki "tasarım belgesi" başlık tablosuna benzer özet kart
 * formatına benzer, tek bakışta garanti/hesap/tolerans/sapma özeti. "Yazdır"
 * butonu yalnızca bu kartı yazdırır (id="print-card" + @media print kuralı). */
export function DesignIdCard({ manual, inp }) {
  if (!manual) return null;
  const sapma = (hesap, garanti) => (garanti > 0 ? ((hesap - garanti) / garanti) * 100 : null);
  const tP0 = (inp.P0Tol ?? 0.15) * 100, tPk = (inp.PkTol ?? 0.15) * 100, tZ = (manual.ZtolUsed ?? inp.Ztol ?? 0.10) * 100;
  // Renk, motorun ihlal kuralıyla aynı: kayıplar yalnızca üst toleransı aşınca,
  // Uk iki yönlü toleransın dışına çıkınca, LpA garantiyi aşınca kırmızı.
  const rows = [
    ["P0 (W)", inp.P0g, manual.P0, `+${pct(tP0.toFixed(0))}`, sapma(manual.P0, inp.P0g), (s) => s <= tP0],
    ["Pk (W)", inp.Pkg, manual.Pk, `+${pct(tPk.toFixed(0))}`, sapma(manual.Pk, inp.Pkg), (s) => s <= tPk],
    ["Uk (%)", inp.Zg, manual.Z, `±${pct(tZ.toFixed(0))}`, sapma(manual.Z, inp.Zg), (s) => Math.abs(s) <= tZ],
    ["LpA (dB)", inp.LPAg > 0 ? inp.LPAg : null, manual.LpA, "–", inp.LPAg > 0 ? sapma(manual.LpA, inp.LPAg) : null, (s) => s <= 0],
  ];
  return (
    <div id="print-card" className="p-4 border rounded-lg" style={{ borderColor: LINE, background: CARD }}>
      <div className="flex items-center justify-between mb-2">
        <p className="text-[13px] font-semibold" style={{ color: INK }}>{tr("Tasarım kimlik kartı")}</p>
        <button type="button" onClick={() => window.print()} title={tr("Tüm bölümleri içeren A4 raporu yazdır veya PDF olarak kaydet")} className="text-[10px] px-2 py-1 rounded border no-print" style={{ borderColor: LINE, color: STEEL }}>{tr("Raporu yazdır / PDF")}</button>
      </div>
      <table className="w-full text-[11px] mb-2">
        <tbody>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>{tr("Güç / Gerilim")}</td><td className="py-0.5 font-mono">{inp.S} kVA — {inp.U1}/{inp.U2} V, {inp.group}</td></tr>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>{tr("Sargı")}</td><td className="py-0.5 font-mono">{tr("AG {0} T={1} / YG {2} T={3}", matLabel(manual.lvMat), inp.T2, matLabel(manual.hvMat), manual.T1r)}</td></tr>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>{tr("Çekirdek")}</td><td className="py-0.5 font-mono">{tr("{0}, d={1}mm, Anet={2}cm², B={3}T", tr(inp.coreMat), inp.d, fmt(manual.Anet / 100, 1), fmt(manual.B, 3))}</td></tr>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>{tr("Kazan")}</td><td className="py-0.5 font-mono">{fmt(manual.TL, 0)}×{fmt(manual.TW, 0)}×{fmt(manual.TH, 0)} mm, {inp.cool === "fin" ? tr("dalga duvarlı") : tr("radyatörlü")}</td></tr>
        </tbody>
      </table>
      <table className="w-full text-[10px]">
        <thead>
          <tr style={{ color: STEEL }}>
            <td className="pb-1">{tr("Değer")}</td><td className="pb-1 text-right">{tr("Garanti")}</td><td className="pb-1 text-right">{tr("Hesap")}</td><td className="pb-1 text-right">{tr("Tolerans")}</td><td className="pb-1 text-right">{tr("Sapma")}</td>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, g, h, tol, s, ok], i) => (
            <tr key={i}>
              <td className="py-0.5" style={{ color: STEEL }}>{label}</td>
              <td className="py-0.5 text-right font-mono">{g != null ? fmt(g, 2) : "–"}</td>
              <td className="py-0.5 text-right font-mono">{fmt(h, 2)}</td>
              <td className="py-0.5 text-right font-mono">{tol}</td>
              <td className="py-0.5 text-right font-mono" style={{ color: s != null && !ok(s) ? BAD : OK }}>{s != null ? pct(s.toFixed(1)) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
/* ---- AKTİF ELLE DEĞERLER (geçersiz kılınan otomatik hesaplar) ----
 * Girdilerin çoğu "0 = otomatik" kuralıyla çalışıyor; bu panel şu an hangi
 * elle değerin devrede olduğunu, onun yerine geçtiği otomatik değeri ve
 * hangi çıktıları etkilediğini tek bakışta gösterir.
 */
export function ActiveOverrides({ manual, inp, onJump }) {
  if (!manual) return null;
  const rows = [
    { k: "AnetOverride", on: inp.AnetOverride > 0, label: tr("Net kesit (Anet)"), used: `${fmt(manual.Anet, 0)} mm²`, auto: `${fmt(manual.AnetAuto, 0)} mm²`, affects: tr("B, Gfe, P0, I0 — geometriyi (Wmax, pencere) ETKİLEMEZ") },
    { k: "stepWidthsManual", on: !inp.AnetOverride && manual.stepWidthsManualOn, label: tr("Kademe genişlikleri"), used: tr("elle liste + sac yuvarlaması"), auto: tr("formülden (10mm yuvarlama)"), affects: tr("Anet, Wmax → Gfe, P0, pencere/nüve boyutları") },
    { k: "LLoverride", on: inp.LLoverride > 0, label: tr("İç pencere boyu (LL)"), used: `${fmt(manual.LL, 0)} mm`, auto: `${fmt(manual.LLmin, 0)} mm`, affects: tr("Gfe, Hoil, TH, nüve yüksekliği") },
    { k: "winWoverride", on: inp.winWoverride > 0, label: tr("İç pencere eni / CL"), used: `${fmt(manual.CL, 0)} mm`, auto: `${fmt(manual.AES, 0)} mm`, affects: tr("AWF, Gfe, TL, nüve genişliği — sargı çaplarını ETKİLEMEZ") },
    { k: "lvRadyal", on: inp.lvRadyal > 0, label: tr("AG radyal (W2r)"), used: `${fmt(manual.W2r, 1)} mm`, auto: `${fmt(manual.W2rAuto, 1)} mm`, affects: tr("DlvO, DhvI/DhvO, reaktans, hoop — iletken kesiti/direnci ETKİLEMEZ") },
    { k: "hvRadyal", on: inp.hvRadyal > 0, label: tr("YG radyal (W1r)"), used: `${fmt(manual.W1r, 1)} mm`, auto: `${fmt(manual.W1rAuto, 1)} mm`, affects: tr("DhvO, reaktans, hoop — iletken kesiti/direnci ETKİLEMEZ") },
    { k: "kalipEkstraRound", on: manual.coreShape !== "oval" && (inp.kalipEkstraRound || 0) > 0, label: tr("Ek kalıp silindiri (yuvarlak)"), used: tr("{0} mm ilave", fmt(inp.kalipEkstraRound, 1)), auto: tr("0 mm (yok)"), affects: tr("DlvI/DlvO/DhvI/DhvO, reaktans, Gcu, hoop") },
    { k: "lvHw", on: inp.lvHw > 0 && inp.lvHw !== inp.Hw, label: tr("İnşa boyu (AG'den, lvHw)"), used: `${fmt(inp.lvHw, 0)} mm`, auto: tr("{0} mm (eski Hw alanı)", fmt(inp.Hw, 0)), affects: tr("Ortak inşa boyu, YG'ye kalan boy, LL") },
    { k: "gOverride", on: inp.gOverride > 0, label: tr("Gradyan limiti"), used: `${fmt(manual.gLimit, 1)} K`, auto: `${fmt(inp.dtw - 0.8 * inp.dto, 1)} K (dtw−0.8·dto)`, affects: tr("Sadece kısıt kontrolü (soğutma boyutlamasını değiştirmez)") },
    { k: "tankPlateT", on: inp.tankPlateT > 0 && inp.tankPlateT !== 5, label: tr("Tank sac kalınlığı"), used: `${fmt(manual.tankPlateT, 1)} mm`, auto: "5 mm", affects: tr("Gtank, dolaylı olarak Goil (yer değişimi)") },
    { k: "autoGeom", on: !inp.autoGeom, label: tr("Elektriksel boşluklar"), used: tr("elle (panel)"), auto: tr("IEC/Um tablosundan"), affects: tr("aCoreLV/gHVLV (yuvarlak), cpp, cy, edge, cts, ctl, hE, hG, hgas") },
    { k: "autoEmp", on: !inp.autoEmp, label: tr("Kaçak kayıplar"), used: tr("elle (panel)"), auto: tr("S bazlı ampirik formül"), affects: "Ptank, Pbush, Plead → Pstray, Pk" },
  ].filter((row) => row.on);
  if (rows.length === 0) return null;
  return (
    <div className="p-4 border rounded-lg" style={{ borderColor: WARN_LINE, background: WARN_BG }}>
      <p className="text-[13px] font-semibold mb-1" style={{ color: WARN }}>{tr("Etkin elle değerler ({0})", rows.length)}</p>
      <table className="w-full text-[11px]">
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="align-top" style={{ borderTop: i > 0 ? "1px solid #F1E2B0" : "none" }}>
              <td className="py-1 pr-2 font-bold" style={{ color: "#7A5C0A", whiteSpace: "nowrap" }}>{row.label}</td>
              <td className="py-1 pr-2" style={{ fontFamily: MONO, color: INK }}>{row.used}<div className="text-[10px] opacity-60" style={{ fontFamily: "inherit" }}>{tr("otomatik olsaydı: {0}", row.auto)}</div></td>
              <td className="py-1" style={{ color: STEEL }}>{row.affects}</td>
              {onJump && (
                <td className="py-1 pl-2 text-right">
                  <button type="button" onClick={() => onJump(row.k)} className="text-xs whitespace-nowrap hover:underline" style={{ color: ACCENT }}>{tr("Düzenle →")}</button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function CoreFrontView({ manual, inp }) {
  if (!manual || !(manual.coreW > 0) || !(manual.coreH > 0)) return null;
  const W = manual.coreW, H = manual.coreH;
  const yw = manual.Wmax, lw = manual.limbFront, LL = manual.LL, winW = manual.winW;
  const xc = W / 2;
  const pad = Math.max(W, H) * 0.16;
  const fs = Math.max(W, H) * 0.026;           // yazı boyu
  const holeR = Math.min(yw, lw) * 0.09;
  const YOKE = "#5B6B7B", LIMB = "#96A6B4", JOINT = "#3B4A58";
  const dim = (x1, y1, x2, y2, label, opts = {}) => {
    const vert = Math.abs(x2 - x1) < 1e-6;
    const tx = (x1 + x2) / 2, ty = (y1 + y2) / 2;
    return (
      <g stroke={INK} strokeWidth={fs * 0.06} fill={INK}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        {vert ? (<>
          <line x1={x1 - fs * 0.4} y1={y1} x2={x1 + fs * 0.4} y2={y1} />
          <line x1={x2 - fs * 0.4} y1={y2} x2={x2 + fs * 0.4} y2={y2} />
          <text x={tx - fs * 0.35} y={ty} fontSize={fs} textAnchor="middle" stroke="none"
                transform={`rotate(-90 ${tx - fs * 0.35} ${ty})`}>{label}</text>
        </>) : (<>
          <line x1={x1} y1={y1 - fs * 0.4} x2={x1} y2={y1 + fs * 0.4} />
          <line x1={x2} y1={y2 - fs * 0.4} x2={x2} y2={y2 + fs * 0.4} />
          <text x={tx} y={ty - fs * 0.35} fontSize={fs} textAnchor="middle" stroke="none">{label}</text>
        </>)}
      </g>
    );
  };
  const winRects = [[lw, yw], [lw + winW + lw, yw]]; // iki pencerenin sol-üst köşeleri
  const takA = manual.takozAlt || 0, takU = manual.takozUst || 0;
  const presT = manual.presBarT || 0; // sıkıştırma demiri (görsel amaçlı, ağırlığa dahil değil)
  const tieN = manual.tieRodN || 0, tieD = manual.tieRodD || 0; // dikey tij (görsel amaçlı)
  const rodR = Math.max(fs * 0.35, tieD * 0.06);
  // Tijler pencerelerin dışında, boyunduruk/bacak genişliği içinde eşit aralıklı yerleştirilir
  const tieXs = tieN > 0 ? Array.from({ length: tieN }, (_, i) => {
    const slot = i % 4; // 0:sol dış,1:orta-sol,2:orta-sağ,3:sağ dış — 4'ten fazlaysa tekrar döner
    const base = [lw * 0.5, xc - lw * 0.25, xc + lw * 0.25, W - lw * 0.5][slot];
    return base;
  }) : [];
  return (
    <div className="flex flex-col items-center justify-center p-4 border rounded-lg bg-white" style={{ borderColor: LINE }}>
      <p className="text-[13px] font-semibold mb-3 self-start" style={{ color: INK }}>{tr("Nüve (karşıdan)")}</p>
      <svg viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}`} className="w-full max-w-md" style={{ maxHeight: "320px" }}>
        {/* boyunduruklar (üst-alt, orta bacak V'si etrafında iki parça) */}
        <polygon points={`0,0 ${xc},0 ${xc - lw / 2},${yw} ${lw},${yw}`} fill={YOKE} />
        <polygon points={`${xc},0 ${W},0 ${W - lw},${yw} ${xc + lw / 2},${yw}`} fill={YOKE} />
        <polygon points={`0,${H} ${xc},${H} ${xc - lw / 2},${H - yw} ${lw},${H - yw}`} fill={YOKE} />
        <polygon points={`${xc},${H} ${W},${H} ${W - lw},${H - yw} ${xc + lw / 2},${H - yw}`} fill={YOKE} />
        {/* bacaklar */}
        <polygon points={`0,0 ${lw},${yw} ${lw},${H - yw} 0,${H}`} fill={LIMB} />
        <polygon points={`${W},0 ${W - lw},${yw} ${W - lw},${H - yw} ${W},${H}`} fill={LIMB} />
        <polygon points={`${xc},0 ${xc + lw / 2},${yw} ${xc + lw / 2},${H - yw} ${xc},${H} ${xc - lw / 2},${H - yw} ${xc - lw / 2},${yw}`} fill={LIMB} />
        {/* birleşim çizgileri */}
        <g stroke={JOINT} strokeWidth={fs * 0.08} fill="none">
          <line x1="0" y1="0" x2={lw} y2={yw} /><line x1={W} y1="0" x2={W - lw} y2={yw} />
          <line x1="0" y1={H} x2={lw} y2={H - yw} /><line x1={W} y1={H} x2={W - lw} y2={H - yw} />
          <line x1={xc - lw / 2} y1={yw} x2={xc} y2="0" /><line x1={xc} y1="0" x2={xc + lw / 2} y2={yw} />
          <line x1={xc - lw / 2} y1={H - yw} x2={xc} y2={H} /><line x1={xc} y1={H} x2={xc + lw / 2} y2={H - yw} />
        </g>
        {/* takozlar */}
        {takU > 0 && winRects.map(([wx], i) => (
          <rect key={`tu-${i}`} x={wx + winW * 0.15} y={yw} width={winW * 0.7} height={takU} fill="#A16207" opacity="0.55" />
        ))}
        {takA > 0 && winRects.map(([wx], i) => (
          <rect key={`ta-${i}`} x={wx + winW * 0.15} y={yw + LL - takA} width={winW * 0.7} height={takA} fill="#A16207" opacity="0.55" />
        ))}
        {/* sıkıştırma demiri (presbant) — takozun hemen dışında, tüm genişlik boyunca */}
        {presT > 0 && (<>
          <rect x={lw * 0.4} y={yw - presT} width={W - lw * 0.8} height={presT} fill="#2B3644" opacity="0.85" />
          <rect x={lw * 0.4} y={yw + LL} width={W - lw * 0.8} height={presT} fill="#2B3644" opacity="0.85" />
        </>)}
        {/* dikey tij — alt ve üst sıkıştırma demirini birbirine bağlar, aktif kısmın
            rijitliğini sağlar; uçlarda cıvata/somun sembolü */}
        {presT > 0 && tieN > 0 && tieXs.map((x, i) => (
          <g key={`tie-${i}`}>
            <line x1={x} y1={yw} x2={x} y2={yw + LL} stroke="#8A94A0" strokeWidth={rodR * 1.6} opacity="0.85" />
            <rect x={x - rodR} y={yw - presT * 0.6} width={rodR * 2} height={presT * 0.5} fill="#3B4A58" />
            <rect x={x - rodR} y={yw + LL + presT * 0.1} width={rodR * 2} height={presT * 0.5} fill="#3B4A58" />
          </g>
        ))}
        {/* eksen çizgileri + delikler */}
        <g stroke={JOINT} strokeWidth={fs * 0.05} strokeDasharray={`${fs * 0.5} ${fs * 0.35}`}>
          {[lw / 2, xc, W - lw / 2].map((x, i) => <line key={`v${i}`} x1={x} y1="0" x2={x} y2={H} />)}
          {[yw / 2, H - yw / 2].map((y, i) => <line key={`h${i}`} x1="0" y1={y} x2={W} y2={y} />)}
        </g>
        <g fill={PAPER} stroke={JOINT} strokeWidth={fs * 0.05}>
          {[lw / 2, xc, W - lw / 2].flatMap((x) => [yw + LL * 0.28, yw + LL * 0.72].map((y, j) => <circle key={`hl-${x}-${j}`} cx={x} cy={y} r={holeR} />))}
          {[(lw / 2 + xc) / 2, (xc + W - lw / 2) / 2].flatMap((x) => [yw / 2, H - yw / 2].map((y, j) => <circle key={`hy-${x}-${j}`} cx={x} cy={y} r={holeR} />))}
        </g>
        {/* ölçüler */}
        {dim(-pad * 0.62, 0, -pad * 0.62, H, tr("Dış Pencere Boyu {0}", fmt(H, 0)))}
        {dim(-pad * 0.22, yw / 2, -pad * 0.22, H - yw / 2, tr("Ort. {0}", fmt(manual.ortBoyu, 0)))}
        {dim(lw + winW * 0.5, yw, lw + winW * 0.5, yw + LL, tr("İç Pencere Boyu {0}", fmt(LL, 0)))}
        {dim(xc, -pad * 0.5, W - lw / 2, -pad * 0.5, tr("Ort. Pencere Eni {0}", fmt(manual.ortEni, 0)))}
        {dim(lw + winW + lw, yw + LL * 0.55, lw + winW + lw + winW, yw + LL * 0.55, tr("İç {0}", fmt(winW, 0)))}
        {dim(0, H + pad * 0.5, W, H + pad * 0.5, tr("Dış Pencere Eni {0}", fmt(W, 0)))}
      </svg>
      <div className="flex flex-wrap justify-center gap-3 mt-2 text-[10px] font-mono" style={{ color: STEEL }}>
        <span>{tr("Bacak/boyunduruk = {0}/{1} mm", fmt(lw, 0), fmt(yw, 0))}</span>
        <span>{manual.stepLap ? tr("Step-lap {0}×{1} · kaydırma {2} mm", inp.stepLapN, inp.stepLapSheets, inp.stepLapShift) : tr("Normal bindirmeli birleşim")}</span>
        {manual.coreSym === "asim" && <span>{tr("Asimetrik kesit: AG {0} / YG {1} kademe", inp.nStepsAG, inp.nStepsYG)}</span>}
        {(takA > 0 || takU > 0) && <span>{tr("Takoz alt/üst = {0}/{1} mm", fmt(takA, 0), fmt(takU, 0))}</span>}
        {presT > 0 && <span style={{ color: "#2B3644" }}>{tr("Sıkıştırma demiri (presbant) = {0} mm (görsel, ağırlığa dahil değil)", fmt(presT, 0))}</span>}
        {presT > 0 && tieN > 0 && <span style={{ color: "#3B4A58" }}>{tr("{0} adet Ø{1}mm dikey tij (alt-üst presbant bağlantısı, görsel)", tieN, fmt(tieD, 0))}</span>}
      </div>
    </div>
  );
}
/* ---- KAZAN ÜSTTEN GÖRÜNÜM (SVG) ----
 * Üç bacak/bobin, tank içinde üstten bakış. Gösterir: AWF (bobinler arası
 * boşluk — komşu bobinlerin dış yüzeyleri arası, faz–faz mesafesi cpp),
 * A(ES)/CL (bacak ekseni aralığı), cts (tank–sargı, uzunluk yönünde uç
 * boşluğu) ve ctl (tank–bacak, genişlik/derinlik yönünde yan boşluk).
 * Oval bobinlerde düz kenar, dizilim yönüne (ovalYerlesim) göre otomatik
 * doğru eksende çizilir — flatLen=0 olduğunda tüm şekiller daireye iner.
 */
export function TankTopView({ manual }) {
  if (!manual || !(manual.TL > 0) || !(manual.TW > 0)) return null;
  const { TL, TW, CL, AWF, cts, ctl, alongRow, acrossRow, ovalYerlesim } = manual;
  const dimsFor = (D, flat) => (ovalYerlesim === "dar" ? { wx: D, wy: D + flat } : { wx: D + flat, wy: D });
  const core = dimsFor(manual.dCore, manual.flatLen);
  const ag = dimsFor(manual.DlvO, manual.flatLvO);
  const yg = dimsFor(manual.DhvO, manual.flatHvO);
  const pad = Math.max(TL, TW) * 0.14;
  const fs = Math.max(TL, TW) * 0.024;
  const legX = [0, 1, 2].map((i) => cts + alongRow / 2 + i * CL);
  const cy = TW / 2;
  const ovalRect = (cxp, cyp, wx, wy, color, fill, opacity) => (
    <rect x={cxp - wx / 2} y={cyp - wy / 2} width={wx} height={wy}
          rx={Math.min(wx, wy) / 2} ry={Math.min(wx, wy) / 2}
          fill={fill} opacity={opacity} stroke={color} strokeWidth={fs * 0.1} />
  );
  const dim = (x1, y1, x2, y2, label, color = INK) => {
    const vert = Math.abs(x2 - x1) < 1e-6;
    const tx = (x1 + x2) / 2, ty = (y1 + y2) / 2;
    return (
      <g stroke={color} strokeWidth={fs * 0.07} fill={color}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        {vert ? (<>
          <line x1={x1 - fs * 0.4} y1={y1} x2={x1 + fs * 0.4} y2={y1} />
          <line x1={x2 - fs * 0.4} y1={y2} x2={x2 + fs * 0.4} y2={y2} />
          <text x={tx - fs * 0.35} y={ty} fontSize={fs} textAnchor="middle" stroke="none" transform={`rotate(-90 ${tx - fs * 0.35} ${ty})`}>{label}</text>
        </>) : (<>
          <line x1={x1} y1={y1 - fs * 0.4} x2={x1} y2={y1 + fs * 0.4} />
          <line x1={x2} y1={y2 - fs * 0.4} x2={x2} y2={y2 + fs * 0.4} />
          <text x={tx} y={ty - fs * 0.35} fontSize={fs} textAnchor="middle" stroke="none">{label}</text>
        </>)}
      </g>
    );
  };
  return (
    <div className="flex flex-col items-center justify-center p-4 border rounded-lg bg-white" style={{ borderColor: LINE }}>
      <p className="text-[13px] font-semibold mb-3 self-start" style={{ color: INK }}>{tr("Kazan (üstten)")}</p>
      <svg viewBox={`${-pad} ${-pad * 1.3} ${TL + 2 * pad} ${TW + 2.3 * pad}`} className="w-full max-w-lg" style={{ maxHeight: "300px" }}>
        <rect x="0" y="0" width={TL} height={TW} fill="none" stroke={INK} strokeWidth={fs * 0.12} />
        {legX.map((x, i) => (
          <React.Fragment key={i}>
            {ovalRect(x, cy, core.wx, core.wy, "#64748B", "#94A3B8", 0.55)}
            {ovalRect(x, cy, ag.wx, ag.wy, "#B45309", "none", 0.9)}
            {ovalRect(x, cy, yg.wx, yg.wy, "#B91C1C", "none", 0.85)}
            {i < 2 && dim(x + yg.wx / 2, cy, legX[i + 1] - yg.wx / 2, cy, `AWF ${fmt(AWF, 0)}`, "#B91C1C")}
            {i < 2 && dim(x, cy + yg.wy / 2 + fs * 1.6, legX[i + 1], cy + yg.wy / 2 + fs * 1.6, `A(ES) ${fmt(CL, 0)}`)}
          </React.Fragment>
        ))}
        {dim(0, cy - yg.wy / 2 - fs * 2.6, legX[0] - yg.wx / 2, cy - yg.wy / 2 - fs * 2.6, `cts ${fmt(cts, 0)}`, "#1F7A5C")}
        {dim(-fs * 2.2, cy - yg.wy / 2, -fs * 2.2, cy - TW / 2, `ctl ${fmt(ctl, 0)}`, "#1F7A5C")}
        {dim(0, TW + pad * 0.6, TL, TW + pad * 0.6, tr("Tank Uzunluğu (TL) {0}", fmt(TL, 0)))}
        {dim(-pad * 0.85, 0, -pad * 0.85, TW, `TW ${fmt(TW, 0)}`)}
        {/* Bara çıkışı — hangi sargıdan (AG/YG) çıktığı ve anma akımı, en dıştaki
            bacağın kenarından şematik olarak işaretlenir (gerçek yönlendirme değil,
            bilgilendirme amaçlı) */}
        {manual.bara && (() => {
          const isHV = manual.bara.winding === "YG";
          const bColor = isHV ? "#B91C1C" : "#B45309";
          const outer = isHV ? yg : ag;
          const bx = legX[2], by = cy - outer.wy / 2;
          return (
            <g>
              <circle cx={bx} cy={by} r={fs * 0.5} fill={bColor} />
              <line x1={bx} y1={by} x2={bx} y2={by - fs * 2.2} stroke={bColor} strokeWidth={fs * 0.15} />
              <text x={bx} y={by - fs * 2.6} fontSize={fs} textAnchor="middle" fill={bColor}>
                {tr("{0} Bara Çıkışı — I={1}A, {2}×kesit", tr(manual.bara.winding), fmt(manual.bara.Irated, 0), manual.bara.n)}
              </text>
            </g>
          );
        })()}
      </svg>
      <div className="flex flex-wrap justify-center gap-3 mt-2 text-[10px] font-mono" style={{ color: STEEL }}>
        <span style={{ color: "#B91C1C" }}>{tr("AWF = bobinler arası boşluk (dış yüzey–dış yüzey, = faz–faz cpp)")}</span>
        <span>{tr("A(ES) = bacak ekseni aralığı")}</span>
        <span style={{ color: "#1F7A5C" }}>{tr("cts = tank–sargı (uzunluk yönü uç boşluğu)")}</span>
        <span style={{ color: "#1F7A5C" }}>{tr("ctl = tank–bacak (genişlik/derinlik yön yan boşluğu)")}</span>
        {manual.bara && <span style={{ color: ACCENT }}>{tr("Bara çıkışı şematiktir — gerçek yönlendirme üretim çizimine göre değişir")}</span>}
      </div>
    </div>
  );
}

/* ---- KAZAN YANDAN GÖRÜNÜM + DALGA DUVAR PANELLERİ ----
 * Üretim belgesindeki "Dalga Duvar Üretim Sayfası" formatına benzer: kazan
 * yandan görünümü (yağ seviyesi + dalga duvar kuşağı) üstte, uzun/kısa kenar
 * panel detayları (fin sayısı, adımı, derinliği, yüksekliği ölçülü) altta.
 * Sadece cool==="fin" (dalga duvarlı kazan) modunda ve finN>0 iken görünür.
 * Girdi panelindeki finD/finPitch/finT/finCover override'ları buradaki
 * çizimi DE besler — yani ölçüleri değiştirince çizim canlı güncellenir. */
export function CoolingTankView({ manual }) {
  if (!manual || !(manual.finN > 0) || !(manual.TL > 0)) return null;
  const { TL, TW, TH, Hoil, finH, finDUsed, finPitch, finT, finNLong, finNShort, finSizeMode, finFrame } = manual;

  const dimH = (x1, y1, x2, y2, label, color = INK, fs = 10) => (
    <g stroke={color} strokeWidth={fs * 0.08} fill={color}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <line x1={x1} y1={y1 - fs * 0.4} x2={x1} y2={y1 + fs * 0.4} />
      <line x1={x2} y1={y2 - fs * 0.4} x2={x2} y2={y2 + fs * 0.4} />
      <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - fs * 0.4} fontSize={fs} textAnchor="middle" stroke="none">{label}</text>
    </g>
  );

  // Yandan görünüm (kazan zarfı + yağ seviyesi + dalga duvar kuşağı)
  const sfs = Math.max(TL, TH) * 0.026;
  const spad = sfs * 3;
  const skirt = Math.min(finH, TH);

  // Panel detayları — bir panelde N fin, marginX ortalar
  const panelSvg = (length, n, keyBase) => {
    const h = finH;
    // "olcu" modunda gerçek çerçeve payı kullanılır (üretim sayfasındaki gibi);
    // "oran" modunda çizim için ortalanmış bir pay yaklaşımı kullanılır.
    const marginX = finSizeMode === "olcu" ? Math.max(0, finFrame || 0)
      : Math.max(0, (length - (n > 0 ? (n - 1) * finPitch + finDUsed : 0)) / 2);
    const fs = Math.max(length, h) * 0.028;
    const pad = fs * 3;
    return (
      <svg key={keyBase} viewBox={`${-pad} ${-pad * 1.4} ${length + 2 * pad} ${h + pad * 2.8}`} className="w-full" style={{ maxHeight: "170px" }}>
        <rect x={0} y={0} width={length} height={h} fill="none" stroke={LINE} strokeWidth={fs * 0.06} />
        {/* Çizim güvenliği: çok küçük hatvede milyonlarca SVG öğesi üretmemek için sınır */}
        {Array.from({ length: Number.isFinite(n) ? Math.min(Math.max(0, Math.floor(n)), 400) : 0 }, (_, i) => (
          <rect key={i} x={marginX + i * finPitch} y={0} width={finDUsed} height={h} fill="#94A3B8" opacity={0.75} stroke={INK} strokeWidth={fs * 0.05} />
        ))}
        {n >= 2 && dimH(marginX, -fs * 0.8, marginX + finPitch, -fs * 0.8, tr("adım {0}", fmt(finPitch, 0)), "#B45309", fs)}
        {n >= 1 && dimH(marginX, h + fs * 1.4, marginX + finDUsed, h + fs * 1.4, tr("derinlik {0}", fmt(finDUsed, 0)), ACCENT, fs)}
        {dimH(0, h + fs * 2.6, length, h + fs * 2.6, tr("{0} adet — panel boyu {1} mm", n, fmt(length, 0)), INK, fs)}
        <text x={-fs * 0.6} y={h / 2} fontSize={fs} textAnchor="end" fill={STEEL} transform={`rotate(-90 ${-fs * 0.6} ${h / 2})`}>{tr("Fin yük. {0}", fmt(h, 0))}</text>
      </svg>
    );
  };

  return (
    <div className="flex flex-col items-center justify-center p-4 border rounded-lg bg-white" style={{ borderColor: LINE }}>
      <p className="text-[13px] font-semibold mb-3 self-start" style={{ color: INK }}>{tr("Soğutma kazanı (yandan) ve dalga duvar panelleri")}</p>
      <svg viewBox={`${-spad} ${-spad} ${TL + 2 * spad} ${TH + spad * 2.2}`} className="w-full max-w-lg" style={{ maxHeight: "220px" }}>
        <rect x={0} y={0} width={TL} height={TH} fill="none" stroke={INK} strokeWidth={sfs * 0.12} />
        <rect x={0} y={TH - Hoil} width={TL} height={Hoil} fill="#B45309" opacity={0.08} />
        <line x1={0} y1={TH - Hoil} x2={TL} y2={TH - Hoil} stroke="#B45309" strokeWidth={sfs * 0.09} strokeDasharray={`${sfs * 0.6},${sfs * 0.4}`} />
        <rect x={0} y={TH - skirt} width={TL} height={skirt} fill="none" stroke="#5C6C7C" strokeWidth={sfs * 0.07} strokeDasharray={`${sfs * 0.3},${sfs * 0.3}`} />
        {/* taban rayı — aktif kısmın (alt sıkıştırma demiri) kazan tabanına
            cıvatalandığı kaide (fotoğraftaki delikli ray) */}
        <rect x={TL * 0.06} y={TH - sfs * 1.2} width={TL * 0.88} height={sfs * 1.0} fill="#3B4A58" opacity="0.85" />
        {Array.from({ length: 8 }, (_, i) => (
          <circle key={`rh-${i}`} cx={TL * 0.1 + i * (TL * 0.8 / 7)} cy={TH - sfs * 0.7} r={sfs * 0.16} fill={PAPER} stroke="#1B222C" strokeWidth={sfs * 0.04} />
        ))}
        <text x={TL + sfs * 0.5} y={TH - sfs * 0.7} fontSize={sfs} fill="#3B4A58">{tr("Taban rayı (cıvatalı)")}</text>
        <text x={TL + sfs * 0.5} y={TH - Hoil} fontSize={sfs} fill="#B45309">{tr("Yağ seviyesi (Hoil {0})", fmt(Hoil, 0))}</text>
        <text x={TL + sfs * 0.5} y={TH - skirt / 2} fontSize={sfs} fill={STEEL}>{tr("Dalga duvar kuşağı ({0})", fmt(skirt, 0))}</text>
        {dimH(0, TH + sfs * 1.6, TL, TH + sfs * 1.6, tr("Tank Uzunluğu (TL) {0}", fmt(TL, 0)), INK, sfs)}
        <g transform={`translate(${-sfs * 2.4} 0) rotate(-90 ${-sfs * 2.4 + TH/2} ${TH/2})`} />
        <text x={-sfs * 1.6} y={TH / 2} fontSize={sfs} textAnchor="middle" transform={`rotate(-90 ${-sfs * 1.6} ${TH / 2})`}>{`TH ${fmt(TH, 0)}`}</text>
      </svg>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full mt-2">
        <div>
          <p className="text-[10px] font-semibold mb-1" style={{ color: STEEL }}>{tr("Uzun Kenar (×2)")}</p>
          {panelSvg(TL, finNLong, "long")}
        </div>
        <div>
          <p className="text-[10px] font-semibold mb-1" style={{ color: STEEL }}>{tr("Kısa Kenar (×2)")}</p>
          {panelSvg(TW, finNShort, "short")}
        </div>
      </div>
      <p className="text-[10px] mt-2 text-center" style={{ color: STEEL }}>
        {tr("Toplam {0} dalga duvar payı, Soğutma & Tank panelindeki \"Dalga duvar genişliği / adımı / sac kalınlığı\" girdilerinden canlı hesaplanır (uzun/kısa kenar dağılımı TL/TW oranına göredir, yalnızca çizim amaçlıdır — kapasite ve ağırlık hesabı toplam fin sayısını kullanır).", manual.finN)}
      </p>
    </div>
  );
}

/* ---- GENLEŞME / GAZ YASTIĞI ŞEMASI ----
 * "depo" (genleşme deposu): yatay silindir şeklinde bir konservatör şeması,
 * dolum seviyesi + genleşme payı (Vcons) gösterilir. Kapasite için kapalı bir form
 * bulunmadığından kalibre edilmemiş bir kural kullanılır (Ccons ≈ 3×Vcons, açıkça
 * etiketli) — sadece şematik/bilgilendirici.
 * "gaz" (hermetik, gaz yastıklı): tank üstündeki gaz boşluğu (hgas) ve
 * basınç değerleri (P2abs/dP) gösterilir. "duvar" (tam dolu) modunda boşluk yok. */
export function ExpansionView({ manual, inp }) {
  if (!manual || !(manual.TL > 0)) return null;
  const exp = inp.exp;
  if (exp === "duvar") {
    return (
      <div className="flex flex-col items-center justify-center p-4 border rounded-lg bg-white text-center" style={{ borderColor: LINE }}>
        <p className="text-[13px] font-semibold mb-3 self-start" style={{ color: INK }}>{tr("Genleşme")}</p>
        <p className="text-[11px]" style={{ color: STEEL }}>{tr("Hermetik (tam dolu) tip seçili — ayrı bir genleşme boşluğu/deposu yok, tank tamamen yağla dolu kabul edilir.")}</p>
      </div>
    );
  }
  if (exp === "gaz") {
    const W = manual.TL, H = Math.max(manual.hgas ?? 250, 80) * 1.6;
    const fs = W * 0.03, pad = fs * 3;
    const gasFrac = Math.min(0.9, Math.max(0.1, ((manual.hgas ?? 250)) / H));
    return (
      <div className="flex flex-col items-center justify-center p-4 border rounded-lg bg-white" style={{ borderColor: LINE }}>
        <p className="text-[13px] font-semibold mb-3 self-start" style={{ color: INK }}>{tr("Hermetik — gaz yastığı")}</p>
        <svg viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${H + 2.4 * pad}`} className="w-full max-w-md" style={{ maxHeight: "180px" }}>
          <rect x={0} y={0} width={W} height={H} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
          <rect x={0} y={0} width={W} height={H * gasFrac} fill="#7DA6C9" opacity={0.35} />
          <rect x={0} y={H * gasFrac} width={W} height={H * (1 - gasFrac)} fill="#B45309" opacity={0.12} />
          <line x1={0} y1={H * gasFrac} x2={W} y2={H * gasFrac} stroke="#B45309" strokeWidth={fs * 0.09} strokeDasharray={`${fs * 0.5},${fs * 0.35}`} />
          <text x={W / 2} y={H * gasFrac * 0.5 + fs * 0.4} fontSize={fs} textAnchor="middle" fill="#2B5A80">{tr("Gaz yastığı ≈ {0} mm", fmt(manual.hgas ?? 250, 0))}</text>
          <text x={W / 2} y={H * gasFrac + (H * (1 - gasFrac)) * 0.5 + fs * 0.4} fontSize={fs} textAnchor="middle" fill="#B45309">{tr("Yağ")}</text>
        </svg>
        <div className="flex flex-wrap justify-center gap-3 mt-2 text-[10px] font-mono" style={{ color: STEEL }}>
          <span>{tr("İşletme basıncı (dP): {0}", manual.dP != null ? `${fmt(manual.dP, 2)} kg/cm²` : "–")}</span>
          <span>{tr("Mutlak basınç (P2abs): {0}", manual.P2abs != null ? fmt(manual.P2abs, 2) : "–")}</span>
        </div>
      </div>
    );
  }
  // exp === "depo": yatay silindir konservatör şeması
  const Vcons = manual.Vcons ?? 0;
  const Ccons = (inp.consD > 0 && inp.consL > 0)
    ? (Math.PI / 4) * (inp.consD / 1000) ** 2 * (inp.consL / 1000) * 1000
    : Math.max(3 * Vcons, 20); // litre — kalibre edilmemiş yaklaşım, bkz. not
  const D = inp.consD > 0 ? inp.consD : 400; // mm, görsel varsayılan
  const L = inp.consL > 0 ? inp.consL : Math.max((Ccons * 1e6) / (Math.PI / 4 * D * D), 300); // mm
  const fillFrac = Ccons > 0 ? Math.min(0.95, Math.max(0.05, (0.5 * Ccons + Vcons / 2) / Ccons)) : 0.5;
  const fs = Math.max(L, D) * 0.03, pad = fs * 3;
  const r0 = D / 2;
  return (
    <div className="flex flex-col items-center justify-center p-4 border rounded-lg bg-white" style={{ borderColor: LINE }}>
      <p className="text-[13px] font-semibold mb-3 self-start" style={{ color: INK }}>{tr("Genleşme deposu (konservatör) — şematik")}</p>
      <svg viewBox={`${-pad} ${-pad} ${L + 2 * pad} ${D + 2.4 * pad}`} className="w-full max-w-md" style={{ maxHeight: "200px" }}>
        <rect x={r0} y={0} width={Math.max(L - D, 1)} height={D} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
        <circle cx={r0} cy={r0} r={r0} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
        <circle cx={L - r0} cy={r0} r={r0} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
        <rect x={0} y={D * (1 - fillFrac)} width={L} height={D * fillFrac} fill="#B45309" opacity={0.25} clipPath="none" />
        <line x1={0} y1={D * (1 - fillFrac)} x2={L} y2={D * (1 - fillFrac)} stroke="#B45309" strokeWidth={fs * 0.08} strokeDasharray={`${fs * 0.5},${fs * 0.35}`} />
        <text x={L / 2} y={-fs * 0.6} fontSize={fs} textAnchor="middle" fill={STEEL}>{tr("Ø{0} × L{1} mm — kapasite ≈ {2} L", fmt(D, 0), fmt(L, 0), fmt(Ccons, 0))}</text>
        <text x={L / 2} y={D + fs * 1.4} fontSize={fs} textAnchor="middle" fill="#B45309">{tr("Genleşme payı (Vcons) ≈ {0} L", fmt(Vcons, 1))}</text>
      </svg>
      <p className="text-[10px] mt-1 text-center" style={{ color: STEEL }}>
        {tr("Ø ve L, \"Soğutma & Tank\" panelindeki \"Konservatör çapı/boyu\" girdilerinden (0=otomatik) canlı besleniyor. Kapasite kuralı (Ccons≈3×Vcons) yaklaşık ve şematiktir; gerçek konservatör seçimi üreticiye göre değişir.")}
      </p>
    </div>
  );
}

/* ---- AĞIRLIK / MALİYET PASTA GRAFİĞİ ---- */
export function WeightCostPie({ items, title, unit }) {
  const total = items.reduce((s, it) => s + Math.max(0, it.v || 0), 0);
  if (!(total > 0)) return null;
  const R = 46, cx = 60, cy = 56;
  let acc = -90;
  const arcs = items.filter((it) => it.v > 0).map((it) => {
    const frac = it.v / total;
    const a0 = acc, a1 = acc + frac * 360;
    acc = a1;
    const toXY = (a) => [cx + R * Math.cos((a * Math.PI) / 180), cy + R * Math.sin((a * Math.PI) / 180)];
    const [x0, y0] = toXY(a0), [x1, y1] = toXY(a1);
    const large = frac > 0.5 ? 1 : 0;
    return { ...it, frac, d: `M${cx},${cy} L${x0},${y0} A${R},${R} 0 ${large} 1 ${x1},${y1} Z` };
  });
  return (
    <div className="p-4 border rounded-lg" style={{ borderColor: LINE, background: CARD }}>
      <p className="text-[13px] font-semibold mb-2" style={{ color: INK }}>{title}</p>
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 120 112" className="w-28 flex-shrink-0">
          {arcs.map((a, i) => <path key={i} d={a.d} fill={a.color} stroke={CARD} strokeWidth="1" />)}
        </svg>
        <div className="flex flex-col gap-1 text-[10px]" style={{ color: INK }}>
          {arcs.map((a, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: a.color }} />
              <span style={{ color: STEEL }}>{a.label}</span>
              <span className="font-mono">{fmt(a.v, 0)}{unit} ({pct((a.frac * 100).toFixed(0))})</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
