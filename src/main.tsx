import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import "./styles.css";

// A fresh page load gets one free auto-reload if a deploy left a stale chunk.
try {
  sessionStorage.removeItem("cuniverse.chunk-reload");
} catch {
  // Storage may be blocked; the error screen still offers Reload.
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>,
);

// The game behaves like an app: no pinch zoom, no double-tap zoom, no browser
// zoom keys and no long-press copy menu on the interface. Text fields keep
// their normal paste and select menu.
function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}
document.addEventListener("gesturestart", (event) => event.preventDefault());
document.addEventListener("gesturechange", (event) => event.preventDefault());
document.addEventListener("gestureend", (event) => event.preventDefault());
document.addEventListener(
  "touchmove",
  (event) => {
    if (event.touches.length > 1 && !isTextField(event.target)) event.preventDefault();
  },
  { passive: false },
);
document.addEventListener(
  "wheel",
  (event) => {
    if (event.ctrlKey || event.metaKey) event.preventDefault();
  },
  { passive: false },
);
document.addEventListener("contextmenu", (event) => {
  if (!isTextField(event.target)) event.preventDefault();
});
document.addEventListener("dblclick", (event) => {
  if (!isTextField(event.target)) event.preventDefault();
});

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* Offline shell is optional; the app still works online. */
    });
  });
}
