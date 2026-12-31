"use client";
import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight, ClipboardList } from "lucide-react";
import { openForm } from "@/components/forms/core";
import { Card, Empty, ListItem, SampleTag, Status } from "@/components/shared/bits";
import { MODULES, Tile, tileStyle } from "@/components/views/shell";
import { TxnTable } from "@/components/views/txn-table";
import { fmtG, fmtINR } from "@/lib/domain/decimal";
import { dashboard, isActive, isOpenOrder, jobs, partyName } from "@/lib/domain/selectors";
import { todayISO, useDb, useSession } from "@/lib/store";
import { fmtDate } from "@/lib/utils";

const All = ({ href }: { href: string }) => <Link href={href} className="-mr-2 inline-flex min-h-11 items-center px-2 text-[13px] text-gold-deep">See all<ChevronRight className="size-4" /></Link>;
const Small = ({ label, value }: { label: string; value: string }) => <div className="min-w-0"><dt className="text-[12px] leading-tight text-[#b9b2a2]">{label}</dt><dd className="num mt-1 font-medium">{value}</dd></div>;

/** Home screen of the phone layout. Same figures as the desktop dashboard. */
export function HomePhone() {
  const db = useDb(), session = useSession(), d = React.useMemo(() => dashboard(db), [db]), today = todayISO();
  const name = session.role === "owner" ? db.settings.ownerName : db.settings.brotherName, sample = db.txns.some((t) => t.sample && isActive(t));
  const due = db.orders.filter(isOpenOrder).sort((a, b) => a.expectedDelivery.localeCompare(b.expectedDelivery)).slice(0, 4);
  const waiting = jobs(db).filter((j) => j.status !== "Reconciled").sort((a, b) => a.issue.meta!.expectedReturn!.localeCompare(b.issue.meta!.expectedReturn!)).slice(0, 4);
  const recent = [...db.txns].sort((a, b) => b.seq - a.seq).slice(0, 5);
  return (
    <div className="space-y-4">
      <header><p className="flex items-center gap-2 text-[13px] text-muted">{fmtDate(today)}{sample && <SampleTag />}</p><h1 className="font-display text-[26px] leading-tight">Namaste, {name}</h1></header>
      <section aria-label="Gold account" className="rounded-3xl bg-ink p-5 text-white">
        <Link href="/customers" className="block"><p className="text-[13px] text-[#cfc8b8]">Customer gold to receive</p><p className="num mt-0.5 text-[34px] font-medium leading-tight text-[#e3c587]">{fmtG(d.goldDue)}</p></Link>
        <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-white/15 pt-4"><Small label="With karigars" value={fmtG(d.karigarPending)} /><Small label="Shop fine gold" value={fmtG(d.gold.current)} /><Small label="Shop silver" value={fmtG(d.silver.current)} /></dl>
      </section>
      <section aria-label="Cash account" className="grid grid-cols-2 divide-x rounded-2xl border bg-paper py-3.5">
        <div className="px-4"><p className="text-[13px] text-muted">Cash to receive</p><p className={`num text-lg font-medium ${d.cashDue.isZero() ? "" : "text-due"}`}>{fmtINR(d.cashDue)}</p></div>
        <div className="px-4"><p className="text-[13px] text-muted">To pay karigars</p><p className="num text-lg font-medium">{fmtINR(d.karigarPayable)}</p></div>
      </section>
      {d.toVerify > 0 && <Link href="/jobs?show=verify" className="flex items-center gap-3 rounded-2xl bg-wait-wash px-4 py-3 text-wait"><AlertTriangle className="size-5 shrink-0" /><span className="flex-1 text-[13.5px] leading-snug">{d.toVerify} karigar return{d.toVerify > 1 ? "s" : ""} with a gold difference to verify</span><ChevronRight className="size-5" /></Link>}
      <nav aria-label="All sections" className="grid grid-cols-4 gap-y-2">{MODULES.filter((m) => !["/customers", "/orders", "/karigars"].includes(m.href)).map((n) => <Link key={n.href} href={n.href} className={tileStyle}><Tile icon={<n.icon />} label={n.label} /></Link>)}</nav>
      <Card title="Deliveries due" flush action={<All href="/orders" />}>
        {!due.length ? <Empty title="No deliveries pending" /> : <ul className="divide-y">{due.map((o) => { const who = db.customers.find((c) => c.id === o.customerId)?.name ?? "", late = o.expectedDelivery < today; return <li key={o.id}><Link href={`/orders/${o.id}`} className="block px-4 py-3 active:bg-sand"><ListItem name={who} avatar={<ClipboardList />} title={who} sub={o.items.map((i) => i.name).join(", ")} value={<Status value={o.status} />} note={<span className={late ? "text-due" : ""}>{late ? "Overdue " : ""}{fmtDate(o.expectedDelivery)}</span>} /></Link></li>; })}</ul>}
      </Card>
      <Card title="Gold with karigars" flush action={<All href="/jobs" />}>
        {!waiting.length ? <Empty title="No gold is out with karigars" /> : <ul className="divide-y">{waiting.map((j) => { const check = j.status === "To verify", late = !check && j.issue.meta!.expectedReturn! < today; return <li key={j.issue.id}><button type="button" onClick={() => openForm(check ? "reconcile" : "return", { issueId: j.issue.id })} className="block w-full px-4 py-3 text-left active:bg-sand"><ListItem name={partyName(db, j.issue)} title={partyName(db, j.issue)} sub={j.issue.meta?.itemName} value={check ? <Status value="To verify" /> : fmtG(j.pending)} note={check ? `${j.difference.gt(0) ? "+" : ""}${fmtG(j.difference)}` : <span className={late ? "text-due" : ""}>{late ? "Overdue " : "Due "}{fmtDate(j.issue.meta!.expectedReturn!)}</span>} /></button></li>; })}</ul>}
      </Card>
      <Card title="Recent entries" flush action={<All href="/transactions" />}><TxnTable rows={recent} compact pageSize={5} /></Card>
    </div>
  );
}
