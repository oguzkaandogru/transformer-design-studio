/* Optimizasyonu ana iş parçacığından ayıran Web Worker.
 * Mesaj: { inp, prices, lang }  →  yanıtlar: { type: "progress", value } ... { type: "done", out }
 * İptal için arayüz worker'ı sonlandırır (terminate). */
import { runGridSearch } from "./optimize.js";
import { setLang } from "../i18n/index.js";

self.onmessage = (ev) => {
  const { inp, prices, lang } = ev.data;
  setLang(lang);
  try {
    const out = runGridSearch(inp, prices, {
      progressEvery: 25,
      onProgress: (value) => self.postMessage({ type: "progress", value }),
    });
    self.postMessage({ type: "done", out });
  } catch (err) {
    self.postMessage({ type: "error", message: String(err && err.message ? err.message : err) });
  }
};
