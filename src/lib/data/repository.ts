import type { Database } from "@/lib/domain/types";

/** Where the books live. Swap LocalRepository for a Supabase one without touching any screen. */
export interface Repository { load(): Database | null; save(db: Database): void; onExternalChange(cb: () => void): () => void }

const KEY = "chandni-jewellers:v1";
export const LocalRepository: Repository = {
  load() {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const db = parseDatabase(raw);
    if (!db) throw new Error("The saved data on this device could not be read.");
    return db;
  },
  save(db) { localStorage.setItem(KEY, JSON.stringify(db)); },
  onExternalChange(cb) {
    const h = (e: StorageEvent) => { if (e.key === KEY) cb(); };
    window.addEventListener("storage", h);
    return () => window.removeEventListener("storage", h);
  },
};
export function parseDatabase(raw: string): Database | null {
  try {
    const d = JSON.parse(raw);
    const lists = ["customers", "karigars", "orders", "txns", "audit", "statements"];
    return d?.version === 1 && d.settings?.shopName && d.counters && lists.every((k) => Array.isArray(d[k])) ? (d as Database) : null;
  } catch { return null; }
}
