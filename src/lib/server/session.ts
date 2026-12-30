import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { ALL_PERMISSIONS, DEFAULT_BROTHER, type Permission } from "@/lib/domain/permissions";
import type { Role } from "@/lib/domain/types";

/**
 * Prototype session layer: HMAC-signed, httpOnly cookies. Replace the body of
 * these functions with Supabase Auth to go live; callers do not change.
 */
export interface Session { role: Role; permissions: Permission[]; brotherPermissions: Permission[]; brotherEnabled: boolean; demo: boolean }

export const DEMO_MODE = process.env.DEMO_MODE !== "false";
const SESSION = "cj_session", ACCESS = "cj_access";
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  // Demo data lives only in the visitor's own browser, so a fixed key is acceptable there and nowhere else.
  if (DEMO_MODE) return "chandni-demo-only-signing-key-not-for-production";
  throw new Error("SESSION_SECRET (32+ characters) is required when DEMO_MODE=false");
};
const sign = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");
export const safeEqual = (a: string, b: string) => {
  const h = (x: string) => createHmac("sha256", "cmp").update(x).digest();
  return timingSafeEqual(h(a), h(b));
};
const seal = (v: object) => { const b = Buffer.from(JSON.stringify(v)).toString("base64url"); return `${b}.${sign(b)}`; };
function open<T>(raw: string | undefined): T | null {
  const [b, sig] = (raw ?? "").split(".");
  if (!b || !sig || !safeEqual(sign(b), sig)) return null;
  try { return JSON.parse(Buffer.from(b, "base64url").toString()) as T; } catch { return null; }
}
const opts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true", path: "/" };

async function access() {
  const v = open<{ kind: "access"; permissions: Permission[]; enabled: boolean }>((await cookies()).get(ACCESS)?.value);
  return v?.kind === "access" ? { permissions: v.permissions.filter((p) => ALL_PERMISSIONS.includes(p)), enabled: v.enabled } : { permissions: DEFAULT_BROTHER, enabled: true };
}
export async function getSession(): Promise<Session | null> {
  const s = open<{ kind: "session"; role: Role; exp: number }>((await cookies()).get(SESSION)?.value);
  if (s?.kind !== "session" || s.exp < Date.now()) return null;
  const a = await access();
  if (s.role === "brother" && !a.enabled) return null;
  return { role: s.role, permissions: s.role === "owner" ? ALL_PERMISSIONS : a.permissions, brotherPermissions: a.permissions, brotherEnabled: a.enabled, demo: DEMO_MODE };
}
export async function startSession(role: Role, remember: boolean) {
  if (role === "brother" && !(await access()).enabled) return false;
  const ttl = remember ? 30 * 86400 : 12 * 3600;
  (await cookies()).set(SESSION, seal({ kind: "session", role, exp: Date.now() + ttl * 1000 }), { ...opts, ...(remember ? { maxAge: ttl } : {}) });
  return true;
}
export async function endSession() { (await cookies()).delete(SESSION); }
export async function setAccess(permissions: Permission[], enabled: boolean) {
  (await cookies()).set(ACCESS, seal({ kind: "access", permissions, enabled }), { ...opts, maxAge: 365 * 86400 });
}
