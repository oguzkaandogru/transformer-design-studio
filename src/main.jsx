import React from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import TrafoTasarimStudyosu from "./TrafoTasarimStudyosu.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { setLang, detectLang } from "./i18n/index.js";

setLang(detectLang());

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <TrafoTasarimStudyosu />
    </ErrorBoundary>
  </React.StrictMode>
);
