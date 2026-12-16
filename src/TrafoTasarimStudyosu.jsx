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
  { id: "ister", t: "İsterler" },
  { id: "on", t: "Ön tasarım" },
  { id: "sargi", t: "Sargılar" },
  { id: "nuve", t: "Nüve ve boşluklar" },
  { id: "sogutma", t: "Soğutma ve tank" },
  { id: "kademe", t: "Kademe ve diğer" },
  { id: "bara", t: "Bara" },
  { id: "fiyat", t: "Fiyatlar" },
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
    <nav aria-label="Girdi bölümleri" className="py-3">
      <p className="px-4 pb-1 text-[11px] font-medium" style={{ color: MUTED }}>Girdiler</p>
      {INPUT_TABS.map((t) => {
        const on = panel === t.id;
        return (
          <button key={t.id} type="button" onClick={() => setPanel(t.id)} aria-current={on ? "page" : undefined}
                  className="w-full flex items-center gap-2 px-4 py-1.5 text-[13px] text-left transition-colors hover:bg-black/[0.04]"
                  style={{ color: on ? ACCENT : INK, background: on ? ACCENT_BG : undefined, fontWeight: on ? 600 : 400,
                           boxShadow: on ? `inset 2px 0 0 ${ACCENT}` : undefined }}>
            {t.t}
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
    <nav aria-label="Girdi bölümleri" className="no-scrollbar flex gap-1 overflow-x-auto px-3 py-2 border-b" style={{ borderColor: LINE }}>
      {INPUT_TABS.map((t) => {
        const on = panel === t.id;
        return (
          <button key={t.id} type="button" onClick={() => setPanel(t.id)} aria-current={on ? "page" : undefined}
                  className="flex items-center gap-1.5 whitespace-nowrap px-2.5 h-7 rounded-md text-[12.5px]"
                  style={{ color: on ? ACCENT : STEEL, background: on ? ACCENT_BG : "transparent", fontWeight: on ? 600 : 400 }}>
            {t.t}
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
        Hesap için {list.length} girdi eksik veya geçersiz
      </p>
      <ul className="text-[13px] space-y-1" style={{ color: INK }}>
        {list.slice(0, 25).map(([k, m]) => (
          <li key={k} className="flex items-baseline justify-between gap-3">
            <span>{m}</span>
            {FIELD_PANEL[k] && (
              <button type="button" onClick={() => onJump(k)} className="text-xs whitespace-nowrap hover:underline" style={{ color: ACCENT }}>
                {TAB_NAME[FIELD_PANEL[k]]} →
              </button>
            )}
          </li>
        ))}
      </ul>
      {list.length > 25 && <p className="text-xs mt-2" style={{ color: STEEL }}>… ve {list.length - 25} tane daha</p>}
    </div>
  );
}

export default function TrafoTasarimStudyosu() {
  const restored = useMemo(loadAutosave, []);
  const [view, setView] = useState("ozet");       // sonuç sekmesi veya "optimizasyon"
  const [mobileView, setMobileView] = useState("girdi"); // dar ekranda: girdiler / sonuçlar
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
      setView("ozet");
      setMobileView("sonuc");
    }
  };

  const projectTitle = started
    ? `${inp.S || "?"} kVA · ${inp.U1 ? inp.U1 / 1000 : "?"}/${inp.U2 ? inp.U2 / 1000 : "?"} kV · ${inp.group}`
    : "Yeni proje";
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
          <h1 className="text-[15px] font-semibold leading-tight truncate">Trafo Tasarım Stüdyosu</h1>
          <p className="text-xs truncate" style={{ color: STEEL }}>{projectTitle}</p>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          {started && <span className="hidden lg:inline text-xs mr-2" style={{ color: MUTED }}>Bu tarayıcıda otomatik kaydediliyor</span>}
          <ToolBtn onClick={newProject} title="Boş forma dön">Yeni</ToolBtn>
          <ToolBtn onClick={() => fileRef.current && fileRef.current.click()} title="Kaydedilmiş bir proje dosyasını (.json) aç">Aç…</ToolBtn>
          <ToolBtn onClick={saveProject} title="Girdileri ve fiyatları proje dosyası olarak indir" disabled={!started}>Kaydet</ToolBtn>
          <span className="hidden sm:block w-px h-5 mx-1" style={{ background: LINE }} />
          <span className="hidden sm:flex gap-1.5">
            <ToolBtn onClick={() => setReportPreview((v) => !v)} title="Tam tasarım raporunu ekranda göster / gizle" disabled={!manual}>{reportPreview ? "Raporu kapat" : "Rapor"}</ToolBtn>
            <ToolBtn primary onClick={() => window.print()} title="Tam raporu yazdır veya PDF olarak kaydet" disabled={!manual}>Yazdır / PDF</ToolBtn>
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
          {[["girdi", "Girdiler", errCount], ["sonuc", "Sonuçlar", manual && !manual.feasible ? manual.viol.length : 0]].map(([id, t, n]) => (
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
                <h2 className="text-base font-semibold mb-3">{TAB_NAME[panel]}</h2>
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
                      <p className="text-[11px] mt-0.5" style={{ color: STEEL }}>
                        IEC kuralı nedeniyle Uk toleransı ±%{(manual.ZtolUsed * 100).toFixed(1)} olarak uygulanıyor.
                      </p>
                    )}

                    <SubHeader>AB Ecodesign (548/2014)</SubHeader>
                    <Sel label="Kayıp sınırı kademesi" {...bind("ecoTier")}
                         options={[{ v: "tier2", t: "Tier 2 (2021'den beri)" }, { v: "tier1", t: "Tier 1 (2015)" }, { v: "off", t: "Kontrol etme" }]}
                         note="Yağlı trafolar için AB kayıp sınırları. Sonuç Özet sekmesinde ve garanti şeridinde gösterilir; ihlal listesine girmez." />
                    {inp.ecoTier !== "off" && (
                      <>
                        <Num label="YG Um (0 = otomatik)" unit="kV" {...bind("ecoUmHV")} step={0.1}
                             note="Donanım için en yüksek gerilim. 0 bırakılırsa anma geriliminden standart değere (3.6 / 7.2 / 12 / 17.5 / 24 / 36 kV …) yuvarlanır." />
                        <Num label="AG Um (0 = otomatik)" unit="kV" {...bind("ecoUmLV")} step={0.1} />
                        {eco && Number.isFinite(eco.UmHV) && (
                          <p className="text-[11px] mt-0.5" style={{ color: STEEL }}>
                            Kullanılan Um: YG {eco.UmHV} kV, AG {eco.UmLV} kV ·{" "}
                            {eco.scope === "medium" ? "orta güç, kayıp üst sınırları" : eco.scope === "large" ? "büyük güç, en düşük PEI" : "kapsam dışı"}
                          </p>
                        )}
                      </>
                    )}

                    <SubHeader>Tip Seçimleri</SubHeader>
                    <Sel label="AG iletken tipi" {...bind("lvType")} options={[{ v: "rect", t: "Yassı" }, { v: "foil", t: "Folyo" }, { v: "round", t: "Emaye" }]} />
                    <Sel label="YG iletken tipi" {...bind("hvType")} options={[{ v: "rect", t: "Yassı" }, { v: "round", t: "Emaye" }]} />
                    <Sel label="Nüve sacı" {...bind("coreMat")} options={Object.keys(CORE_MATS).map((k) => ({ v: k, t: k }))} />
                    <Sel label="Kazan soğutması" {...bind("cool")} options={[{ v: "fin", t: "Dalga duvarlı" }, { v: "rad", t: "Radyatörlü" }]} />
                    <Sel label="Genleşme Tipi" {...bind("exp")} options={[{ v: "depo", t: "Genleşme Depolu" }, { v: "gaz", t: "Hermetik (Gaz Yastıklı)" }, { v: "duvar", t: "Hermetik (Tam Dolu)" }]} />

                  </>
                )}

                {panel === "on" && (
                  <>
                    <SubHeader>İsterlerden başlangıç tasarımı</SubHeader>
                    <p className="text-xs mb-2" style={{ color: STEEL }}>
                      Çekirdek çapı, sarım sayısı, iletken ölçüleri ve yalıtım kalınlıkları İsterler bölümündeki
                      değerlerden türetilir ve Sargılar / Nüve bölümlerine yazılır.
                    </p>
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
                      style={{ background: ACCENT, color: "#fff" }}
                    >
                      Ön Tasarım Öner (d, T2, iletkenler, kenar bandı, AG yalıtımı)
                    </button>
                    <p className="text-[11px] mt-1" style={{ color: STEEL }}>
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
                      <p className="text-[11px] py-1" style={{ color: STEEL }}>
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
                      <p className="text-[11px] py-1" style={{ color: STEEL }}>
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
                      <p className="text-[11px] py-1" style={{ color: STEEL }}>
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
                      <p className="text-[11px] mt-2 opacity-70" style={{ color: STEEL }}>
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
                      <p className="text-[11px] mt-3 opacity-70" style={{ color: STEEL }}>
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

                    <SubHeader>Toplam Sahip Olma Maliyeti (TOC)</SubHeader>
                    <p className="text-[12px] mb-1" style={{ color: STEEL }}>
                      TOC = malzeme maliyeti + A·P0 + B·Pk. A ve B, kayıpların ömür boyu bedelidir (ihale şartnamelerinde verilir).
                      İkisi de 0 ise TOC hesaplanmaz.
                    </p>
                    <Num label="A — boşta kayıp bedeli" unit={`${cur}/W`} value={prices.capA} onChange={setP("capA")} step={0.1} />
                    <Num label="B — yük kaybı bedeli" unit={`${cur}/W`} value={prices.capB} onChange={setP("capB")} step={0.1} />
                    <TocCalculator cur={cur} onApply={(A, B) => setPrices((s) => ({ ...s, capA: A, capB: B }))} />
                    <Sel label="Optimizasyon ölçütü" value={prices.optBy || "cost"} onChange={setP("optBy")}
                         options={[{ v: "cost", t: "Malzeme maliyeti" }, { v: "toc", t: "TOC (malzeme + kayıp bedeli)" }]}
                         note="Optimizasyon adayları bu ölçüte göre en düşükten sıralanır." />
                    {prices.optBy === "toc" && !tocOn && (
                      <p className="text-[11px] mt-0.5" style={{ color: BAD }}>A ve B girilmedi; TOC malzeme maliyetine eşit olur.</p>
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
                  <ResultTabBar manual={manual} tab={view} setTab={setView} extra={[{ id: "optimizasyon", t: "Optimizasyon" }]} />
                </div>
              </div>
            )}
            {!manual && (
              <div className="flex flex-col gap-4 pt-4 max-w-3xl">
                {!started && <GettingStarted onLoadExample={() => { setInp(buildExample()); setMobileView("sonuc"); }} />}
                {started && !ready && <InputErrors errors={errors} onJump={jumpTo} />}
                {engineError && (
                  <div role="alert" className="p-3 rounded-lg text-[13px]" style={{ background: BAD_BG, color: BAD, border: "1px solid #F2C4C0" }}>
                    {engineError} Girdileri kontrol edin veya örnek tasarımı yükleyin.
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

