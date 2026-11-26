import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { SiteIntro } from "./components/layout/SiteIntro";
import { startPwa } from "./lib/pwa";
import "./index.css";

startPwa();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <SiteIntro />
    <App />
  </StrictMode>,
);
