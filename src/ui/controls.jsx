/* Form kontrolleri, kartlar ve tablo satırları.
 * Girdi satırı düzeni: etiket | değer | birim. Açıklaması (note) olan alanlarda
 * etiketin yanında küçük bir "?" işareti çıkar; açıklama üzerine gelince görünür. */
import React from "react";
import { INK, STEEL, MUTED, CARD, LINE, LINE_SOFT, BAD, BAD_BG, MONO } from "./theme.js";

/* Tamsayıyı binlik gruplarıyla yazar (32 804). Uygulamada ondalık ayırıcı nokta
 * olduğu için binlikler nokta değil ince boşlukla ayrılır. */
export const int = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)).toLocaleString("en-US").replace(/,/g, "\u202F") : "–");
export const fmt = (v, n = 1) => (v == null || v === "" || !Number.isFinite(Number(v)) ? "–" : Number(v).toFixed(n));

const fieldCls = "h-8 rounded-md border px-2 text-[13px] outline-none transition-shadow focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500";

function Label({ label, note, error }) {
  return (
    <span className="text-[13px] leading-tight min-w-0" style={{ color: error ? BAD : STEEL }}>
      {label}
      {note && (
        <span aria-hidden="true" className="ml-1 inline-flex items-center justify-center w-3.5 h-3.5 rounded-full text-[9px] align-[1px] cursor-help"
              style={{ border: `1px solid ${LINE}`, color: MUTED }}>?</span>
      )}
    </span>
  );
}

export function Num({ id, label, unit, value, onChange, step = 1, note, w = "6.5rem", error }) {
  return (
    <div className="py-[3px]">
      <label className="grid items-center gap-2" style={{ gridTemplateColumns: "minmax(0,1fr) auto 2.75rem" }} title={note || ""}>
        <Label label={label} note={note} error={error} />
        <input id={id} type="number" step={step} value={value ?? ""} aria-invalid={error ? true : undefined}
               onChange={(e) => onChange(e.target.value === "" ? "" : +e.target.value)}
               className={`${fieldCls} text-right tabular-nums`}
               style={{ width: w, borderColor: error ? BAD : LINE, fontFamily: MONO, color: INK, background: error ? BAD_BG : CARD }} />
        <span className="text-xs truncate" style={{ color: MUTED }}>{unit}</span>
      </label>
      {error && <p role="alert" className="text-[11px] text-right mt-0.5" style={{ color: BAD, paddingRight: "3.25rem" }}>{error}</p>}
    </div>
  );
}

export function Txt({ id, label, value, onChange, note, w = "13rem" }) {
  return (
    <label className="flex items-center justify-between gap-2 py-[3px]" title={note || ""}>
      <Label label={label} note={note} />
      <input id={id} type="text" value={value} onChange={(e) => onChange(e.target.value)}
             className={`${fieldCls} text-right`}
             style={{ width: w, borderColor: LINE, fontFamily: MONO, color: INK, background: CARD }} />
    </label>
  );
}

export function Sel({ id, label, value, onChange, options, note }) {
  return (
    <label className="flex items-center justify-between gap-2 py-[3px]" title={note || ""}>
      <Label label={label} note={note} />
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}
              className={`${fieldCls} max-w-[12.5rem] pr-7`}
              style={{ borderColor: LINE, color: INK, background: CARD }}>
        {options.map((o, idx) => <option key={idx} value={o.v}>{o.t}</option>)}
      </select>
    </label>
  );
}

export function Chk({ id, label, value, onChange, note }) {
  return (
    <label className="flex items-center justify-between gap-2 py-1.5 cursor-pointer" title={note || ""}>
      <Label label={label} note={note} />
      <input id={id} type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)}
             className="w-4 h-4 accent-blue-600 cursor-pointer" />
    </label>
  );
}

/* Sonuç tablosu satırı: etiket | değer | (ikinci değer) */
export function TR({ a, b, c, tone }) {
  return (
    <tr className="border-t" style={{ borderColor: LINE_SOFT }}>
      <td className="py-1 pr-2" style={{ color: STEEL }}>{a}</td>
      <td className="py-1 text-right tabular-nums whitespace-nowrap" style={{ fontFamily: MONO, color: tone || INK }}>{b}</td>
      {c !== undefined && <td className="py-1 text-right pl-3 tabular-nums" style={{ fontFamily: MONO, color: tone || INK }}>{c}</td>}
    </tr>
  );
}

/* Girdi paneli içindeki grup başlığı */
export function SubHeader({ children }) {
  return (
    <p className="text-[12px] font-semibold mt-5 mb-1.5 pb-1 first:mt-0 border-b" style={{ color: INK, borderColor: LINE_SOFT }}>
      {children}
    </p>
  );
}

/* Başlıklı kart */
export function Card({ title, right, children, className = "", tone }) {
  return (
    <section className={`rounded-lg border p-4 ${className}`}
             style={{ borderColor: tone?.line || LINE, background: tone?.bg || CARD }}>
      {(title || right) && (
        <div className="flex items-center justify-between gap-2 mb-2">
          {title && <h3 className="text-[13px] font-semibold" style={{ color: tone?.ink || INK }}>{title}</h3>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function SectionCard({ title, children }) {
  return (
    <Card title={title}>
      <table className="w-full text-[12.5px]">
        <tbody>{children}</tbody>
      </table>
    </Card>
  );
}
