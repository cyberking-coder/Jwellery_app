"use client";
import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { login } from "@/app/actions";
import { Button, Checkbox, Input } from "@/components/ui";
import { Note } from "@/components/shared/bits";
import { announcePlace } from "@/lib/place";
import { syncFrameAddress } from "@/lib/view";
import { PhoneViewButton } from "@/components/shared/phone-view-button";
import { Gem } from "@/components/shared/brand";

export function LoginForm({ demo }: { demo: boolean }) {
  React.useEffect(() => { syncFrameAddress(); announcePlace({ path: "/login", form: "", tab: "", sheet: "" }); }, []);
  const [v, setV] = React.useState({ login: "", password: "", remember: false }), [show, setShow] = React.useState(false), [error, setError] = React.useState(""), [busy, setBusy] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try { const r = await login(v); if (r.ok) { location.assign("/"); return; } setError(r.message); } catch { setError("Could not reach the server. Check your connection."); }
    setBusy(false);
  };
  return (
    <main className="relative grid min-h-dvh place-items-center px-4 py-10">
      <PhoneViewButton className="absolute right-4 top-4" />
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Gem className="mx-auto size-12 text-gold" />
          <h1 className="mt-3 font-display text-[28px] uppercase leading-tight tracking-[.08em]">Chandni Jewellers</h1>
          <p className="text-muted">Jewellery Business Management System</p>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-paper p-6">
          <div><label htmlFor="login" className="mb-1 block text-[13px] font-medium">Email or mobile number</label><Input id="login" autoComplete="username" autoCapitalize="none" required value={v.login} onChange={(e) => setV({ ...v, login: e.target.value })} /></div>
          <div><label htmlFor="password" className="mb-1 block text-[13px] font-medium">Password</label>
            <div className="relative"><Input id="password" type={show ? "text" : "password"} autoComplete="current-password" required className="pr-11" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} />
              <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)} className="absolute right-0 top-0 grid size-10 place-items-center text-muted hover:text-ink">{show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div></div>
          <Checkbox label="Remember me for 30 days" checked={v.remember} onCheckedChange={(c) => setV({ ...v, remember: c === true })} />
          {error && <div role="alert"><Note tone="due">{error}</Note></div>}
          <Button type="submit" loading={busy} className="h-12 w-full">Log in</Button>
        </form>
        {demo && <div className="mt-4 rounded-xl border border-dashed border-line-strong p-4 text-[13px]">
          <p className="mb-2 text-muted">Demo accounts. Select one to fill the form.</p>
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant="outline" onClick={() => setV({ ...v, login: "owner@chandni.demo", password: "owner123" })}>Owner</Button>
            <Button size="sm" variant="outline" onClick={() => setV({ ...v, login: "brother@chandni.demo", password: "brother123" })}>Owner&apos;s Brother</Button>
          </div>
        </div>}
      </div>
    </main>
  );
}
