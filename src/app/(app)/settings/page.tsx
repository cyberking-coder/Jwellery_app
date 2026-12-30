"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, RotateCcw, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { saveAccess } from "@/app/actions";
import { Button, Checkbox, Confirm, Input, Switch, Tabs } from "@/components/ui";
import { F, useCommandForm, type FormApi } from "@/components/forms/core";
import { RulesFields } from "@/components/forms/karigar-forms";
import { DataTable } from "@/components/shared/data-table";
import { Badge, Card, Empty, Note, PageHeader, Row } from "@/components/shared/bits";
import { Logo } from "@/components/shared/brand";
import { parseDatabase } from "@/lib/data/repository";
import { dec, fmtINR } from "@/lib/domain/decimal";
import { ALL_PERMISSIONS, PERMISSIONS, type Permission } from "@/lib/domain/permissions";
import { emptyDatabase, seedDatabase } from "@/lib/domain/seed";
import type { Database } from "@/lib/domain/types";
import { todayISO, useCan, useDb, useSession, useStore } from "@/lib/store";
import { fmtDate, fmtDateTime, saveBlob } from "@/lib/utils";

function Save<T extends object>({ f, children }: { f: FormApi<T>; children: React.ReactNode }) {
  const can = useCan();
  return <form noValidate onSubmit={(e) => { e.preventDefault(); f.submit(); }}><fieldset disabled={!can("settings")} className="grid gap-4 sm:grid-cols-2">{children}</fieldset>{f.error && <Note tone="due" className="mt-3">{f.error}</Note>}<Button type="submit" className="mt-4" loading={f.pending} disabled={!can("settings")}>Save changes</Button></form>;
}
const patchErrors = <T extends object>(f: FormApi<T>): FormApi<T> => ({ ...f, errors: Object.fromEntries(Object.entries(f.errors).map(([k, v]) => [k.replace(/^patch\./, ""), v])) });
const usePatch = <T extends object>(init: T, map: (v: T) => object = (v) => v) => patchErrors(useCommandForm(init, (v) => ({ type: "settings.update", patch: map(v) }), () => {}));

function Shop() {
  const s = useDb().settings, f = usePatch({ shopName: s.shopName, tagline: s.tagline, blessing: s.blessing, address: s.address, phone: s.phone, gstin: s.gstin, logo: s.logo });
  const file = (e: React.ChangeEvent<HTMLInputElement>) => {
    const x = e.target.files?.[0]; e.target.value = ""; if (!x) return;
    if (!["image/png", "image/jpeg"].includes(x.type) || x.size > 200 * 1024) return toast.error("Use a PNG or JPG logo under 200 KB.");
    const r = new FileReader(); r.onload = () => f.set({ logo: String(r.result) }); r.readAsDataURL(x);
  };
  return <Card title="Shop details" className="max-w-3xl"><Save f={f}>
    <F f={f} name="shopName" label="Shop name" /><F f={f} name="tagline" label="Tagline" /><F f={f} name="blessing" label="Line above shop name on bills" /><F f={f} name="phone" label="Contact number" /><F f={f} name="address" label="Address" className="col-span-full" /><F f={f} name="gstin" label="GSTIN (optional)" />
    <div className="col-span-full"><p className="mb-1 text-[13px] font-medium">Shop logo</p><div className="flex flex-wrap items-center gap-3 rounded-lg border p-3"><Logo name={f.v.shopName} logo={f.v.logo} /><label className="ml-auto inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-line-strong px-3 text-[13px] font-medium hover:bg-sand focus-within:outline-2"><Upload className="size-4" />Choose image<input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={file} /></label>{f.v.logo && <Button size="sm" variant="ghost" onClick={() => f.set({ logo: "" })}>Use default</Button>}</div><p className="mt-1 text-[12.5px] text-muted">PNG or JPG under 200 KB. Save to apply it to the app and bills.</p></div>
  </Save></Card>;
}
function Rates() {
  const s = useDb().settings, can = useCan(), f = usePatch({ goldRate: s.goldRate, silverRate: s.silverRate }), p = usePatch({ purities: s.purities, add: "" }, (v) => ({ purities: v.purities }));
  const add = () => { const x = p.v.add.trim(); if (!/^\d{1,3}(\.\d{1,3})?$/.test(x) || dec(x).lte(0) || dec(x).gt(100)) return toast.error("Enter a purity between 0 and 100."); p.set({ purities: [...new Set([...p.v.purities, dec(x).toString()])], add: "" }); };
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    <Card title="Default gold and silver rate"><Save f={f}><F f={f} name="goldRate" label="Gold, fine, per gram (₹)" type="money" /><F f={f} name="silverRate" label="Silver, per gram (₹)" type="money" /></Save><p className="mt-3 text-[13px] text-muted">Used to pre-fill new orders. Existing orders keep their own rate.</p>
      <table className="mt-3 w-full"><thead><tr className="border-b text-left text-[13px] text-muted"><th className="py-1.5 font-medium">Date</th><th className="text-right font-medium">Gold</th><th className="text-right font-medium">Silver</th></tr></thead><tbody>{s.rateHistory.slice(-7).reverse().map((r) => <tr key={r.date} className="border-b last:border-0"><td className="num py-1.5">{fmtDate(r.date)}</td><td className="num text-right">{fmtINR(r.gold)}</td><td className="num text-right">{fmtINR(r.silver)}</td></tr>)}</tbody></table></Card>
    <Card title="Gold purity settings"><Save f={p}><div className="col-span-full"><ul className="flex flex-wrap gap-2">{p.v.purities.map((x) => <li key={x} className="num flex items-center gap-1 rounded-lg border bg-ivory py-1 pl-3 pr-1">{x}%<button type="button" aria-label={`Remove ${x}%`} className="grid size-7 place-items-center rounded text-muted hover:bg-sand" onClick={() => p.set({ purities: p.v.purities.filter((y) => y !== x) })}><X className="size-3.5" /></button></li>)}</ul>
      <div className="mt-3 flex gap-2"><Input aria-label="Add purity %" inputMode="decimal" placeholder="Add purity, e.g. 83.3" value={p.v.add} onChange={(e) => p.set({ add: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} /><Button variant="outline" disabled={!can("settings")} onClick={add}>Add</Button></div></div></Save><p className="mt-3 text-[13px] text-muted">These appear in every purity list. Any other purity can still be typed on an entry.</p></Card></div>;
}
function Rules() {
  const s = useDb().settings, f = usePatch({ defaultRules: s.defaultRules });
  return <Card title="Default karigar cutting rules" className="max-w-3xl"><p className="mb-3 text-muted">Applied to new karigars. Each karigar can have their own rule, and any single return can override it.</p><Save f={f}><RulesFields rules={f.v.defaultRules} onChange={(defaultRules) => f.set({ defaultRules })} errors={f.errors} prefix="defaultRules" /></Save></Card>;
}
function UsersTab() {
  const s = useDb().settings, ses = useSession(), router = useRouter(), owner = ses.role === "owner", names = usePatch({ ownerName: s.ownerName, brotherName: s.brotherName });
  const [perms, setPerms] = React.useState<Permission[]>(ses.brotherPermissions), [on, setOn] = React.useState(ses.brotherEnabled), [busy, setBusy] = React.useState(false), dirty = on !== ses.brotherEnabled || perms.length !== ses.brotherPermissions.length || perms.some((p) => !ses.brotherPermissions.includes(p));
  const save = async () => { setBusy(true); try { const r = await saveAccess(perms, on); if (r.ok) { toast.success("Permissions saved"); router.refresh(); } else toast.error(r.message); } catch { toast.error("Could not reach the server. Permissions were not changed."); } setBusy(false); };
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    <Card title="Authorized users"><ul className="mb-4 divide-y"><li className="flex items-center justify-between gap-3 py-2"><span><span className="font-medium">{s.ownerName}</span><span className="block text-[13px] text-muted">Full access, always</span></span><Badge tone="ok">Owner</Badge></li><li className="flex items-center justify-between gap-3 py-2"><span><span className="font-medium">{s.brotherName}</span><span className="block text-[13px] text-muted">{ses.brotherEnabled ? `${ses.brotherPermissions.length} of ${ALL_PERMISSIONS.length} permissions` : "Login disabled"}</span></span><Badge tone="info">Brother</Badge></li></ul>
      <Save f={names}><F f={names} name="ownerName" label="Owner's name" /><F f={names} name="brotherName" label="Brother's name" /></Save><p className="mt-3 text-[13px] text-muted">These names are recorded on new entries. Only these two people can log in; customers and karigars have no access.</p></Card>
    <Card title={`Permissions for ${s.brotherName}`} action={<span className="flex items-center gap-2 text-[13px]"><span id="lg">Login allowed</span><Switch aria-labelledby="lg" checked={on} disabled={!owner} onCheckedChange={setOn} /></span>}>
      {!owner && <Note tone="wait" className="mb-3">Only the Owner can change permissions.</Note>}
      <div className="space-y-3">{ALL_PERMISSIONS.map((p) => <Checkbox key={p} disabled={!owner || !on} checked={perms.includes(p)} onCheckedChange={(c) => setPerms(c === true ? [...perms, p] : perms.filter((x) => x !== p))} label={PERMISSIONS[p].label} hint={PERMISSIONS[p].hint} />)}</div>
      {owner && <Button className="mt-4" loading={busy} disabled={!dirty} onClick={() => void save()}>Save permissions</Button>}<p className="mt-3 text-[13px] text-muted">Both users can always view accounts and generate statements. Permissions are checked on the server for every entry.</p></Card></div>;
}
function Templates() {
  const s = useDb().settings, f = usePatch({ statementFooter: s.statementFooter, showRateOnPdf: s.showRateOnPdf, whatsappTemplate: s.whatsappTemplate });
  return <Card title="PDF and message templates" className="max-w-3xl"><Save f={f}><F f={f} name="statementFooter" label="Note at the foot of statements" className="col-span-full" /><Checkbox className="col-span-full" checked={f.v.showRateOnPdf} onCheckedChange={(c) => f.set({ showRateOnPdf: c === true })} label="Show gold rate and making charges on customer statements" /><F f={f} name="whatsappTemplate" label="WhatsApp message" type="area" hint="{name} and {shop} are filled in automatically." /></Save></Card>;
}
function Backup() {
  const db = useDb(), can = useCan(), run = useStore((s) => s.run), replace = useStore((s) => s.replace), [incoming, setIncoming] = React.useState<Database | null>(null), [confirm, setConfirm] = React.useState<"" | "sample" | "empty">("");
  const [status, setStatus] = React.useState<{ database: string; storage: string; whatsappApi: string } | null>(null);
  React.useEffect(() => { fetch("/api/status").then((r) => (r.ok ? r.json() : null)).then(setStatus).catch(() => setStatus(null)); }, []);
  const save = async () => { const r = await run({ type: "backup.mark" }); if (!r.ok) return toast.error(r.message); saveBlob(new Blob([JSON.stringify(useStore.getState().db)], { type: "application/json" }), `chandni-backup-${todayISO()}.json`); toast.success("Backup downloaded"); };
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => { const x = e.target.files?.[0]; e.target.value = ""; if (!x) return; const d = parseDatabase(await x.text()); if (d) setIncoming(d); else toast.error("This is not a valid Chandni Jewellers backup file."); };
  const swap = (d: Database, msg: string) => { try { replace(d); toast.success(msg); } catch { toast.error("The data could not be saved on this device."); } setIncoming(null); setConfirm(""); };
  const say = (v?: string) => (v === undefined ? "Checking…" : v === "credentials-found" ? "Credentials found, not in use yet" : v === "local" ? "This browser only" : "Not connected");
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    <Card title="Backup and restore"><p className="mb-3 text-muted">Last backup: {db.settings.lastBackupAt ? fmtDateTime(db.settings.lastBackupAt) : "never"}</p>
      <div className="flex flex-wrap gap-2"><Button disabled={!can("settings")} onClick={() => void save()}><Download />Download backup</Button><label className={`inline-flex h-10 items-center gap-2 rounded-lg border border-line-strong px-4 font-medium ${can("settings") ? "cursor-pointer hover:bg-sand" : "opacity-50"}`}><Upload className="size-4" />Restore from file<input disabled={!can("settings")} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void pick(e)} /></label></div>
      <Note tone="wait" className="mt-4">In this prototype the books are saved only in this browser on this device. The two brothers do not yet see each other&apos;s entries on separate phones. Clearing browser data erases them, so download a backup first.</Note></Card>
    <Card title="Where data is kept"><dl><Row label="Database" value={say(status?.database)} /><Row label="Files" value={say(status?.storage)} /><Row label="WhatsApp Business API" value={say(status?.whatsappApi)} /><Row label="Entries in the journal" value={db.txns.length} /></dl></Card>
    <Card title="Demo data" className="lg:col-span-2"><p className="mb-3 text-muted">Reload the sample accounts before a demonstration, or clear everything to try the app from the beginning.</p><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!can("settings")} onClick={() => setConfirm("sample")}><RotateCcw />Reset to sample data</Button><Button variant="outline" className="text-due" disabled={!can("settings")} onClick={() => setConfirm("empty")}>Start with empty books</Button></div></Card>
    <Confirm open={!!incoming} danger title="Restore this backup?" confirmLabel="Restore backup" onCancel={() => setIncoming(null)} onConfirm={() => swap(incoming!, "Backup restored")}>It contains {incoming?.customers.length} customers and {incoming?.txns.length} entries, and will replace the {db.txns.length} entries on this device.</Confirm>
    <Confirm open={!!confirm} danger title={confirm === "empty" ? "Clear all books?" : "Reset to sample data?"} confirmLabel={confirm === "empty" ? "Clear all books" : "Reset data"} onCancel={() => setConfirm("")} onConfirm={() => swap(confirm === "empty" ? { ...emptyDatabase(todayISO()), settings: db.settings } : seedDatabase(todayISO()), confirm === "empty" ? "Books cleared" : "Sample data loaded")}>All {db.txns.length} entries on this device will be replaced. Download a backup first if you may need them.</Confirm>
  </div>;
}
function Audit() {
  const db = useDb();
  return <Card title="Audit history" flush><DataTable caption="Audit history" rows={[...db.audit].reverse()} rowKey={(a) => a.id} search={(a) => `${a.user} ${a.action} ${a.detail}`} searchPlaceholder="Search history" empty={<Empty title="No activity yet" />} columns={[{ id: "at", header: "Date and time", cell: (a) => <span className="num text-muted">{fmtDateTime(a.at)}</span> }, { id: "user", header: "User", cell: (a) => a.user }, { id: "action", header: "Action", cell: (a) => <Badge tone={a.action === "Reversed" ? "due" : "plain"}>{a.action}</Badge> }, { id: "detail", header: "Details", mobile: "title", cell: (a) => a.detail }]} /></Card>;
}
const TABS = [{ id: "shop", label: "Shop details", C: Shop }, { id: "rates", label: "Rates and purity", C: Rates }, { id: "rules", label: "Cutting rules", C: Rules }, { id: "users", label: "Users and permissions", C: UsersTab }, { id: "templates", label: "PDF templates", C: Templates }, { id: "backup", label: "Backup", C: Backup }, { id: "audit", label: "Audit history", C: Audit }];
function Settings() {
  const q = useSearchParams(), can = useCan(), [tab, setTab] = React.useState(TABS.some((t) => t.id === q.get("tab")) ? q.get("tab")! : "shop"), role = useSession().role, C = TABS.find((t) => t.id === tab)!.C;
  return <><PageHeader title="Settings" />{!can("settings") && <Note tone="wait" className="mb-4">You can view settings. Changing them needs permission from the Owner.</Note>}<Tabs label="Settings" value={tab} onChange={setTab} tabs={TABS.map(({ id, label }) => ({ id, label }))}><C key={tab + role} /></Tabs></>;
}
export default function Page() { return <React.Suspense><Settings /></React.Suspense>; }
