/* Maliyet optimizasyonu görünümü: tarama düğmesi, ilerleme, sıralanabilir sonuç
 * tablosu ve mevcut tasarımla karşılaştırma. Taramanın kendisi motorda
 * (runGridSearch, Web Worker) yapılır; burada yalnızca gösterim var. */
import React, { useEffect, useMemo, useState } from "react";
import { INK, STEEL, MUTED, LINE, LINE_SOFT, ACCENT, ACCENT_BG, OK, BAD, WARN, WARN_BG, WARN_LINE, MONO } from "./theme.js";
import { Card, int } from "./controls.jsx";
import { topViolations } from "../engine/index.js";
import { tr, msg, pct } from "../i18n/index.js";

const massOf = (r) => r.Gfe + r.Gcu + r.Gtank + r.Goil + (r.Grad || 0);

const TOC_COL = { k: "toc", t: "TOC", get: (it) => it.toc, f: (v, cur) => `${cur}${int(v)}` };
const COLS = [
  { k: "cost", t: msg("Maliyet"), get: (it) => it.cost, f: (v, cur) => `${cur}${int(v)}` },
  { k: "d", t: "d (mm)", get: (it) => it.d, f: (v) => v },
  { k: "T2", t: msg("T2 (tur)"), get: (it) => it.T2, f: (v) => v },
  { k: "B", t: "B (T)", get: (it) => it.res.B, f: (v) => v.toFixed(3) },
  { k: "P0", t: "P0 (W)", get: (it) => it.res.P0, f: (v) => v.toFixed(0) },
  { k: "Pk", t: "Pk (W)", get: (it) => it.res.Pk, f: (v) => v.toFixed(0) },
  { k: "Z", t: "Uk (%)", get: (it) => it.res.Z, f: (v) => v.toFixed(2) },
  { k: "m", t: msg("Ağırlık (kg)"), get: (it) => massOf(it.res), f: (v) => int(v) },
];

function EcoCell({ ok }) {
  return (
    <td className="text-center px-2 py-1.5 font-sans" title={ok === true ? tr("Ecodesign uygun") : ok === false ? tr("Ecodesign sınırını aşıyor") : tr("Kontrol edilmedi")}
        style={{ color: ok === true ? OK : ok === false ? BAD : MUTED }}>
      {ok === true ? "✓" : ok === false ? "✗" : "–"}
    </td>
  );
}

export default function Optimize({ ready, errorCount, running, prog, optOut, optStale, cur, onRun, onCancel, onLoad, current, currentT2, currentCost, currentToc, currentEco, tocOn }) {
  const by = optOut && optOut.by === "toc" ? "toc" : "cost";
  const showToc = by === "toc" || tocOn;
  const cols = useMemo(() => (showToc ? [COLS[0], TOC_COL, ...COLS.slice(1)] : COLS), [showToc]);
  const [sort, setSort] = useState({ k: by, dir: 1 });
  // Yeni tarama gelince tablo taramanın ölçütüne göre sıralanır
  useEffect(() => { setSort({ k: by, dir: 1 }); }, [optOut, by]);
  const rows = useMemo(() => {
    if (!optOut || !optOut.top) return [];
    const col = cols.find((c) => c.k === sort.k && (c.k !== "toc" || optOut.top.every((it) => it.toc != null))) || cols[0];
    return optOut.top.map((it, i) => ({ it, rank: i + 1 }))
      .sort((a, b) => (col.get(a.it) - col.get(b.it)) * sort.dir);
  }, [optOut, sort, cols]);
  const currentRow = current ? { cost: currentCost ?? NaN, toc: currentToc ?? NaN, d: current.dCore, T2: currentT2, res: current } : null;
  const ref = by === "toc" ? currentToc : currentCost;
  const toggleSort = (k) => setSort((s) => (s.k === k ? { k, dir: -s.dir } : { k, dir: 1 }));

  return (
    <div className="flex flex-col gap-4 pt-4 max-w-6xl">
      <Card title={tr("Maliyet optimizasyonu")}>
        <p className="text-[13px] mb-3" style={{ color: STEEL }}>
          {tr("Nüve çapı (d) ve AG sarım sayısı (T2) taranır; tüm garanti ve kısıtları sağlayan adaylar Fiyatlar bölümündeki ölçüte göre (malzeme maliyeti veya TOC) en düşükten sıralanır. Kesit şekli ve iletken malzemesi mevcut girdilerden alınır. \"Eco\" sütunu AB Ecodesign sonucunu gösterir; adaylar buna göre elenmez.")}
        </p>
        {!ready && (
          <p className="text-[13px] mb-2" style={{ color: BAD }}>
            {tr("Önce eksik veya geçersiz girdileri düzeltin ({0} alan).", errorCount)}
          </p>
        )}
        <div className="flex items-center gap-3">
          <button type="button" disabled={!ready && !running} onClick={running ? onCancel : onRun}
                  className="h-9 px-4 rounded-md text-[13px] font-semibold text-white disabled:opacity-40"
                  style={{ background: running ? BAD : ACCENT }}>
            {running ? tr("Taramayı durdur") : optOut ? tr("Yeniden tara") : tr("Taramayı başlat")}
          </button>
          {running && (
            <div className="flex-1 flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: LINE }}
                   role="progressbar" aria-valuenow={Math.round(prog)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full" style={{ width: `${prog}%`, background: ACCENT }} />
              </div>
              <span className="text-xs tabular-nums" style={{ color: STEEL }}>{pct(prog.toFixed(0))}</span>
            </div>
          )}
          {optOut && !running && (
            <span className="text-[13px]" style={{ color: STEEL }}>
              {tr("{0} aday denendi, {1} uygun · ölçüt: {2}{3}", optOut.tried ?? optOut.total, optOut.totalFound, by === "toc" ? "TOC" : tr("malzeme maliyeti"), optOut.time != null && ` · ${(optOut.time / 1000).toFixed(1)} s`)}
            </span>
          )}
        </div>
      </Card>

      {optStale && (
        <div role="status" className="px-3 py-2 rounded-md text-[13px]" style={{ background: WARN_BG, border: `1px solid ${WARN_LINE}`, color: WARN }}>
          {tr("Girdiler veya fiyatlar bu taramadan sonra değişti; tablo eski değerlere göre. Güncel sonuç için yeniden tarayın.")}
        </div>
      )}

      {optOut && optOut.totalFound > 0 && (
        <Card title={tr("En iyi {0} aday", rows.length)} right={<span className="text-xs" style={{ color: MUTED }}>{tr("Sütun başlığına tıklayarak sıralayın")}</span>}>
          <div className="overflow-x-auto -mx-4">
            <table className="w-full text-[13px] tabular-nums">
              <thead>
                <tr style={{ color: STEEL }}>
                  <th className="text-left font-medium px-4 py-2">#</th>
                  {cols.map((c) => (
                    <th key={c.k} className="text-right font-medium px-2 py-2 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort(c.k)} className="hover:underline"
                              aria-sort={sort.k === c.k ? (sort.dir > 0 ? "ascending" : "descending") : "none"}
                              style={{ color: sort.k === c.k ? INK : STEEL, fontWeight: sort.k === c.k ? 600 : 500 }}>
                        {tr(c.t)}{sort.k === c.k ? (sort.dir > 0 ? " ↑" : " ↓") : ""}
                      </button>
                    </th>
                  ))}
                  <th className="text-center font-medium px-2 py-2" title={tr("AB Ecodesign (548/2014)")}>{tr("Eco")}</th>
                  <th className="text-right font-medium px-2 py-2" title={by === "toc" ? tr("TOC farkı") : tr("Maliyet farkı")}>{tr("Fark")}</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody style={{ fontFamily: MONO }}>
                {currentRow && (
                  <tr style={{ background: ACCENT_BG, borderTop: `1px solid ${LINE_SOFT}` }}>
                    <td className="px-4 py-1.5 font-sans text-xs" style={{ color: ACCENT }}>{tr("Mevcut")}</td>
                    {cols.map((c) => {
                      const v = c.get(currentRow);
                      return <td key={c.k} className="text-right px-2 py-1.5" style={{ color: INK }}>{Number.isFinite(v) ? c.f(v, cur) : "–"}</td>;
                    })}
                    <EcoCell ok={currentEco} />
                    <td className="text-right px-2 py-1.5" style={{ color: MUTED }}>–</td>
                    <td className="px-4 py-1.5" />
                  </tr>
                )}
                {rows.map(({ it, rank }) => {
                  const v = by === "toc" ? it.toc : it.cost;
                  const diff = ref != null && v != null ? v - ref : null;
                  return (
                    <tr key={`${it.d}-${it.T2}`} className="hover:bg-gray-50" style={{ borderTop: `1px solid ${LINE_SOFT}` }}>
                      <td className="px-4 py-1.5 font-sans" style={{ color: MUTED }}>{rank}</td>
                      {cols.map((c) => { const x = c.get(it); return <td key={c.k} className="text-right px-2 py-1.5" style={{ color: INK }}>{Number.isFinite(x) ? c.f(x, cur) : "–"}</td>; })}
                      <EcoCell ok={it.eco} />
                      <td className="text-right px-2 py-1.5" style={{ color: diff == null ? MUTED : diff < 0 ? OK : diff > 0 ? BAD : MUTED }}>
                        {diff == null ? "–" : `${diff > 0 ? "+" : diff < 0 ? "−" : ""}${cur}${int(Math.abs(diff))}`}
                      </td>
                      <td className="px-4 py-1.5 text-right">
                        <button type="button" onClick={() => onLoad(it)}
                                className="font-sans text-xs px-2.5 py-1 rounded-md border hover:bg-white"
                                style={{ borderColor: LINE, color: ACCENT }}>
                          {tr("Tasarıma yükle")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {optOut && optOut.totalFound === 0 && (
        <Card title={tr("Uygun aday bulunamadı")} tone={{ bg: "#FCEDEC", line: "#F2C4C0", ink: BAD }}>
          <p className="text-[13px] mb-2" style={{ color: INK }}>{tr("Denenen {0} adayın elenme nedenleri:", optOut.tried)}</p>
          {optOut.fail && (
            <ul className="text-[13px] list-disc pl-5 mb-2" style={{ color: INK }}>
              {[
                optOut.fail.P0 > 0 && tr("P0 garantisi aşıldı: {0}", optOut.fail.P0),
                optOut.fail.Pk > 0 && tr("Pk garantisi aşıldı: {0}", optOut.fail.Pk),
                optOut.fail.Z > 0 && tr("Uk toleransı dışında: {0}", optOut.fail.Z),
                optOut.fail.B > 0 && tr("B sınır dışında: {0}", optOut.fail.B),
                optOut.fail.kisit > 0 && tr("Diğer kısıt ihlali: {0}", optOut.fail.kisit),
                optOut.fail.hata > 0 && tr("Hesap hatası: {0}", optOut.fail.hata),
              ].filter(Boolean).map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          )}
          {optOut.topViol && optOut.topViol.length > 0 && (
            <>
              <p className="text-[12px] font-semibold mt-2" style={{ color: INK }}>{tr("En sık ihlaller")}</p>
              <ul className="text-[13px] list-disc pl-5" style={{ color: STEEL }}>
                {topViolations(optOut).map(([v, n], i) => <li key={i}>{tr("{0} — {1} adayda", v, n)}</li>)}
              </ul>
            </>
          )}
          <p className="text-[13px] mt-2" style={{ color: STEEL }}>
            {tr("Bir aday tüm kısıtları (bara, pencere, hoop, sığma…) ve P0/Pk/Uk garantilerini birlikte sağlamalı. En sık nedeni giderip (ör. garantiyi güncelleyin veya ilgili kısıtı gevşetin) yeniden tarayın.")}
          </p>
        </Card>
      )}
    </div>
  );
}
