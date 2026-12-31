"use client";
import { useSyncExternalStore } from "react";
import type { Language } from "./guide";

const KEY = "chandni-guide-language", listeners = new Set<() => void>();
const read = (): Language => { try { return localStorage.getItem(KEY) === "hi" ? "hi" : "en"; } catch { return "en"; } };
/** Language of the explanations. Remembered on this device; the phone and the panel beside it change together. */
export const useGuideLanguage = () => useSyncExternalStore((f) => { listeners.add(f); window.addEventListener("storage", f); return () => { listeners.delete(f); window.removeEventListener("storage", f); }; }, read, () => "en" as Language);
export function setGuideLanguage(l: Language) { try { localStorage.setItem(KEY, l); } catch { /* not remembered */ } listeners.forEach((f) => f()); }
