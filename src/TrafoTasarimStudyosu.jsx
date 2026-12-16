import React, { useState, useMemo, useRef, useCallback, useEffect } from "react";
import {
  mround, CORE_MATS, OILS, matLabel, computeDesign, matPriceKey, materialCost, buildExample,
  suggestPreDesign, PRICE_DEFAULTS, BLANK,
  validateInputs, validatePreDesign, runGridSearch, CURRENCIES,
  serializeProject, parseProject, projectFileName, MAX_PROJECT_BYTES,
} from "./engine/index.js";
import FullReport from "./components/FullReport.jsx";
/*
================================================================
TRAFO TASARIM STÜDYOSU
Yağlı tip dağıtım transformatörleri için elektriksel ve mekanik
tasarım hesap aracı. Tek dosyalık React bileşeni: saf hesap
motoru (computeDesign) + canlı arayüz.

Kapsam: kademeli nüve geometrisi, sipir/indüksiyon, iletken
boyutlandırma, boşta ve yükte kayıplar, kaçak reaktans ve kısa
devre empedansı, ısınma ve kazan/soğutma boyutlandırması, kısa
devre kuvvetleri, ses seviyesi, ağırlık ve malzeme maliyeti.

Formüller açık literatürdeki transformatör tasarım kaynaklarından
alınmıştır; ampirik katsayılar genel yayımlanmış değerlerdir ve
üreticiye özel kalibrasyon içermez. Ayrıntı ve sınırlar için
README dosyasına bakınız.
================================================================
*/
const INK = "#16283C", PAPER = "#F2F5F7", CARD = "#FFFFFF", LINE = "#D4DCE3";
const COPPER = "#A85B22", STEEL = "#5C6C7C", OK = "#1F7A5C", BAD = "#B3372E";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/* ---------------- UI PARÇALARI ---------------- */
const fmt = (v, n = 1) => (v == null || v === "" || !Number.isFinite(Number(v)) ? "–" : Number(v).toFixed(n));
function Num({ label, unit, value, onChange, step = 1, note, w = "6.5rem", error }) {
  return (
    <div className="py-1">
      <label className="flex items-center justify-between gap-2" title={note || ""}>
        <span className="text-xs" style={{ color: error ? BAD : STEEL }}>{label}</span>
        <div>
          <input type="number" step={step} value={value ?? ""} aria-invalid={error ? true : undefined}
                 onChange={(e) => onChange(e.target.value === "" ? "" : +e.target.value)}
                 className="rounded border px-2 py-1 text-right text-xs outline-none focus:ring-1"
                 style={{ width: w, borderColor: error ? BAD : LINE, fontFamily: MONO, color: INK, background: error ? "#FDF2F1" : "#FBFCFD" }} />
          <span className="text-xs w-10 inline-block pl-2" style={{ color: STEEL }}>{unit}</span>
        </div>
      </label>
      {error && <p role="alert" className="text-[10px] text-right pr-12 mt-0.5" style={{ color: BAD }}>{error}</p>}
    </div>
  );
}
function Txt({ label, value, onChange, note, w = "13rem" }) {
  return (
    <label className="flex items-center justify-between gap-2 py-1" title={note || ""}>
      <span className="text-xs" style={{ color: STEEL }}>{label}</span>
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)}
             className="rounded border px-2 py-1 text-right text-xs outline-none"
             style={{ width: w, borderColor: LINE, fontFamily: MONO, color: INK, background: "#FBFCFD" }} />
    </label>
  );
}
function Sel({ label, value, onChange, options, note }) {
  return (
    <label className="flex items-center justify-between gap-2 py-1" title={note || ""}>
      <span className="text-xs" style={{ color: STEEL }}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}
              className="rounded border px-2 py-1 text-xs max-w-[11rem]"
              style={{ borderColor: LINE, color: INK, background: "#FBFCFD" }}>
        {options.map((o, idx) => <option key={idx} value={o.v}>{o.t}</option>)}
      </select>
    </label>
  );
}
function Chk({ label, value, onChange, note }) {
  return (
    <label className="flex items-center justify-between gap-2 py-1" title={note || ""}>
      <span className="text-xs" style={{ color: STEEL }}>{label}</span>
      <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
function TR({ a, b, c, tone }) {
  return (
    <tr className="border-t" style={{ borderColor: "#E7ECF0" }}>
      <td className="py-0.5 pr-2" style={{ color: STEEL }}>{a}</td>
      <td className="py-0.5 text-right" style={{ fontFamily: MONO, color: tone || INK }}>{b}</td>
      {c !== undefined && <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: tone || INK }}>{c}</td>}
    </tr>
  );
}
function SubHeader({ children }) {
  return <p className="text-[11px] font-bold uppercase tracking-wider mt-3 mb-1 first:mt-0" style={{ color: COPPER }}>{children}</p>;
}
function SectionCard({ title, children }) {
  return (
    <div className="p-3 border rounded" style={{ borderColor: LINE, background: CARD }}>
      <p className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: STEEL }}>{title}</p>
      <table className="w-full text-xs">
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
/* ---- RADYAL YAPI TABLOSU (içten dışa) ----
 * Satırlar motorda (computeDesign → r.radialRows) belge konvansiyonuyla üretilir:
 * "Ekleme" sütunu o yöndeki TOPLAM büyümedir (geniş/dar farklıysa "G/D" olarak
 * gösterilir, örn. 12/6); "Dar" ve "Geniş" o satır işlendikten sonraki dış
 * ölçülerdir. Sonda AWF (bobinler arası boşluk = faz–faz) ve A(ES) (iki bobin
 * merkezinin uzaklığı = yarıçap + AWF + yarıçap) hesaplanmış olarak gösterilir.
 */
function RadialTable({ manual }) {
  if (!manual || !manual.radialRows) return null;
  const oval = manual.coreShape === "oval";
  const addCell = (row) => {
    if (row.addG == null && row.addD == null) return "–";
    if (row.addG === row.addD) return fmt(row.addG, 1);
    return `${fmt(row.addG, 1)} / ${fmt(row.addD, 1)}`;
  };
  return (
    <div className="p-3 border rounded" style={{ borderColor: LINE, background: CARD }}>
      <p className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: STEEL }}>Radyal Yapı (İçten Dışa)</p>
      <table className="w-full text-xs">
        <thead>
          <tr>
            <td className="pb-1 text-[10px]" style={{ color: STEEL }}>Öğe</td>
            <td className="pb-1 text-right text-[10px] pl-3" style={{ color: STEEL }}>{oval ? "Ekleme G/D (mm)" : "Ekleme (mm)"}</td>
            <td className="pb-1 text-right text-[10px] pl-3" style={{ color: STEEL }}>{oval ? "Dar taraf (mm)" : "Çap (mm)"}</td>
            {oval && <td className="pb-1 text-right text-[10px] pl-3" style={{ color: STEEL }}>Geniş taraf (mm)</td>}
          </tr>
        </thead>
        <tbody>
          {manual.radialRows.map((row, i) => (
            <tr key={i} className="border-t align-top" style={{ borderColor: "#E7ECF0" }}>
              <td className="py-0.5 pr-2" style={{ color: STEEL }}>
                {row.label}
                {row.note && <div className="text-[9px] opacity-70">{row.note}</div>}
              </td>
              <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{addCell(row)}</td>
              <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{row.dar != null ? fmt(row.dar, 0) : "–"}</td>
              {oval && <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{row.gen != null ? fmt(row.gen, 0) : "–"}</td>}
            </tr>
          ))}
          <tr className="border-t align-top" style={{ borderColor: "#E7ECF0" }}>
            <td className="py-0.5 pr-2" style={{ color: STEEL }}>
              AWF
              <div className="text-[9px] opacity-70">bobinler arası boşluk (= faz–faz mesafesi)</div>
            </td>
            <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>{fmt(manual.AWF, 1)}</td>
            <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>–</td>
            {oval && <td className="py-0.5 text-right pl-3" style={{ fontFamily: MONO, color: INK }}>–</td>}
          </tr>
          <tr className="border-t align-top" style={{ borderColor: "#E7ECF0" }}>
            <td className="py-0.5 pr-2" style={{ color: STEEL }}>
              A(ES)
              <div className="text-[9px] opacity-70">bobin merkezleri arası = yarıçap + AWF + yarıçap{oval ? ` (${manual.ovalYerlesim === "dar" ? "dar" : "geniş"} taraf dizilim yönünde)` : ""}</div>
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
function CrossSectionDraw({ manual }) {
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
    <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
      <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>AKTİF KESİT (ÜSTTEN GÖRÜNÜM)</p>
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
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-[#94A3B8] inline-block"></span> Nüve (d={manual.dCore}mm{fl > 0 ? `, düz=${fl.toFixed(0)}mm` : ""})</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-[#F59E0B] inline-block"></span> AG ({matLabel(manual.lvMat)}, kalınlık={manual.W2r.toFixed(1)}mm{manual.nd2 > 0 ? `, ${manual.nd2}×${manual.wd2}mm kanal` : ""})</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-[#DC2626] inline-block"></span> YG ({matLabel(manual.hvMat)}, kalınlık={manual.W1r.toFixed(1)}mm{manual.nd1 > 0 ? `, ${manual.nd1}×${manual.wd1}mm kanal` : ""})</span>
        {(manual.nd1 > 0 || manual.nd2 > 0) && <span className="flex items-center gap-1"><span className="w-3 h-3 inline-block" style={{ background: DUCT_COLOR }}></span> Yağ kanalı</span>}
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
function GettingStarted({ onLoadExample }) {
  return (
    <div className="p-6 border rounded" style={{ borderColor: LINE, background: CARD }}>
      <p className="text-sm font-bold uppercase tracking-wider mb-3" style={{ color: COPPER }}>
        Başlamak için
      </p>
      <p className="text-xs leading-relaxed mb-3" style={{ color: INK }}>
        Uygulama boş bir formla açılır. Hesabın çalışması için önce bir tasarımı tanımlayan
        asgari alanlar gereklidir: <b>güç, frekans, YG ve AG anma gerilimi</b> (İsterler sekmesi)
        ile <b>çekirdek çapı, AG sarım sayısı ve inşa boyu</b> (Sargılar sekmesi).
      </p>
      <ol className="text-xs leading-relaxed mb-4 pl-4 list-decimal" style={{ color: STEEL }}>
        <li><b>İsterler</b> sekmesini doldurun (güç, gerilimler, bağlantı grubu, garanti değerleri).</li>
        <li>Aynı sekmedeki <b>“Ön Tasarım Öner”</b> butonuna basın — çekirdek çapı, sarım sayısı,
            iletken ölçüleri ve yalıtım kalınlıkları isterlerden türetilir.</li>
        <li>Sonuçlar sağda anında görünür; <b>Sargılar</b>, <b>Nüve</b> ve <b>Soğutma &amp; Tank</b>{" "}
            sekmelerinden ince ayar yapın.</li>
      </ol>
      <button onClick={onLoadExample} className="w-full py-2 rounded text-xs font-bold"
              style={{ background: COPPER, color: "#fff" }}>
        Örnek tasarımı yükle
      </button>
      <p className="text-[10px] mt-2" style={{ color: STEEL }}>
        Örnek, yuvarlak anma değerlerinden (5000 kVA, 30000/15000 V, Dyn11) türetilmiş jenerik bir
        başlangıçtır; gerçek bir projeye ait değildir.
      </p>
    </div>
  );
}

/* ---- TASARIM KİMLİK KARTI (yazdırılabilir özet) ----
 * Üretim föylerindeki "tasarım belgesi" başlık tablosuna benzer özet kart
 * formatına benzer, tek bakışta garanti/hesap/tolerans/sapma özeti. "Yazdır"
 * butonu yalnızca bu kartı yazdırır (id="print-card" + @media print kuralı). */
function DesignIdCard({ manual, inp }) {
  if (!manual) return null;
  const sapma = (hesap, garanti) => (garanti > 0 ? ((hesap - garanti) / garanti) * 100 : null);
  const tP0 = (inp.P0Tol ?? 0.15) * 100, tPk = (inp.PkTol ?? 0.15) * 100, tZ = (inp.Ztol ?? 0.10) * 100;
  // Renk, motorun ihlal kuralıyla aynı: kayıplar yalnızca üst toleransı aşınca,
  // Uk iki yönlü toleransın dışına çıkınca, LpA garantiyi aşınca kırmızı.
  const rows = [
    ["P0 (W)", inp.P0g, manual.P0, `+%${tP0.toFixed(0)}`, sapma(manual.P0, inp.P0g), (s) => s <= tP0],
    ["Pk (W)", inp.Pkg, manual.Pk, `+%${tPk.toFixed(0)}`, sapma(manual.Pk, inp.Pkg), (s) => s <= tPk],
    ["Uk (%)", inp.Zg, manual.Z, `±%${tZ.toFixed(0)}`, sapma(manual.Z, inp.Zg), (s) => Math.abs(s) <= tZ],
    ["LpA (dB)", inp.LPAg > 0 ? inp.LPAg : null, manual.LpA, "–", inp.LPAg > 0 ? sapma(manual.LpA, inp.LPAg) : null, (s) => s <= 0],
  ];
  return (
    <div id="print-card" className="p-4 border rounded" style={{ borderColor: LINE, background: CARD }}>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-bold uppercase tracking-wider" style={{ color: COPPER }}>Tasarım Kimlik Kartı</p>
        <button type="button" onClick={() => window.print()} title="Tüm bölümleri içeren A4 raporu yazdır veya PDF olarak kaydet" className="text-[10px] px-2 py-1 rounded border no-print" style={{ borderColor: LINE, color: STEEL }}>Raporu yazdır / PDF</button>
      </div>
      <table className="w-full text-[11px] mb-2">
        <tbody>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>Güç / Gerilim</td><td className="py-0.5 font-mono">{inp.S} kVA — {inp.U1}/{inp.U2} V, {inp.group}</td></tr>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>Sargı</td><td className="py-0.5 font-mono">AG {matLabel(manual.lvMat)} T={inp.T2} / YG {matLabel(manual.hvMat)} T={manual.T1r}</td></tr>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>Çekirdek</td><td className="py-0.5 font-mono">{inp.coreMat}, d={inp.d}mm, Anet={fmt(manual.Anet / 100, 1)}cm², B={fmt(manual.B, 3)}T</td></tr>
          <tr><td className="py-0.5 pr-2" style={{ color: STEEL }}>Kazan</td><td className="py-0.5 font-mono">{fmt(manual.TL, 0)}×{fmt(manual.TW, 0)}×{fmt(manual.TH, 0)} mm, {inp.cool === "fin" ? "dalga duvarlı" : "radyatörlü"}</td></tr>
        </tbody>
      </table>
      <table className="w-full text-[10px]">
        <thead>
          <tr style={{ color: STEEL }}>
            <td className="pb-1">Değer</td><td className="pb-1 text-right">Garanti</td><td className="pb-1 text-right">Hesap</td><td className="pb-1 text-right">Tolerans</td><td className="pb-1 text-right">Sapma</td>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, g, h, tol, s, ok], i) => (
            <tr key={i}>
              <td className="py-0.5" style={{ color: STEEL }}>{label}</td>
              <td className="py-0.5 text-right font-mono">{g != null ? fmt(g, 2) : "–"}</td>
              <td className="py-0.5 text-right font-mono">{fmt(h, 2)}</td>
              <td className="py-0.5 text-right font-mono">{tol}</td>
              <td className="py-0.5 text-right font-mono" style={{ color: s != null && !ok(s) ? BAD : OK }}>{s != null ? `%${s.toFixed(1)}` : "–"}</td>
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
function ActiveOverrides({ manual, inp }) {
  if (!manual) return null;
  const rows = [
    { on: inp.AnetOverride > 0, label: "Net kesit (Anet)", used: `${fmt(manual.Anet, 0)} mm²`, auto: `${fmt(manual.AnetAuto, 0)} mm²`, affects: "B, Gfe, P0, I0 — geometriyi (Wmax, pencere) ETKİLEMEZ" },
    { on: !inp.AnetOverride && manual.stepWidthsManualOn, label: "Kademe genişlikleri", used: "elle liste + sac yuvarlaması", auto: "formülden (10mm yuvarlama)", affects: "Anet, Wmax → Gfe, P0, pencere/nüve boyutları" },
    { on: inp.LLoverride > 0, label: "İç pencere boyu (LL)", used: `${fmt(manual.LL, 0)} mm`, auto: `${fmt(manual.LLmin, 0)} mm`, affects: "Gfe, Hoil, TH, nüve yüksekliği" },
    { on: inp.winWoverride > 0, label: "İç pencere eni / CL", used: `${fmt(manual.CL, 0)} mm`, auto: `${fmt(manual.AES, 0)} mm`, affects: "AWF, Gfe, TL, nüve genişliği — sargı çaplarını ETKİLEMEZ" },
    { on: inp.lvRadyal > 0, label: "AG radyal (W2r)", used: `${fmt(manual.W2r, 1)} mm`, auto: `${fmt(manual.W2rAuto, 1)} mm`, affects: "DlvO, DhvI/DhvO, reaktans, hoop — iletken kesiti/direnci ETKİLEMEZ" },
    { on: inp.hvRadyal > 0, label: "YG radyal (W1r)", used: `${fmt(manual.W1r, 1)} mm`, auto: `${fmt(manual.W1rAuto, 1)} mm`, affects: "DhvO, reaktans, hoop — iletken kesiti/direnci ETKİLEMEZ" },
    { on: manual.coreShape !== "oval" && (inp.kalipEkstraRound || 0) > 0, label: "Ek kalıp silindiri (yuvarlak)", used: `${fmt(inp.kalipEkstraRound, 1)} mm ilave`, auto: "0 mm (yok)", affects: "DlvI/DlvO/DhvI/DhvO, reaktans, Gcu, hoop" },
    { on: inp.lvHw > 0 && inp.lvHw !== inp.Hw, label: "İnşa boyu (AG'den, lvHw)", used: `${fmt(inp.lvHw, 0)} mm`, auto: `${fmt(inp.Hw, 0)} mm (eski Hw alanı)`, affects: "Ortak inşa boyu, YG'ye kalan boy, LL" },
    { on: inp.gOverride > 0, label: "Gradyan limiti", used: `${fmt(manual.gLimit, 1)} K`, auto: `${fmt(inp.dtw - 0.8 * inp.dto, 1)} K (dtw−0.8·dto)`, affects: "Sadece kısıt kontrolü (soğutma boyutlamasını değiştirmez)" },
    { on: inp.tankPlateT > 0 && inp.tankPlateT !== 5, label: "Tank sac kalınlığı", used: `${fmt(manual.tankPlateT, 1)} mm`, auto: "5 mm", affects: "Gtank, dolaylı olarak Goil (yer değişimi)" },
    { on: !inp.autoGeom, label: "Elektriksel boşluklar", used: "elle (panel)", auto: "IEC/Um tablosundan", affects: "aCoreLV/gHVLV (yuvarlak), cpp, cy, edge, cts, ctl, hE, hG, hgas" },
    { on: !inp.autoEmp, label: "Kaçak kayıplar", used: "elle (panel)", auto: "S bazlı ampirik formül", affects: "Ptank, Pbush, Plead → Pstray, Pk" },
  ].filter((row) => row.on);
  if (rows.length === 0) return null;
  return (
    <div className="p-3 border rounded" style={{ borderColor: "#D4A017", background: "#FFFBEB" }}>
      <p className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: "#92700C" }}>Aktif Elle Değerler ({rows.length})</p>
      <table className="w-full text-[11px]">
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="align-top" style={{ borderTop: i > 0 ? "1px solid #F1E2B0" : "none" }}>
              <td className="py-1 pr-2 font-bold" style={{ color: "#7A5C0A", whiteSpace: "nowrap" }}>{row.label}</td>
              <td className="py-1 pr-2" style={{ fontFamily: MONO, color: INK }}>{row.used}<div className="text-[9px] opacity-60" style={{ fontFamily: "inherit" }}>otomatik olsaydı: {row.auto}</div></td>
              <td className="py-1" style={{ color: STEEL }}>{row.affects}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function CoreFrontView({ manual, inp }) {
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
    <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
      <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>NÜVE (KARŞIDAN GÖRÜNÜM)</p>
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
        {dim(-pad * 0.62, 0, -pad * 0.62, H, `Dış Pencere Boyu ${fmt(H, 0)}`)}
        {dim(-pad * 0.22, yw / 2, -pad * 0.22, H - yw / 2, `Ort. ${fmt(manual.ortBoyu, 0)}`)}
        {dim(lw + winW * 0.5, yw, lw + winW * 0.5, yw + LL, `İç Pencere Boyu ${fmt(LL, 0)}`)}
        {dim(xc, -pad * 0.5, W - lw / 2, -pad * 0.5, `Ort. Pencere Eni ${fmt(manual.ortEni, 0)}`)}
        {dim(lw + winW + lw, yw + LL * 0.55, lw + winW + lw + winW, yw + LL * 0.55, `İç ${fmt(winW, 0)}`)}
        {dim(0, H + pad * 0.5, W, H + pad * 0.5, `Dış Pencere Eni ${fmt(W, 0)}`)}
      </svg>
      <div className="flex flex-wrap justify-center gap-3 mt-2 text-[10px] font-mono" style={{ color: STEEL }}>
        <span>Bacak/boyunduruk = {fmt(lw, 0)}/{fmt(yw, 0)} mm</span>
        <span>{manual.stepLap ? `Step-lap ${inp.stepLapN}×${inp.stepLapSheets} · kaydırma ${inp.stepLapShift} mm` : "Normal bindirmeli birleşim"}</span>
        {manual.coreSym === "asim" && <span>Asimetrik kesit: AG {inp.nStepsAG} / YG {inp.nStepsYG} kademe</span>}
        {(takA > 0 || takU > 0) && <span>Takoz alt/üst = {fmt(takA, 0)}/{fmt(takU, 0)} mm</span>}
        {presT > 0 && <span style={{ color: "#2B3644" }}>Sıkıştırma demiri (presbant) = {fmt(presT, 0)} mm (görsel, ağırlığa dahil değil)</span>}
        {presT > 0 && tieN > 0 && <span style={{ color: "#3B4A58" }}>{tieN} adet Ø{fmt(tieD, 0)}mm dikey tij (alt-üst presbant bağlantısı, görsel)</span>}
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
function TankTopView({ manual }) {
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
    <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
      <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>KAZAN (ÜSTTEN GÖRÜNÜM)</p>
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
        {dim(0, TW + pad * 0.6, TL, TW + pad * 0.6, `Tank Uzunluğu (TL) ${fmt(TL, 0)}`)}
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
                {`${manual.bara.winding} Bara Çıkışı — I=${fmt(manual.bara.Irated, 0)}A, ${manual.bara.n}×kesit`}
              </text>
            </g>
          );
        })()}
      </svg>
      <div className="flex flex-wrap justify-center gap-3 mt-2 text-[10px] font-mono" style={{ color: STEEL }}>
        <span style={{ color: "#B91C1C" }}>AWF = bobinler arası boşluk (dış yüzey–dış yüzey, = faz–faz cpp)</span>
        <span>A(ES) = bacak ekseni aralığı</span>
        <span style={{ color: "#1F7A5C" }}>cts = tank–sargı (uzunluk yönü uç boşluğu)</span>
        <span style={{ color: "#1F7A5C" }}>ctl = tank–bacak (genişlik/derinlik yön yan boşluğu)</span>
        {manual.bara && <span style={{ color: COPPER }}>Bara çıkışı şematiktir — gerçek yönlendirme üretim çizimine göre değişir</span>}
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
function CoolingTankView({ manual }) {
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
        {n >= 2 && dimH(marginX, -fs * 0.8, marginX + finPitch, -fs * 0.8, `adım ${fmt(finPitch, 0)}`, "#B45309", fs)}
        {n >= 1 && dimH(marginX, h + fs * 1.4, marginX + finDUsed, h + fs * 1.4, `derinlik ${fmt(finDUsed, 0)}`, COPPER, fs)}
        {dimH(0, h + fs * 2.6, length, h + fs * 2.6, `${n} adet — panel boyu ${fmt(length, 0)} mm`, INK, fs)}
        <text x={-fs * 0.6} y={h / 2} fontSize={fs} textAnchor="end" fill={STEEL} transform={`rotate(-90 ${-fs * 0.6} ${h / 2})`}>{`Fin yük. ${fmt(h, 0)}`}</text>
      </svg>
    );
  };

  return (
    <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
      <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>SOĞUTMA KAZANI (YANDAN) + DALGA DUVAR PANELLERİ</p>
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
        <text x={TL + sfs * 0.5} y={TH - sfs * 0.7} fontSize={sfs} fill="#3B4A58">Taban rayı (cıvatalı)</text>
        <text x={TL + sfs * 0.5} y={TH - Hoil} fontSize={sfs} fill="#B45309">{`Yağ seviyesi (Hoil ${fmt(Hoil, 0)})`}</text>
        <text x={TL + sfs * 0.5} y={TH - skirt / 2} fontSize={sfs} fill={STEEL}>{`Dalga duvar kuşağı (${fmt(skirt, 0)})`}</text>
        {dimH(0, TH + sfs * 1.6, TL, TH + sfs * 1.6, `Tank Uzunluğu (TL) ${fmt(TL, 0)}`, INK, sfs)}
        <g transform={`translate(${-sfs * 2.4} 0) rotate(-90 ${-sfs * 2.4 + TH/2} ${TH/2})`} />
        <text x={-sfs * 1.6} y={TH / 2} fontSize={sfs} textAnchor="middle" transform={`rotate(-90 ${-sfs * 1.6} ${TH / 2})`}>{`TH ${fmt(TH, 0)}`}</text>
      </svg>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full mt-2">
        <div>
          <p className="text-[10px] font-semibold mb-1" style={{ color: STEEL }}>Uzun Kenar (×2)</p>
          {panelSvg(TL, finNLong, "long")}
        </div>
        <div>
          <p className="text-[10px] font-semibold mb-1" style={{ color: STEEL }}>Kısa Kenar (×2)</p>
          {panelSvg(TW, finNShort, "short")}
        </div>
      </div>
      <p className="text-[9px] mt-2 text-center" style={{ color: STEEL }}>
        Toplam {manual.finN} dalga duvar payı, Soğutma & Tank panelindeki "Dalga duvar genişliği / adımı / sac kalınlığı" girdilerinden canlı hesaplanır
        (uzun/kısa kenar dağılımı TL/TW oranına göredir, yalnızca çizim amaçlıdır — kapasite ve ağırlık hesabı toplam fin sayısını kullanır).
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
function ExpansionView({ manual, inp }) {
  if (!manual || !(manual.TL > 0)) return null;
  const exp = inp.exp;
  if (exp === "duvar") {
    return (
      <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50 text-center" style={{ borderColor: LINE }}>
        <p className="text-xs font-bold mb-2" style={{ color: STEEL }}>GENLEŞME</p>
        <p className="text-[11px]" style={{ color: STEEL }}>Hermetik (tam dolu) tip seçili — ayrı bir genleşme boşluğu/deposu yok, tank tamamen yağla dolu kabul edilir.</p>
      </div>
    );
  }
  if (exp === "gaz") {
    const W = manual.TL, H = Math.max(manual.hgas ?? 250, 80) * 1.6;
    const fs = W * 0.03, pad = fs * 3;
    const gasFrac = Math.min(0.9, Math.max(0.1, ((manual.hgas ?? 250)) / H));
    return (
      <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
        <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>HERMETİK — GAZ YASTIĞI</p>
        <svg viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${H + 2.4 * pad}`} className="w-full max-w-md" style={{ maxHeight: "180px" }}>
          <rect x={0} y={0} width={W} height={H} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
          <rect x={0} y={0} width={W} height={H * gasFrac} fill="#7DA6C9" opacity={0.35} />
          <rect x={0} y={H * gasFrac} width={W} height={H * (1 - gasFrac)} fill="#B45309" opacity={0.12} />
          <line x1={0} y1={H * gasFrac} x2={W} y2={H * gasFrac} stroke="#B45309" strokeWidth={fs * 0.09} strokeDasharray={`${fs * 0.5},${fs * 0.35}`} />
          <text x={W / 2} y={H * gasFrac * 0.5 + fs * 0.4} fontSize={fs} textAnchor="middle" fill="#2B5A80">{`Gaz yastığı ≈ ${fmt(manual.hgas ?? 250, 0)} mm`}</text>
          <text x={W / 2} y={H * gasFrac + (H * (1 - gasFrac)) * 0.5 + fs * 0.4} fontSize={fs} textAnchor="middle" fill="#B45309">Yağ</text>
        </svg>
        <div className="flex flex-wrap justify-center gap-3 mt-2 text-[10px] font-mono" style={{ color: STEEL }}>
          <span>İşletme basıncı (dP): {manual.dP != null ? `${fmt(manual.dP, 2)} kg/cm²` : "–"}</span>
          <span>Mutlak basınç (P2abs): {manual.P2abs != null ? fmt(manual.P2abs, 2) : "–"}</span>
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
    <div className="flex flex-col items-center justify-center p-4 border rounded bg-slate-50" style={{ borderColor: LINE }}>
      <p className="text-xs font-bold mb-3" style={{ color: STEEL }}>GENLEŞME DEPOSU (KONSERVATÖR) — ŞEMATİK</p>
      <svg viewBox={`${-pad} ${-pad} ${L + 2 * pad} ${D + 2.4 * pad}`} className="w-full max-w-md" style={{ maxHeight: "200px" }}>
        <rect x={r0} y={0} width={Math.max(L - D, 1)} height={D} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
        <circle cx={r0} cy={r0} r={r0} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
        <circle cx={L - r0} cy={r0} r={r0} fill="none" stroke={INK} strokeWidth={fs * 0.1} />
        <rect x={0} y={D * (1 - fillFrac)} width={L} height={D * fillFrac} fill="#B45309" opacity={0.25} clipPath="none" />
        <line x1={0} y1={D * (1 - fillFrac)} x2={L} y2={D * (1 - fillFrac)} stroke="#B45309" strokeWidth={fs * 0.08} strokeDasharray={`${fs * 0.5},${fs * 0.35}`} />
        <text x={L / 2} y={-fs * 0.6} fontSize={fs} textAnchor="middle" fill={STEEL}>{`Ø${fmt(D, 0)} × L${fmt(L, 0)} mm — kapasite ≈ ${fmt(Ccons, 0)} L`}</text>
        <text x={L / 2} y={D + fs * 1.4} fontSize={fs} textAnchor="middle" fill="#B45309">{`Genleşme payı (Vcons) ≈ ${fmt(Vcons, 1)} L`}</text>
      </svg>
      <p className="text-[9px] mt-1 text-center" style={{ color: STEEL }}>
        Ø ve L, "Soğutma & Tank" panelindeki "Konservatör çapı/boyu" girdilerinden (0=otomatik) canlı besleniyor.
        Kapasite kuralı (Ccons≈3×Vcons) yaklaşık ve şematiktir; gerçek konservatör seçimi üreticiye göre değişir.
      </p>
    </div>
  );
}

/* ---- AĞIRLIK / MALİYET PASTA GRAFİĞİ ---- */
function WeightCostPie({ items, title, unit }) {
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
    <div className="p-3 border rounded" style={{ borderColor: LINE, background: CARD }}>
      <p className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: COPPER }}>{title}</p>
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 120 112" className="w-28 flex-shrink-0">
          {arcs.map((a, i) => <path key={i} d={a.d} fill={a.color} stroke={CARD} strokeWidth="1" />)}
        </svg>
        <div className="flex flex-col gap-1 text-[10px]" style={{ color: INK }}>
          {arcs.map((a, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: a.color }} />
              <span style={{ color: STEEL }}>{a.label}</span>
              <span className="font-mono">{fmt(a.v, 0)}{unit} (%{(a.frac * 100).toFixed(0)})</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
/* ---------------- GİRDİ PANELİ SEKME TANIMI ---------------- */
const INPUT_TABS = [
  { id: "ister", t: "İsterler" },
  { id: "sargi", t: "Sargılar" },
  { id: "nuve", t: "Nüve & Boşluk" },
  { id: "sogutma", t: "Soğutma & Tank" },
  { id: "kademe", t: "Kademe & Diğer" },
  { id: "bara", t: "Bara" },
  { id: "fiyat", t: "Fiyatlar" },
];
/* ---------------- ANA UYGULAMA ---------------- */
/* Otomatik kayıt: tarayıcı kapanıp açılınca son çalışma geri gelir. */
const AUTOSAVE_KEY = "tds:v2:autosave";
function loadAutosave() {
  try {
    const txt = typeof localStorage !== "undefined" ? localStorage.getItem(AUTOSAVE_KEY) : null;
    if (!txt) return null;
    const p = parseProject(txt);
    return p.error ? null : p;
  } catch { return null; }
}

function TabBtn({ id, active, onSelect, children }) {
  const on = active === id;
  return (
    <button type="button" role="tab" aria-selected={on} onClick={() => onSelect(id)}
            className="px-4 py-2 text-xs font-bold tracking-widest uppercase rounded-t-md border border-b-0 transition-colors"
            style={{ borderColor: on ? LINE : "transparent", background: on ? PAPER : "transparent", color: on ? COPPER : STEEL }}>
      {children}
    </button>
  );
}

function PanelChip({ id, active, onSelect, children }) {
  const on = active === id;
  return (
    <button type="button" role="tab" aria-selected={on} onClick={() => onSelect(id)}
            className="px-3 py-1.5 text-[11px] font-bold tracking-wide uppercase rounded border transition-colors"
            style={{ borderColor: on ? COPPER : LINE, background: on ? INK : CARD, color: on ? "#F2E7DC" : STEEL }}>
      {children}
    </button>
  );
}

function ToolBtn({ onClick, children, title, disabled }) {
  return (
    <button type="button" onClick={onClick} title={title} disabled={disabled}
            className="px-3 py-1.5 text-[11px] font-bold rounded border transition-colors disabled:opacity-40"
            style={{ borderColor: "#3A4F66", color: "#F2E7DC", background: "transparent" }}>
      {children}
    </button>
  );
}

/* Hesap girilemeyecek durumdaysa sağ panelde gösterilen hata listesi. */
function InputErrors({ errors }) {
  const list = Object.values(errors);
  return (
    <div role="alert" className="p-4 border rounded" style={{ borderColor: BAD, background: "#FDF2F1" }}>
      <p className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: BAD }}>
        Hesap için {list.length} girdi eksik veya geçersiz
      </p>
      <ul className="text-xs list-disc pl-5 space-y-0.5" style={{ color: INK }}>
        {list.slice(0, 20).map((m, i) => <li key={i}>{m}</li>)}
      </ul>
      {list.length > 20 && <p className="text-[11px] mt-1" style={{ color: STEEL }}>… ve {list.length - 20} tane daha</p>}
      <p className="text-[11px] mt-2" style={{ color: STEEL }}>İlgili alanlar sol panelde kırmızıyla işaretlidir.</p>
    </div>
  );
}

export default function TrafoTasarimStudyosu() {
  const restored = useMemo(loadAutosave, []);
  const [mode, setMode] = useState("tasarim");
  const [panel, setPanel] = useState("ister");
  const [inp, setInp] = useState(() => (restored ? restored.inp : { ...BLANK }));
  const [prices, setPrices] = useState(() => (restored ? restored.prices : { ...PRICE_DEFAULTS }));
  const isStarted = (o) => ["S", "U1", "U2", "d", "T2"].some((k) => o[k] !== "" && o[k] != null);
  const [notice, setNotice] = useState(restored && isStarted(restored.inp) ? "Son çalışmanız geri yüklendi." : null);
  const [reportPreview, setReportPreview] = useState(false);

  const [running, setRunning] = useState(false);
  const [prog, setProg] = useState(0);
  const [optOut, setOptOut] = useState(null);
  const workerRef = useRef(null);
  const fileRef = useRef(null);

  const set = (k) => (v) => setInp((s) => ({ ...s, [k]: v }));
  const setP = (k) => (v) => setPrices((s) => ({ ...s, [k]: v }));
  const cur = prices.cur || "$";

  const errors = useMemo(() => validateInputs(inp), [inp]);
  const preErrors = useMemo(() => validatePreDesign(inp), [inp]);
  // Alan hataları, kullanıcı bir transformatör tanımlamaya başladıktan sonra gösterilir
  // (boş form ilk açıldığında her alanın kırmızı görünmemesi için).
  const started = isStarted(inp);
  const bind = (k) => ({ value: inp[k], onChange: set(k), error: started ? errors[k] : undefined });

  // Otomatik kayıt (yazmayı seyreltmek için kısa gecikmeyle)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        if (started) localStorage.setItem(AUTOSAVE_KEY, serializeProject(inp, prices));
        else localStorage.removeItem(AUTOSAVE_KEY);
      } catch { /* kota / gizli mod */ }
    }, 400);
    return () => clearTimeout(t);
  }, [inp, prices, started]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => () => { if (workerRef.current) workerRef.current.terminate(); }, []);

  const saveProject = () => {
    const blob = new Blob([serializeProject(inp, prices)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = projectFileName(inp);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Proje dosyası indirildi.");
  };
  const stopWorker = () => {
    if (workerRef.current) { workerRef.current.terminate(); workerRef.current = null; }
    setRunning(false);
  };
  const openProject = async (file) => {
    if (!file) return;
    if (file.size > MAX_PROJECT_BYTES) { setNotice("Dosya çok büyük (en fazla 2 MB)."); return; }
    let text;
    try { text = await file.text(); } catch { setNotice("Dosya okunamadı."); return; }
    const p = parseProject(text);
    if (p.error) { setNotice(p.error); return; }
    stopWorker();
    setInp(p.inp); setPrices(p.prices); setOptOut(null);
    setNotice(`"${file.name}" açıldı.`);
  };
  const newProject = () => {
    if (!window.confirm("Mevcut girdiler temizlensin mi? Kaydetmediğiniz değişiklikler kaybolur.")) return;
    stopWorker();
    setInp({ ...BLANK }); setPrices({ ...PRICE_DEFAULTS }); setOptOut(null);
  };

  /* ---- Sürüklenebilir bölme çubuğu (sol girdi paneli / sağ çıktı paneli) ----
     Geniş ekranda düzen, viewport genişliğinin tamamını kullanır ve iki panel
     arasındaki çubuk fare ile sürüklenerek sol panelin genişliği ayarlanabilir.
     Dar ekranda (xl altı) eski davranış korunur: paneller alt alta diziler. */
  const LEFT_MIN = 260, LEFT_MAX = 760, LEFT_DEF = 380;
  const [leftW, setLeftW] = useState(LEFT_DEF);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1280px)");
    const onChange = () => setWide(mq.matches);
    onChange();
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", onChange);
      else mq.removeListener(onChange);
    };
  }, []);

  const dragCleanupRef = useRef(null);
  useEffect(() => () => { if (dragCleanupRef.current) dragCleanupRef.current(); }, []);
  const startDrag = useCallback((e) => {
    e.preventDefault();
    const startX = (e.touches ? e.touches[0].clientX : e.clientX);
    const startW = leftW;
    const move = (ev) => {
      const x = (ev.touches ? ev.touches[0].clientX : ev.clientX);
      setLeftW(Math.min(LEFT_MAX, Math.max(LEFT_MIN, startW + x - startX)));
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      dragCleanupRef.current = null;
    };
    dragCleanupRef.current = up;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", up);
  }, [leftW]);

  /* Hesap yalnızca tüm girdiler doğrulamadan geçince çalışır; aksi halde
     boş veya hatalı alanlar anlamsız (NaN/∞) çıktılar üretirdi.
     "started": kullanıcı bir transformatör tanımlamaya başladı mı? Başlamadıysa
     karşılama ekranı, başladıysa ve hata varsa hata listesi gösterilir. */
  const ready = Object.keys(errors).length === 0;
  const [engineError, setEngineError] = useState(null);
  const manual = useMemo(() => {
    if (!ready) return null;
    try {
      const r = computeDesign(inp);
      return r && Number.isFinite(r.Vt) ? r : null;
    } catch (err) {
      console.error("computeDesign hatası", err);
      return null;
    }
  }, [inp, ready]);
  useEffect(() => { setEngineError(ready && !manual ? "Hesap motoru bu girdilerle sonuç üretemedi." : null); }, [ready, manual]);

  const manualCost = manual ? materialCost(manual, prices) : null;
  const costFe = manual ? manual.Gfe * prices.fe : null;
  const costLVcond = manual ? manual.Gcu2 * prices[matPriceKey(manual.lvMat)] : null;
  const costHVcond = manual ? manual.Gcu1 * prices[matPriceKey(manual.hvMat)] : null;
  const costOil = manual ? manual.Goil * prices.oil : null;
  const costSteel = manual ? manual.Gtank * prices.steel : null;
  const costRad = manual ? manual.Grad * prices.rad : null;

  /* ---- Optimizasyon Modülü (Grid Search) ----
     Tarama bir Web Worker'da çalışır, arayüz donmaz. Worker desteklenmiyorsa
     (eski tarayıcı / test ortamı) aynı saf fonksiyon ana iş parçacığında çalışır. */
  const runOptimize = useCallback(() => {
    if (!ready) return;
    setRunning(true); setProg(0); setOptOut(null);
    const snapshot = { ...inp };
    const priceSnap = { ...prices };
    const finish = (out) => { setOptOut(out); setRunning(false); setProg(100); workerRef.current = null; };
    let w = null;
    try {
      w = new Worker(new URL("./engine/optimize.worker.js", import.meta.url), { type: "module" });
    } catch { w = null; }
    if (!w) {
      setTimeout(() => finish({ ...runGridSearch(snapshot, prices), prices: priceSnap }), 0);
      return;
    }
    workerRef.current = w;
    w.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === "progress") setProg(m.value);
      else if (m.type === "done") { finish({ ...m.out, inp: snapshot, prices: priceSnap }); w.terminate(); }
      else if (m.type === "error") { setNotice("Optimizasyon hatası: " + m.message); setRunning(false); w.terminate(); workerRef.current = null; }
    };
    w.onerror = () => { setNotice("Optimizasyon başlatılamadı."); setRunning(false); w.terminate(); workerRef.current = null; };
    w.postMessage({ inp: snapshot, prices });
  }, [inp, prices, ready]);

  const cancelOptimize = () => {
    if (workerRef.current) { workerRef.current.terminate(); workerRef.current = null; }
    setRunning(false);
    setNotice("Optimizasyon iptal edildi.");
  };

  // Optimizasyondan sonra girdiler değiştiyse sonuç bayattır
  const optStale = !!(optOut && optOut.inp && (
    JSON.stringify({ ...optOut.inp, d: 0, T2: 0 }) !== JSON.stringify({ ...inp, d: 0, T2: 0 }) ||
    (optOut.prices && JSON.stringify(optOut.prices) !== JSON.stringify(prices))));

  const loadToManual = (item) => {
    if (item) {
      // Tarama sırasında serbest bırakılan elle geometri değerleri burada da
      // sıfırlanır; aksi halde aktarılan tasarım optimizasyondakinden farklı olurdu.
      setInp((v) => ({ ...v, d: item.d, T2: item.T2, AnetOverride: 0, winWoverride: 0 }));
      setMode("tasarim");
      setPanel("nuve");
    }
  };

  return (
    <div className="min-h-screen pb-20" style={{ background: PAPER, color: INK }}>
      <header className="border-b px-4 py-3" style={{ borderColor: LINE, background: INK }}>
        <p className="text-xs tracking-widest uppercase" style={{ color: "#8FA1B3" }}>
          Yağlı tip dağıtım transformatörleri · elektriksel ve mekanik tasarım hesabı
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold tracking-wide" style={{ color: "#F2E7DC" }}>
            TRAFO TASARIM STÜDYOSU <span className="text-sm font-normal" style={{ color: COPPER }}>Oval Çekirdek &amp; Karma İletken</span>
          </h1>
          <div className="flex flex-wrap gap-1 no-print">
            <ToolBtn onClick={newProject} title="Boş forma dön">Yeni</ToolBtn>
            <ToolBtn onClick={() => fileRef.current && fileRef.current.click()} title="Kaydedilmiş bir proje dosyasını (.json) aç">Aç…</ToolBtn>
            <ToolBtn onClick={saveProject} title="Girdileri ve fiyatları proje dosyası olarak indir" disabled={!started}>Kaydet</ToolBtn>
            <ToolBtn onClick={() => setReportPreview((v) => !v)} title="Tam tasarım raporunu ekranda göster / gizle" disabled={!manual}>{reportPreview ? "Raporu kapat" : "Rapor"}</ToolBtn>
            <ToolBtn onClick={() => window.print()} title="Tam raporu yazdır veya PDF olarak kaydet" disabled={!manual}>Yazdır / PDF</ToolBtn>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden"
                   onChange={(e) => { openProject(e.target.files && e.target.files[0]); e.target.value = ""; }} />
          </div>
        </div>
      </header>
      {notice && (
        <div role="status" className="px-4 py-2 text-xs border-b no-print" style={{ background: "#FFF8E6", borderColor: LINE, color: INK }}>
          {notice}
        </div>
      )}

      <div role="tablist" className="flex flex-wrap gap-1 px-4 mt-4 border-b" style={{ borderColor: LINE }}>
        <TabBtn id="tasarim" active={mode} onSelect={setMode}>Tasarım Stüdyosu</TabBtn>
        <TabBtn id="optimizasyon" active={mode} onSelect={setMode}>Optimizasyon</TabBtn>
      </div>

      <div className="p-4">
        {mode === "tasarim" && (
          <div
            className="w-full"
            style={wide
              ? { display: "grid", gridTemplateColumns: `${leftW}px 12px minmax(0,1fr)`, gap: "1rem", alignItems: "start" }
              : { display: "flex", flexDirection: "column", gap: "1rem" }}
          >
            {/* SOL: GİRDİ PANELİ (sekmeler değişse de sağ panel her zaman görünür ve canlı).
                xl ekranlarda bağımsız kaydırılabilir: bir parametreyi değiştirip sağdaki
                çıktıyı görmek için ileri geri kaydırmaya gerek kalmasın diye, bu sütun
                kendi scrollbar'ıyla (xl:overflow-y-auto) viewport yüksekliğine sabitlenir
                (xl:sticky + xl:max-h). Mobil/tablet'te normal sayfa akışında kalır. */}
            <div className="flex flex-col gap-2 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto xl:pr-1">
              <div className="flex flex-wrap gap-1">
                {INPUT_TABS.map((t) => <PanelChip key={t.id} id={t.id} active={panel} onSelect={setPanel}>{t.t}</PanelChip>)}
              </div>

              <div className="p-4 border rounded" style={{ borderColor: LINE, background: CARD }}>
                {panel === "ister" && (
                  <>
                    <SubHeader>Anma Değerleri</SubHeader>
                    <Num label="Güç" unit="kVA" {...bind("S")} />
                    <Num label="Frekans" unit="Hz" {...bind("f")} />
                    <Num label="YG nominal (hat)" unit="V" {...bind("U1")} />
                    <Num label="AG nominal (hat)" unit="V" {...bind("U2")} />
                    <Sel label="Bağlantı grubu" {...bind("group")} options={[{ v: "Dyn11", t: "Dyn11" }, { v: "Dyn5", t: "Dyn5" }]} />

                    <SubHeader>Garanti Değerleri</SubHeader>
                    <Num label="P0 garantisi" unit="W" {...bind("P0g")} />
                    <Num label="P0 toleransı" unit="oran" {...bind("P0Tol")} step={0.01} />
                    <Num label="Pk garantisi (75°C)" unit="W" {...bind("Pkg")} />
                    <Num label="Pk toleransı" unit="oran" {...bind("PkTol")} step={0.01} />
                    <Num label="Uk garantisi" unit="%" {...bind("Zg")} step={0.1} />
                    <Num label="Uk toleransı" unit="oran" {...bind("Ztol")} step={0.01} />
                    <Num label="Ses basıncı garantisi" unit="dB" {...bind("LPAg")} note="0 girilirse denetlenmez; girilirse aşılması ihlaldir" />
                    <Chk label="IEC 60076-1 toleransları" {...bind("iecTol")} note="Açıkken: toplam kayıp en fazla +%10; Uk ≥ %10 için tolerans ±%7.5 ile sınırlanır; oran toleransı %0.5 veya Uk/10 (hangisi küçükse). Kapatılırsa yalnızca yukarıda girilen toleranslar uygulanır." />
                    {manual && manual.ZtolUsed != null && manual.ZtolUsed < (Number(inp.Ztol) || 0) && (
                      <p className="text-[10px] mt-0.5" style={{ color: STEEL }}>
                        IEC kuralı nedeniyle Uk toleransı ±%{(manual.ZtolUsed * 100).toFixed(1)} olarak uygulanıyor.
                      </p>
                    )}

                    <SubHeader>Tip Seçimleri</SubHeader>
                    <Sel label="AG iletken tipi" {...bind("lvType")} options={[{ v: "rect", t: "Yassı" }, { v: "foil", t: "Folyo" }, { v: "round", t: "Emaye" }]} />
                    <Sel label="YG iletken tipi" {...bind("hvType")} options={[{ v: "rect", t: "Yassı" }, { v: "round", t: "Emaye" }]} />
                    <Sel label="Nüve sacı" {...bind("coreMat")} options={Object.keys(CORE_MATS).map((k) => ({ v: k, t: k }))} />
                    <Sel label="Kazan soğutması" {...bind("cool")} options={[{ v: "fin", t: "Dalga duvarlı" }, { v: "rad", t: "Radyatörlü" }]} />
                    <Sel label="Genleşme Tipi" {...bind("exp")} options={[{ v: "depo", t: "Genleşme Depolu" }, { v: "gaz", t: "Hermetik (Gaz Yastıklı)" }, { v: "duvar", t: "Hermetik (Tam Dolu)" }]} />

                    <SubHeader>Ön Tasarım (İsterlerden başlangıç öner)</SubHeader>
                    <Num label="B varsayımı (başlangıç)" unit="T" {...bind("Bseed")} step={0.01} note="Sert sınır DEĞİL — sadece nüve çapını bulmak için ilk varsayım. Gerçek B, Bmax ile ayrıca (İsterler'deki garanti) kontrol edilir" />
                    <Num label="J varsayımı — Al" unit="A/mm²" {...bind("JsAl")} step={0.05} note="Tercih/başlangıç değeri, sert sınır değil" />
                    <Num label="J varsayımı — Cu" unit="A/mm²" {...bind("JsCu")} step={0.05} note="Tercih/başlangıç değeri, sert sınır değil" />
                    <Num label="Kat izolasyonu katsayısı" unit="V/mm" {...bind("kIzoDiv")} step={100} note="Vt×2×kattaki sipir bu katsayıya bölünüp önerilen kat izolasyonu bulunur (Sargılar sekmesinde canlı gösterilir). Tipik aralık 4500–6500 V/mm" />
                    <Chk label="GES trafosu" {...bind("gesTip")} note="Açıksa AG yalıtımı ve kenar bandı önerisi daha kalın seçilir (GES trafoları daha fazla strese maruz kalıyor)" />
                    <button
                      type="button"
                      disabled={Object.keys(preErrors).length > 0}
                      title={Object.keys(preErrors).length ? "Önce: " + Object.values(preErrors).join(", ") : ""}
                      onClick={() => setInp((v) => {
                        const out = { ...v, ...suggestPreDesign(v) };
                        // İnşa boyu boşsa tipik pencere/çap oranıyla başlat (örnek tasarımla aynı kural)
                        if (!(Number(out.lvHw) > 0)) { const hw = Math.round((2.65 * out.d) / 5) * 5; out.lvHw = hw; out.Hw = hw; }
                        return out;
                      })}
                      className="w-full mt-2 py-2 rounded text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed"
                      style={{ background: COPPER, color: "#fff" }}
                    >
                      Ön Tasarım Öner (d, T2, iletkenler, kenar bandı, AG yalıtımı)
                    </button>
                    <p className="text-[10px] mt-1" style={{ color: STEEL }}>
                      Sadece İsterler doluyken de çalışır — tasarım akışının ilk adımlarını (çap→kesit→volt/turn→sipir→akım yoğunluğu→iletken) deterministik olarak uygulayıp Sargılar/Nüve sekmelerini doldurur.
                      Standart kademe tablosu kullanılmadığından çap sürekli aranır (yaklaşık); oval kesit ve bara-kademe kararı elle verilir. Doldurduktan sonra "Optimizasyon" sekmesiyle ince ayar yapabilirsin.
                    </p>
                  </>
                )}

                {panel === "sargi" && (
                  <>
                    <SubHeader>Sarım Sayıları ve Boy</SubHeader>
                    <Num label="AG sarım sayısı (T2)" unit="tur" {...bind("T2")} note="B = Vt/(4.44·f·Anet) ve Vt = V2/T2 olduğundan B, T2 ile TERS orantılı. T2 azaldıkça B artar — bu yüzden Bmax, T2 için bir ALT sınır belirler: T2 ≥ V2/(4.44·f·Bmax·Anet), aksi halde B garanti edilen Bmax'ı aşar (bkz. Sargılar sekmesindeki B üst sınırı ve Özet'teki B çıktısı)" />
                    <Num label="YG sarım sayısı (elle, ops.)" unit="tur" {...bind("T1override")} note="0 = otomatik hesap (T2 × U1/U2 oranından, tap kademeleri dahil)" />
                    <Num
                      label={inp.lvType === "rect" ? "İnşa boyu (AG silindiri)" : inp.lvType === "foil" ? "AG folyo genişliği" : "AG sarıma ayrılan boy"}
                      unit="mm" {...bind("lvHw")} step={5}
                      note={inp.lvType === "rect"
                        ? "İnşa boyunu AG belirler; kenar şeritleri bunun içindedir. YG buna göre hesaplanır"
                        : inp.lvType === "foil"
                        ? "Mekanik = Manyetik boy. İnşa boyu = bu + 2×kenar bandı; YG buna göre hesaplanır"
                        : "Üst sınır; İnşa boyu = fiili sarılan boy + 2×kenar. YG buna göre hesaplanır"} />
                    {manual && (
                      <p className="text-[10px] py-1" style={{ color: STEEL }}>
                        İnşa boyu (ortak): <b style={{ fontFamily: MONO }}>{fmt(manual.hIns2, 0)} mm</b> — YG'ye kalan sarım boyu: <b style={{ fontFamily: MONO }}>{fmt(manual.hIns1 - 2 * (inp.hvKenar || 0), 0)} mm</b>
                      </p>
                    )}

                    <SubHeader>AG Sargısı (LV)</SubHeader>
                    <Sel label="AG iletken malzemesi" {...bind("lvMat")} options={[{ v: "Al", t: "Alüminyum" }, { v: "Cu", t: "Bakır" }]} />
                    {inp.lvType === "foil" && <Num label="AG folyo kalınlığı" unit="mm" {...bind("lvFoilT")} step={0.1} />}
                    {inp.lvType === "round" && ( <>
                      <Num label="AG tel Ø izolesiz" unit="mm" {...bind("lvDia")} step={0.05} />
                      <Num label="AG tel Ø izoleli" unit="mm" {...bind("lvDiaIns")} step={0.05} />
                      <Num label="AG paralel tel sayısı" unit="" {...bind("lvPar")} />
                    </>)}
                    {inp.lvType === "rect" && ( <>
                      <Num label="AG iletken w izolesiz" unit="mm" {...bind("lvW")} step={0.1} />
                      <Num label="AG t izolesiz" unit="mm" {...bind("lvT")} step={0.1} />
                      <Num label="AG w izoleli" unit="mm" {...bind("lvWi")} step={0.1} />
                      <Num label="AG t izoleli" unit="mm" {...bind("lvTi")} step={0.1} />
                      <Num label="AG paralel iletken" unit="" {...bind("lvPar")} />
                    </>)}
                    <Num label="AG kat arası yalıtım" unit="mm" {...bind("i2")} step={0.1}
                         note={manual ? `Önerilen (canlı, Vt×2×kattaki sipir/${inp.kIzoDiv||6500}): ${fmt(manual.i2Rec, 2)} mm — pratikte 0.13–0.26mm arası, katlar/maliyete göre serbestçe seçilir` : undefined} />
                    <Num label="AG kanal sayısı" unit="" {...bind("nd2")} />
                    <Num label="AG kanal genişliği" unit="mm" {...bind("wd2")} />
                    <Num label="AG kenar şeridi/bandı" unit="mm" {...bind("lvKenar")} step={0.5} note="Üst ve alt uçtaki kenar bandı (tek uç değeri). Folyo/emaye: İnşa = Mekanik + 2×kenar. Yassı: Mekanik = İnşa − 2×kenar" />
                    <Num label="AG radyal (elle)" unit="mm" {...bind("lvRadyal")} step={0.1} note="0 = iletkenlerden hesapla. Bilinen bir radyal yapıyı birebir kurmak için; sadece geometriyi etkiler, kesit/direnç iletkenden gelir" />
                    <Num label="Folyo sıkıştırma faktörü" unit="" {...bind("kComp")} step={0.01} note="Sadece folyo AG için etkili" />

                    <SubHeader>YG Sargısı (HV)</SubHeader>
                    <Sel label="YG iletken malzemesi" {...bind("hvMat")} options={[{ v: "Al", t: "Alüminyum" }, { v: "Cu", t: "Bakır" }]} />
                    {inp.hvType === "round" && ( <>
                      <Num label="YG tel Ø izolesiz" unit="mm" {...bind("hvDia")} step={0.05} />
                      <Num label="YG tel Ø izoleli" unit="mm" {...bind("hvDiaIns")} step={0.05} />
                      <Num label="YG paralel tel sayısı" unit="" {...bind("hvPar")} />
                    </>)}
                    {inp.hvType === "rect" && ( <>
                      <Num label="YG iletken w izolesiz" unit="mm" {...bind("hvW")} step={0.1} />
                      <Num label="YG t izolesiz" unit="mm" {...bind("hvT")} step={0.1} />
                      <Num label="YG w izoleli" unit="mm" {...bind("hvWi")} step={0.1} />
                      <Num label="YG t izoleli" unit="mm" {...bind("hvTi")} step={0.1} />
                      <Num label="YG paralel iletken" unit="" {...bind("hvPar")} />
                    </>)}
                    <Num label="YG katman arası yalıtım" unit="mm" {...bind("i1lay")} step={0.05}
                         note={manual ? `Önerilen (canlı): ${fmt(manual.i1layRec, 2)} mm — 3–7×0.1mm aralığında (0.3–0.7mm), tipik ortalama ~0.5mm kullanılıyor. İlk kat için gerekmez (AG-YG boşluğu zaten izole eder)` : undefined} />
                    <Num label="YG kanal sayısı" unit="" {...bind("nd1")} />
                    <Num label="YG kanal genişliği" unit="mm" {...bind("wd1")} />
                    <Num label="YG kenar şeridi/bandı" unit="mm" {...bind("hvKenar")} step={0.5} note="Tek uç değeri. YG'nin kata sığan sarımı = ortak inşa boyu − 2×bu değer" />
                    <Num label="YG radyal (elle)" unit="mm" {...bind("hvRadyal")} step={0.1} note="0 = iletkenlerden hesapla" />

                    <SubHeader>Radyal Yapı Detayları</SubHeader>
                    {inp.coreShape === "oval" ? ( <>
                      <Num label="Çekirdek–AG boşluğu (geniş yön)" unit="mm" {...bind("gapCoreLvGenis")} step={0.5} note="O yöndeki TOPLAM büyüme (iki taraf toplamı)" />
                      <Num label="Çekirdek–AG boşluğu (dar yön)" unit="mm" {...bind("gapCoreLvDar")} step={0.5} note="O yöndeki TOPLAM büyüme (iki taraf toplamı)" />
                      <Num label="Başlangıç barası" unit="mm" {...bind("leadStartLV")} step={0.5} note="Düz (geniş) tarafa tek taraflı oturur; sadece geniş ölçüyü büyütür. 0 = yok" />
                      <Num label="Kalıp silindiri + kanal" unit="mm" {...bind("kalipSilindir")} step={0.5} note="Başlangıç barası ile AG radyal arasındaki satır; her iki yöne eşit eklenir. 0 = yok" />
                      <Num label="AG geniş yön ek payı" unit="mm" {...bind("lvGenisExtra")} step={0.5} note="AG radyalın geniş yönde dar yönden fazla büyüdüğü miktar (örn. 76/68 → 8)" />
                      <Num label="Çıkış barası + PSP" unit="mm" {...bind("leadEndLV")} step={0.5} note="Düz (geniş) tarafa tek taraflı; sadece geniş ölçüyü büyütür. 0 = yok" />
                      <Num label="AG–YG arası kanal" unit="mm" {...bind("hvLvKanal")} step={0.5} note="Her iki yönde TOPLAM büyüme (taraf başına yarısı)" />
                      <Num label="YG alt izolasyon" unit="mm" {...bind("hvAltIzol")} step={0.5} note="Her iki yönde TOPLAM büyüme; sonrası YG iç çapıdır" />
                      <Num label="YG geniş yön ek payı" unit="mm" {...bind("hvGenisExtra")} step={0.5} note="YG radyalın geniş yönde fazlası (örn. 162/154 → 8)" />
                      <Sel label="Bobin dizilim yönü" {...bind("ovalYerlesim")}
                           options={[{ v: "genis", t: "Geniş taraf yan yana" }, { v: "dar", t: "Dar taraf yan yana" }]}
                           note="Komşu bobinler hangi yön boyunca dizili? A(ES), bacak aralığı ve tank boyutları buna göre hesaplanır" />
                    </> ) : ( <>
                      <Num label="Kalıp silindiri payı (bilgi)" unit="mm" {...bind("coreLvCylinder")} step={0.5} note="Çekirdek-AG boşluğunun (aCoreLV) NE KADARI silindir — salt bilgi amaçlı alt-ayrıştırma, toplam boşluğu DEĞİŞTİRMEZ" />
                      <Num label="Ek kalıp silindiri + kanal" unit="mm" {...bind("kalipEkstraRound")} step={0.5} note="Yukarıdakinden farklı: boşluğa (aCoreLV) İLAVE, gerçek bir radyal katman. Nüve-AG boşluğu ile AG radyal arasında ayrı bir katman varsa buraya gir. 0 = yok" />
                      <Num label="AG-YG bariyer/sarma kalınlığı" unit="mm" {...bind("hvLvWrap")} step={0.5} note="AG-YG boşluğunun ne kadarı bariyer (kalanı iki kanala eşit bölünür)" />
                      <Num label="Başlangıç barası payı" unit="mm" {...bind("leadStartLV")} step={0.5} note="0 = modellenmiyor; elle girilen pay" />
                      <Num label="Çıkış barası + PSP payı" unit="mm" {...bind("leadEndLV")} step={0.5} note="0 = modellenmiyor; elle girilen pay" />
                    </> )}
                  </>
                )}

                {panel === "nuve" && (
                  <>
                    <SubHeader>Nüve / Bobin Şekli</SubHeader>
                    <Sel label="Kesit şekli" {...bind("coreShape")} options={[{ v: "round", t: "Yuvarlak" }, { v: "oval", t: "Oval (uzatılmış)" }]} />
                    <Num label={inp.coreShape === "oval" ? "Dar uzunluk (d)" : "Çekirdek dairesi d"} unit="mm" {...bind("d")} note={inp.coreShape === "oval" ? "Yuvarlak uçların çapı" : ""} />
                    {inp.coreShape === "oval" && (
                      <Num label="Geniş uzunluk" unit="mm" {...bind("ovalGenis")} note="Dar uzunluk + düz kısım. Geniş < dar girilirse düz kısım 0 kabul edilir" />
                    )}

                    <SubHeader>Nüve Paketi</SubHeader>
                    <Sel label="Kesit simetrisi" {...bind("coreSym")}
                         options={[{ v: "sim", t: "Simetrik" }, { v: "asim", t: "Asimetrik (baralı taraf az kademeli)" }]}
                         note="Bara geçen (AG) tarafta, bara kalınlığına yer açmak için daha az kademe dizilir" />
                    {inp.coreSym === "asim" ? ( <>
                      <Sel label="AG tarafı kademe sayısı" value={inp.nStepsAG} onChange={(v) => set("nStepsAG")(+v)} options={[3, 4, 5, 6].map((n) => ({ v: n, t: `${n} kademe (yarım kesit)` }))} />
                      <Sel label="YG tarafı kademe sayısı" value={inp.nStepsYG} onChange={(v) => set("nStepsYG")(+v)} options={[3, 4, 5, 6].map((n) => ({ v: n, t: `${n} kademe (yarım kesit)` }))} />
                    </> ) : (
                      <Sel label="Basamak sayısı" value={inp.nSteps} onChange={(v) => set("nSteps")(+v)} options={[5, 7, 9, 11].map((n) => ({ v: n, t: `${n} basamak` }))} />
                    )}
                    <Txt label="Kademe genişlikleri (elle)" {...bind("stepWidthsManual")}
                         note={`Geniş→dar, virgülle: "200,180,160,140,120". Boşsa formülden (10mm yuvarlanmış) türetilir. Asimetrikte AG tarafı listenin ilk (en geniş) N tanesini kullanır — YG'deki fazladan dar kademe otomatik düşer, tıpkı üretim tablondaki gibi`} />
                    <Num label="Net kesit (elle, son çare)" unit="mm²" {...bind("AnetOverride")} step={100}
                         note="0 = kademe modelinden (yukarıdaki genişlikler + sac kalınlığına göre laminasyon yuvarlaması ile) otomatik" />
                    <SubHeader>Step-Lap & Takozlar</SubHeader>
                    <Sel label="Birleşim tipi" {...bind("stepLapJoint")}
                         options={[{ v: "steplap", t: "Step-lap" }, { v: "normal", t: "Normal (bindirmeli mitred)" }]}
                         note="Step-lap birleşimde P0 yapı faktörü ~%12–15, I0 uyartım faktörü ~%40 düşer" />
                    {inp.stepLapJoint === "steplap" && ( <>
                      <Sel label="Step-lap kademesi" value={inp.stepLapN} onChange={(v) => set("stepLapN")(+v)} options={[3, 5, 7].map((n) => ({ v: n, t: `${n} step-lap` }))}
                           note="Kayıp, kademe sayısı azaldıkça artar (7 < 5 < 3)" />
                      <Sel label="Sac dizimi" value={inp.stepLapSheets} onChange={(v) => set("stepLapSheets")(+v)}
                           options={[{ v: 1, t: "Tek sac (1)" }, { v: 2, t: "Çift sac (2)" }]}
                           note="Tek sac dizimi daha iyi yapı faktörü verir; 3×2 = 3 step-lap çift sac" />
                      <Num label="Step-lap kaydırma" unit="mm" {...bind("stepLapShift")} step={0.5}
                           note="Birleşme noktalarındaki grup kayması (çizimde gösterilir; kayıp etkisi birleşim tipiyle modellenir)" />
                    </>)}
                    <Num label="Alt takoz boyu" unit="mm" {...bind("takozAlt")} step={1}
                         note="Bobin altındaki tahta takoz. 0 girilirse pencere boyu, boyun mesafesi (cy) ile hesaplanır" />
                    <Num label="Üst takoz boyu" unit="mm" {...bind("takozUst")} step={1}
                         note="Bobin üstündeki tahta takoz. Alt+üst girilirse pencere boyu = inşa boyu + alt + üst" />
                    <Num label="Sıkıştırma demiri (presbant)" unit="mm" {...bind("presBarT")} step={1}
                         note="0 = çizimde gösterilmez. Sadece Nüve (Karşıdan Görünüm) çiziminde görsel — ağırlık/hacim hesabına girmez" />
                    <Num label="Dikey tij sayısı" unit="adet" {...bind("tieRodN")}
                         note="0 = çizimde gösterilmez. Alt/üst sıkıştırma demirini birbirine bağlayan tijler (görsel, presbant>0 gerektirir)" />
                    <Num label="Dikey tij çapı" unit="mm" {...bind("tieRodD")} step={1} />
                    <SubHeader>Pencere Ölçüleri (isteğe bağlı elle)</SubHeader>
                    <Num label="İç pencere boyu (elle)" unit="mm" {...bind("LLoverride")} step={5}
                         note="0 = otomatik (inşa boyu + takoz/boyun). Elle girilirse nüve ağırlığı, yağ yüksekliği vb. buna göre; gerekenden küçükse ihlal uyarısı verir" />
                    <Num label="İç pencere eni (elle)" unit="mm" {...bind("winWoverride")} step={5}
                         note="0 = otomatik. Elle girilirse bacak aralığı CL = eni + bacak genişliği olur; bobinler arası boşluk (AWF) yeniden hesaplanır, faz–faz mesafesinin altına düşerse ihlal verir. Ort./Dış pencere ölçüleri bunlardan türer" />
                    {!CORE_MATS[inp.coreMat] && ( <>
                      <Num label="Özel sac kalınlığı" unit="mm" {...bind("lamTManual")} step={0.01}
                           note="Bilgi/görünüm amaçlı — hesapta kalınlığın etkisi dolgu faktörü (ksf) üzerinden girilir: 0.23 ve altı için ~0.965, 0.27–0.30 için ~0.97" />
                      <Num label="Özel dolgu faktörü (ksf)" unit="" {...bind("ksf")} step={0.001} />
                      <Num label="Özel özgül kayıp" unit="W/kg" {...bind("wSpManual")} step={0.01} />
                      <Num label="Özel özgül VA" unit="VA/kg" {...bind("VAspManual")} step={0.1} />
                      <Num label="Yapı faktörü (kbf)" unit="" {...bind("kbf")} step={0.01} />
                    </>)}
                    <Num label="Köşe katsayısı (kcorn)" unit="" {...bind("kcorn")} step={0.005} />
                    <Num label="B üst sınırı" unit="T" {...bind("Bmax")} step={0.01} />

                    <SubHeader>Elektriksel Boşluklar</SubHeader>
                    {inp.coreShape === "oval" && (
                      <p className="text-[10px] py-1" style={{ color: STEEL }}>
                        Oval modda Nüve–AG ve AG–YG boşlukları Sargılar sekmesindeki
                        "Radyal Yapı Detayları" alanlarından (geniş/dar yön ayrı) alınır.
                      </p>
                    )}
                    <Chk label="Boşlukları otomatik türet" {...bind("autoGeom")} note="Um sınıfına göre IEC tablolarından" />
                    {!inp.autoGeom && ( <>
                      {inp.coreShape !== "oval" && ( <>
                        <Num label="Nüve–AG mesafesi" unit="mm" {...bind("aCoreLV")} />
                        <Num label="AG–YG kanalı" unit="mm" {...bind("gHVLV")} />
                      </>)}
                      <Num label="Faz–faz mesafesi (AWF)" unit="mm" {...bind("cpp")} note="Bobinler arası boşluk — radyal tablodaki AWF budur" />
                      <Num label="Boyun mesafesi (cy)" unit="mm" {...bind("cy")} />
                      <Num label="Kenar payı (edge)" unit="mm" {...bind("edge")} />
                      <Num label="Tank–sargı (cts)" unit="mm" {...bind("cts")} />
                      <Num label="Tank–bacak (ctl)" unit="mm" {...bind("ctl")} />
                      <Num label="Üst yalıtım (hE)" unit="mm" {...bind("hE")} />
                      <Num label="Alt takoz (hG)" unit="mm" {...bind("hG")} />
                      <Num label="Gaz yastığı yük. (hgas)" unit="mm" {...bind("hgas")} />
                    </>)}
                    <Num label="Gradyan limiti (elle, ops.)" unit="K" {...bind("gOverride")} note="0 = dtw − 0.8·dto" />
                  </>
                )}

                {panel === "sogutma" && (
                  <>
                    <SubHeader>Yağ & Isıl</SubHeader>
                    <Sel label="Yağ tipi" {...bind("oilType")} options={Object.keys(OILS).map((k) => ({ v: k, t: k }))} />
                    {OILS[inp.oilType] && (
                      <p className="text-[10px] py-1" style={{ color: STEEL }}>
                        ρ={OILS[inp.oilType].rho} g/cm³ · {OILS[inp.oilType].tip}
                        {OILS[inp.oilType].standart ? ` · ${OILS[inp.oilType].standart}` : ""}
                        {OILS[inp.oilType].pourC != null && (
                          <> · akma noktası {OILS[inp.oilType].pourC}°C{inp.tminAmb < OILS[inp.oilType].pourC && (
                            <b style={{ color: BAD }}> — min. ortam ({inp.tminAmb}°C) akma noktasının altında, yağ akışkanlığını kaybedebilir!</b>
                          )}</>
                        )}
                      </p>
                    )}
                    <Num label="Ortam sıcaklığı (ta)" unit="°C" {...bind("ta")} />
                    <Num label="Min. ortam (tminAmb)" unit="°C" {...bind("tminAmb")} />
                    <Num label="Yağ üst sıcaklık artışı (dto)" unit="K" {...bind("dto")} />
                    <Num label="Sargı sıcaklık artışı (dtw)" unit="K" {...bind("dtw")} />
                    <Num label="Doldurma sıcaklığı (tFill)" unit="°C" {...bind("tFill")} />
                    {inp.exp === "depo" && ( <>
                      <Num label="Konservatör çapı" unit="mm" {...bind("consD")} step={10} note="0 = otomatik (çizimde 400mm varsayılan gösterilir). Sadece 'Genleşme Deposu' çizimini besler, ağırlık/maliyete girmez" />
                      <Num label="Konservatör boyu" unit="mm" {...bind("consL")} step={10} note="0 = otomatik (kapasite ≈ 3×Vcons kuralından türetilir)" />
                    </>)}

                    <Num label="Tank sac kalınlığı" unit="mm" {...bind("tankPlateT")} step={0.5}
                         note="0 = 5mm varsayılan. Tank ağırlığı (Gtank) ve dolayısıyla yağ hacminin bir kısmı buna bağlı" />
                    <Num label="Dalga duvar gelişmiş yüzey çarpanı" unit="" {...bind("paintDevMult")} step={0.1}
                         note="Boyanacak alan hesabında dalga duvarın kıvrımdan gelen ek yüzeyi için. Varsayılan 1 = basit (2×derinlik×yükseklik); gerçek geometriye göre kalibre edilmelidir" />
                    {inp.cool === "rad" && <Num label="Radyatör panel boya alanı" unit="m²/panel" {...bind("radPanelArea")} step={0.1} />}
                    <SubHeader>Kaçak / Ek Kayıplar</SubHeader>
                    <Chk label="Kaçak kayıpları otomatik" {...bind("autoEmp")} />
                    {!inp.autoEmp && ( <>
                      <Num label="Tank kaçak kaybı" unit="W" {...bind("Ptank")} />
                      <Num label="Buşing kaçak kaybı" unit="W" {...bind("Pbush")} />
                      <Num label="Uç bağlantı kaybı" unit="W" {...bind("Plead")} />
                    </>)}

                    <SubHeader>Soğutma Donanımı</SubHeader>
                    {inp.cool === "fin" ? ( <>
                      <Chk label="Dalga duvar genişliği otomatik" {...bind("finAuto")} />
                      {!inp.finAuto && <Num label="Dalga duvar genişliği" unit="mm" {...bind("finD")} step={10} />}
                      <Num label="Dalga adımı (pitch)" unit="mm" {...bind("finPitch")} />
                      <Num label="Sac kalınlığı" unit="mm" {...bind("finT")} step={0.1} />
                      <Sel label="Dalga sayısı hesap yöntemi" {...bind("finSizeMode")}
                           options={[{ v: "oran", t: "Kaplama oranı (eski/varsayılan)" }, { v: "olcu", t: "Ölçü bazlı (çerçeve payı)" }]}
                           note="'Ölçü bazlı' seçilirse Grad/finCap sayıları değişir — üretim sayfandaki gibi her kenar (kenar boyu−2×çerçeve)/pitch ile hesaplanır" />
                      {inp.finSizeMode === "olcu" ? (
                        <Num label="Çerçeve payı" unit="mm" {...bind("finFrame")} step={5} note="Panelin iki ucundaki fin içermeyen kenar payı (üretim sayfanda 80mm)" />
                      ) : (
                        <Num label="Çevre kaplama oranı" unit="" {...bind("finCover")} step={0.01} />
                      )}
                    </> ) : ( <>
                      <Num label="Radyatör panel gücü" unit="W" {...bind("radW")} />
                      <Num label="Konveksiyon katsayısı (KV)" unit="" {...bind("KV")} step={0.01} />
                      <Num label="Panel yağ hacmi" unit="L" {...bind("vRadPanel")} step={0.01} />
                      <Num label="Panel ağırlığı" unit="kg" {...bind("radKgPanel")} step={0.01} />
                    </>)}
                    <Num label="YG soğutma kapama oranı" unit="" {...bind("coverHV")} step={0.005} />
                    <Num label="AG soğutma kapama oranı" unit="" {...bind("coverLV")} step={0.005} />
                  </>
                )}

                {panel === "kademe" && (
                  <>
                    <SubHeader>Kademe (Tap) Ayarı</SubHeader>
                    <Sel label="Kademe modu" {...bind("tapMode")} options={[{ v: "step", t: "Adım (±%)" }, { v: "list", t: "Gerilim listesi" }]} />
                    {inp.tapMode === "step" ? ( <>
                      <Num label="Kademe adımı" unit="oran" {...bind("tapStep")} step={0.001} />
                      <Num label="Artı kademe sayısı" unit="" {...bind("tapsPlus")} />
                      <Num label="Eksi kademe sayısı" unit="" {...bind("tapsMinus")} />
                    </> ) : (
                      <Txt label="Gerilim listesi (V, virgülle)" {...bind("tapListStr")} />
                    )}

                    <SubHeader>Kısa Devre & Mekanik</SubHeader>
                    <Num label="AG özdirenç override" unit="Ω·mm²/m" {...bind("lvRhoOverride")} step={0.0001} note="0 = malzemeye göre otomatik" />
                    <Num label="YG özdirenç override" unit="Ω·mm²/m" {...bind("hvRhoOverride")} step={0.0001} note="0 = malzemeye göre otomatik" />
                    <Num label="KD süresi (tSC)" unit="s" {...bind("tSC")} step={0.5} />
                    <Num label="İzin verilen hoop gerilmesi" unit="kg/cm²" {...bind("sigmaMax")} step={10} />

                    <SubHeader>Akustik Model</SubHeader>
                    <Num label="K1 (nüve sabiti)" unit="" {...bind("K1n")} />
                    <Num label="K2 (B katsayısı)" unit="" {...bind("K2n")} />
                    <Num label="K3 (nüve sabiti)" unit="" {...bind("K3n")} />
                    <Num label="P1 (sargı sabiti)" unit="" {...bind("P1n")} />
                    <Num label="P2 (güç katsayısı)" unit="" {...bind("P2n")} />
                    <Num label="Lw→Lp farkı" unit="dB" {...bind("dLwLp")} />
                    <Num label="Fan sayısı" unit="adet" {...bind("fanCount")} note="0 = fansız (ONAN)" />
                    <Num label="Tek fan ses gücü (LWAo)" unit="dB" {...bind("fanLwa0")} note="Fan sayısı > 0 ise etkili" />
                    <Num label="Güç faktörü (pf)" unit="" {...bind("pf")} step={0.01} />
                    <Sel label="Eddy dağılım modeli" {...bind("eddyModel")} options={[{ v: "ortalama", t: "Ortalama (1/3)" }, { v: "tam", t: "Tam (1)" }]} />
                  </>
                )}

                {panel === "bara" && (
                  <>
                    <SubHeader>Bara (Bus Bar) Tanımı</SubHeader>
                    <Chk label="Bara hesabını dahil et" {...bind("baraEnabled")} note="Kapatırsan bara ile ilgili hiçbir hesap/uyarı yapılmaz" />
                    {!inp.baraEnabled && (
                      <p className="text-[10px] mt-2 opacity-70" style={{ color: STEEL }}>
                        Bara hesabı kapalı — aşağıdaki alanlar ve çıktı panelindeki Bara kartı gizli.
                      </p>
                    )}
                    {inp.baraEnabled && ( <>
                      <Sel label="Hangi sargı" {...bind("baraWinding")} options={[{ v: "lv", t: "AG" }, { v: "hv", t: "YG" }]} />
                      <Sel label="Bara malzemesi" {...bind("baraMat")} options={[{ v: "Cu", t: "Bakır" }, { v: "Al", t: "Alüminyum" }]} />
                      <Num label="Bara genişliği (B)" unit="mm" {...bind("baraB")} />
                      <Num label="Bara kalınlığı (T)" unit="mm" {...bind("baraT")} step={0.5} />
                      <Sel label="Paralel bara sayısı" value={inp.baraN} onChange={(v) => set("baraN")(+v)} options={[1, 2, 3].map((n) => ({ v: n, t: `${n} adet/faz` }))} />
                      <Num label="Anma akımı override" unit="A" {...bind("baraIOverride")} note="0 = seçili sargının faz akımı" />
                      <Num label="İzin verilen sıcaklık artışı" unit="K" {...bind("baraTheta")} note="0 = üst yağ sıcaklık artışı (dto)" />
                      <Num label="İzin verilen akım yoğunluğu (J)" unit="A/mm²" {...bind("baraJ")} step={0.1} note="0 = otomatik: yağ içi bara için Cu 3.5 / Al 2.8. Üreticinin bara tablosuna göre kalibre edebilirsin" />
                      <Sel label="Soğutma tipi (k2)" {...bind("baraK2Mode")} options={[{ v: "nonvent", t: "Havalandırmasız" }, { v: "onan", t: "Doğal yağ (ONAN)" }, { v: "onaf", t: "Zorlanmış yağ (ONAF)" }]} />
                      <Num label="Destek arası mesafe (l)" unit="mm" {...bind("baraL")} step={10} />
                      <Num label="Faz merkez mesafesi (d)" unit="mm" {...bind("baraD")} step={10} />
                      <p className="text-[10px] mt-3 opacity-70" style={{ color: STEEL }}>
                        Isıl dayanım, doğal frekans, kısa devre kuvveti ve eğilme gerilmesi standart bara
                        bağıntılarıyla hesaplanır. İzin verilen akım için kapalı form yerine yaklaşık bir akım
                        yoğunluğu kuralı kullanılır — çıktıda "yaklaşık" olarak işaretlidir.
                      </p>
                    </>)}
                  </>
                )}

                {panel === "fiyat" && (
                  <>
                    <SubHeader>Malzeme Birim Fiyatları</SubHeader>
                    <Sel label="Para birimi" value={cur} onChange={setP("cur")} options={CURRENCIES.map((c) => ({ v: c, t: c }))} note="Yalnızca gösterim; birim fiyatları bu para biriminde girin" />
                    <Num label="CRGO çekirdek" unit={`${cur}/kg`} value={prices.fe} onChange={setP("fe")} step={0.1} />
                    <Num label="Alüminyum iletken" unit={`${cur}/kg`} value={prices.al} onChange={setP("al")} step={0.1} />
                    <Num label="Bakır iletken" unit={`${cur}/kg`} value={prices.cu} onChange={setP("cu")} step={0.1} />
                    <Num label="Trafo yağı" unit={`${cur}/kg`} value={prices.oil} onChange={setP("oil")} step={0.05} />
                    <Num label="Tank çeliği" unit={`${cur}/kg`} value={prices.steel} onChange={setP("steel")} step={0.1} />
                    <Num label="Radyatör/kanat" unit={`${cur}/kg`} value={prices.rad} onChange={setP("rad")} step={0.1} />
                  </>
                )}
              </div>
            </div>

            {/* BÖLME ÇUBUĞU: fare (veya dokunma) ile sürüklenerek sol panelin genişliği
                ayarlanır. Çift tıklama varsayılan genişliğe döndürür. Sadece geniş
                ekranda görünür; dar ekranda paneller zaten alt alta diziliyor. */}
            {wide && (
              <div
                onMouseDown={startDrag}
                onTouchStart={startDrag}
                onDoubleClick={() => setLeftW(LEFT_DEF)}
                role="separator"
                aria-orientation="vertical"
                aria-label="Girdi paneli genişliği"
                aria-valuemin={LEFT_MIN}
                aria-valuemax={LEFT_MAX}
                aria-valuenow={leftW}
                tabIndex={0}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 60 : 20;
                  if (e.key === "ArrowLeft") { e.preventDefault(); setLeftW((w) => Math.max(LEFT_MIN, w - step)); }
                  else if (e.key === "ArrowRight") { e.preventDefault(); setLeftW((w) => Math.min(LEFT_MAX, w + step)); }
                  else if (e.key === "Home") { e.preventDefault(); setLeftW(LEFT_DEF); }
                }}
                title="Sürükleyerek veya ←/→ tuşlarıyla panel genişliğini ayarlayın (çift tıklama / Home: varsayılan)"
                className="rounded"
                style={{
                  position: "sticky", top: "1rem", height: "calc(100vh - 2rem)",
                  cursor: "col-resize", background: LINE,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}
              >
                <div style={{ width: 2, height: 34, background: STEEL, borderRadius: 1, opacity: 0.7 }} />
              </div>
            )}

            {/* SAĞ: CANLI TASARIM ÇIKTISI — her zaman görünür, seçili girdi sekmesinden bağımsız.
                Normal sayfa akışıyla kayar (kendi scrollbar'ı yok) — yalnızca soldaki girdi
                paneli bağımsız kaydırılıyor (bkz. yukarıdaki xl:sticky sütun). */}
            <div className="flex flex-col gap-4 min-w-0">
              {manual && !manual.feasible && (
                <div className="p-3 rounded font-bold text-xs" style={{ background: BAD, color: "#fff" }}>
                  UYARI: Kısıt ihlalleri var
                  <div className="font-normal mt-1">
                    {manual.viol.map((v, i) => <div key={i}>· {v}</div>)}
                  </div>
                </div>
              )}
              {manual && manual.feasible && (
                <div className="p-2 rounded font-bold text-xs text-center" style={{ background: OK, color: "#fff" }}>
                  Tüm garanti ve kısıtlar sağlanıyor
                </div>
              )}
              {!manual && !started && <GettingStarted onLoadExample={() => setInp(buildExample())} />}
              {!manual && started && !ready && <InputErrors errors={errors} />}
              {!manual && engineError && (
                <div role="alert" className="p-3 rounded text-xs" style={{ background: "#FDF2F1", color: BAD, border: `1px solid ${BAD}` }}>
                  {engineError} Girdileri kontrol edin veya örnek tasarımı yükleyin.
                </div>
              )}

              {manual && <DesignIdCard manual={manual} inp={inp} />}
              {manual && <ActiveOverrides manual={manual} inp={inp} />}

              {manual && <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
                <CrossSectionDraw manual={manual} />
                <CoreFrontView manual={manual} inp={inp} />
                <TankTopView manual={manual} />
                <CoolingTankView manual={manual} />
                <ExpansionView manual={manual} inp={inp} />

                <div className="p-3 border rounded flex flex-col justify-center" style={{ borderColor: LINE, background: CARD }}>
                  <p className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: COPPER }}>Özet</p>
                  <table className="w-full text-xs">
                    <tbody>
                      <TR a="Toplam malzeme maliyeti" b={manualCost != null ? `${cur}${manualCost.toFixed(2)}` : "–"} tone={COPPER} />
                      <TR a="Aktif kısım ağırlığı (nüve+iletken)" b={manual ? `${(manual.Gfe + manual.Gcu).toFixed(0)} kg` : "–"} />
                      <TR a="Toplam trafo ağırlığı" b={manual ? `${(manual.Gfe + manual.Gcu + manual.Goil + manual.Gtank + manual.Grad).toFixed(0)} kg` : "–"} />
                      <TR a="P0 hesap / garanti" b={manual ? `${manual.P0.toFixed(0)} W` : "–"} c={`${inp.P0g} W`} />
                      <TR a="Pk hesap / garanti" b={manual ? `${manual.Pk.toFixed(0)} W` : "–"} c={`${inp.Pkg} W`} />
                      <TR a="Uk hesap / garanti" b={manual ? `%${manual.Z.toFixed(2)}` : "–"} c={`%${inp.Zg}`} />
                      <TR a="İndüksiyon B" b={manual ? `${manual.B.toFixed(3)} T` : "–"} />
                      <TR a="Ovallik oranı (nüve/AG/YG)" b={manual ? `${fmt(manual.ovalityCore, 2)} / ${fmt(manual.ovalityLV, 2)} / ${fmt(manual.ovalityHV, 2)}` : "–"} c={manual && manual.ovalityCore <= 1.001 ? "yuvarlak" : "genis/dar"} />
                      {manual && manual.paintArea != null && <TR a="Boyanacak alan" b={`${fmt(manual.paintArea, 1)} m²`} />}
                    </tbody>
                  </table>
                </div>
              </div>}

              {manual && <RadialTable manual={manual} />}

              {manual && (
                <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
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

                  <SectionCard title="Kademe (Tap) Tablosu">
                    <tr><td className="pb-1 text-[10px]" style={{ color: STEEL }}>Hat V</td><td className="pb-1 text-right text-[10px]" style={{ color: STEEL }}>Tur</td><td className="pb-1 text-right text-[10px] pl-3" style={{ color: STEEL }}>Hata %</td></tr>
                    {manual.taps.map((tp, i) => (
                      <TR key={i} a={`${fmt(tp.uL, 0)} V`} b={`${tp.t}`} c={`%${fmt(tp.err, 3)}`} />
                    ))}
                  </SectionCard>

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
                    <tr><td className="pb-1 pt-1 text-[10px]" style={{ color: STEEL }}>Yük</td><td className="pb-1 pt-1 text-right text-[10px]" style={{ color: STEEL }}>LwA (dB)</td><td className="pb-1 pt-1 text-right text-[10px]" style={{ color: STEEL }}>LpA (dB)</td></tr>
                    {manual.noiseByLoad.map((n, i) => (
                      <TR key={i} a={`%${(n.k * 100).toFixed(0)} yük`} b={`${fmt(n.LwA, 1)}`} c={`${fmt(n.LpA, 1)}`} />
                    ))}
                    <tr><td colSpan={3} className="text-[9px] pt-1" style={{ color: STEEL }}>LWA(sargı) = P1 + P2·log(kVA) + 40·log(I/Ir) — yük arttıkça sargı sesi belirgin artar (katsayı 40 olduğu için %125 yükte ~+3.9 dB).</td></tr>
                  </SectionCard>

                  <SectionCard title="Verim Tablosu (pf sabit)">
                    <tr><td className="pb-1 text-[10px]" style={{ color: STEEL }}>Yük</td><td className="pb-1 text-right text-[10px]" style={{ color: STEEL }}>Verim (%)</td></tr>
                    {manual.eff.map((e, i) => (
                      <TR key={i} a={`%${(e.k * 100).toFixed(0)} yük`} b={`%${fmt(e.eta, 3)}`} />
                    ))}
                  </SectionCard>

                  <SectionCard title="Ağırlık & Maliyet Dökümü">
                    <TR a="Nüve (Gfe) × fiyat" b={`${fmt(manual.Gfe, 0)} kg`} c={costFe != null ? `${cur}${costFe.toFixed(0)}` : "–"} />
                    <TR a={`AG iletken (${matLabel(manual.lvMat)}) × fiyat`} b={`${fmt(manual.Gcu2, 0)} kg`} c={costLVcond != null ? `${cur}${costLVcond.toFixed(0)}` : "–"} />
                    <TR a={`YG iletken (${matLabel(manual.hvMat)}) × fiyat`} b={`${fmt(manual.Gcu1, 0)} kg`} c={costHVcond != null ? `${cur}${costHVcond.toFixed(0)}` : "–"} />
                    <TR a="Yağ (Goil) × fiyat" b={`${fmt(manual.Goil, 0)} kg`} c={costOil != null ? `${cur}${costOil.toFixed(0)}` : "–"} />
                    <TR a="Tank (Gtank) × fiyat" b={`${fmt(manual.Gtank, 0)} kg`} c={costSteel != null ? `${cur}${costSteel.toFixed(0)}` : "–"} />
                    <TR a="Soğutucu (Grad) × fiyat" b={`${fmt(manual.Grad, 0)} kg`} c={costRad != null ? `${cur}${costRad.toFixed(0)}` : "–"} />
                    <TR a="TOPLAM MALİYET" b="" c={manualCost != null ? `${cur}${manualCost.toFixed(2)}` : "–"} tone={COPPER} />
                  </SectionCard>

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
                    <p className="text-[10px] opacity-60 md:col-span-2" style={{ color: STEEL }}>
                      * İzin verilen akım, kapalı bir form yerine akım yoğunluğu kuralıyla hesaplanır: yağa daldırılmış trafo içi bara varsayımıyla Cu 3.5 / Al 2.8 A/mm² (Bara sekmesindeki J alanından kalibre edilebilir). Diğer bara satırları standart bağıntılardan gelir.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {mode === "optimizasyon" && (
          <div className="flex flex-col gap-4 max-w-3xl">
            <div className="p-4 border rounded" style={{ borderColor: LINE, background: CARD }}>
              <p className="text-sm font-bold mb-2">Maliyet Optimizasyonu (Grid Search)</p>
              <p className="text-xs text-gray-600 mb-4">
                Belirttiğiniz fiyatlar üzerinden, nüve çapı (d) ve AG sarım sayısı (T2)
                değiştirilerek garanti değerlerini sağlayan en düşük maliyetli tasarım aranır.
                Nüve/bobin şekli (yuvarlak/oval) ve AG/YG malzemesi mevcut girdilerden sabit alınır.
              </p>
              {!ready && (
                <p className="text-xs mb-2" style={{ color: BAD }}>
                  Optimizasyon için önce Tasarım Stüdyosu'ndaki eksik/geçersiz girdileri düzeltin ({Object.keys(errors).length} alan).
                </p>
              )}
              <button
                type="button"
                disabled={!ready && !running}
                onClick={running ? cancelOptimize : runOptimize}
                className="px-4 py-2 rounded text-white text-xs font-bold w-full transition-colors disabled:opacity-40"
                style={{ background: running ? BAD : OK }}
              >
                {running ? `Aranıyor (%${prog.toFixed(0)}) — iptal etmek için tıklayın` : "Optimizasyonu Başlat"}
              </button>
              {running && (
                <div className="h-1.5 mt-2 rounded overflow-hidden" style={{ background: LINE }} role="progressbar" aria-valuenow={Math.round(prog)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full" style={{ width: `${prog}%`, background: OK }} />
                </div>
              )}
            </div>
            {optStale && (
              <div role="status" className="p-2 rounded text-xs" style={{ background: "#FFF8E6", border: `1px solid ${LINE}` }}>
                Girdiler bu optimizasyondan sonra değişti; sonuçlar eski girdilere göredir. Güncel sonuç için optimizasyonu yeniden çalıştırın.
              </div>
            )}
            {optOut && (
              <div className="p-4 border rounded" style={{ borderColor: LINE, background: CARD }}>
                <p className="text-sm font-bold mb-2">Sonuçlar ({optOut.totalFound} uygun tasarım bulundu)</p>
                {optOut.totalFound > 0 ? (
                  <div className="flex flex-col gap-2">
                    {optOut.top.map((item, idx) => (
                      <button
                        key={idx}
                        onClick={() => loadToManual(item)}
                        className={`text-left p-2 border rounded text-xs hover:bg-blue-50 bg-gray-50 transition-colors`}
                      >
                        <div className="flex justify-between font-bold">
                          <span>#{idx + 1} - Maliyet: {cur}{item.cost.toFixed(2)}</span>
                          <span style={{ color: COPPER }}>Seç ve Tasarımı Görüntüle</span>
                        </div>
                        <div className="grid grid-cols-4 mt-1 text-gray-600 gap-2">
                          <span>d: {item.d} mm</span>
                          <span>T2: {item.T2} tur</span>
                          <span>P0: {item.res.P0.toFixed(0)} W</span>
                          <span>Pk: {item.res.Pk.toFixed(0)} W</span>
                          <span>Uk: %{item.res.Z.toFixed(2)}</span>
                          <span>B: {item.res.B.toFixed(3)} T</span>
                          <span>Ağırlık: {(item.res.Gfe + item.res.Gcu + item.res.Gtank + item.res.Goil + (item.res.Grad || 0)).toFixed(0)} kg</span>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs" style={{ color: BAD }}>
                    <p className="font-bold mb-1">Uygun tasarım bulunamadı — denenen {optOut.tried} adayın elenme nedenleri:</p>
                    {optOut.fail && (
                      <p className="mb-1" style={{ color: STEEL }}>
                        {[
                          optOut.fail.P0 > 0 && `P0 garantisi aşıldı: ${optOut.fail.P0}`,
                          optOut.fail.Pk > 0 && `Pk garantisi aşıldı: ${optOut.fail.Pk}`,
                          optOut.fail.Z > 0 && `Z toleransı dışı: ${optOut.fail.Z}`,
                          optOut.fail.B > 0 && `B sınır dışı: ${optOut.fail.B}`,
                          optOut.fail.kisit > 0 && `kısıt ihlali: ${optOut.fail.kisit}`,
                          optOut.fail.hata > 0 && `hesap hatası: ${optOut.fail.hata}`,
                        ].filter(Boolean).join(" · ") || "neden kaydedilmedi"}
                      </p>
                    )}
                    {optOut.topViol && optOut.topViol.length > 0 && (
                      <div style={{ color: STEEL }}>
                        <p className="font-bold text-[10px] uppercase tracking-wider">En sık ihlaller</p>
                        {optOut.topViol.map(([v, n], i) => <div key={i} className="text-[11px]">· {v} — {n} adayda</div>)}
                      </div>
                    )}
                    <p className="mt-1" style={{ color: STEEL }}>
                      Bir aday tüm sekmelerdeki KISITLARIN tamamını (bara, pencere, hoop, sığma…) ve İsterler'deki
                      P0/Pk/Z garantilerini birlikte sağlamak zorunda. Yukarıdaki en sık nedeni giderin (örn. garanti
                      değerlerini tasarıma göre güncelleyin veya ilgili kısıtı gevşetin) ve tekrar deneyin.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {manual && (
        <div className={reportPreview ? "px-4 pb-8" : ""}>
          <FullReport manual={manual} inp={inp} prices={prices} cost={manualCost} preview={reportPreview} />
        </div>
      )}
    </div>
  );
}
