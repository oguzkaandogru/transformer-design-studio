import React, { useState, useMemo, useRef, useCallback, useEffect } from "react";
import {
  CORE_MATS, OILS, computeDesign, materialCost, buildExample,
  suggestPreDesign, PRICE_DEFAULTS, BLANK,
  validateInputs, validatePreDesign, runGridSearch, CURRENCIES,
  serializeProject, parseProject, projectFileName, MAX_PROJECT_BYTES,
  ecodesignCheck, totalOwnershipCost, tocEnabled,
} from "./engine/index.js";
import { TocCalculator } from "./ui/Economics.jsx";
import FullReport from "./components/FullReport.jsx";
import { INK, STEEL, MUTED, PAPER, CARD, LINE, ACCENT, ACCENT_BG, BAD, BAD_BG, MONO } from "./ui/theme.js";
import { fmt, Num, Txt, Sel, Chk, SubHeader } from "./ui/controls.jsx";
import { GettingStarted } from "./ui/views.jsx";
import Results, { ResultTabBar } from "./ui/Results.jsx";
import KpiStrip from "./ui/KpiStrip.jsx";
import Optimize from "./ui/Optimize.jsx";
import { FIELD_PANEL, countByPanel } from "./ui/fieldPanels.js";
import { tr, msg, LANGS, getLang, setLang, saveLang } from "./i18n/index.js";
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
/* ---------------- GİRDİ BÖLÜMLERİ ---------------- */
const INPUT_TABS = [
  { id: "ister", t: msg("İsterler") },
  { id: "on", t: msg("Ön tasarım") },
  { id: "sargi", t: msg("Sargılar") },
  { id: "nuve", t: msg("Nüve ve boşluklar") },
  { id: "sogutma", t: msg("Soğutma ve tank") },
  { id: "kademe", t: msg("Kademe ve diğer") },
  { id: "bara", t: msg("Bara") },
  { id: "fiyat", t: msg("Fiyatlar") },
];
const TAB_NAME = Object.fromEntries(INPUT_TABS.map((t) => [t.id, t.t]));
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

function CountBadge({ n }) {
  if (!n) return null;
  return (
    <span className="ml-auto min-w-[1.25rem] px-1.5 rounded-full text-[11px] text-center text-white tabular-nums" style={{ background: BAD }}>{n}</span>
  );
}

/* Geniş ekranda soldaki dikey bölüm listesi */
function NavRail({ panel, setPanel, counts }) {
  return (
    <nav aria-label={tr("Girdi bölümleri")} className="py-3">
      <p className="px-4 pb-1 text-[11px] font-medium" style={{ color: MUTED }}>{tr("Girdiler")}</p>
      {INPUT_TABS.map((t) => {
        const on = panel === t.id;
        return (
          <button key={t.id} type="button" onClick={() => setPanel(t.id)} aria-current={on ? "page" : undefined}
                  className="w-full flex items-center gap-2 px-4 py-1.5 text-[13px] text-left transition-colors hover:bg-black/[0.04]"
                  style={{ color: on ? ACCENT : INK, background: on ? ACCENT_BG : undefined, fontWeight: on ? 600 : 400,
                           boxShadow: on ? `inset 2px 0 0 ${ACCENT}` : undefined }}>
            {tr(t.t)}
            <CountBadge n={counts[t.id]} />
          </button>
        );
      })}
    </nav>
  );
}

/* Orta ve dar ekranda girdi panelinin üstündeki yatay bölüm şeridi */
function NavStrip({ panel, setPanel, counts }) {
  return (
    <nav aria-label={tr("Girdi bölümleri")} className="no-scrollbar flex gap-1 overflow-x-auto px-3 py-2 border-b" style={{ borderColor: LINE }}>
      {INPUT_TABS.map((t) => {
        const on = panel === t.id;
        return (
          <button key={t.id} type="button" onClick={() => setPanel(t.id)} aria-current={on ? "page" : undefined}
                  className="flex items-center gap-1.5 whitespace-nowrap px-2.5 h-7 rounded-md text-[12.5px]"
                  style={{ color: on ? ACCENT : STEEL, background: on ? ACCENT_BG : "transparent", fontWeight: on ? 600 : 400 }}>
            {tr(t.t)}
            {counts[t.id] > 0 && <span className="px-1 rounded-full text-[11px] text-white" style={{ background: BAD }}>{counts[t.id]}</span>}
          </button>
        );
      })}
    </nav>
  );
}

function ToolBtn({ onClick, children, title, disabled, primary }) {
  return (
    <button type="button" onClick={onClick} title={title} disabled={disabled}
            className="h-8 px-3 text-[13px] rounded-md border transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap hover:brightness-95"
            style={primary
              ? { background: ACCENT, borderColor: ACCENT, color: "#fff", fontWeight: 600 }
              : { background: CARD, borderColor: LINE, color: INK }}>
      {children}
    </button>
  );
}

/* Dil seçimi: TR | EN (telefonda yer açmak için yalnızca diğer dil görünür) */
function LangSwitch({ lang, onChange }) {
  return (
    <div role="group" aria-label={tr("Dil")} className="flex h-8 rounded-md border overflow-hidden flex-shrink-0" style={{ borderColor: LINE }}>
      {LANGS.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => onChange(l)}
                title={l === "tr" ? "Türkçe" : "English"} className={`px-2 text-[12px] ${lang === l ? "hidden sm:block" : ""}`}
                style={{ background: lang === l ? ACCENT_BG : CARD, color: lang === l ? ACCENT : STEEL, fontWeight: lang === l ? 600 : 400 }}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="w-8 h-8 flex-shrink-0" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill={INK} />
      <rect x="7" y="8" width="4" height="16" rx="1" fill="#fff" />
      <rect x="21" y="8" width="4" height="16" rx="1" fill="#fff" />
      <rect x="7" y="8" width="18" height="3.5" rx="1" fill="#fff" />
      <rect x="7" y="20.5" width="18" height="3.5" rx="1" fill="#fff" />
      <rect x="13" y="12.5" width="6" height="7" rx="1.5" fill={ACCENT} />
    </svg>
  );
}

/* Hesap yapılamıyorsa sonuç alanında gösterilen hata listesi; her satır ilgili alana götürür. */
function InputErrors({ errors, onJump }) {
  const list = Object.entries(errors);
  return (
    <div role="alert" className="p-4 border rounded-lg" style={{ borderColor: "#F2C4C0", background: BAD_BG }}>
      <p className="text-[13px] font-semibold mb-2" style={{ color: BAD }}>
        {tr("Hesap için {0} girdi eksik veya geçersiz", list.length)}
      </p>
      <ul className="text-[13px] space-y-1" style={{ color: INK }}>
        {list.slice(0, 25).map(([k, m]) => (
          <li key={k} className="flex items-baseline justify-between gap-3">
            <span>{m}</span>
            {FIELD_PANEL[k] && (
              <button type="button" onClick={() => onJump(k)} className="text-xs whitespace-nowrap hover:underline" style={{ color: ACCENT }}>
                {tr(TAB_NAME[FIELD_PANEL[k]])} →
              </button>
            )}
          </li>
        ))}
      </ul>
      {list.length > 25 && <p className="text-xs mt-2" style={{ color: STEEL }}>{tr("… ve {0} tane daha", list.length - 25)}</p>}
    </div>
  );
}

export default function TrafoTasarimStudyosu() {
  const restored = useMemo(loadAutosave, []);
  const [view, setView] = useState("ozet");       // sonuç sekmesi veya "optimizasyon"
  const [mobileView, setMobileView] = useState("girdi"); // dar ekranda: girdiler / sonuçlar
  const [lang, setLangState] = useState(getLang);
  const changeLang = (l) => { setLang(l); saveLang(l); setLangState(l); };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = tr("Trafo Tasarım Stüdyosu");
  }, [lang]);
  const [panel, setPanel] = useState("ister");
  const [inp, setInp] = useState(() => (restored ? restored.inp : { ...BLANK }));
  const [prices, setPrices] = useState(() => (restored ? restored.prices : { ...PRICE_DEFAULTS }));
  const isStarted = (o) => ["S", "U1", "U2", "d", "T2"].some((k) => o[k] !== "" && o[k] != null);
  const [notice, setNotice] = useState(restored && isStarted(restored.inp) ? tr("Son çalışmanız geri yüklendi.") : null);
  const [reportPreview, setReportPreview] = useState(false);

  const [running, setRunning] = useState(false);
  const [prog, setProg] = useState(0);
  const [optOut, setOptOut] = useState(null);
  const workerRef = useRef(null);
  const fileRef = useRef(null);

  const set = (k) => (v) => setInp((s) => ({ ...s, [k]: v }));
  const setP = (k) => (v) => setPrices((s) => ({ ...s, [k]: v }));
  const cur = prices.cur || "$";

  // eslint-disable-next-line react-hooks/exhaustive-deps -- mesajlar seçili dilde üretilir
  const errors = useMemo(() => validateInputs(inp), [inp, lang]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- mesajlar seçili dilde üretilir
  const preErrors = useMemo(() => validatePreDesign(inp), [inp, lang]);
  // Alan hataları, kullanıcı bir transformatör tanımlamaya başladıktan sonra gösterilir
  // (boş form ilk açıldığında her alanın kırmızı görünmemesi için).
  const started = isStarted(inp);
  const bind = (k) => ({ id: `f-${k}`, value: inp[k], onChange: set(k), error: started ? errors[k] : undefined });
  const counts = countByPanel(started ? errors : {});
  /* Bir alana git: bölümünü aç, alanı görünür yapıp odakla */
  const jumpTo = (k) => {
    const p = FIELD_PANEL[k];
    if (p) setPanel(p);
    setMobileView("girdi");
    setTimeout(() => {
      const el = document.getElementById(`f-${k}`);
      if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.focus({ preventScroll: true }); }
    }, 60);
  };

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
    setNotice(tr("Proje dosyası indirildi."));
  };
  const stopWorker = () => {
    if (workerRef.current) { workerRef.current.terminate(); workerRef.current = null; }
    setRunning(false);
  };
  const openProject = async (file) => {
    if (!file) return;
    if (file.size > MAX_PROJECT_BYTES) { setNotice(tr("Dosya çok büyük (en fazla 2 MB).")); return; }
    let text;
    try { text = await file.text(); } catch { setNotice(tr("Dosya okunamadı.")); return; }
    const p = parseProject(text);
    if (p.error) { setNotice(p.error); return; }
    stopWorker();
    setInp(p.inp); setPrices(p.prices); setOptOut(null);
    setNotice(tr("\"{0}\" açıldı.", file.name));
  };
  const newProject = () => {
    if (!window.confirm(tr("Mevcut girdiler temizlensin mi? Kaydetmediğiniz değişiklikler kaybolur."))) return;
    stopWorker();
    setInp({ ...BLANK }); setPrices({ ...PRICE_DEFAULTS }); setOptOut(null);
  };

  /* ---- Sürüklenebilir bölme çubuğu (sol girdi paneli / sağ çıktı paneli) ----
     Geniş ekranda düzen, viewport genişliğinin tamamını kullanır ve iki panel
     arasındaki çubuk fare ile sürüklenerek sol panelin genişliği ayarlanabilir.
     Dar ekranda (xl altı) eski davranış korunur: paneller alt alta diziler. */
  const LEFT_MIN = 300, LEFT_MAX = 720, LEFT_DEF = 360;
  const [leftW, setLeftW] = useState(LEFT_DEF);
  const [bp, setBp] = useState("wide");

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const wideQ = window.matchMedia("(min-width: 1280px)"), midQ = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setBp(wideQ.matches ? "wide" : midQ.matches ? "mid" : "narrow");
    onChange();
    for (const q of [wideQ, midQ]) { if (q.addEventListener) q.addEventListener("change", onChange); else q.addListener(onChange); }
    return () => { for (const q of [wideQ, midQ]) { if (q.removeEventListener) q.removeEventListener("change", onChange); else q.removeListener(onChange); } };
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
  const [engineError, setEngineError] = useState(false);
  const manual = useMemo(() => {
    if (!ready) return null;
    try {
      const r = computeDesign(inp);
      return r && Number.isFinite(r.Vt) ? r : null;
    } catch (err) {
      console.error("computeDesign hatası", err);
      return null;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- mesajlar seçili dilde üretilir
  }, [inp, ready, lang]);
  useEffect(() => { setEngineError(ready && !manual); }, [ready, manual]);

  const manualCost = manual ? materialCost(manual, prices) : null;
  // AB Ecodesign: girdilerden sınır, hesap sonucundan tasarım değerlendirmesi
  const eco = useMemo(() => (ready ? ecodesignCheck(inp, manual) : null), [inp, manual, ready]);
  const tocOn = tocEnabled(prices);
  const manualToc = manual && tocOn ? totalOwnershipCost(manual, prices) : null;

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
      else if (m.type === "error") { setNotice(tr("Optimizasyon hatası: ") + m.message); setRunning(false); w.terminate(); workerRef.current = null; }
    };
    w.onerror = () => { setNotice(tr("Optimizasyon başlatılamadı.")); setRunning(false); w.terminate(); workerRef.current = null; };
    w.postMessage({ inp: snapshot, prices, lang: getLang() });
  }, [inp, prices, ready]);

  const cancelOptimize = () => {
    if (workerRef.current) { workerRef.current.terminate(); workerRef.current = null; }
    setRunning(false);
    setNotice(tr("Optimizasyon iptal edildi."));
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
      setView("ozet");
      setMobileView("sonuc");
    }
  };

  const projectTitle = started
    ? `${inp.S || "?"} kVA · ${inp.U1 ? inp.U1 / 1000 : "?"}/${inp.U2 ? inp.U2 / 1000 : "?"} kV · ${inp.group}`
    : tr("Yeni proje");
  const HEADER_H = 56;
  const stickyTop = bp === "narrow" ? HEADER_H + 48 : HEADER_H;
  const gridCols = bp === "wide" ? `188px ${leftW}px 8px minmax(0,1fr)` : bp === "mid" ? `${leftW}px 8px minmax(0,1fr)` : "minmax(0,1fr)";
  const showInputs = bp !== "narrow" || mobileView === "girdi";
  const showMain = bp !== "narrow" || mobileView === "sonuc";
  const errCount = started ? Object.keys(errors).length : 0;

  return (
    <div className="min-h-screen" style={{ background: PAPER, color: INK }}>
      <header className="sticky top-0 z-30 flex items-center gap-3 px-4 border-b bg-white no-print" style={{ height: HEADER_H, borderColor: LINE }}>
        <Logo />
        <div className="min-w-0">
          <h1 className="text-[15px] font-semibold leading-tight truncate">{tr("Trafo Tasarım Stüdyosu")}</h1>
          <p className="text-xs truncate" style={{ color: STEEL }}>{projectTitle}</p>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          {started && <span className="hidden lg:inline text-xs mr-2" style={{ color: MUTED }}>{tr("Bu tarayıcıda otomatik kaydediliyor")}</span>}
          <LangSwitch lang={lang} onChange={changeLang} />
          <ToolBtn onClick={newProject} title={tr("Boş forma dön")}>{tr("Yeni")}</ToolBtn>
          <ToolBtn onClick={() => fileRef.current && fileRef.current.click()} title={tr("Kaydedilmiş bir proje dosyasını (.json) aç")}>{tr("Aç…")}</ToolBtn>
          <ToolBtn onClick={saveProject} title={tr("Girdileri ve fiyatları proje dosyası olarak indir")} disabled={!started}>{tr("Kaydet")}</ToolBtn>
          <span className="hidden sm:block w-px h-5 mx-1" style={{ background: LINE }} />
          <span className="hidden sm:flex gap-1.5">
            <ToolBtn onClick={() => setReportPreview((v) => !v)} title={tr("Tam tasarım raporunu ekranda göster / gizle")} disabled={!manual}>{reportPreview ? tr("Raporu kapat") : tr("Rapor")}</ToolBtn>
            <ToolBtn primary onClick={() => window.print()} title={tr("Tam raporu yazdır veya PDF olarak kaydet")} disabled={!manual}>{tr("Yazdır / PDF")}</ToolBtn>
          </span>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden"
                 onChange={(e) => { openProject(e.target.files && e.target.files[0]); e.target.value = ""; }} />
        </div>
      </header>
      {notice && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-md text-[13px] shadow-lg no-print"
             style={{ background: INK, color: "#fff" }}>
          {notice}
        </div>
      )}

      {bp === "narrow" && (
        <div className="sticky z-20 flex gap-1 p-2 bg-white border-b no-print" style={{ top: HEADER_H, borderColor: LINE }} role="tablist">
          {[["girdi", tr("Girdiler"), errCount], ["sonuc", tr("Sonuçlar"), manual && !manual.feasible ? manual.viol.length : 0]].map(([id, t, n]) => (
            <button key={id} type="button" role="tab" aria-selected={mobileView === id} onClick={() => setMobileView(id)}
                    className="flex-1 h-8 rounded-md text-[13px] flex items-center justify-center gap-1.5"
                    style={{ background: mobileView === id ? ACCENT_BG : "transparent", color: mobileView === id ? ACCENT : STEEL, fontWeight: mobileView === id ? 600 : 400 }}>
              {t}{n > 0 && <span className="px-1.5 rounded-full text-[11px] text-white" style={{ background: BAD }}>{n}</span>}
            </button>
          ))}
        </div>
      )}

      <div className="no-print-layout" style={{ display: "grid", gridTemplateColumns: gridCols, alignItems: "start" }}>
        {bp === "wide" && (
          <aside className="sticky overflow-y-auto border-r bg-white" style={{ top: HEADER_H, height: `calc(100vh - ${HEADER_H}px)`, borderColor: LINE }}>
            <NavRail panel={panel} setPanel={setPanel} counts={counts} />
          </aside>
        )}

        {showInputs && (
          <div className={bp === "narrow" ? "bg-white" : "sticky overflow-y-auto bg-white border-r"}
               style={bp === "narrow" ? undefined : { top: HEADER_H, height: `calc(100vh - ${HEADER_H}px)`, borderColor: LINE }}>
            {bp !== "wide" && <NavStrip panel={panel} setPanel={setPanel} counts={counts} />}
              <div className="px-4 pt-4 pb-10">
                <h2 className="text-base font-semibold mb-3">{tr(TAB_NAME[panel])}</h2>
                {panel === "ister" && (
                  <>
                    <SubHeader>{tr("Anma Değerleri")}</SubHeader>
                    <Num label={tr("Güç")} unit="kVA" {...bind("S")} />
                    <Num label={tr("Frekans")} unit="Hz" {...bind("f")} />
                    <Num label={tr("YG nominal (hat)")} unit="V" {...bind("U1")} />
                    <Num label={tr("AG nominal (hat)")} unit="V" {...bind("U2")} />
                    <Sel label={tr("Bağlantı grubu")} {...bind("group")} options={[{ v: "Dyn11", t: "Dyn11" }, { v: "Dyn5", t: "Dyn5" }]} />

                    <SubHeader>{tr("Garanti Değerleri")}</SubHeader>
                    <Num label={tr("P0 garantisi")} unit="W" {...bind("P0g")} />
                    <Num label={tr("P0 toleransı")} unit={tr("oran")} {...bind("P0Tol")} step={0.01} />
                    <Num label={tr("Pk garantisi (75°C)")} unit="W" {...bind("Pkg")} />
                    <Num label={tr("Pk toleransı")} unit={tr("oran")} {...bind("PkTol")} step={0.01} />
                    <Num label={tr("Uk garantisi")} unit="%" {...bind("Zg")} step={0.1} />
                    <Num label={tr("Uk toleransı")} unit={tr("oran")} {...bind("Ztol")} step={0.01} />
                    <Num label={tr("Ses basıncı garantisi")} unit="dB" {...bind("LPAg")} note={tr("0 girilirse denetlenmez; girilirse aşılması ihlaldir")} />
                    <Chk label={tr("IEC 60076-1 toleransları")} {...bind("iecTol")} note={tr("Açıkken: toplam kayıp en fazla +%10; Uk ≥ %10 için tolerans ±%7.5 ile sınırlanır; oran toleransı %0.5 veya Uk/10 (hangisi küçükse). Kapatılırsa yalnızca yukarıda girilen toleranslar uygulanır.")} />
                    {manual && manual.ZtolUsed != null && manual.ZtolUsed < (Number(inp.Ztol) || 0) && (
                      <p className="text-[11px] mt-0.5" style={{ color: STEEL }}>
                        {tr("IEC kuralı nedeniyle Uk toleransı ±%{0} olarak uygulanıyor.", (manual.ZtolUsed * 100).toFixed(1))}
                      </p>
                    )}

                    <SubHeader>{tr("AB Ecodesign (548/2014)")}</SubHeader>
                    <Sel label={tr("Kayıp sınırı kademesi")} {...bind("ecoTier")}
                         options={[{ v: "tier2", t: tr("Tier 2 (2021'den beri)") }, { v: "tier1", t: "Tier 1 (2015)" }, { v: "off", t: tr("Kontrol etme") }]}
                         note={tr("Yağlı trafolar için AB kayıp sınırları. Sonuç Özet sekmesinde ve garanti şeridinde gösterilir; ihlal listesine girmez.")} />
                    {inp.ecoTier !== "off" && (
                      <>
                        <Num label={tr("YG Um (0 = otomatik)")} unit="kV" {...bind("ecoUmHV")} step={0.1}
                             note={tr("Donanım için en yüksek gerilim. 0 bırakılırsa anma geriliminden standart değere (3.6 / 7.2 / 12 / 17.5 / 24 / 36 kV …) yuvarlanır.")} />
                        <Num label={tr("AG Um (0 = otomatik)")} unit="kV" {...bind("ecoUmLV")} step={0.1} />
                        {eco && Number.isFinite(eco.UmHV) && (
                          <p className="text-[11px] mt-0.5" style={{ color: STEEL }}>
                            {tr("Kullanılan Um: YG {0} kV, AG {1} kV · {2}", eco.UmHV, eco.UmLV, eco.scope === "medium" ? tr("orta güç, kayıp üst sınırları") : eco.scope === "large" ? tr("büyük güç, en düşük PEI") : tr("kapsam dışı"))}
                          </p>
                        )}
                      </>
                    )}

                    <SubHeader>{tr("Tip Seçimleri")}</SubHeader>
                    <Sel label={tr("AG iletken tipi")} {...bind("lvType")} options={[{ v: "rect", t: tr("Yassı") }, { v: "foil", t: tr("Folyo") }, { v: "round", t: tr("Emaye") }]} />
                    <Sel label={tr("YG iletken tipi")} {...bind("hvType")} options={[{ v: "rect", t: tr("Yassı") }, { v: "round", t: tr("Emaye") }]} />
                    <Sel label={tr("Nüve sacı")} {...bind("coreMat")} options={Object.keys(CORE_MATS).map((k) => ({ v: k, t: tr(k) }))} />
                    <Sel label={tr("Kazan soğutması")} {...bind("cool")} options={[{ v: "fin", t: tr("Dalga duvarlı") }, { v: "rad", t: tr("Radyatörlü") }]} />
                    <Sel label={tr("Genleşme Tipi")} {...bind("exp")} options={[{ v: "depo", t: tr("Genleşme Depolu") }, { v: "gaz", t: tr("Hermetik (Gaz Yastıklı)") }, { v: "duvar", t: tr("Hermetik (Tam Dolu)") }]} />

                  </>
                )}

                {panel === "on" && (
                  <>
                    <SubHeader>{tr("İsterlerden başlangıç tasarımı")}</SubHeader>
                    <p className="text-xs mb-2" style={{ color: STEEL }}>
                      {tr("Çekirdek çapı, sarım sayısı, iletken ölçüleri ve yalıtım kalınlıkları İsterler bölümündeki değerlerden türetilir ve Sargılar / Nüve bölümlerine yazılır.")}
                    </p>
                    <Num label={tr("B varsayımı (başlangıç)")} unit="T" {...bind("Bseed")} step={0.01} note={tr("Sert sınır DEĞİL — sadece nüve çapını bulmak için ilk varsayım. Gerçek B, Bmax ile ayrıca (İsterler'deki garanti) kontrol edilir")} />
                    <Num label={tr("J varsayımı — Al")} unit="A/mm²" {...bind("JsAl")} step={0.05} note={tr("Tercih/başlangıç değeri, sert sınır değil")} />
                    <Num label={tr("J varsayımı — Cu")} unit="A/mm²" {...bind("JsCu")} step={0.05} note={tr("Tercih/başlangıç değeri, sert sınır değil")} />
                    <Num label={tr("Kat izolasyonu katsayısı")} unit="V/mm" {...bind("kIzoDiv")} step={100} note={tr("Vt×2×kattaki sipir bu katsayıya bölünüp önerilen kat izolasyonu bulunur (Sargılar sekmesinde canlı gösterilir). Tipik aralık 4500–6500 V/mm")} />
                    <Chk label={tr("GES trafosu")} {...bind("gesTip")} note={tr("Açıksa AG yalıtımı ve kenar bandı önerisi daha kalın seçilir (GES trafoları daha fazla strese maruz kalıyor)")} />
                    <button
                      type="button"
                      disabled={Object.keys(preErrors).length > 0}
                      title={Object.keys(preErrors).length ? tr("Önce: ") + Object.values(preErrors).join(", ") : ""}
                      onClick={() => setInp((v) => {
                        const out = { ...v, ...suggestPreDesign(v) };
                        // İnşa boyu boşsa tipik pencere/çap oranıyla başlat (örnek tasarımla aynı kural)
                        if (!(Number(out.lvHw) > 0)) { const hw = Math.round((2.65 * out.d) / 5) * 5; out.lvHw = hw; out.Hw = hw; }
                        return out;
                      })}
                      className="w-full mt-2 py-2 rounded text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed"
                      style={{ background: ACCENT, color: "#fff" }}
                    >
                      {tr("Ön Tasarım Öner (d, T2, iletkenler, kenar bandı, AG yalıtımı)")}
                    </button>
                    <p className="text-[11px] mt-1" style={{ color: STEEL }}>
                      {tr("Sadece İsterler doluyken de çalışır — tasarım akışının ilk adımlarını (çap→kesit→volt/turn→sipir→akım yoğunluğu→iletken) deterministik olarak uygulayıp Sargılar/Nüve sekmelerini doldurur. Standart kademe tablosu kullanılmadığından çap sürekli aranır (yaklaşık); oval kesit ve bara-kademe kararı elle verilir. Doldurduktan sonra \"Optimizasyon\" sekmesiyle ince ayar yapabilirsin.")}
                    </p>
                  </>
                )}

                {panel === "sargi" && (
                  <>
                    <SubHeader>{tr("Sarım Sayıları ve Boy")}</SubHeader>
                    <Num label={tr("AG sarım sayısı (T2)")} unit={tr("tur")} {...bind("T2")} note={tr("B = Vt/(4.44·f·Anet) ve Vt = V2/T2 olduğundan B, T2 ile TERS orantılı. T2 azaldıkça B artar — bu yüzden Bmax, T2 için bir ALT sınır belirler: T2 ≥ V2/(4.44·f·Bmax·Anet), aksi halde B garanti edilen Bmax'ı aşar (bkz. Sargılar sekmesindeki B üst sınırı ve Özet'teki B çıktısı)")} />
                    <Num label={tr("YG sarım sayısı (elle, ops.)")} unit={tr("tur")} {...bind("T1override")} note={tr("0 = otomatik hesap (T2 × U1/U2 oranından, tap kademeleri dahil)")} />
                    <Num
                      label={inp.lvType === "rect" ? tr("İnşa boyu (AG silindiri)") : inp.lvType === "foil" ? tr("AG folyo genişliği") : tr("AG sarıma ayrılan boy")}
                      unit="mm" {...bind("lvHw")} step={5}
                      note={inp.lvType === "rect"
                        ? tr("İnşa boyunu AG belirler; kenar şeritleri bunun içindedir. YG buna göre hesaplanır")
                        : inp.lvType === "foil"
                        ? tr("Mekanik = Manyetik boy. İnşa boyu = bu + 2×kenar bandı; YG buna göre hesaplanır")
                        : tr("Üst sınır; İnşa boyu = fiili sarılan boy + 2×kenar. YG buna göre hesaplanır")} />
                    {manual && (
                      <p className="text-[11px] py-1" style={{ color: STEEL }}>
                        {tr("İnşa boyu (ortak):")}{" "}<b style={{ fontFamily: MONO }}>{fmt(manual.hIns2, 0)} mm</b>{" "}{tr("— YG'ye kalan sarım boyu:")}{" "}<b style={{ fontFamily: MONO }}>{fmt(manual.hIns1 - 2 * (inp.hvKenar || 0), 0)} mm</b>
                      </p>
                    )}

                    <SubHeader>{tr("AG Sargısı (LV)")}</SubHeader>
                    <Sel label={tr("AG iletken malzemesi")} {...bind("lvMat")} options={[{ v: "Al", t: tr("Alüminyum") }, { v: "Cu", t: tr("Bakır") }]} />
                    {inp.lvType === "foil" && <Num label={tr("AG folyo kalınlığı")} unit="mm" {...bind("lvFoilT")} step={0.1} />}
                    {inp.lvType === "round" && ( <>
                      <Num label={tr("AG tel Ø izolesiz")} unit="mm" {...bind("lvDia")} step={0.05} />
                      <Num label={tr("AG tel Ø izoleli")} unit="mm" {...bind("lvDiaIns")} step={0.05} />
                      <Num label={tr("AG paralel tel sayısı")} unit="" {...bind("lvPar")} />
                    </>)}
                    {inp.lvType === "rect" && ( <>
                      <Num label={tr("AG iletken w izolesiz")} unit="mm" {...bind("lvW")} step={0.1} />
                      <Num label={tr("AG t izolesiz")} unit="mm" {...bind("lvT")} step={0.1} />
                      <Num label={tr("AG w izoleli")} unit="mm" {...bind("lvWi")} step={0.1} />
                      <Num label={tr("AG t izoleli")} unit="mm" {...bind("lvTi")} step={0.1} />
                      <Num label={tr("AG paralel iletken")} unit="" {...bind("lvPar")} />
                    </>)}
                    <Num label={tr("AG kat arası yalıtım")} unit="mm" {...bind("i2")} step={0.1}
                         note={manual ? tr("Önerilen (canlı, Vt×2×kattaki sipir/{0}): {1} mm — pratikte 0.13–0.26mm arası, katlar/maliyete göre serbestçe seçilir", inp.kIzoDiv||6500, fmt(manual.i2Rec, 2)) : undefined} />
                    <Num label={tr("AG kanal sayısı")} unit="" {...bind("nd2")} />
                    <Num label={tr("AG kanal genişliği")} unit="mm" {...bind("wd2")} />
                    <Num label={tr("AG kenar şeridi/bandı")} unit="mm" {...bind("lvKenar")} step={0.5} note={tr("Üst ve alt uçtaki kenar bandı (tek uç değeri). Folyo/emaye: İnşa = Mekanik + 2×kenar. Yassı: Mekanik = İnşa − 2×kenar")} />
                    <Num label={tr("AG radyal (elle)")} unit="mm" {...bind("lvRadyal")} step={0.1} note={tr("0 = iletkenlerden hesapla. Bilinen bir radyal yapıyı birebir kurmak için; sadece geometriyi etkiler, kesit/direnç iletkenden gelir")} />
                    <Num label={tr("Folyo sıkıştırma faktörü")} unit="" {...bind("kComp")} step={0.01} note={tr("Sadece folyo AG için etkili")} />

                    <SubHeader>{tr("YG Sargısı (HV)")}</SubHeader>
                    <Sel label={tr("YG iletken malzemesi")} {...bind("hvMat")} options={[{ v: "Al", t: tr("Alüminyum") }, { v: "Cu", t: tr("Bakır") }]} />
                    {inp.hvType === "round" && ( <>
                      <Num label={tr("YG tel Ø izolesiz")} unit="mm" {...bind("hvDia")} step={0.05} />
                      <Num label={tr("YG tel Ø izoleli")} unit="mm" {...bind("hvDiaIns")} step={0.05} />
                      <Num label={tr("YG paralel tel sayısı")} unit="" {...bind("hvPar")} />
                    </>)}
                    {inp.hvType === "rect" && ( <>
                      <Num label={tr("YG iletken w izolesiz")} unit="mm" {...bind("hvW")} step={0.1} />
                      <Num label={tr("YG t izolesiz")} unit="mm" {...bind("hvT")} step={0.1} />
                      <Num label={tr("YG w izoleli")} unit="mm" {...bind("hvWi")} step={0.1} />
                      <Num label={tr("YG t izoleli")} unit="mm" {...bind("hvTi")} step={0.1} />
                      <Num label={tr("YG paralel iletken")} unit="" {...bind("hvPar")} />
                    </>)}
                    <Num label={tr("YG katman arası yalıtım")} unit="mm" {...bind("i1lay")} step={0.05}
                         note={manual ? tr("Önerilen (canlı): {0} mm — 3–7×0.1mm aralığında (0.3–0.7mm), tipik ortalama ~0.5mm kullanılıyor. İlk kat için gerekmez (AG-YG boşluğu zaten izole eder)", fmt(manual.i1layRec, 2)) : undefined} />
                    <Num label={tr("YG kanal sayısı")} unit="" {...bind("nd1")} />
                    <Num label={tr("YG kanal genişliği")} unit="mm" {...bind("wd1")} />
                    <Num label={tr("YG kenar şeridi/bandı")} unit="mm" {...bind("hvKenar")} step={0.5} note={tr("Tek uç değeri. YG'nin kata sığan sarımı = ortak inşa boyu − 2×bu değer")} />
                    <Num label={tr("YG radyal (elle)")} unit="mm" {...bind("hvRadyal")} step={0.1} note={tr("0 = iletkenlerden hesapla")} />

                    <SubHeader>{tr("Radyal Yapı Detayları")}</SubHeader>
                    {inp.coreShape === "oval" ? ( <>
                      <Num label={tr("Çekirdek–AG boşluğu (geniş yön)")} unit="mm" {...bind("gapCoreLvGenis")} step={0.5} note={tr("O yöndeki TOPLAM büyüme (iki taraf toplamı)")} />
                      <Num label={tr("Çekirdek–AG boşluğu (dar yön)")} unit="mm" {...bind("gapCoreLvDar")} step={0.5} note={tr("O yöndeki TOPLAM büyüme (iki taraf toplamı)")} />
                      <Num label={tr("Başlangıç barası")} unit="mm" {...bind("leadStartLV")} step={0.5} note={tr("Düz (geniş) tarafa tek taraflı oturur; sadece geniş ölçüyü büyütür. 0 = yok")} />
                      <Num label={tr("Kalıp silindiri + kanal")} unit="mm" {...bind("kalipSilindir")} step={0.5} note={tr("Başlangıç barası ile AG radyal arasındaki satır; her iki yöne eşit eklenir. 0 = yok")} />
                      <Num label={tr("AG geniş yön ek payı")} unit="mm" {...bind("lvGenisExtra")} step={0.5} note={tr("AG radyalın geniş yönde dar yönden fazla büyüdüğü miktar (örn. 76/68 → 8)")} />
                      <Num label={tr("Çıkış barası + PSP")} unit="mm" {...bind("leadEndLV")} step={0.5} note={tr("Düz (geniş) tarafa tek taraflı; sadece geniş ölçüyü büyütür. 0 = yok")} />
                      <Num label={tr("AG–YG arası kanal")} unit="mm" {...bind("hvLvKanal")} step={0.5} note={tr("Her iki yönde TOPLAM büyüme (taraf başına yarısı)")} />
                      <Num label={tr("YG alt izolasyon")} unit="mm" {...bind("hvAltIzol")} step={0.5} note={tr("Her iki yönde TOPLAM büyüme; sonrası YG iç çapıdır")} />
                      <Num label={tr("YG geniş yön ek payı")} unit="mm" {...bind("hvGenisExtra")} step={0.5} note={tr("YG radyalın geniş yönde fazlası (örn. 162/154 → 8)")} />
                      <Sel label={tr("Bobin dizilim yönü")} {...bind("ovalYerlesim")}
                           options={[{ v: "genis", t: tr("Geniş taraf yan yana") }, { v: "dar", t: tr("Dar taraf yan yana") }]}
                           note={tr("Komşu bobinler hangi yön boyunca dizili? A(ES), bacak aralığı ve tank boyutları buna göre hesaplanır")} />
                    </> ) : ( <>
                      <Num label={tr("Kalıp silindiri payı (bilgi)")} unit="mm" {...bind("coreLvCylinder")} step={0.5} note={tr("Çekirdek-AG boşluğunun (aCoreLV) NE KADARI silindir — salt bilgi amaçlı alt-ayrıştırma, toplam boşluğu DEĞİŞTİRMEZ")} />
                      <Num label={tr("Ek kalıp silindiri + kanal")} unit="mm" {...bind("kalipEkstraRound")} step={0.5} note={tr("Yukarıdakinden farklı: boşluğa (aCoreLV) İLAVE, gerçek bir radyal katman. Nüve-AG boşluğu ile AG radyal arasında ayrı bir katman varsa buraya gir. 0 = yok")} />
                      <Num label={tr("AG-YG bariyer/sarma kalınlığı")} unit="mm" {...bind("hvLvWrap")} step={0.5} note={tr("AG-YG boşluğunun ne kadarı bariyer (kalanı iki kanala eşit bölünür)")} />
                      <Num label={tr("Başlangıç barası payı")} unit="mm" {...bind("leadStartLV")} step={0.5} note={tr("0 = modellenmiyor; elle girilen pay")} />
                      <Num label={tr("Çıkış barası + PSP payı")} unit="mm" {...bind("leadEndLV")} step={0.5} note={tr("0 = modellenmiyor; elle girilen pay")} />
                    </> )}
                  </>
                )}

                {panel === "nuve" && (
                  <>
                    <SubHeader>{tr("Nüve / Bobin Şekli")}</SubHeader>
                    <Sel label={tr("Kesit şekli")} {...bind("coreShape")} options={[{ v: "round", t: tr("Yuvarlak") }, { v: "oval", t: tr("Oval (uzatılmış)") }]} />
                    <Num label={inp.coreShape === "oval" ? tr("Dar uzunluk (d)") : tr("Çekirdek dairesi d")} unit="mm" {...bind("d")} note={inp.coreShape === "oval" ? tr("Yuvarlak uçların çapı") : ""} />
                    {inp.coreShape === "oval" && (
                      <Num label={tr("Geniş uzunluk")} unit="mm" {...bind("ovalGenis")} note={tr("Dar uzunluk + düz kısım. Geniş < dar girilirse düz kısım 0 kabul edilir")} />
                    )}

                    <SubHeader>{tr("Nüve Paketi")}</SubHeader>
                    <Sel label={tr("Kesit simetrisi")} {...bind("coreSym")}
                         options={[{ v: "sim", t: tr("Simetrik") }, { v: "asim", t: tr("Asimetrik (baralı taraf az kademeli)") }]}
                         note={tr("Bara geçen (AG) tarafta, bara kalınlığına yer açmak için daha az kademe dizilir")} />
                    {inp.coreSym === "asim" ? ( <>
                      <Sel label={tr("AG tarafı kademe sayısı")} value={inp.nStepsAG} onChange={(v) => set("nStepsAG")(+v)} options={[3, 4, 5, 6].map((n) => ({ v: n, t: tr("{0} kademe (yarım kesit)", n) }))} />
                      <Sel label={tr("YG tarafı kademe sayısı")} value={inp.nStepsYG} onChange={(v) => set("nStepsYG")(+v)} options={[3, 4, 5, 6].map((n) => ({ v: n, t: tr("{0} kademe (yarım kesit)", n) }))} />
                    </> ) : (
                      <Sel label={tr("Basamak sayısı")} value={inp.nSteps} onChange={(v) => set("nSteps")(+v)} options={[5, 7, 9, 11].map((n) => ({ v: n, t: tr("{0} basamak", n) }))} />
                    )}
                    <Txt label={tr("Kademe genişlikleri (elle)")} {...bind("stepWidthsManual")}
                         note={tr("Geniş→dar, virgülle: \"200,180,160,140,120\". Boşsa formülden (10mm yuvarlanmış) türetilir. Asimetrikte AG tarafı listenin ilk (en geniş) N tanesini kullanır — YG'deki fazladan dar kademe otomatik düşer, tıpkı üretim tablondaki gibi")} />
                    <Num label={tr("Net kesit (elle, son çare)")} unit="mm²" {...bind("AnetOverride")} step={100}
                         note={tr("0 = kademe modelinden (yukarıdaki genişlikler + sac kalınlığına göre laminasyon yuvarlaması ile) otomatik")} />
                    <SubHeader>{tr("Step-Lap & Takozlar")}</SubHeader>
                    <Sel label={tr("Birleşim tipi")} {...bind("stepLapJoint")}
                         options={[{ v: "steplap", t: "Step-lap" }, { v: "normal", t: tr("Normal (bindirmeli mitred)") }]}
                         note={tr("Step-lap birleşimde P0 yapı faktörü ~%12–15, I0 uyartım faktörü ~%40 düşer")} />
                    {inp.stepLapJoint === "steplap" && ( <>
                      <Sel label={tr("Step-lap kademesi")} value={inp.stepLapN} onChange={(v) => set("stepLapN")(+v)} options={[3, 5, 7].map((n) => ({ v: n, t: `${n} step-lap` }))}
                           note={tr("Kayıp, kademe sayısı azaldıkça artar (7 < 5 < 3)")} />
                      <Sel label={tr("Sac dizimi")} value={inp.stepLapSheets} onChange={(v) => set("stepLapSheets")(+v)}
                           options={[{ v: 1, t: tr("Tek sac (1)") }, { v: 2, t: tr("Çift sac (2)") }]}
                           note={tr("Tek sac dizimi daha iyi yapı faktörü verir; 3×2 = 3 step-lap çift sac")} />
                      <Num label={tr("Step-lap kaydırma")} unit="mm" {...bind("stepLapShift")} step={0.5}
                           note={tr("Birleşme noktalarındaki grup kayması (çizimde gösterilir; kayıp etkisi birleşim tipiyle modellenir)")} />
                    </>)}
                    <Num label={tr("Alt takoz boyu")} unit="mm" {...bind("takozAlt")} step={1}
                         note={tr("Bobin altındaki tahta takoz. 0 girilirse pencere boyu, boyun mesafesi (cy) ile hesaplanır")} />
                    <Num label={tr("Üst takoz boyu")} unit="mm" {...bind("takozUst")} step={1}
                         note={tr("Bobin üstündeki tahta takoz. Alt+üst girilirse pencere boyu = inşa boyu + alt + üst")} />
                    <Num label={tr("Sıkıştırma demiri (presbant)")} unit="mm" {...bind("presBarT")} step={1}
                         note={tr("0 = çizimde gösterilmez. Sadece Nüve (Karşıdan Görünüm) çiziminde görsel — ağırlık/hacim hesabına girmez")} />
                    <Num label={tr("Dikey tij sayısı")} unit={tr("adet")} {...bind("tieRodN")}
                         note={tr("0 = çizimde gösterilmez. Alt/üst sıkıştırma demirini birbirine bağlayan tijler (görsel, presbant>0 gerektirir)")} />
                    <Num label={tr("Dikey tij çapı")} unit="mm" {...bind("tieRodD")} step={1} />
                    <SubHeader>{tr("Pencere Ölçüleri (isteğe bağlı elle)")}</SubHeader>
                    <Num label={tr("İç pencere boyu (elle)")} unit="mm" {...bind("LLoverride")} step={5}
                         note={tr("0 = otomatik (inşa boyu + takoz/boyun). Elle girilirse nüve ağırlığı, yağ yüksekliği vb. buna göre; gerekenden küçükse ihlal uyarısı verir")} />
                    <Num label={tr("İç pencere eni (elle)")} unit="mm" {...bind("winWoverride")} step={5}
                         note={tr("0 = otomatik. Elle girilirse bacak aralığı CL = eni + bacak genişliği olur; bobinler arası boşluk (AWF) yeniden hesaplanır, faz–faz mesafesinin altına düşerse ihlal verir. Ort./Dış pencere ölçüleri bunlardan türer")} />
                    {!CORE_MATS[inp.coreMat] && ( <>
                      <Num label={tr("Özel sac kalınlığı")} unit="mm" {...bind("lamTManual")} step={0.01}
                           note={tr("Bilgi/görünüm amaçlı — hesapta kalınlığın etkisi dolgu faktörü (ksf) üzerinden girilir: 0.23 ve altı için ~0.965, 0.27–0.30 için ~0.97")} />
                      <Num label={tr("Özel dolgu faktörü (ksf)")} unit="" {...bind("ksf")} step={0.001} />
                      <Num label={tr("Özel özgül kayıp")} unit="W/kg" {...bind("wSpManual")} step={0.01} />
                      <Num label={tr("Özel özgül VA")} unit="VA/kg" {...bind("VAspManual")} step={0.1} />
                      <Num label={tr("Yapı faktörü (kbf)")} unit="" {...bind("kbf")} step={0.01} />
                    </>)}
                    <Num label={tr("Köşe katsayısı (kcorn)")} unit="" {...bind("kcorn")} step={0.005} />
                    <Num label={tr("B üst sınırı")} unit="T" {...bind("Bmax")} step={0.01} />

                    <SubHeader>{tr("Elektriksel Boşluklar")}</SubHeader>
                    {inp.coreShape === "oval" && (
                      <p className="text-[11px] py-1" style={{ color: STEEL }}>
                        {tr("Oval modda Nüve–AG ve AG–YG boşlukları Sargılar sekmesindeki \"Radyal Yapı Detayları\" alanlarından (geniş/dar yön ayrı) alınır.")}
                      </p>
                    )}
                    <Chk label={tr("Boşlukları otomatik türet")} {...bind("autoGeom")} note={tr("Um sınıfına göre IEC tablolarından")} />
                    {!inp.autoGeom && ( <>
                      {inp.coreShape !== "oval" && ( <>
                        <Num label={tr("Nüve–AG mesafesi")} unit="mm" {...bind("aCoreLV")} />
                        <Num label={tr("AG–YG kanalı")} unit="mm" {...bind("gHVLV")} />
                      </>)}
                      <Num label={tr("Faz–faz mesafesi (AWF)")} unit="mm" {...bind("cpp")} note={tr("Bobinler arası boşluk — radyal tablodaki AWF budur")} />
                      <Num label={tr("Boyun mesafesi (cy)")} unit="mm" {...bind("cy")} />
                      <Num label={tr("Kenar payı (edge)")} unit="mm" {...bind("edge")} />
                      <Num label={tr("Tank–sargı (cts)")} unit="mm" {...bind("cts")} />
                      <Num label={tr("Tank–bacak (ctl)")} unit="mm" {...bind("ctl")} />
                      <Num label={tr("Üst yalıtım (hE)")} unit="mm" {...bind("hE")} />
                      <Num label={tr("Alt takoz (hG)")} unit="mm" {...bind("hG")} />
                      <Num label={tr("Gaz yastığı yük. (hgas)")} unit="mm" {...bind("hgas")} />
                    </>)}
                    <Num label={tr("Gradyan limiti (elle, ops.)")} unit="K" {...bind("gOverride")} note={tr("0 = dtw − 0.8·dto")} />
                  </>
                )}

                {panel === "sogutma" && (
                  <>
                    <SubHeader>{tr("Yağ & Isıl")}</SubHeader>
                    <Sel label={tr("Yağ tipi")} {...bind("oilType")} options={Object.keys(OILS).map((k) => ({ v: k, t: tr(k) }))} />
                    {OILS[inp.oilType] && (
                      <p className="text-[11px] py-1" style={{ color: STEEL }}>
                        ρ={OILS[inp.oilType].rho} g/cm³ · {tr(OILS[inp.oilType].tip)}
                        {OILS[inp.oilType].standart ? ` · ${OILS[inp.oilType].standart}` : ""}
                        {OILS[inp.oilType].pourC != null && (
                          <>{" "}{tr("· akma noktası {0}°C", OILS[inp.oilType].pourC)}{inp.tminAmb < OILS[inp.oilType].pourC && (
                            <b style={{ color: BAD }}>{" "}{tr("— min. ortam ({0}°C) akma noktasının altında, yağ akışkanlığını kaybedebilir!", inp.tminAmb)}</b>
                          )}</>
                        )}
                      </p>
                    )}
                    <Num label={tr("Ortam sıcaklığı (ta)")} unit="°C" {...bind("ta")} />
                    <Num label={tr("Min. ortam (tminAmb)")} unit="°C" {...bind("tminAmb")} />
                    <Num label={tr("Yağ üst sıcaklık artışı (dto)")} unit="K" {...bind("dto")} />
                    <Num label={tr("Sargı sıcaklık artışı (dtw)")} unit="K" {...bind("dtw")} />
                    <Num label={tr("Doldurma sıcaklığı (tFill)")} unit="°C" {...bind("tFill")} />
                    {inp.exp === "depo" && ( <>
                      <Num label={tr("Konservatör çapı")} unit="mm" {...bind("consD")} step={10} note={tr("0 = otomatik (çizimde 400mm varsayılan gösterilir). Sadece 'Genleşme Deposu' çizimini besler, ağırlık/maliyete girmez")} />
                      <Num label={tr("Konservatör boyu")} unit="mm" {...bind("consL")} step={10} note={tr("0 = otomatik (kapasite ≈ 3×Vcons kuralından türetilir)")} />
                    </>)}

                    <Num label={tr("Tank sac kalınlığı")} unit="mm" {...bind("tankPlateT")} step={0.5}
                         note={tr("0 = 5mm varsayılan. Tank ağırlığı (Gtank) ve dolayısıyla yağ hacminin bir kısmı buna bağlı")} />
                    <Num label={tr("Dalga duvar gelişmiş yüzey çarpanı")} unit="" {...bind("paintDevMult")} step={0.1}
                         note={tr("Boyanacak alan hesabında dalga duvarın kıvrımdan gelen ek yüzeyi için. Varsayılan 1 = basit (2×derinlik×yükseklik); gerçek geometriye göre kalibre edilmelidir")} />
                    {inp.cool === "rad" && <Num label={tr("Radyatör panel boya alanı")} unit={tr("m²/panel")} {...bind("radPanelArea")} step={0.1} />}
                    <SubHeader>{tr("Kaçak / Ek Kayıplar")}</SubHeader>
                    <Chk label={tr("Kaçak kayıpları otomatik")} {...bind("autoEmp")} />
                    {!inp.autoEmp && ( <>
                      <Num label={tr("Tank kaçak kaybı")} unit="W" {...bind("Ptank")} />
                      <Num label={tr("Buşing kaçak kaybı")} unit="W" {...bind("Pbush")} />
                      <Num label={tr("Uç bağlantı kaybı")} unit="W" {...bind("Plead")} />
                    </>)}

                    <SubHeader>{tr("Soğutma Donanımı")}</SubHeader>
                    {inp.cool === "fin" ? ( <>
                      <Chk label={tr("Dalga duvar genişliği otomatik")} {...bind("finAuto")} />
                      {!inp.finAuto && <Num label={tr("Dalga duvar genişliği")} unit="mm" {...bind("finD")} step={10} />}
                      <Num label={tr("Dalga adımı (pitch)")} unit="mm" {...bind("finPitch")} />
                      <Num label={tr("Sac kalınlığı")} unit="mm" {...bind("finT")} step={0.1} />
                      <Sel label={tr("Dalga sayısı hesap yöntemi")} {...bind("finSizeMode")}
                           options={[{ v: "oran", t: tr("Kaplama oranı (eski/varsayılan)") }, { v: "olcu", t: tr("Ölçü bazlı (çerçeve payı)") }]}
                           note={tr("'Ölçü bazlı' seçilirse Grad/finCap sayıları değişir — üretim sayfandaki gibi her kenar (kenar boyu−2×çerçeve)/pitch ile hesaplanır")} />
                      {inp.finSizeMode === "olcu" ? (
                        <Num label={tr("Çerçeve payı")} unit="mm" {...bind("finFrame")} step={5} note={tr("Panelin iki ucundaki fin içermeyen kenar payı (üretim sayfanda 80mm)")} />
                      ) : (
                        <Num label={tr("Çevre kaplama oranı")} unit="" {...bind("finCover")} step={0.01} />
                      )}
                    </> ) : ( <>
                      <Num label={tr("Radyatör panel gücü")} unit="W" {...bind("radW")} />
                      <Num label={tr("Konveksiyon katsayısı (KV)")} unit="" {...bind("KV")} step={0.01} />
                      <Num label={tr("Panel yağ hacmi")} unit="L" {...bind("vRadPanel")} step={0.01} />
                      <Num label={tr("Panel ağırlığı")} unit="kg" {...bind("radKgPanel")} step={0.01} />
                    </>)}
                    <Num label={tr("YG soğutma kapama oranı")} unit="" {...bind("coverHV")} step={0.005} />
                    <Num label={tr("AG soğutma kapama oranı")} unit="" {...bind("coverLV")} step={0.005} />
                  </>
                )}

                {panel === "kademe" && (
                  <>
                    <SubHeader>{tr("Kademe (Tap) Ayarı")}</SubHeader>
                    <Sel label={tr("Kademe modu")} {...bind("tapMode")} options={[{ v: "step", t: tr("Adım (±%)") }, { v: "list", t: tr("Gerilim listesi") }]} />
                    {inp.tapMode === "step" ? ( <>
                      <Num label={tr("Kademe adımı")} unit={tr("oran")} {...bind("tapStep")} step={0.001} />
                      <Num label={tr("Artı kademe sayısı")} unit="" {...bind("tapsPlus")} />
                      <Num label={tr("Eksi kademe sayısı")} unit="" {...bind("tapsMinus")} />
                    </> ) : (
                      <Txt label={tr("Gerilim listesi (V, virgülle)")} {...bind("tapListStr")} />
                    )}

                    <SubHeader>{tr("Kısa Devre & Mekanik")}</SubHeader>
                    <Num label={tr("AG özdirenç override")} unit="Ω·mm²/m" {...bind("lvRhoOverride")} step={0.0001} note={tr("0 = malzemeye göre otomatik")} />
                    <Num label={tr("YG özdirenç override")} unit="Ω·mm²/m" {...bind("hvRhoOverride")} step={0.0001} note={tr("0 = malzemeye göre otomatik")} />
                    <Num label={tr("KD süresi (tSC)")} unit="s" {...bind("tSC")} step={0.5} />
                    <Num label={tr("İzin verilen hoop gerilmesi")} unit="kg/cm²" {...bind("sigmaMax")} step={10} />

                    <SubHeader>{tr("Akustik Model")}</SubHeader>
                    <Num label={tr("K1 (nüve sabiti)")} unit="" {...bind("K1n")} />
                    <Num label={tr("K2 (B katsayısı)")} unit="" {...bind("K2n")} />
                    <Num label={tr("K3 (nüve sabiti)")} unit="" {...bind("K3n")} />
                    <Num label={tr("P1 (sargı sabiti)")} unit="" {...bind("P1n")} />
                    <Num label={tr("P2 (güç katsayısı)")} unit="" {...bind("P2n")} />
                    <Num label={tr("Lw→Lp farkı")} unit="dB" {...bind("dLwLp")} />
                    <Num label={tr("Fan sayısı")} unit={tr("adet")} {...bind("fanCount")} note={tr("0 = fansız (ONAN)")} />
                    <Num label={tr("Tek fan ses gücü (LWAo)")} unit="dB" {...bind("fanLwa0")} note={tr("Fan sayısı > 0 ise etkili")} />
                    <Num label={tr("Güç faktörü (pf)")} unit="" {...bind("pf")} step={0.01} />
                    <Sel label={tr("Eddy dağılım modeli")} {...bind("eddyModel")} options={[{ v: "ortalama", t: tr("Ortalama (1/3)") }, { v: "tam", t: tr("Tam (1)") }]} />
                  </>
                )}

                {panel === "bara" && (
                  <>
                    <SubHeader>{tr("Bara (Bus Bar) Tanımı")}</SubHeader>
                    <Chk label={tr("Bara hesabını dahil et")} {...bind("baraEnabled")} note={tr("Kapatırsan bara ile ilgili hiçbir hesap/uyarı yapılmaz")} />
                    {!inp.baraEnabled && (
                      <p className="text-[11px] mt-2 opacity-70" style={{ color: STEEL }}>
                        {tr("Bara hesabı kapalı — aşağıdaki alanlar ve çıktı panelindeki Bara kartı gizli.")}
                      </p>
                    )}
                    {inp.baraEnabled && ( <>
                      <Sel label={tr("Hangi sargı")} {...bind("baraWinding")} options={[{ v: "lv", t: tr("AG") }, { v: "hv", t: tr("YG") }]} />
                      <Sel label={tr("Bara malzemesi")} {...bind("baraMat")} options={[{ v: "Cu", t: tr("Bakır") }, { v: "Al", t: tr("Alüminyum") }]} />
                      <Num label={tr("Bara genişliği (B)")} unit="mm" {...bind("baraB")} />
                      <Num label={tr("Bara kalınlığı (T)")} unit="mm" {...bind("baraT")} step={0.5} />
                      <Sel label={tr("Paralel bara sayısı")} value={inp.baraN} onChange={(v) => set("baraN")(+v)} options={[1, 2, 3].map((n) => ({ v: n, t: tr("{0} adet/faz", n) }))} />
                      <Num label={tr("Anma akımı override")} unit="A" {...bind("baraIOverride")} note={tr("0 = seçili sargının faz akımı")} />
                      <Num label={tr("İzin verilen sıcaklık artışı")} unit="K" {...bind("baraTheta")} note={tr("0 = üst yağ sıcaklık artışı (dto)")} />
                      <Num label={tr("İzin verilen akım yoğunluğu (J)")} unit="A/mm²" {...bind("baraJ")} step={0.1} note={tr("0 = otomatik: yağ içi bara için Cu 3.5 / Al 2.8. Üreticinin bara tablosuna göre kalibre edebilirsin")} />
                      <Sel label={tr("Soğutma tipi (k2)")} {...bind("baraK2Mode")} options={[{ v: "nonvent", t: tr("Havalandırmasız") }, { v: "onan", t: tr("Doğal yağ (ONAN)") }, { v: "onaf", t: tr("Zorlanmış yağ (ONAF)") }]} />
                      <Num label={tr("Destek arası mesafe (l)")} unit="mm" {...bind("baraL")} step={10} />
                      <Num label={tr("Faz merkez mesafesi (d)")} unit="mm" {...bind("baraD")} step={10} />
                      <p className="text-[11px] mt-3 opacity-70" style={{ color: STEEL }}>
                        {tr("Isıl dayanım, doğal frekans, kısa devre kuvveti ve eğilme gerilmesi standart bara bağıntılarıyla hesaplanır. İzin verilen akım için kapalı form yerine yaklaşık bir akım yoğunluğu kuralı kullanılır — çıktıda \"yaklaşık\" olarak işaretlidir.")}
                      </p>
                    </>)}
                  </>
                )}

                {panel === "fiyat" && (
                  <>
                    <SubHeader>{tr("Malzeme Birim Fiyatları")}</SubHeader>
                    <Sel label={tr("Para birimi")} value={cur} onChange={setP("cur")} options={CURRENCIES.map((c) => ({ v: c, t: c }))} note={tr("Yalnızca gösterim; birim fiyatları bu para biriminde girin")} />
                    <Num label={tr("CRGO çekirdek")} unit={`${cur}/kg`} value={prices.fe} onChange={setP("fe")} step={0.1} />
                    <Num label={tr("Alüminyum iletken")} unit={`${cur}/kg`} value={prices.al} onChange={setP("al")} step={0.1} />
                    <Num label={tr("Bakır iletken")} unit={`${cur}/kg`} value={prices.cu} onChange={setP("cu")} step={0.1} />
                    <Num label={tr("Trafo yağı")} unit={`${cur}/kg`} value={prices.oil} onChange={setP("oil")} step={0.05} />
                    <Num label={tr("Tank çeliği")} unit={`${cur}/kg`} value={prices.steel} onChange={setP("steel")} step={0.1} />
                    <Num label={tr("Radyatör/kanat")} unit={`${cur}/kg`} value={prices.rad} onChange={setP("rad")} step={0.1} />

                    <SubHeader>{tr("Toplam Sahip Olma Maliyeti (TOC)")}</SubHeader>
                    <p className="text-[12px] mb-1" style={{ color: STEEL }}>
                      {tr("TOC = malzeme maliyeti + A·P0 + B·Pk. A ve B, kayıpların ömür boyu bedelidir (ihale şartnamelerinde verilir). İkisi de 0 ise TOC hesaplanmaz.")}
                    </p>
                    <Num label={tr("A — boşta kayıp bedeli")} unit={`${cur}/W`} value={prices.capA} onChange={setP("capA")} step={0.1} />
                    <Num label={tr("B — yük kaybı bedeli")} unit={`${cur}/W`} value={prices.capB} onChange={setP("capB")} step={0.1} />
                    <TocCalculator cur={cur} onApply={(A, B) => setPrices((s) => ({ ...s, capA: A, capB: B }))} />
                    <Sel label={tr("Optimizasyon ölçütü")} value={prices.optBy || "cost"} onChange={setP("optBy")}
                         options={[{ v: "cost", t: tr("Malzeme maliyeti") }, { v: "toc", t: tr("TOC (malzeme + kayıp bedeli)") }]}
                         note={tr("Optimizasyon adayları bu ölçüte göre en düşükten sıralanır.")} />
                    {prices.optBy === "toc" && !tocOn && (
                      <p className="text-[11px] mt-0.5" style={{ color: BAD }}>{tr("A ve B girilmedi; TOC malzeme maliyetine eşit olur.")}</p>
                    )}
                  </>
                )}
              </div>
          </div>
        )}

        {bp !== "narrow" && (
              <div
                onMouseDown={startDrag}
                onTouchStart={startDrag}
                onDoubleClick={() => setLeftW(LEFT_DEF)}
                role="separator"
                aria-orientation="vertical"
                aria-label={tr("Girdi paneli genişliği")}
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
                title={tr("Sürükleyerek veya ←/→ tuşlarıyla panel genişliğini ayarlayın (çift tıklama / Home: varsayılan)")}
                className="group outline-none focus-visible:bg-blue-50"
                style={{ position: "sticky", top: HEADER_H, height: `calc(100vh - ${HEADER_H}px)`, cursor: "col-resize", display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                <div className="transition-colors group-hover:bg-blue-500" style={{ width: 2, height: 40, background: LINE, borderRadius: 1 }} />
              </div>
        )}

        {showMain && (
          <main className="min-w-0 px-4 lg:px-6 pb-12">
            {manual && (
              <div className={`${bp === "narrow" ? "" : "sticky z-10 "}pt-4 -mx-4 lg:-mx-6 px-4 lg:px-6 no-print`} style={{ top: stickyTop, background: PAPER }}>
                <KpiStrip manual={manual} inp={inp} cost={manualCost} toc={manualToc} eco={eco} cur={cur} onStatus={() => setView("ozet")} />
                <div className="mt-3">
                  <ResultTabBar manual={manual} tab={view} setTab={setView} extra={[{ id: "optimizasyon", t: tr("Optimizasyon") }]} />
                </div>
              </div>
            )}
            {!manual && (
              <div className="flex flex-col gap-4 pt-4 max-w-3xl">
                {!started && <GettingStarted onLoadExample={() => { setInp(buildExample()); setMobileView("sonuc"); }} />}
                {started && !ready && <InputErrors errors={errors} onJump={jumpTo} />}
                {engineError && (
                  <div role="alert" className="p-3 rounded-lg text-[13px]" style={{ background: BAD_BG, color: BAD, border: "1px solid #F2C4C0" }}>
                    {tr("{0} Girdileri kontrol edin veya örnek tasarımı yükleyin.", tr("Hesap motoru bu girdilerle sonuç üretemedi."))}
                  </div>
                )}
              </div>
            )}
            {manual && view !== "optimizasyon" && (
              <Results manual={manual} inp={inp} prices={prices} cur={cur} manualCost={manualCost} eco={eco} tocOn={tocOn} tab={view} onJump={jumpTo} />
            )}
            {manual && view === "optimizasyon" && (
              <Optimize ready={ready} errorCount={Object.keys(errors).length} running={running} prog={prog} optOut={optOut}
                        optStale={optStale} cur={cur} onRun={runOptimize} onCancel={cancelOptimize} onLoad={loadToManual}
                        current={manual} currentT2={inp.T2} currentCost={manualCost} currentToc={manualToc} currentEco={eco && eco.design ? eco.design.ok : null} tocOn={tocOn} />
            )}
          </main>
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

