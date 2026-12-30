"use client";
import { useSyncExternalStore } from "react";

const query = "(max-width: 767px)";
/** True at phone width. Only used below the Shell, which renders after the browser has loaded. */
export const usePhone = () => useSyncExternalStore((f) => { const m = matchMedia(query); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => matchMedia(query).matches, () => false);

/** Phone frame or full page when opened on a computer; read by proxy.ts. */
export function setView(v: "phone" | "wide") {
  document.cookie = `cj_view=${v}; path=/; max-age=31536000; samesite=lax`;
  location.reload();
}
/** Keeps the address bar on the page shown inside the phone frame, so a refresh stays there. */
export function syncFrameAddress() {
  if (window.parent === window) return;
  try { const h = window.parent.history; History.prototype.replaceState.call(h, h.state, "", location.pathname + location.search); } catch { /* framed by another site */ }
}
