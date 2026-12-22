import React from "react";
import { tr } from "../i18n/index.js";

/* Arayüzde beklenmeyen bir hata olursa beyaz ekran yerine açıklama ve
 * kurtarma seçenekleri gösterir. Otomatik kayıt bozuk bir duruma yol açtıysa
 * "Kaydı temizle" ile boş forma dönülebilir. */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Arayüz hatası:", error, info && info.componentStack);
  }

  reset = () => {
    try { localStorage.removeItem("tds:v2:autosave"); } catch { /* yok say */ }
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ maxWidth: 640, margin: "4rem auto", padding: "1.5rem", fontFamily: "system-ui, sans-serif", color: "#16283C" }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>{tr("Beklenmeyen bir hata oluştu")}</h1>
        <p style={{ fontSize: 14, marginBottom: 12 }}>
          {tr("Uygulama bu girdilerle ekranı çizemedi. Sayfayı yenileyerek tekrar deneyebilir veya kayıtlı son çalışmayı temizleyip boş formla başlayabilirsiniz.")}
        </p>
        <pre style={{ fontSize: 12, background: "#F2F5F7", padding: 12, borderRadius: 6, whiteSpace: "pre-wrap" }}>
          {String(this.state.error && this.state.error.message)}
        </pre>
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button type="button" onClick={() => window.location.reload()} style={{ padding: "6px 12px", border: "1px solid #D4DCE3", borderRadius: 6 }}>
            {tr("Sayfayı yenile")}
          </button>
          <button type="button" onClick={this.reset} style={{ padding: "6px 12px", border: "1px solid #B3372E", color: "#B3372E", borderRadius: 6 }}>
            {tr("Kaydı temizle ve yeniden başlat")}
          </button>
        </div>
      </div>
    );
  }
}
