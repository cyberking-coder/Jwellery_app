"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, Pencil } from "lucide-react";
import { Button, Select } from "@/components/ui";
import { openForm } from "@/components/forms/core";
import { quickActions } from "@/components/views/shell";
import { HomePhone } from "@/components/views/home-phone";
import { usePhone } from "@/lib/view";
import { Badge, Card, Empty, Figure, Note, PageHeader, Status } from "@/components/shared/bits";
import { dec, fmtG, fmtINR, fmtNum } from "@/lib/domain/decimal";
import { dashboard, isActive, isOpenOrder, jobs, monthly, orderTotals, partyName, TXN_LABEL } from "@/lib/domain/selectors";
import { todayISO, useDb } from "@/lib/store";
import { fmtDate } from "@/lib/utils";

const More = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] text-gold-deep hover:underline">{children}<ArrowRight className="size-3.5" /></Link>;
const DEPOSIT = "#A67C2E", DELIVER = "#1878AB";

function Activity() {
  const db = useDb(), [mode, setMode] = React.useState("gold"), [table, setTable] = React.useState(false), data = monthly(db, todayISO());
  const gold = mode === "gold", series = gold ? [{ key: "deposited", label: "Gold deposited", color: DEPOSIT }, { key: "delivered", label: "Gold delivered", color: DELIVER }] : [{ key: "received", label: "Cash received", color: DEPOSIT }];
  const show = (v: number) => (gold ? fmtG(v) : fmtINR(v));
  return (
    <Card title="Monthly business activity" className="xl:col-span-2" action={<div className="flex gap-2"><Select aria-label="Measure" value={mode} onChange={(e) => setMode(e.target.value)} className="w-40"><option value="gold">Gold (fine g)</option><option value="cash">Cash (₹)</option></Select><Button variant="outline" onClick={() => setTable(!table)}>{table ? "Chart" : "Table"}</Button></div>}>
      {table ? <table className="w-full"><thead><tr className="border-b text-left text-[13px] text-muted"><th className="py-2 font-medium">Month</th><th className="py-2 text-right font-medium">Orders</th>{series.map((s) => <th key={s.key} className="py-2 text-right font-medium">{s.label}</th>)}</tr></thead>
        <tbody>{data.map((d) => <tr key={d.key} className="border-b last:border-0"><td className="py-2">{d.label}</td><td className="num py-2 text-right">{d.orders}</td>{series.map((s) => <td key={s.key} className="num py-2 text-right">{show(d[s.key as "deposited"])}</td>)}</tr>)}</tbody></table> : <>
        {series.length > 1 && <ul className="mb-2 flex gap-4 text-[13px]">{series.map((s) => <li key={s.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</li>)}</ul>}
        <div className="h-60" role="img" aria-label="Monthly activity for the last six months. Use the Table button for the figures.">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barGap={2} accessibilityLayer>
              <CartesianGrid vertical={false} stroke="#EEE9DD" /><XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "#D6CDB9" }} tick={{ fill: "#6b665c", fontSize: 12 }} />
              <YAxis width={gold ? 40 : 48} tickLine={false} axisLine={false} tick={{ fill: "#6b665c", fontSize: 12 }} tickFormatter={(v: number) => (gold ? `${v}` : v >= 1000 ? `${v / 1000}K` : `${v}`)} />
              <Tooltip cursor={{ fill: "#F8F7F3" }} content={({ active, payload, label }) => active && payload?.length ? <div className="rounded-lg border bg-paper px-3 py-2 text-[13px] shadow-lg"><p className="font-medium">{label}</p>{payload.map((p) => <p key={String(p.dataKey)} className="num flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: p.color }} />{series.find((s) => s.key === p.dataKey)?.label}: {show(Number(p.value))}</p>)}<p className="text-muted">{payload[0].payload.orders} orders</p></div> : null} />
              {series.map((s) => <Bar key={s.key} dataKey={s.key} fill={s.color} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />)}
            </BarChart>
          </ResponsiveContainer>
        </div></>}
    </Card>
  );
}

export default function DashboardPage() { return usePhone() ? <HomePhone /> : <Dashboard />; }
function Dashboard() {
  const db = useDb(), router = useRouter(), d = React.useMemo(() => dashboard(db), [db]), today = todayISO();
  const recent = [...db.txns].sort((a, b) => b.seq - a.seq).slice(0, 7), orders = [...db.orders].sort((a, b) => (b.createdAt + b.number).localeCompare(a.createdAt + a.number)).slice(0, 5);
  const due = db.orders.filter(isOpenOrder).sort((a, b) => a.expectedDelivery.localeCompare(b.expectedDelivery)).slice(0, 5);
  const waiting = jobs(db).filter((j) => j.status !== "Reconciled").sort((a, b) => a.issue.meta!.expectedReturn!.localeCompare(b.issue.meta!.expectedReturn!));
  const rates = db.settings.rateHistory, prev = rates.at(-2), change = prev ? dec(db.settings.goldRate).minus(prev.gold) : dec(0);
  const name = (id: string) => db.customers.find((c) => c.id === id)?.name;
  const sample = db.txns.some((t) => t.sample && isActive(t));
  return (
    <>
      <PageHeader title="Dashboard" description={<span className="flex flex-wrap items-center gap-2">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}{sample && <Badge>Sample data for demonstration</Badge>}</span>} />
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {quickActions((h) => router.push(h)).filter((a) => !/delivery|cash|payment/i.test(a.label)).map((a) => <Button key={a.label} variant="outline" size="sm" onClick={a.onSelect}>{a.icon}{a.label}</Button>)}
      </div>
      {d.toVerify > 0 && <Note tone="wait" className="mb-4 items-center"><span className="flex flex-wrap items-center justify-between gap-2"><span>{d.toVerify} karigar return{d.toVerify > 1 ? "s have" : " has"} a fine gold difference waiting for verification.</span><Link className="font-medium underline underline-offset-2" href="/jobs?show=verify">Review now</Link></span></Note>}

      <Card title="Gold account" className="mb-4" action={<More href="/stock">Stock</More>}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-3 xl:grid-cols-6">
          <Figure label="Customer gold to receive" value={fmtG(d.goldDue)} tone={d.goldDue.isZero() ? undefined : "due"} note={d.goldHeld.isZero() ? "Fine gold" : `${fmtG(d.goldHeld)} to give`} />
          <Figure label="Pending from karigars" value={fmtG(d.karigarPending)} tone={d.karigarPending.isZero() ? "ok" : "wait"} note={d.karigarExcess.isZero() ? "Fine gold" : `${fmtG(d.karigarExcess)} excess returned`} />
          <Figure label="Issued to karigars" value={fmtG(d.issued)} note="Total, all time" /><Figure label="Returned by karigars" value={fmtG(d.returned)} note="Total, all time" />
          <Figure label="Shop fine gold" value={fmtG(d.gold.current)} note={`${fmtG(d.gold.finished)} in ornaments`} /><Figure label="Shop silver" value={fmtG(d.silver.current)} note="Fine silver" />
        </dl>
      </Card>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card title="Cash account" action={<More href="/ledgers?view=cash_book">Cash book</More>}>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
            <Figure label="Customer cash to receive" value={fmtINR(d.cashDue)} tone={d.cashDue.isZero() ? undefined : "due"} note={d.cashAdvance.isZero() ? undefined : `${fmtINR(d.cashAdvance)} advance held`} />
            <Figure label="Paid to karigars" value={fmtINR(d.karigarPaid)} note={d.karigarPayable.isZero() ? "Nothing payable" : `${fmtINR(d.karigarPayable)} still payable`} />
            <Figure label="Total cash received" value={fmtINR(d.received)} tone="ok" /><Figure label="Total cash paid" value={fmtINR(d.paid)} />
          </dl>
        </Card>
        <Card title="Business" action={<More href="/orders">Orders</More>}>
          <dl className="grid grid-cols-3 gap-x-6 gap-y-5">
            <Figure label="Customers" value={d.customers} note={`${d.activeCustomers} active`} /><Figure label="Karigars" value={d.karigars} /><Figure label="Active orders" value={d.activeOrders} />
            <Figure label="Pending orders" value={d.pendingOrders} note="New or gold pending" tone={d.pendingOrders ? "wait" : undefined} /><Figure label="Completed" value={d.completedOrders} tone="ok" /><Figure label="To verify" value={d.toVerify} tone={d.toVerify ? "wait" : undefined} />
          </dl>
        </Card>
      </div>
      <div className="mb-4 grid gap-4 xl:grid-cols-3">
        <Activity />
        <Card title="Gold rate overview" action={<Link href="/settings?tab=rates" className="inline-flex items-center gap-1 text-[13px] text-gold-deep hover:underline"><Pencil className="size-3.5" />Update</Link>}>
          <p className="num text-2xl font-medium">{fmtINR(db.settings.goldRate)}<span className="text-sm font-normal text-muted"> per g, fine</span></p>
          <p className="text-[13px] text-muted">{change.isZero() ? "No change from the last entry" : `${change.gt(0) ? "Up" : "Down"} ${fmtINR(change.abs())} from the last entry`}. Rate entered by you, not a live market feed.</p>
          <table className="mt-3 w-full"><tbody>
            {db.settings.purities.filter((p) => !dec(p).eq(100)).slice(0, 5).map((p) => <tr key={p} className="border-t"><td className="py-1.5 text-muted">{p}% gold</td><td className="num py-1.5 text-right">{fmtINR(dec(db.settings.goldRate).times(p).div(100).toDecimalPlaces(0))}</td></tr>)}
            <tr className="border-t"><td className="py-1.5 text-muted">Silver</td><td className="num py-1.5 text-right">{fmtINR(db.settings.silverRate)}</td></tr>
          </tbody></table>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Pending customer deliveries" flush action={<More href="/orders">All orders</More>}>
          {!due.length ? <Empty title="No deliveries pending" /> : <ul className="divide-y">{due.map((o) => <li key={o.id}><Link href={`/orders/${o.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-gold-wash/60"><span className="min-w-0"><span className="font-medium">{name(o.customerId)}</span> <span className="text-muted">{o.number}</span><span className="block truncate text-[13px] text-muted">{o.items.map((i) => i.name).join(", ")}</span></span><span className="shrink-0 text-right"><Status value={o.status} /><span className={`num block text-[13px] ${o.expectedDelivery < today ? "text-due" : "text-muted"}`}>{o.expectedDelivery < today ? "Overdue " : "Due "}{fmtDate(o.expectedDelivery)}</span></span></Link></li>)}</ul>}
        </Card>
        <Card title="Pending karigar returns" flush action={<More href="/jobs">All jobs</More>}>
          {!waiting.length ? <Empty title="No gold is out with karigars" /> : <ul className="divide-y">{waiting.map((j) => { const late = j.status !== "To verify" && j.issue.meta!.expectedReturn! < today; return (
            <li key={j.issue.id}><button onClick={() => (j.status === "To verify" ? openForm("reconcile", { issueId: j.issue.id }) : openForm("return", { issueId: j.issue.id }))} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-gold-wash/60">
              <span className="min-w-0"><span className="font-medium">{partyName(db, j.issue)}</span> <span className="num text-muted">{j.status === "To verify" ? `${j.difference.gt(0) ? "+" : ""}${fmtG(j.difference)} difference` : `${fmtG(j.pending)} pending`}</span><span className="block truncate text-[13px] text-muted">{j.issue.meta?.itemName}</span></span>
              <span className="shrink-0 text-right"><Status value={j.status} /><span className={`num block text-[13px] ${late ? "text-due" : "text-muted"}`}>{j.status === "To verify" ? "Tap to verify" : `${late ? "Overdue" : "Due"} ${fmtDate(j.issue.meta!.expectedReturn!)}`}</span></span></button></li>); })}</ul>}
        </Card>
        <Card title="Recent transactions" flush action={<More href="/transactions">All entries</More>}>
          <ul className="divide-y">{recent.map((t) => <li key={t.id}><button onClick={() => openForm("txn", { txnId: t.id })} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-gold-wash/60"><span className="min-w-0"><span className="font-medium">{partyName(db, t)}</span> <span className="text-muted">{TXN_LABEL[t.type]}</span><span className="num block text-[13px] text-muted">{t.number} · {fmtDate(t.date)}{t.status === "reversed" && " · reversed"}</span></span><span className="num shrink-0 text-right">{t.cash ? fmtINR(t.cash.amount) : t.weight ? fmtG(t.weight.fine) : t.type === "order_booking" ? fmtG(t.postings[0]?.amount ?? 0) : ""}</span></button></li>)}</ul>
        </Card>
        <Card title="Recent customer orders" flush action={<Button size="sm" variant="outline" onClick={() => router.push("/orders/new")}>New order</Button>}>
          <ul className="divide-y">{orders.map((o) => { const t = orderTotals(o.items); return <li key={o.id}><Link href={`/orders/${o.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-gold-wash/60"><span className="min-w-0"><span className="font-medium">{name(o.customerId)}</span> <span className="text-muted">{o.number}</span><span className="num block truncate text-[13px] text-muted">{fmtNum(t.gross)} g gross, {fmtG(t.fine)} fine</span></span><Status value={o.status} /></Link></li>; })}</ul>
        </Card>
      </div>
    </>
  );
}
