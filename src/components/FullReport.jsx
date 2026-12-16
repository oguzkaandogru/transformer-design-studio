import "./print.css";
import { ecodesignCheck, tocEnabled, lossCost } from "../engine/index.js";

const INK = "#16283C";
const LINE = "#D4DCE3";
const STEEL = "#5C6C7C";
const OK = "#1F7A5C";
const BAD = "#B3372E";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const fmt = (v, n = 1) => {
  if (v == null || v === "" || typeof v === "boolean") return "–";
  const num = Number(v);
  return Number.isFinite(num) ? num.toFixed(n) : "–";
};

const isPos = (v) => v != null && v !== "" && Number.isFinite(Number(v)) && Number(v) > 0;

const matLabel = (m) => (m === "Cu" ? "Bakır (Cu)" : m === "Al" ? "Alüminyum (Al)" : m || "–");
const matPriceKey = (m) => (m === "Cu" ? "cu" : "al");

const condTypeLabel = (t) => {
  if (t === "rect") return "Yassı tel";
  if (t === "foil") return "Folyo";
  if (t === "round") return "Yuvarlak (emaye)";
  return t || "–";
};

const expLabel = (exp) => {
  if (exp === "depo") return "Genleşme depolu (konservatörlü)";
  if (exp === "gaz") return "Hermetik (gaz yastıklı)";
  if (exp === "duvar") return "Hermetik (tam dolu)";
  return exp || "–";
};

function SectionBlock({ title, subtitle, children }) {
  return (
    <section className="print-section border rounded p-3 bg-white" style={{ borderColor: LINE }}>
      <div
        className="flex items-baseline justify-between gap-2 pb-1 mb-2 border-b"
        style={{ borderColor: LINE }}
      >
        <h2 className="text-[11px] font-bold uppercase tracking-wider m-0" style={{ color: INK }}>
          {title}
        </h2>
        {subtitle && (
          <span className="text-[10px]" style={{ color: STEEL }}>
            {subtitle}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function KVRow({ label, value, extra, tone }) {
  return (
    <tr className="border-t first:border-t-0" style={{ borderColor: "#E8EEF2" }}>
      <td className="py-[3px] pr-2 align-top" style={{ color: STEEL }}>
        {label}
      </td>
      <td
        className="py-[3px] text-right align-top whitespace-nowrap"
        style={{ fontFamily: MONO, color: tone || INK }}
      >
        {value}
      </td>
      {extra !== undefined && (
        <td
          className="py-[3px] pl-3 text-right align-top whitespace-nowrap"
          style={{ fontFamily: MONO, color: tone || STEEL }}
        >
          {extra}
        </td>
      )}
    </tr>
  );
}

export default function FullReport({ manual, inp, prices, cost, preview = false, className = "" }) {
  if (!manual) return null;

  const safeInp = inp || {};
  const safePrices = prices || null;
  const cur = (prices && prices.cur) || "$";

  const reportDate = new Date().toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  /* ---- Garanti / Hesap / Sapma hesabı ---- */
  const sapmaPct = (hesap, garanti) =>
    isPos(garanti) && Number.isFinite(Number(hesap))
      ? ((Number(hesap) - Number(garanti)) / Number(garanti)) * 100
      : null;

  const fmtSapma = (s) => (s == null ? "–" : `%${s > 0 ? "+" : ""}${fmt(s, 1)}`);

  const tolP0 = safeInp.P0Tol ?? 0.15;
  const tolPk = safeInp.PkTol ?? 0.15;
  // Motor IEC kuralını uyguladıysa (ZtolUsed) rapor aynı toleransı gösterir
  const tolZ = manual.ZtolUsed ?? safeInp.Ztol ?? 0.10;

  const P0g = isPos(safeInp.P0g) ? Number(safeInp.P0g) : null;
  const Pkg = isPos(safeInp.Pkg) ? Number(safeInp.Pkg) : null;
  const PtotG = P0g != null && Pkg != null ? P0g + Pkg : null;
  const Ptot =
    Number.isFinite(manual.P0) && Number.isFinite(manual.Pk) ? manual.P0 + manual.Pk : null;
  // Toplam kayıp yalnızca motor bir sınır uyguluyorsa (IEC 60076-1: +%10) denetlenir
  const PtotMax = Number.isFinite(manual.PtotLimit) ? manual.PtotLimit : null;
  const tolPtotPct = PtotMax != null && PtotG ? ((PtotMax - PtotG) / PtotG) * 100 : null;

  const Zg = isPos(safeInp.Zg) ? Number(safeInp.Zg) : null;
  const LPAg = isPos(safeInp.LPAg) ? Number(safeInp.LPAg) : null;

  const okP0 = P0g != null ? manual.P0 <= P0g * (1 + tolP0) : null;
  const okPk = Pkg != null ? manual.Pk <= Pkg * (1 + tolPk) : null;
  const okPtot = PtotMax != null && Ptot != null ? Ptot <= PtotMax : null;
  const okZ = Zg != null ? Math.abs(manual.Z - Zg) <= tolZ * Zg : null;

  const guaranteeRows = [
    {
      label: "Boşta Kayıp, P0 (W)",
      guar: P0g != null ? fmt(P0g, 0) : "–",
      calc: fmt(manual.P0, 0),
      tol: `+%${fmt(tolP0 * 100, 0)}`,
      dev: fmtSapma(sapmaPct(manual.P0, P0g)),
      ok: okP0,
    },
    {
      label: "Yük Kaybı (75°C), Pk (W)",
      guar: Pkg != null ? fmt(Pkg, 0) : "–",
      calc: fmt(manual.Pk, 0),
      tol: `+%${fmt(tolPk * 100, 0)}`,
      dev: fmtSapma(sapmaPct(manual.Pk, Pkg)),
      ok: okPk,
    },
    {
      label: "Toplam Kayıp, P0 + Pk (W)",
      guar: PtotG != null ? fmt(PtotG, 0) : "–",
      calc: fmt(Ptot, 0),
      tol: tolPtotPct != null ? `+%${fmt(tolPtotPct, 0)}` : "denetlenmiyor",
      dev: fmtSapma(sapmaPct(Ptot, PtotG)),
      ok: okPtot,
    },
    {
      label: "Kısa Devre Empedansı, Uk (%)",
      guar: Zg != null ? fmt(Zg, 2) : "–",
      calc: fmt(manual.Z, 2),
      tol: `±%${fmt(tolZ * 100, tolZ * 100 % 1 ? 1 : 0)}`,
      dev: fmtSapma(sapmaPct(manual.Z, Zg)),
      ok: okZ,
    },
  ];

  if (LPAg != null) {
    guaranteeRows.push({
      label: "Ses Basıncı Seviyesi, LpA (dB(A))",
      guar: fmt(LPAg, 1),
      calc: fmt(manual.LpA, 1),
      tol: "Üst sınır (0 dB)",
      dev: fmtSapma(sapmaPct(manual.LpA, LPAg)),
      ok: manual.LpaOK != null ? manual.LpaOK : manual.LpA <= LPAg,
    });
  }

  /* ---- AB Ecodesign (548/2014) ---- */
  const eco = ecodesignCheck(safeInp, manual);
  const tierTxt = eco.tier === "tier1" ? "Tier 1" : "Tier 2";
  if (eco.scope === "medium" && eco.design) {
    guaranteeRows.push({
      label: `Ecodesign ${tierTxt} — P0 üst sınırı (W)`,
      guar: `≤ ${fmt(eco.P0Max, 0)}`, calc: fmt(manual.P0, 0), tol: "AB 548/2014",
      dev: fmtSapma(sapmaPct(manual.P0, eco.P0Max)), ok: eco.design.okP0, badText: "Sınırı Aşıyor",
    });
    guaranteeRows.push({
      label: `Ecodesign ${tierTxt} — Pk üst sınırı (W)`,
      guar: `≤ ${fmt(eco.PkMax, 0)}`, calc: fmt(manual.Pk, 0), tol: "AB 548/2014",
      dev: fmtSapma(sapmaPct(manual.Pk, eco.PkMax)), ok: eco.design.okPk, badText: "Sınırı Aşıyor",
    });
  } else if (eco.scope === "large" && eco.design) {
    guaranteeRows.push({
      label: `Ecodesign ${tierTxt} — en düşük PEI (%)`,
      guar: `≥ ${fmt(eco.PEImin, 3)}`, calc: fmt(eco.design.PEI, 3), tol: "AB 548/2014",
      dev: "–", ok: eco.design.ok, badText: "Sınırın Altında",
    });
  }

  /* ---- Ağırlık ve Maliyet hesabı ---- */
  const priceFe = safePrices && Number.isFinite(Number(safePrices.fe)) ? Number(safePrices.fe) : null;
  const priceLV =
    safePrices && Number.isFinite(Number(safePrices[matPriceKey(manual.lvMat)]))
      ? Number(safePrices[matPriceKey(manual.lvMat)])
      : null;
  const priceHV =
    safePrices && Number.isFinite(Number(safePrices[matPriceKey(manual.hvMat)]))
      ? Number(safePrices[matPriceKey(manual.hvMat)])
      : null;
  const priceOil = safePrices && Number.isFinite(Number(safePrices.oil)) ? Number(safePrices.oil) : null;
  const priceSteel =
    safePrices && Number.isFinite(Number(safePrices.steel)) ? Number(safePrices.steel) : null;
  const priceRad = safePrices && Number.isFinite(Number(safePrices.rad)) ? Number(safePrices.rad) : null;

  const mul = (w, p) => (Number.isFinite(w) && p != null ? w * p : null);
  const costFe = mul(manual.Gfe, priceFe);
  const costLV = mul(manual.Gcu2, priceLV);
  const costHV = mul(manual.Gcu1, priceHV);
  const costOil = mul(manual.Goil, priceOil);
  const costSteel = mul(manual.Gtank, priceSteel);
  const costRad = mul(manual.Grad, priceRad);

  const computedTotalCost =
    [costFe, costLV, costHV, costOil, costSteel, costRad].every((c) => c != null)
      ? costFe + costLV + costHV + costOil + costSteel + costRad
      : null;

  const resolvedCost =
    typeof cost === "number" && Number.isFinite(cost)
      ? cost
      : cost && typeof cost === "object" && Number.isFinite(cost.total)
      ? cost.total
      : computedTotalCost;

  const activeWeight =
    Number.isFinite(manual.Gfe) && Number.isFinite(manual.Gcu) ? manual.Gfe + manual.Gcu : null;
  const totalWeight =
    [manual.Gfe, manual.Gcu, manual.Goil, manual.Gtank, manual.Grad].every((w) =>
      Number.isFinite(w)
    )
      ? manual.Gfe + manual.Gcu + manual.Goil + manual.Gtank + manual.Grad
      : null;

  const isOval = manual.coreShape === "oval" || (manual.flatLen || 0) > 0;
  const violList = Array.isArray(manual.viol) ? manual.viol : [];
  const allOk = violList.length === 0;

  const rootClasses = [
    "print-report",
    preview ? "print-report--preview" : "",
    "bg-white max-w-[210mm] mx-auto p-6 text-[11px] leading-snug",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const stepWidthsText =
    manual.coreSym === "asim"
      ? `AG: ${(manual.stepWidthsAG || []).map((w) => fmt(w, 0)).join("/")} · YG: ${(
          manual.stepWidthsYG || []
        )
          .map((w) => fmt(w, 0))
          .join("/")} mm`
      : Array.isArray(manual.stepWidths) && manual.stepWidths.length > 0
      ? `${manual.stepWidths.map((w) => fmt(w, 0)).join(" / ")} mm`
      : "–";

  const lvDiamText = isOval
    ? `${fmt(manual.DlvI, 0)}×${fmt(manual.DlvI + (manual.flatLvI || 0), 0)} / ${fmt(
        manual.DlvO,
        0
      )}×${fmt(manual.DlvO + (manual.flatLvO || 0), 0)} mm`
    : `${fmt(manual.DlvI, 0)} / ${fmt(manual.DlvO, 0)} mm`;

  const hvDiamText = isOval
    ? `${fmt(manual.DhvI, 0)}×${fmt(manual.DhvI + (manual.flatHvI || 0), 0)} / ${fmt(
        manual.DhvO,
        0
      )}×${fmt(manual.DhvO + (manual.flatHvO || 0), 0)} mm`
    : `${fmt(manual.DhvI, 0)} / ${fmt(manual.DhvO, 0)} mm`;

  return (
    <div className={rootClasses} style={{ color: INK, background: "#FFFFFF" }}>
      {/* ---------------- BAŞLIK (HEADER) ---------------- */}
      <header
        className="print-keep pb-3 mb-3 border-b-2 flex flex-wrap items-start justify-between gap-3"
        style={{ borderColor: INK }}
      >
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest m-0" style={{ color: STEEL }}>
            Yağlı Tip Dağıtım Transformatörü · Teknik Hesap Özeti
          </p>
          <h1 className="text-lg font-bold tracking-tight m-0 mt-0.5" style={{ color: INK }}>
            Transformatör Ön Tasarım Raporu
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs">
            <span>
              <span style={{ color: STEEL }}>Anma Gücü: </span>
              <strong style={{ fontFamily: MONO }}>{fmt(safeInp.S, 0)} kVA</strong>
            </span>
            <span>
              <span style={{ color: STEEL }}>Gerilim (U1 / U2): </span>
              <strong style={{ fontFamily: MONO }}>
                {fmt(safeInp.U1, 0)} / {fmt(safeInp.U2, 0)} V
              </strong>
            </span>
            <span>
              <span style={{ color: STEEL }}>Bağlantı Grubu: </span>
              <strong style={{ fontFamily: MONO }}>{manual.group || safeInp.group || "–"}</strong>
            </span>
            {isPos(safeInp.f) && (
              <span>
                <span style={{ color: STEEL }}>Frekans: </span>
                <strong style={{ fontFamily: MONO }}>{fmt(safeInp.f, 0)} Hz</strong>
              </span>
            )}
          </div>
        </div>

        <div className="text-right">
          <div className="text-[11px]" style={{ color: STEEL }}>
            Tarih:{" "}
            <span className="font-semibold" style={{ fontFamily: MONO, color: INK }}>
              {reportDate}
            </span>
          </div>
          <div
            className="inline-block mt-1.5 px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider"
            style={{
              borderColor: allOk ? OK : BAD,
              color: allOk ? OK : BAD,
              background: "#FFFFFF",
            }}
          >
            {allOk ? "Tüm Kısıtlar Sağlanıyor" : `${violList.length} Kısıt İhlali`}
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-3">
        {/* ---------------- 1. GARANTİ / HESAP / SAPMA TABLOSU ---------------- */}
        <SectionBlock
          title="Garanti / Hesap / Sapma Özeti"
          subtitle="Referans sıcaklık: 75°C"
        >
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="border-b" style={{ borderColor: LINE, color: STEEL }}>
                <th className="py-1 pr-2 text-left font-semibold">Parametre</th>
                <th className="py-1 px-2 text-right font-semibold">Garanti</th>
                <th className="py-1 px-2 text-right font-semibold">Hesap</th>
                <th className="py-1 px-2 text-right font-semibold">Tolerans</th>
                <th className="py-1 px-2 text-right font-semibold">Sapma</th>
                <th className="py-1 pl-2 text-right font-semibold">Durum</th>
              </tr>
            </thead>
            <tbody>
              {guaranteeRows.map((row, idx) => {
                const statusColor = row.ok == null ? STEEL : row.ok ? OK : BAD;
                const statusText = row.ok == null ? "–" : row.ok ? "Uygun" : row.badText || "Tolerans Dışı";
                return (
                  <tr
                    key={idx}
                    className="border-t"
                    style={{ borderColor: "#E8EEF2" }}
                  >
                    <td className="py-1 pr-2" style={{ color: INK }}>
                      {row.label}
                    </td>
                    <td className="py-1 px-2 text-right" style={{ fontFamily: MONO }}>
                      {row.guar}
                    </td>
                    <td className="py-1 px-2 text-right font-semibold" style={{ fontFamily: MONO }}>
                      {row.calc}
                    </td>
                    <td className="py-1 px-2 text-right" style={{ fontFamily: MONO, color: STEEL }}>
                      {row.tol}
                    </td>
                    <td
                      className="py-1 px-2 text-right font-semibold"
                      style={{ fontFamily: MONO, color: statusColor }}
                    >
                      {row.dev}
                    </td>
                    <td
                      className="py-1 pl-2 text-right font-semibold"
                      style={{ color: statusColor }}
                    >
                      {statusText}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </SectionBlock>

        {/* ---------------- 2. NÜVE ---------------- */}
        <SectionBlock
          title="Nüve"
          subtitle={safeInp.coreMat ? `Sac: ${safeInp.coreMat}` : undefined}
        >
          <div className="grid grid-cols-2 gap-x-6 gap-y-1">
            <table className="w-full text-[11px]">
              <tbody>
                <KVRow
                  label="Kesit şekli / simetri"
                  value={`${isOval ? "Oval (obround)" : "Yuvarlak"} / ${
                    manual.coreSym === "asim" ? "Asimetrik" : "Simetrik"
                  }`}
                />
                <KVRow
                  label={isOval ? "Çekirdek dar / geniş ölçü (d)" : "Çekirdek dairesi çapı (d)"}
                  value={
                    isOval
                      ? `${fmt(manual.dCore, 0)} / ${fmt(manual.dCore + manual.flatLen, 0)} mm`
                      : `${fmt(manual.dCore, 0)} mm`
                  }
                />
                {isOval && (
                  <KVRow label="Düz kısım (flatLen)" value={`${fmt(manual.flatLen, 0)} mm`} />
                )}
                <KVRow
                  label="Ana kademe genişliği (Wmax)"
                  value={`${fmt(manual.Wmax, 0)} mm`}
                />
                <KVRow
                  label="Net nüve kesiti (Anet)"
                  value={`${fmt(manual.Anet, 0)} mm² (${fmt(
                    Number.isFinite(manual.Anet) ? manual.Anet / 100 : null,
                    1
                  )} cm²)`}
                />
                <KVRow
                  label="Sac kalınlığı / birleşim"
                  value={`${manual.lamT != null ? `${fmt(manual.lamT, 2)} mm` : "–"} / ${
                    manual.stepLap ? "Step-lap" : "Normal"
                  }`}
                />
                <KVRow
                  label="Tur başına gerilim (Vt)"
                  value={`${fmt(manual.Vt, 4)} V/tur`}
                />
                <KVRow
                  label="Akı yoğunluğu (B)"
                  value={`${fmt(manual.B, 4)} T${
                    isPos(safeInp.Bmax) ? ` (sınır ≤ ${fmt(safeInp.Bmax, 2)} T)` : ""
                  }`}
                  tone={isPos(safeInp.Bmax) && manual.B > Number(safeInp.Bmax) ? BAD : INK}
                />
              </tbody>
            </table>

            <table className="w-full text-[11px]">
              <tbody>
                <KVRow
                  label="İç pencere boyu (LL) / eni (winW)"
                  value={`${fmt(manual.LL, 0)} / ${fmt(manual.winW, 0)} mm`}
                />
                <KVRow
                  label="Bacak eksen aralığı (CL)"
                  value={`${fmt(manual.CL, 0)} mm`}
                />
                <KVRow
                  label="Dış nüve genişliği × yüksekliği"
                  value={`${fmt(manual.coreW, 0)} × ${fmt(manual.coreH, 0)} mm`}
                />
                <KVRow
                  label="Özgül çekirdek kaybı (wSp)"
                  value={`${fmt(manual.wSpUsed, 3)} W/kg`}
                />
                <KVRow
                  label="Uyartım faktörü (Kexc)"
                  value={fmt(manual.Kexc, 2)}
                />
                <KVRow
                  label="Nüve toplam ağırlığı (Gfe)"
                  value={`${fmt(manual.Gfe, 0)} kg`}
                />
                <KVRow
                  label="Boşta kayıp (P0) / Boşta akım (I0)"
                  value={`${fmt(manual.P0, 0)} W / %${fmt(manual.I0, 2)}`}
                />
              </tbody>
            </table>
          </div>
          <div
            className="mt-1.5 pt-1 border-t text-[10px]"
            style={{ borderColor: "#E8EEF2", color: STEEL }}
          >
            <span>Kademe genişlikleri: </span>
            <span style={{ fontFamily: MONO, color: INK }}>{stepWidthsText}</span>
          </div>
        </SectionBlock>

        {/* ---------------- 3. SARGILAR (AG ve YG Yan Yana) ---------------- */}
        <SectionBlock
          title="Sargılar (AG ve YG Karşılaştırmalı)"
          subtitle={`Nüve–AG: ${fmt(manual.aCoreLV, 1)} mm · AG–YG: ${fmt(
            manual.gHVLV,
            1
          )} mm · AWF: ${fmt(manual.AWF, 1)} mm`}
        >
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="border-b" style={{ borderColor: LINE, color: STEEL }}>
                <th className="py-1 pr-2 text-left font-semibold w-[40%]">Parametre</th>
                <th className="py-1 px-2 text-right font-semibold w-[30%]">
                  AG Sargısı (LV)
                </th>
                <th className="py-1 pl-2 text-right font-semibold w-[30%]">
                  YG Sargısı (HV)
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                ["İletken malzemesi", matLabel(manual.lvMat), matLabel(manual.hvMat)],
                ["İletken tipi", condTypeLabel(safeInp.lvType), condTypeLabel(safeInp.hvType)],
                [
                  "Faz gerilimi (Vph)",
                  `${fmt(manual.V2ph, 1)} V`,
                  `${fmt(manual.V1ph, 0)} V`,
                ],
                [
                  "Hat / Faz akımı (IL / Iph)",
                  `${fmt(manual.I2L, 2)} / ${fmt(manual.I2ph, 2)} A`,
                  `${fmt(manual.I1L, 2)} / ${fmt(manual.I1ph, 2)} A`,
                ],
                [
                  "Sarım sayısı (nominal / maks.)",
                  isPos(safeInp.T2) ? `${fmt(safeInp.T2, 0)}` : "–",
                  `${fmt(manual.T1r, 0)} / ${fmt(manual.T1max, 0)}`,
                ],
                [
                  "İletken kesiti (A)",
                  `${fmt(manual.A2, 2)} mm²`,
                  `${fmt(manual.A1, 2)} mm²`,
                ],
                [
                  "Akım yoğunluğu (J)",
                  `${fmt(manual.d2, 2)} A/mm²`,
                  `${fmt(manual.d1, 2)} A/mm²`,
                ],
                [
                  "Katman sayısı / kat başı tur",
                  `${fmt(manual.lvLay, 0)} / ${fmt(manual.lvTpl, 0)}`,
                  `${fmt(manual.hvLay, 0)} / ${fmt(manual.hvTpl, 0)}`,
                ],
                [
                  isOval ? "İç / Dış ölçü, dar×geniş" : "İç çap / Dış çap",
                  lvDiamText,
                  hvDiamText,
                ],
                [
                  "Radyal kalınlık (Wr)",
                  `${fmt(manual.W2r, 1)} mm`,
                  `${fmt(manual.W1r, 1)} mm`,
                ],
                [
                  "Radyal soğutma kanalı (adet × gen.)",
                  `${fmt(manual.nd2, 0)} × ${fmt(manual.wd2, 1)} mm`,
                  `${fmt(manual.nd1, 0)} × ${fmt(manual.wd1, 1)} mm`,
                ],
                [
                  "İnşa / Mekanik / Manyetik boy",
                  `${fmt(manual.hIns2, 0)} / ${fmt(manual.hMek2, 0)} / ${fmt(manual.hMan2, 0)} mm`,
                  `${fmt(manual.hIns1, 0)} / ${fmt(manual.hMek1, 0)} / ${fmt(manual.hMan1, 0)} mm`,
                ],
                [
                  "Faz başı iletken uzunluğu",
                  `${fmt(manual.len2, 1)} m`,
                  `${fmt(manual.len1, 1)} m`,
                ],
                [
                  "Faz direnci (75°C)",
                  `${fmt(Number.isFinite(manual.R2) ? manual.R2 * 1000 : null, 3)} mΩ`,
                  `${fmt(Number.isFinite(manual.R1) ? manual.R1 * 1000 : null, 3)} mΩ`,
                ],
                [
                  "İletken ağırlığı (3 faz)",
                  `${fmt(manual.Gcu2, 1)} kg`,
                  `${fmt(manual.Gcu1, 1)} kg`,
                ],
              ].map(([param, lvVal, hvVal], idx) => (
                <tr key={idx} className="border-t" style={{ borderColor: "#E8EEF2" }}>
                  <td className="py-[3px] pr-2" style={{ color: STEEL }}>
                    {param}
                  </td>
                  <td className="py-[3px] px-2 text-right" style={{ fontFamily: MONO, color: INK }}>
                    {lvVal}
                  </td>
                  <td className="py-[3px] pl-2 text-right" style={{ fontFamily: MONO, color: INK }}>
                    {hvVal}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionBlock>

        {/* ---------------- 4. KAYIPLAR VE EMPEDANS & 5. KISA DEVRE ---------------- */}
        <div className="print-keep grid grid-cols-2 gap-3">
          <SectionBlock title="Kayıplar ve Empedans" subtitle="75°C referans">
            <table className="w-full text-[11px]">
              <tbody>
                <KVRow label="Boşta kayıp (P0)" value={`${fmt(manual.P0, 0)} W`} />
                <KVRow label="AG omik kayıp (P2R)" value={`${fmt(manual.P2R, 0)} W`} />
                <KVRow label="YG omik kayıp (P1R)" value={`${fmt(manual.P1R, 0)} W`} />
                <KVRow label="AG eddy kaybı (We2)" value={`${fmt(manual.We2, 0)} W`} />
                <KVRow label="YG eddy kaybı (We1)" value={`${fmt(manual.We1, 0)} W`} />
                <KVRow label="Dağınık / ek kayıp (Pstray)" value={`${fmt(manual.Pstray, 0)} W`} />
                <KVRow
                  label="Toplam yük kaybı (Pk)"
                  value={`${fmt(manual.Pk, 0)} W`}
                  tone={okPk === false ? BAD : INK}
                />
                <KVRow label="Toplam kayıp (P0 + Pk)" value={`${fmt(Ptot, 0)} W`} />
                <KVRow label="Omik düşüm (Ur = Rpct)" value={`%${fmt(manual.Rpct, 3)}`} />
                <KVRow label="Kaçak reaktans (Ux = X)" value={`%${fmt(manual.X, 2)}`} />
                <KVRow
                  label="Kısa devre empedansı (Uk = Z)"
                  value={`%${fmt(manual.Z, 2)}`}
                  tone={okZ === false ? BAD : INK}
                />
                <KVRow
                  label={`Gerilim regülasyonu (cos φ = ${fmt(safeInp.pf ?? 1, 2)})`}
                  value={`%${fmt(manual.reg, 2)}`}
                />
              </tbody>
            </table>
          </SectionBlock>

          <SectionBlock
            title="Kısa Devre"
            subtitle={isPos(safeInp.tSC) ? `Süre: ${fmt(safeInp.tSC, 1)} s` : undefined}
          >
            <table className="w-full text-[11px]">
              <tbody>
                <KVRow
                  label="Simetrik KD akımı, RMS (AG / YG)"
                  value={`${fmt(manual.Isc2, 0)} / ${fmt(manual.Isc1, 0)} A`}
                />
                <KVRow
                  label="Asimetrik tepe KD akımı (AG / YG)"
                  value={`${fmt(manual.IscPeak2, 0)} / ${fmt(manual.IscPeak1, 0)} A`}
                />
                <KVRow
                  label="Asimetri çarpanı (K√2)"
                  value={fmt(manual.kFactor, 2)}
                />
                <KVRow
                  label="KD akım yoğunluğu (AG / YG)"
                  value={`${fmt(manual.J2, 1)} / ${fmt(manual.J1, 1)} A/mm²`}
                />
                <KVRow
                  label="KD son sıcaklığı (AG / YG)"
                  value={`${fmt(manual.th2, 0)} / ${fmt(manual.th1, 0)} °C`}
                  tone={
                    manual.th2 > manual.scLimLV || manual.th1 > manual.scLimHV ? BAD : OK
                  }
                />
                <KVRow
                  label="KD sıcaklık sınırı (AG / YG)"
                  value={`${fmt(manual.scLimLV, 0)} / ${fmt(manual.scLimHV, 0)} °C`}
                />
                <KVRow
                  label="Hoop gerilmesi (AG / YG)"
                  value={`${fmt(manual.hoop2, 0)} / ${fmt(manual.hoop1, 0)} kg/cm²`}
                  tone={
                    manual.hoop2 > manual.hoopLimLV || manual.hoop1 > manual.hoopLimHV
                      ? BAD
                      : OK
                  }
                />
                <KVRow
                  label="Hoop gerilme sınırı (AG / YG)"
                  value={`${fmt(manual.hoopLimLV, 0)} / ${fmt(manual.hoopLimHV, 0)} kg/cm²`}
                />
                {manual.bara && (
                  <>
                    <KVRow
                      label={`Bara (${manual.bara.winding}, ${manual.bara.mat}, ${manual.bara.n}×)`}
                      value={`Ir=${fmt(manual.bara.Irated, 0)} / ~${fmt(manual.bara.Iperm, 0)} A`}
                      tone={manual.bara.permOK ? INK : BAD}
                    />
                    <KVRow
                      label="Bara KD sıcaklığı / doğal frekans"
                      value={`${fmt(manual.bara.thetaSC, 0)}°C / ${fmt(manual.bara.fn, 0)} Hz`}
                      tone={manual.bara.scOK && manual.bara.freqOK ? INK : BAD}
                    />
                    <KVRow
                      label="Bara eğilme gerilmesi / sınır"
                      value={`${fmt(manual.bara.fs, 0)} / ${fmt(manual.bara.stressLim, 0)} kg/cm²`}
                      tone={manual.bara.stressOK ? INK : BAD}
                    />
                  </>
                )}
              </tbody>
            </table>
          </SectionBlock>
        </div>

        {/* ---------------- 6. ISIL VE KAZAN/SOĞUTMA & 7. SES ---------------- */}
        <div className="print-keep grid grid-cols-2 gap-3">
          <SectionBlock
            title="Isıl ve Kazan / Soğutma"
            subtitle={safeInp.cool === "rad" ? "ONAN · Radyatörlü" : "ONAN · Dalga duvarlı"}
          >
            <table className="w-full text-[11px]">
              <tbody>
                <KVRow
                  label="Ortam / üst yağ / sargı artışı"
                  value={`${fmt(safeInp.ta, 0)}°C / ${fmt(safeInp.dto, 0)} K / ${fmt(
                    safeInp.dtw,
                    0
                  )} K`}
                />
                <KVRow
                  label="Sargı–yağ gradyanı (AG / YG)"
                  value={`${fmt(manual.g2, 1)} K / ${fmt(manual.g1, 1)} K`}
                  tone={Math.max(manual.g1, manual.g2) > manual.gLimit ? BAD : OK}
                />
                <KVRow
                  label="İzin verilen gradyan sınırı"
                  value={`${fmt(manual.gLimit, 1)} K`}
                />
                <KVRow
                  label="Kazan iç ebatları (TL × TW × TH)"
                  value={`${fmt(manual.TL, 0)} × ${fmt(manual.TW, 0)} × ${fmt(manual.TH, 0)} mm`}
                />
                <KVRow
                  label="Yağ yüksekliği (Hoil) / sac kalınlığı"
                  value={`${fmt(manual.Hoil, 0)} mm / ${fmt(manual.tankPlateT, 1)} mm`}
                />
                {safeInp.cool === "rad" ? (
                  <KVRow
                    label="Radyatör panel sayısı (nRad)"
                    value={`${fmt(manual.nRad, 0)} adet`}
                  />
                ) : (
                  <>
                    <KVRow
                      label="Dalga sayısı / derinlik / yükseklik"
                      value={`${fmt(manual.finN, 0)} ad. / ${fmt(manual.finDUsed, 0)} × ${fmt(
                        manual.finH,
                        0
                      )} mm`}
                    />
                    <KVRow
                      label="Dalga duvar kapasitesi / marj"
                      value={`${fmt(manual.finCap, 0)} W (${
                        manual.coolMargin != null ? `%${fmt(manual.coolMargin, 1)}` : "–"
                      })`}
                      tone={manual.coolMargin != null && manual.coolMargin < 0 ? BAD : OK}
                    />
                  </>
                )}
                <KVRow
                  label="Yalıtım yağı tipi"
                  value={
                    manual.oilInfo?.tip
                      ? `${manual.oilInfo.tip} (ρ=${manual.oilInfo.rho} g/cm³)`
                      : safeInp.oilType || "–"
                  }
                />
                <KVRow
                  label="Yağ hacmi (Voil) / ağırlığı (Goil)"
                  value={`${fmt(manual.Voil, 0)} L / ${fmt(manual.Goil, 0)} kg`}
                />
                <KVRow label="Genleşme sistemi" value={expLabel(safeInp.exp)} />
                {safeInp.exp === "depo" && manual.Vcons != null && (
                  <KVRow label="Genleşme hacmi (Vcons)" value={`${fmt(manual.Vcons, 1)} L`} />
                )}
                {safeInp.exp === "gaz" && manual.dP != null && (
                  <KVRow
                    label="Gaz yastığı basınç artışı (dP)"
                    value={`${fmt(manual.dP, 2)} kg/cm²`}
                    tone={manual.dP > 0.5 ? BAD : OK}
                  />
                )}
                <KVRow
                  label="Boyanacak toplam yüzey alanı"
                  value={`${fmt(manual.paintArea, 1)} m²`}
                />
              </tbody>
            </table>
          </SectionBlock>

          <SectionBlock title="Ses (Akustik)" subtitle="IEC 60076-10 yaklaşımı">
            <table className="w-full text-[11px]">
              <tbody>
                <KVRow label="Nüve ses gücü (LwCore)" value={`${fmt(manual.LwCore, 1)} dB(A)`} />
                <KVRow
                  label="Sargı ses gücü, %100 yük (LwWind)"
                  value={`${fmt(manual.LwWind, 1)} dB(A)`}
                />
                {manual.LWAFan != null && (
                  <KVRow
                    label={`Fan ses gücü (${manual.fanCount} adet)`}
                    value={`${fmt(manual.LWAFan, 1)} dB(A)`}
                  />
                )}
                <KVRow
                  label="Toplam ses gücü, %100 yük (LwA)"
                  value={`${fmt(manual.LwA, 1)} dB(A)`}
                />
                <KVRow
                  label="Ses basıncı seviyesi (LpA)"
                  value={`${fmt(manual.LpA, 1)} dB(A)${
                    LPAg != null ? ` (garanti ≤ ${fmt(LPAg, 1)})` : ""
                  }`}
                  tone={manual.LpaOK === false ? BAD : INK}
                />
              </tbody>
            </table>

            {Array.isArray(manual.noiseByLoad) && manual.noiseByLoad.length > 0 && (
              <div className="mt-2 pt-1.5 border-t" style={{ borderColor: "#E8EEF2" }}>
                <p className="text-[10px] font-semibold mb-1" style={{ color: STEEL }}>
                  Yük Oranına Göre Ses Seviyesi
                </p>
                <table className="w-full text-[10.5px]">
                  <thead>
                    <tr style={{ color: STEEL }}>
                      <th className="pb-0.5 text-left font-medium">Yük</th>
                      <th className="pb-0.5 text-right font-medium">Sargı Lw (dB)</th>
                      <th className="pb-0.5 text-right font-medium">Toplam LwA (dB)</th>
                      <th className="pb-0.5 text-right font-medium">LpA (dB)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {manual.noiseByLoad.map((n, idx) => (
                      <tr key={idx} className="border-t" style={{ borderColor: "#F0F4F7" }}>
                        <td className="py-[2px]" style={{ color: STEEL }}>
                          %{fmt(n.k * 100, 0)}
                        </td>
                        <td className="py-[2px] text-right" style={{ fontFamily: MONO }}>
                          {fmt(n.LwWind, 1)}
                        </td>
                        <td className="py-[2px] text-right" style={{ fontFamily: MONO }}>
                          {fmt(n.LwA, 1)}
                        </td>
                        <td className="py-[2px] text-right" style={{ fontFamily: MONO }}>
                          {fmt(n.LpA, 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionBlock>
        </div>

        {/* ---------------- 8. AĞIRLIK VE MALİYET ---------------- */}
        <SectionBlock
          title="Ağırlık ve Maliyet Dökümü"
          subtitle={
            activeWeight != null ? `Aktif kısım ağırlığı: ${fmt(activeWeight, 0)} kg` : undefined
          }
        >
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="border-b" style={{ borderColor: LINE, color: STEEL }}>
                <th className="py-1 pr-2 text-left font-semibold">Kalem</th>
                <th className="py-1 px-2 text-right font-semibold">Ağırlık (kg)</th>
                <th className="py-1 px-2 text-right font-semibold">Birim Fiyat ({cur}/kg)</th>
                <th className="py-1 pl-2 text-right font-semibold">Tutar ({cur})</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Nüve çeliği (Gfe)", manual.Gfe, priceFe, costFe],
                [`AG iletkeni — ${matLabel(manual.lvMat)} (Gcu2)`, manual.Gcu2, priceLV, costLV],
                [`YG iletkeni — ${matLabel(manual.hvMat)} (Gcu1)`, manual.Gcu1, priceHV, costHV],
                ["Yalıtım yağı (Goil)", manual.Goil, priceOil, costOil],
                ["Kazan çeliği (Gtank)", manual.Gtank, priceSteel, costSteel],
                ["Soğutucu / dalga duvar (Grad)", manual.Grad, priceRad, costRad],
              ].map(([name, w, uPrice, itemCost], idx) => (
                <tr key={idx} className="border-t" style={{ borderColor: "#E8EEF2" }}>
                  <td className="py-[3px] pr-2" style={{ color: STEEL }}>
                    {name}
                  </td>
                  <td className="py-[3px] px-2 text-right" style={{ fontFamily: MONO }}>
                    {fmt(w, 0)}
                  </td>
                  <td
                    className="py-[3px] px-2 text-right"
                    style={{ fontFamily: MONO, color: STEEL }}
                  >
                    {uPrice != null ? fmt(uPrice, 2) : "–"}
                  </td>
                  <td className="py-[3px] pl-2 text-right" style={{ fontFamily: MONO }}>
                    {itemCost != null ? `${cur}${fmt(itemCost, 2)}` : "–"}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 font-bold" style={{ borderColor: INK }}>
                <td className="py-1 pr-2" style={{ color: INK }}>
                  TOPLAM TRAFO AĞIRLIĞI / HAM MALZEME MALİYETİ
                </td>
                <td className="py-1 px-2 text-right" style={{ fontFamily: MONO }}>
                  {totalWeight != null ? `${fmt(totalWeight, 0)} kg` : "–"}
                </td>
                <td className="py-1 px-2 text-right" style={{ fontFamily: MONO, color: STEEL }}>
                  –
                </td>
                <td className="py-1 pl-2 text-right" style={{ fontFamily: MONO, color: INK }}>
                  {resolvedCost != null ? `${cur}${fmt(resolvedCost, 2)}` : "–"}
                </td>
              </tr>
              {safePrices && tocEnabled(safePrices) && resolvedCost != null && (
                <>
                  <tr className="border-t" style={{ borderColor: "#E8EEF2" }}>
                    <td className="py-[3px] pr-2" style={{ color: STEEL }} colSpan={3}>
                      Kayıp bedeli: A·P0 + B·Pk (A = {fmt(safePrices.capA, 2)}, B = {fmt(safePrices.capB, 2)} {cur}/W)
                    </td>
                    <td className="py-[3px] pl-2 text-right" style={{ fontFamily: MONO }}>
                      {`${cur}${fmt(lossCost(manual, safePrices), 2)}`}
                    </td>
                  </tr>
                  <tr className="border-t-2 font-bold" style={{ borderColor: INK }}>
                    <td className="py-1 pr-2" style={{ color: INK }} colSpan={3}>
                      TOPLAM SAHİP OLMA MALİYETİ (TOC)
                    </td>
                    <td className="py-1 pl-2 text-right" style={{ fontFamily: MONO, color: INK }}>
                      {`${cur}${fmt(resolvedCost + lossCost(manual, safePrices), 2)}`}
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </SectionBlock>

        {/* ---------------- 9. VERİM TABLOSU & 10. KADEME / ORAN TABLOSU ---------------- */}
        <div className="print-keep grid grid-cols-2 gap-3">
          <SectionBlock
            title="Verim Tablosu"
            subtitle={`cos φ = ${fmt(safeInp.pf ?? 1, 2)} · 75°C`}
          >
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b" style={{ borderColor: LINE, color: STEEL }}>
                  <th className="py-1 pr-2 text-left font-semibold">Yük Oranı</th>
                  <th className="py-1 px-2 text-right font-semibold">Toplam Kayıp (W)</th>
                  <th className="py-1 pl-2 text-right font-semibold">Verim (%)</th>
                </tr>
              </thead>
              <tbody>
                {(Array.isArray(manual.eff) ? manual.eff : []).map((e, idx) => {
                  const loadLoss =
                    Number.isFinite(manual.P0) && Number.isFinite(manual.Pk)
                      ? manual.P0 + manual.Pk * e.k * e.k
                      : null;
                  return (
                    <tr key={idx} className="border-t" style={{ borderColor: "#E8EEF2" }}>
                      <td className="py-[3px] pr-2" style={{ color: STEEL }}>
                        %{fmt(e.k * 100, 0)} yük
                      </td>
                      <td className="py-[3px] px-2 text-right" style={{ fontFamily: MONO }}>
                        {fmt(loadLoss, 0)}
                      </td>
                      <td
                        className="py-[3px] pl-2 text-right font-semibold"
                        style={{ fontFamily: MONO }}
                      >
                        %{fmt(e.eta, 3)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </SectionBlock>

          <SectionBlock
            title="Kademe / Oran Tablosu"
            subtitle={`Maks. oran hatası: %${fmt(manual.maxRatioErr, 3)}`}
          >
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b" style={{ borderColor: LINE, color: STEEL }}>
                  <th className="py-1 pr-2 text-left font-semibold">Kademe</th>
                  <th className="py-1 px-2 text-right font-semibold">YG Hat (V)</th>
                  <th className="py-1 px-2 text-right font-semibold">YG Tur</th>
                  <th className="py-1 pl-2 text-right font-semibold">Oran Hatası</th>
                </tr>
              </thead>
              <tbody>
                {(Array.isArray(manual.taps) ? manual.taps : []).map((tp, idx) => {
                  const isNom =
                    isPos(safeInp.U1) && Math.abs(tp.uL - Number(safeInp.U1)) < 0.5;
                  return (
                    <tr
                      key={idx}
                      className={`border-t ${isNom ? "font-semibold" : ""}`}
                      style={{ borderColor: "#E8EEF2" }}
                    >
                      <td className="py-[3px] pr-2" style={{ color: isNom ? INK : STEEL }}>
                        {idx + 1}
                        {isNom ? " (Nom.)" : ""}
                      </td>
                      <td className="py-[3px] px-2 text-right" style={{ fontFamily: MONO }}>
                        {fmt(tp.uL, 0)}
                      </td>
                      <td className="py-[3px] px-2 text-right" style={{ fontFamily: MONO }}>
                        {fmt(tp.t, 0)}
                      </td>
                      <td
                        className="py-[3px] pl-2 text-right"
                        style={{
                          fontFamily: MONO,
                          color: tp.err > 0.5 ? BAD : INK,
                        }}
                      >
                        %{fmt(tp.err, 3)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </SectionBlock>
        </div>

        {/* ---------------- 11. KISIT İHLALLERİ (r.viol) ---------------- */}
        <SectionBlock title="Kısıt ve Uygunluk Kontrolü">
          {allOk ? (
            <p className="m-0 font-semibold text-xs" style={{ color: OK }}>
              Tüm kısıtlar sağlanıyor
            </p>
          ) : (
            <ul className="m-0 pl-4 list-disc flex flex-col gap-0.5 text-[11px]" style={{ color: BAD }}>
              {violList.map((v, idx) => (
                <li key={idx}>{v}</li>
              ))}
            </ul>
          )}
        </SectionBlock>
      </div>

      {/* ---------------- ALT BİLGİ / YASAL UYARI (FOOTER) ---------------- */}
      <footer
        className="mt-4 pt-2 border-t text-[10px] text-center"
        style={{ borderColor: LINE, color: STEEL }}
      >
        Bu rapor bir ön tasarım hesabıdır; üretim onayı için yetkili bir tasarım mühendisince
        doğrulanmalıdır.
      </footer>
    </div>
  );
}
