import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LayoutLab } from "./dev/LayoutLab";
import { App } from "./ui/App";
import "./styles.css";

// ?lab mounts the layout harness (SPEC 5.6) instead of the prototype.
const lab = new URLSearchParams(window.location.search).has("lab");
const el = document.getElementById("root");
if (el) {
  createRoot(el).render(<StrictMode>{lab ? <LayoutLab /> : <App />}</StrictMode>);
}
