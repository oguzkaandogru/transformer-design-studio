import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/* GitHub Pages projeyi https://<kullanici>.github.io/<repo-adi>/ altinda sunar.
   REPO ADINI DEGISTIRIRSEN asagidaki satiri da ayni ada guncelle,
   yoksa yayindaki sayfa bos gorunur (CSS/JS yuklenemez).
   Derlenmis cikti docs/ klasorune yazilir; GitHub Pages ayarinda
   "Deploy from a branch -> main -> /docs" secilir. */
const REPO = "transformer-design-studio";

export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: command === "build" ? `/${REPO}/` : "/",
  build: { outDir: "docs" },
}));
