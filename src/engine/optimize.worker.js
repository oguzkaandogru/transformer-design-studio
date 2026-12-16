/* Optimizasyonu ana iş parçacığından ayıran Web Worker.
 * Mesaj: { inp, prices }  →  yanıtlar: { type: "progress", value } ... { type: "done", out }
 * İptal için arayüz worker'ı sonlandırır (terminate). */
import { runGridSearch } from "./optimize.js";

self.onmessage = (ev) => {
  const { inp, prices } = ev.data;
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
