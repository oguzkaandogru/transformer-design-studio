/* Hep görünen garanti şeridi: durum, P0, Pk, Uk, toplam kayıp, AB Ecodesign,
 * maliyet ve ağırlık (A/B girildiyse ağırlık yerine TOC).
 * Renkler motorun ihlal kuralıyla aynıdır (kayıplar üst toleransa, Uk iki yönlü
 * toleransa, toplam kayıp IEC sınırına göre). */
import React from "react";
import { INK, STEEL, MUTED, OK, OK_BG, BAD, BAD_BG } from "./theme.js";
import { fmt, int } from "./controls.jsx";
import { ecoSummary } from "./Economics.jsx";
import { tr, pct } from "../i18n/index.js";

const dev = (v, g) => (g > 0 ? ((v - g) / g) * 100 : null);
const sign = (x) => (x > 0 ? "+" : x < 0 ? "−" : "±") + Math.abs(x).toFixed(1);

function Kpi({ label, value, sub, ok, onClick, title }) {
  const tone = ok === true ? OK : ok === false ? BAD : MUTED;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick} title={title}
         className={`min-w-0 text-left rounded-md px-2.5 py-2 ${onClick ? "hover:brightness-95" : ""}`}
         style={{ background: ok === false ? BAD_BG : "#F7F8FA" }}>
      <div className="text-[11px]" style={{ color: STEEL }}>{label}</div>
      <div className="text-[15px] font-semibold tabular-nums leading-tight" style={{ color: ok === false ? BAD : INK }}>{value}</div>
      {sub && <div className="text-[11px] tabular-nums truncate" style={{ color: tone }}>{sub}</div>}
    </Tag>
  );
}

export default function KpiStrip({ manual, inp, cost, toc, eco, cur, onStatus }) {
  const es = eco && eco.scope !== "off" ? ecoSummary(eco) : null;
  const P0lim = inp.P0g * (1 + (inp.P0Tol ?? 0.15));
  const Pklim = inp.Pkg * (1 + (inp.PkTol ?? 0.15));
  const zTol = manual.ZtolUsed ?? inp.Ztol ?? 0.1;
  const dZ = dev(manual.Z, inp.Zg);
  const Ptot = manual.P0 + manual.Pk;
  const mass = manual.Gfe + manual.Gcu + manual.Goil + manual.Gtank + manual.Grad;
  const nViol = manual.viol.length;
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(6.5rem, 1fr))" }} role="group" aria-label={tr("Garanti özeti")}>
      <div className="min-w-0 rounded-md px-2.5 py-2 flex flex-col justify-center cursor-pointer"
           role="button" tabIndex={0} onClick={onStatus} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onStatus()}
           style={{ background: manual.feasible ? OK_BG : BAD_BG, border: `1px solid ${manual.feasible ? "#BFE3CF" : "#F2C4C0"}` }}
           title={manual.feasible ? tr("Tüm garanti ve kısıtlar sağlanıyor") : tr("İhlalleri görmek için tıklayın")}>
        <div className="text-[11px]" style={{ color: manual.feasible ? OK : BAD }}>{tr("Durum")}</div>
        <div className="text-[15px] font-semibold leading-tight" style={{ color: manual.feasible ? OK : BAD }}>
          {manual.feasible ? tr("Uygun") : tr("{0} ihlal", nViol)}
        </div>
      </div>
      <Kpi label={tr("P0 boşta kayıp")} value={`${fmt(manual.P0, 0)} W`} ok={manual.P0 <= P0lim}
           sub={inp.P0g > 0 ? tr("gar. {0} · {1}%", inp.P0g, sign(dev(manual.P0, inp.P0g))) : null} />
      <Kpi label={tr("Pk yük kaybı")} value={`${fmt(manual.Pk, 0)} W`} ok={manual.Pk <= Pklim}
           sub={inp.Pkg > 0 ? tr("gar. {0} · {1}%", inp.Pkg, sign(dev(manual.Pk, inp.Pkg))) : null} />
      <Kpi label={tr("Uk empedans")} value={pct(fmt(manual.Z, 2))} ok={dZ == null ? undefined : Math.abs(dZ) <= zTol * 100}
           sub={inp.Zg > 0 ? tr("gar. %{0} · {1}%", inp.Zg, sign(dZ)) : null} />
      {manual.PtotLimit != null && (
        <Kpi label={tr("Toplam kayıp")} value={`${fmt(Ptot, 0)} W`} ok={Ptot <= manual.PtotLimit}
             sub={tr("IEC sınırı {0}", fmt(manual.PtotLimit, 0))} />
      )}
      {es && (
        <Kpi label={tr("AB Ecodesign")} value={es.label} ok={es.ok ?? undefined} sub={es.sub} onClick={onStatus}
             title={tr("AB 548/2014 kayıp sınırları — ayrıntı Özet sekmesinde")} />
      )}
      <Kpi label={tr("Malzeme maliyeti")} value={cost != null ? `${cur}${int(cost)}` : "–"}
           sub={toc != null ? `TOC ${cur}${int(toc)}` : tr("toplam {0} kg", int(mass))}
           title={toc != null
             ? tr("TOC = malzeme + A·P0 + B·Pk (kayıp bedeli {0}{1}) · toplam {2} kg", cur, int(toc - (cost ?? 0)), int(mass))
             : tr("Aktif kısım {0} kg", int(manual.Gfe + manual.Gcu))} />
    </div>
  );
}
