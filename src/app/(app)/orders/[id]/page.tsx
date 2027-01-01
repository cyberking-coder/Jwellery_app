"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Gem, Hammer, Package } from "lucide-react";
import { Button, Select } from "@/components/ui";
import { openForm } from "@/components/forms/core";
import { Card, Empty, Note, PageHeader, PartyBalance, Row, SampleTag, Status } from "@/components/shared/bits";
import { JobTable } from "@/components/views/job-table";
import { TxnTable } from "@/components/views/txn-table";
import { fmtG, fmtINR, fmtNum, fmtPct, sum } from "@/lib/domain/decimal";
import { EDITABLE_STATUSES } from "@/lib/domain/schemas";
import { customerSummary, isOpenOrder, itemProgress, jobs, orderAdvance, orderTotals } from "@/lib/domain/selectors";
import { useCan, useDb, useStore } from "@/lib/store";
import { cn, fmtDate } from "@/lib/utils";

export default function OrderPage() {
  const { id } = useParams<{ id: string }>(), db = useDb(), run = useStore((s) => s.run), can = useCan(), o = db.orders.find((x) => x.id === id);
  if (!o) return <Empty title="Order not found" action={<Link className="text-gold-deep underline" href="/orders">Back to orders</Link>}>It may belong to data that has been reset.</Empty>;
  const c = db.customers.find((x) => x.id === o.customerId)!, t = orderTotals(o.items), adv = orderAdvance(db, id), open = isOpenOrder(o), js = jobs(db).filter((j) => j.issue.orderId === id), s = customerSummary(db, c.id);
  const charged = sum(db.txns.filter((x) => x.orderId === id && x.type === "gold_delivery" && x.status === "posted").flatMap((x) => [x.meta?.makingCharges ?? 0, x.meta?.otherCharges ?? 0]));
  const setStatus = async (status: string) => { const r = await run({ type: "order.status", orderId: id, status: status as (typeof EDITABLE_STATUSES)[number] }); if (r.ok) toast.success(r.result.message); else toast.error(r.message); };
  const steps = [{ label: "Booked", done: true }, { label: "Gold with karigar", done: js.length > 0 }, { label: "Returned", done: js.some((j) => j.returns.length > 0) }, { label: "Verified", done: js.length > 0 && js.every((j) => j.status === "Reconciled") }, { label: "Delivered", done: o.status === "Delivered" }];
  return (
    <>
      <PageHeader back={{ href: "/orders", label: "Orders" }} title={<span className="flex flex-wrap items-center gap-2.5"><span className="num font-sans text-[26px] font-medium">{o.number}</span><Status value={o.status} />{o.sample && <SampleTag />}</span>}
        description={<><Link href={`/customers/${c.id}`} className="font-medium text-gold-deep hover:underline">{c.name}</Link> · Ordered {fmtDate(o.date)} · Due {fmtDate(o.expectedDelivery)}</>}
        actions={open && <><Button onClick={() => openForm("issue", { orderId: id })}><Hammer />Assign to karigar</Button><Button variant="outline" onClick={() => openForm("deposit", { customerId: c.id })}><Gem />Gold deposit</Button><Button variant="outline" onClick={() => openForm("delivery", { customerId: c.id, orderId: id })}><Package />Deliver</Button></>} />
      {o.status !== "Cancelled" && <ol className="mb-5 grid grid-cols-5 gap-1.5 text-[12.5px]">{steps.map((x) => <li key={x.label}><span className={cn("block h-1.5 rounded-full", x.done ? "bg-gold" : "bg-line")} /><span className={cn("mt-1 block", x.done ? "font-medium" : "text-muted")}>{x.label}<span className="sr-only">{x.done ? " (done)" : " (pending)"}</span></span></li>)}</ol>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_290px]">
        <div className="min-w-0 space-y-4">
          <Card title="Items" flush><div className="divide-y">{o.items.map((i) => { const p = itemProgress(db, o, i); return (
            <div key={i.id} className="px-4 py-3"><div className="flex flex-wrap items-baseline justify-between gap-2"><p><span className="font-medium">{i.name}</span> <span className="text-muted">{i.category}</span></p><p className="num text-muted">{fmtINR(i.amount)} estimate</p></div>
              {i.description && <p className="text-muted">{i.description}</p>}
              <dl className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-6">{[["Gross", fmtG(i.gross)], ["Purity", fmtPct(i.purity)], ["Fine gold", fmtG(i.fine)], ["Rate / g", fmtINR(i.rate)], ["Making", fmtINR(i.making)], ["Delivered", p.deliveredGross.isZero() ? "Not yet" : `${fmtNum(p.deliveredGross)} g`]].map(([k, v]) => <div key={k}><dt className="text-[12.5px] text-muted">{k}</dt><dd className="num font-medium">{v}</dd></div>)}</dl></div>); })}</div></Card>
          <Card title="Karigar work" flush action={open && <Button size="sm" variant="outline" onClick={() => openForm("issue", { orderId: id })}>Issue gold</Button>}>{js.length ? <JobTable rows={js} compact /> : <Empty title="Not assigned to a karigar yet">Issue gold against this order to start production.</Empty>}</Card>
          <Card title="Entries for this order" flush><TxnTable compact weights={false} rows={db.txns.filter((x) => x.orderId === id)} /></Card>
        </div>
        <div className="space-y-4">
          <Card title="Summary"><dl><Row label="Total gross weight" value={fmtG(t.gross)} /><Row label="Total fine gold required" value={fmtG(t.fine)} /><Row strong label="Estimated amount" value={fmtINR(t.amount)} /><Row label="Advance received" value={fmtINR(adv)} /><Row strong label="Pending amount" value={fmtINR(t.amount.minus(adv))} />{!charged.isZero() && <Row label="Billed on delivery" value={fmtINR(charged)} />}</dl>
            <p className="mt-2 text-[12.5px] text-muted">Estimate includes gold value. Only making and other charges are billed in cash.</p></Card>
          <Card title={`${c.name}'s balances`}><dl><Row label="Fine gold" value={<PartyBalance value={s.gold} unit="gold" />} /><Row label="Cash" value={<PartyBalance value={s.cash} unit="cash" credit={s.cashCredit} />} /></dl></Card>
          {open && <Card title="Manage order"><label className="mb-1 block text-[13px] font-medium" htmlFor="st">Order status</label><Select id="st" value={o.status} disabled={!can("orders")} onChange={(e) => void setStatus(e.target.value)}>{EDITABLE_STATUSES.map((x) => <option key={x}>{x}</option>)}</Select><p className="mt-1 text-[12.5px] text-muted">Changes on its own when gold is issued, returned or delivered.</p><Button variant="outline" className="mt-3 w-full text-due" onClick={() => openForm("cancelOrder", { orderId: id })}>Cancel order</Button></Card>}
          {o.notes && <Note tone="plain">{o.notes}</Note>}
        </div>
      </div>
    </>
  );
}
