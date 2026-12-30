"use server";
import { z } from "zod";
import { commandSchema, type Command } from "@/lib/domain/schemas";
import { ALL_PERMISSIONS, permissionFor, PERMISSIONS, type Permission } from "@/lib/domain/permissions";
import type { Role } from "@/lib/domain/types";
import { DEMO_MODE, endSession, getSession, safeEqual, setAccess, startSession, type Session } from "@/lib/server/session";

type Reply<T = object> = ({ ok: true } & T) | { ok: false; code: string; message: string; field?: string };

const users = () => {
  const list: { role: Role; logins: string[]; password: string }[] = [
    { role: "owner", logins: [process.env.OWNER_LOGIN ?? "owner@chandni.demo", "9876543210"], password: process.env.OWNER_PASSWORD ?? "owner123" },
    { role: "brother", logins: [process.env.BROTHER_LOGIN ?? "brother@chandni.demo", "9876543211"], password: process.env.BROTHER_PASSWORD ?? "brother123" },
  ];
  // The built-in demo credentials must never open a non-demo deployment.
  return DEMO_MODE ? list : list.filter((u) => process.env[`${u.role.toUpperCase()}_LOGIN`] && process.env[`${u.role.toUpperCase()}_PASSWORD`]).map((u) => ({ ...u, logins: [u.logins[0]] }));
};
const loginSchema = z.object({ login: z.string().trim().toLowerCase().min(1).max(100), password: z.string().min(1).max(100), remember: z.boolean() });

export async function login(input: unknown): Promise<Reply> {
  const p = loginSchema.safeParse(input);
  if (!p.success) return { ok: false, code: "INVALID", message: "Enter your email or mobile number and password." };
  const user = users().find((u) => u.logins.includes(p.data.login.replace(/^\+91\s*/, "")));
  if (!safeEqual(user?.password ?? "", p.data.password) || !user) return { ok: false, code: "INVALID", message: "Incorrect email/mobile or password." };
  if (!(await startSession(user.role, p.data.remember))) return { ok: false, code: "FORBIDDEN", message: "This account has been disabled by the Owner." };
  return { ok: true };
}
export async function logout() { await endSession(); }
export async function switchDemoUser(role: unknown): Promise<Reply> {
  if (!DEMO_MODE || (role !== "owner" && role !== "brother") || !(await getSession())) return { ok: false, code: "FORBIDDEN", message: "Account switching is available only in demo mode." };
  if (!(await startSession(role, false))) return { ok: false, code: "FORBIDDEN", message: "The Brother account is disabled. Enable it in Settings → Users." };
  return { ok: true };
}
export async function currentSession(): Promise<Session | null> { return getSession(); }

export async function saveAccess(permissions: unknown, enabled: unknown): Promise<Reply> {
  if ((await getSession())?.role !== "owner") return { ok: false, code: "FORBIDDEN", message: "Only the Owner can change permissions." };
  const p = z.object({ permissions: z.array(z.enum(ALL_PERMISSIONS as [Permission, ...Permission[]])), enabled: z.boolean() }).safeParse({ permissions, enabled });
  if (!p.success) return { ok: false, code: "INVALID", message: "Invalid permissions." };
  await setAccess(p.data.permissions, p.data.enabled);
  return { ok: true };
}

/**
 * Server gate for every write: verifies the session, checks permission and
 * re-validates the whole command. The client applies only what comes back.
 * With Supabase configured, this is where the posting RPC is called instead.
 */
export async function authorizeCommand(raw: unknown): Promise<Reply<{ command: Command; role: Role; permissions: Permission[]; now: string }>> {
  const s = await getSession();
  if (!s) return { ok: false, code: "UNAUTHENTICATED", message: "Your session has ended. Please sign in again." };
  const p = commandSchema.safeParse(raw);
  if (!p.success) return { ok: false, code: "INVALID", message: p.error.issues[0].message, field: p.error.issues[0].path.join(".") };
  const need = permissionFor(p.data.type);
  if (need && !s.permissions.includes(need)) return { ok: false, code: "FORBIDDEN", message: `You do not have permission: ${PERMISSIONS[need].label}. Ask the Owner to enable it.` };
  return { ok: true, command: p.data, role: s.role, permissions: s.permissions, now: new Date().toISOString() };
}
