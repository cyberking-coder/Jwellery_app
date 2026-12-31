"use client";
import { create } from "zustand";
import { authorizeCommand } from "@/app/actions";
import { LocalRepository as repo } from "@/lib/data/repository";
import { DomainError, execute, type Result } from "@/lib/domain/engine";
import { seedDatabase } from "@/lib/domain/seed";
import type { Command } from "@/lib/domain/schemas";
import type { Database } from "@/lib/domain/types";
import type { Session } from "@/lib/server/session";

export const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const newKey = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

export type RunReply = { ok: true; result: Result } | { ok: false; code: string; message: string; field?: string };
interface Store {
  db: Database | null; session: Session | null; loadError: string;
  boot(session: Session): void;
  replace(db: Database): void;
  run(cmd: Command, o?: { requestKey?: string; allowDuplicate?: boolean }): Promise<RunReply>;
}
export const useStore = create<Store>((set, get) => ({
  db: null, session: null, loadError: "",
  boot(session) {
    set({ session });
    if (get().db) return;
    try {
      let db = repo.load();
      // Devices still holding the first, larger sample (five customers) with nothing added to it move to the current one.
      const oldSample = !!db && db.customers.length === 5 && !db.statements.length && [...db.customers, ...db.karigars, ...db.orders, ...db.txns].every((x) => x.sample);
      if (!db || oldSample) { db = { ...seedDatabase(todayISO()), ...(db && { settings: db.settings }) }; repo.save(db); }
      set({ db });
      repo.onExternalChange(() => { const next = repo.load(); if (next) set({ db: next }); });
    } catch (e) { set({ loadError: e instanceof Error ? e.message : "Could not open the saved data." }); }
  },
  replace(db) { repo.save(db); set({ db, loadError: "" }); },
  async run(cmd, o = {}) {
    const requestKey = o.requestKey ?? newKey();
    let auth: Awaited<ReturnType<typeof authorizeCommand>>;
    try { auth = await authorizeCommand(cmd); } catch { return { ok: false, code: "NETWORK", message: "Could not reach the server, so nothing was saved. Check the connection and try again." }; }
    if (!auth.ok) return auth;
    const { command, role, permissions, now } = auth;
    const apply = (): RunReply => {
      try {
        // Re-read first so two open tabs can never overwrite each other's entries.
        const base = repo.load() ?? get().db!;
        const user = role === "owner" ? base.settings.ownerName : base.settings.brotherName;
        const { db, result } = execute(base, command, { user, permissions, now, today: todayISO(), requestKey, allowDuplicate: o.allowDuplicate });
        repo.save(db);
        set({ db });
        return { ok: true, result };
      } catch (e) {
        if (e instanceof DomainError) return { ok: false, code: e.code, message: e.message, field: e.field };
        return { ok: false, code: "STORAGE", message: "The entry could not be saved on this device. Nothing was recorded." };
      }
    };
    return navigator.locks ? navigator.locks.request("chandni-ledger", apply) : apply();
  },
}));
/** Only used below the app shell, which renders children once data is ready. */
export const useDb = () => useStore((s) => s.db!);
export const useSession = () => useStore((s) => s.session!);
export const useCan = () => { const s = useStore((x) => x.session); return (p: Session["permissions"][number]) => !!s?.permissions.includes(p); };
