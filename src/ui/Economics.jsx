/* AB Ecodesign kartı, TOC kartı ve A/B katsayı hesaplayıcısı.
 * Hesaplar motorda (ecodesign.js, cost.js); burada yalnızca gösterim var. */
import React, { useState } from "react";
import { capitalisation, lossCost } from "../engine/index.js";
import { INK, STEEL, MUTED, LINE, ACCENT, OK, BAD } from "./theme.js";
import { fmt, int, Num, TR, SectionCard, Card } from "./controls.jsx";

const tierName = (t) => (t === "tier1" ? "Tier 1 (2015)" : "Tier 2 (2021)");
const pct = (v, n = 3) => (Number.isFinite(v) ? `%${v.toFixed(n)}` : "–");

/* Ecodesign özetinin kısa metni (garanti şeridi ve kart başlığı için). */
export function ecoSummary(eco) {
  if (!eco || eco.scope === "off") return { label: "Kapalı", ok: null };
  if (eco.scope === "small") return { label: "Kapsam dışı", ok: null, sub: "Um ≤ 1.1 kV" };
  if (eco.scope === "unknown" || !eco.design) return { label: "–", ok: null };
  const d = eco.design;
  const tier = eco.tier === "tier1" ? "Tier 1" : "Tier 2";
  if (eco.scope === "large")
    return { label: d.ok ? `${tier} uygun` : `${tier} değil`, ok: d.ok, sub: `PEI ${pct(d.PEI)} · en az ${pct(eco.PEImin)}` };
  const worst = Math.max(d.P0 / eco.P0Max, d.Pk / eco.PkMax);
  return { label: d.ok ? `${tier} uygun` : `${tier} değil`, ok: d.ok, sub: `sınırın %${(worst * 100).toFixed(0)}'i` };
}

export function EcodesignCard({ eco, onJump }) {
  if (!eco || eco.scope === "off") return null;
  const s = ecoSummary(eco);
  const tone = s.ok === true ? OK : s.ok === false ? BAD : STEEL;
  const d = eco.design, q = eco.req;
  const right = (
    <span className="text-xs font-semibold" style={{ color: tone }}>{s.label}</span>
  );
  return (
    <Card title={`AB Ecodesign — ${tierName(eco.tier)}`} right={right}>
      {eco.scope === "small" && (
        <p className="text-[13px]" style={{ color: STEEL }}>
          YG sargısının Um değeri 1.1 kV veya altında; trafo küçük güç sınıfında ve bu tüzükte kayıp sınırı yok.
        </p>
      )}
      {(eco.scope === "medium" || eco.scope === "large") && (
        <>
          <p className="text-[12.5px] mb-2" style={{ color: STEEL }}>
            {eco.scope === "medium"
              ? `Orta güç trafosu (≤ 3150 kVA, Um ≤ 36 kV): Tablo I.1 kayıp üst sınırları${eco.special ? ", Tablo I.3a düzeltmesiyle (Pk +%10, P0 +%15)" : ""}.`
              : "Büyük güç trafosu (> 3150 kVA veya Um > 36 kV): Tablo I.7 en düşük tepe verim endeksi (PEI)."}
            {" "}Um: YG {eco.UmHV} kV, AG {eco.UmLV} kV.
          </p>
          <table className="w-full text-[12.5px] tabular-nums">
            <thead>
              <tr style={{ color: MUTED }}>
                <th className="text-left font-medium py-1">Değer</th>
                <th className="text-right font-medium py-1">Sınır</th>
                <th className="text-right font-medium py-1">Tasarım</th>
                <th className="text-right font-medium py-1">Garanti (ister)</th>
              </tr>
            </thead>
            <tbody>
              {eco.scope === "medium" ? (
                <>
                  <EcoRow a="Boşta kayıp P0 (W)" lim={`≤ ${int(eco.P0Max)}`} v={int(d.P0)} ok={d.okP0} v2={int(q.P0)} ok2={q.okP0} />
                  <EcoRow a="Yük kaybı Pk (W)" lim={`≤ ${int(eco.PkMax)}`} v={int(d.Pk)} ok={d.okPk} v2={int(q.Pk)} ok2={q.okPk} />
                  <EcoRow a="PEI (bilgi)" lim="–" v={pct(d.PEI)} v2={pct(q.PEI)} />
                </>
              ) : (
                <EcoRow a="Tepe verim endeksi PEI" lim={`≥ ${pct(eco.PEImin)}`} v={pct(d.PEI)} ok={d.ok} v2={pct(q.PEI)} ok2={q.ok} />
              )}
            </tbody>
          </table>
          {q.ok === false && (
            <p className="text-[12px] mt-2" style={{ color: BAD }}>
              Garanti değerlerinin kendisi bu sınırı aşıyor; garantiyi karşılayan bir tasarım AB'de piyasaya sürülemeyebilir.
            </p>
          )}
        </>
      )}
      <p className="text-[11px] mt-2" style={{ color: MUTED }}>
        Komisyon Tüzüğü (AB) 548/2014, 2019/1783 değişikliğiyle; yağlı trafolar. Bu kontrol bilgi amaçlıdır ve
        ihlal listesine girmez. Çift gerilimli sargılar ve direk tipi trafolar modellenmez; PEI'de soğutma gücü sıfır (ONAN) alınır.
        {onJump && (
          <>
            {" "}
            <button type="button" className="underline" style={{ color: ACCENT }} onClick={() => onJump("ecoTier")}>Ayarlar →</button>
          </>
        )}
      </p>
    </Card>
  );
}

function EcoRow({ a, lim, v, ok, v2, ok2 }) {
  const c = (x) => (x === true ? OK : x === false ? BAD : INK);
  return (
    <tr className="border-t" style={{ borderColor: LINE }}>
      <td className="py-1 pr-2" style={{ color: STEEL }}>{a}</td>
      <td className="py-1 text-right" style={{ color: STEEL }}>{lim}</td>
      <td className="py-1 text-right font-semibold" style={{ color: c(ok) }}>{v}</td>
      <td className="py-1 text-right" style={{ color: c(ok2) }}>{v2}</td>
    </tr>
  );
}

export function TocCard({ manual, prices, cur, cost }) {
  const lc = lossCost(manual, prices);
  const A = Number(prices.capA) || 0, B = Number(prices.capB) || 0;
  return (
    <SectionCard title="Toplam sahip olma maliyeti (TOC)">
      <TR a="Malzeme maliyeti (ilk maliyet)" b="" c={cost != null ? `${cur}${int(cost)}` : "–"} />
      <TR a={`Boşta kayıp bedeli A·P0 (A = ${fmt(A, 2)} ${cur}/W)`} b={`${int(manual.P0)} W`} c={`${cur}${int(A * manual.P0)}`} />
      <TR a={`Yük kaybı bedeli B·Pk (B = ${fmt(B, 2)} ${cur}/W)`} b={`${int(manual.Pk)} W`} c={`${cur}${int(B * manual.Pk)}`} />
      <TR a="TOC" b="" c={cost != null ? `${cur}${int(cost + lc)}` : "–"} tone={ACCENT} />
    </SectionCard>
  );
}

/* A ve B katsayılarını enerji fiyatı, ömür, iskonto ve yük oranından hesaplar. */
export function TocCalculator({ cur, onApply }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ energyPrice: 0.1, years: 25, rate: 6, loadFactor: 0.5 });
  const set = (k) => (x) => setV((s) => ({ ...s, [k]: x }));
  const r = capitalisation({ ...v, rate: Number(v.rate) / 100 });
  const valid = Number.isFinite(r.A) && Number.isFinite(r.B);
  return (
    <div className="mt-1">
      <button type="button" onClick={() => setOpen((o) => !o)} className="text-[12.5px] underline" style={{ color: ACCENT }} aria-expanded={open}>
        {open ? "Hesaplayıcıyı gizle" : "A ve B'yi bilmiyorum: hesapla"}
      </button>
      {open && (
        <div className="mt-2 p-2.5 rounded-md border" style={{ borderColor: LINE, background: "#FAFBFC" }}>
          <Num label="Enerji fiyatı" unit={`${cur}/kWh`} value={v.energyPrice} onChange={set("energyPrice")} step={0.01} />
          <Num label="Değerlendirme süresi" unit="yıl" value={v.years} onChange={set("years")} />
          <Num label="İskonto oranı" unit="%" value={v.rate} onChange={set("rate")} step={0.5} />
          <Num label="Eşdeğer yük oranı" unit="k" value={v.loadFactor} onChange={set("loadFactor")} step={0.05}
               note="Yıl boyunca ortalama kayıpları veren sabit yük oranı (kayıp yük faktörünün karekökü)" />
          <p className="text-[12px] mt-1.5 tabular-nums" style={{ color: STEEL }}>
            {valid ? <>A = {fmt(r.A, 2)} {cur}/W · B = {fmt(r.B, 2)} {cur}/W</> : "Değerleri kontrol edin."}
          </p>
          <p className="text-[11px] mt-0.5" style={{ color: MUTED }}>
            A = fiyat × 8760 h × bugünkü değer çarpanı / 1000; B = A × k².
          </p>
          <button type="button" disabled={!valid} onClick={() => onApply(Number(r.A.toFixed(2)), Number(r.B.toFixed(2)))}
                  className="mt-2 h-8 px-3 rounded-md text-[12.5px] font-semibold text-white disabled:opacity-40" style={{ background: ACCENT }}>
            A ve B'ye uygula
          </button>
        </div>
      )}
    </div>
  );
}
