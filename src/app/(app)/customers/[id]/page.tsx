"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ClipboardList, FileText, Gem, MoreHorizontal, Package, Pencil, Scale, Wallet } from "lucide-react";
import { Button, Menu, Tabs } from "@/components/ui";
import { openForm } from "@/components/forms/core";
import { Card, Empty, Figure, PageHeader, PartyBalance, Row, SampleTag, Status } from "@/components/shared/bits";
import { LedgerView, MEANING } from "@/components/views/ledger-view";
import { OrderTable } from "@/components/views/order-table";
import { StatementTable } from "@/components/views/statement-table";
import { TxnTable } from "@/components/views/txn-table";
import { fmtG, fmtINR } from "@/lib/domain/decimal";
import { customerSummary, isActive } from "@/lib/domain/selectors";
import { useDb } from "@/lib/store";
import { fmtDate } from "@/lib/utils";

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>(), db = useDb(), router = useRouter(), [tab, setTab] = React.useState("overview"), [book, setBook] = React.useState("gold");
  const c = db.customers.find((x) => x.id === id);
  if (!c) return <Empty title="Customer not found" action={<Link className="text-gold-deep underline" href="/customers">Back to customers</Link>}>This account may belong to data that has been reset.</Empty>;
  const s = customerSummary(db, id), txns = db.txns.filter((t) => t.customerId === id && !t.karigarId);
  const gold = txns.filter((t) => t.postings.some((p) => p.account === "customer_gold")), cash = txns.filter((t) => t.postings.some((p) => p.account === "customer_cash"));
  const statements = db.statements.filter((x) => x.partyId === id), hasOpening = txns.some((t) => t.type === "opening" && isActive(t)), props = { customerId: id };
  const goldAdj = s.gold.minus(s.openingGold).minus(s.undelivered).minus(s.delivered).plus(s.deposited).minus(s.settled), cashAdj = s.cash.minus(s.openingCash).minus(s.charges).minus(s.paid).plus(s.received);
  return (
    <>
      <PageHeader back={{ href: "/customers", label: "Customers" }} title={<span className="flex flex-wrap items-center gap-2.5">{c.name}<Status value={c.status} />{c.sample && <SampleTag />}</span>}
        description={<span className="num">{c.code} · {c.mobile}{c.address && <span className="whitespace-normal"> · {c.address}</span>}</span>}
        actions={<>
          <Button onClick={() => router.push(`/orders/new?customer=${id}`)}><ClipboardList />New order</Button>
          <Button variant="outline" onClick={() => openForm("deposit", props)}><Gem />Gold deposit</Button>
          <Button variant="outline" onClick={() => openForm("customerCash", props)}><Wallet />Cash entry</Button>
          <Button variant="outline" onClick={() => openForm("statement", { partyType: "customer", partyId: id })}><FileText />Statement</Button>
          <Menu trigger={<Button variant="outline" size="icon" aria-label="More actions"><MoreHorizontal /></Button>} items={[
            { label: "Record delivery", icon: <Package />, onSelect: () => openForm("delivery", props) }, { label: "Settle gold in cash", icon: <Scale />, onSelect: () => openForm("settle", props) },
            { label: "Edit details", icon: <Pencil />, onSelect: () => openForm("customer", { id }) }, { label: "Set opening balance", icon: <Scale />, disabled: hasOpening, onSelect: () => openForm("opening", { partyType: "customer", partyId: id }) }]} />
        </>} />
      <Card className="mb-5"><dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-6">
        <div className="col-span-2 border-l-2 border-gold pl-3"><Figure label="Current fine gold balance" value={<PartyBalance value={s.gold} unit="gold" className="text-xl" />} note={s.gold.isZero() ? "Account is settled" : s.gold.gt(0) ? `${c.name} still has to give this gold` : "Shop is holding this for the customer"} /></div>
        <div className="col-span-2 border-l-2 border-gold pl-3"><Figure label="Current cash balance" value={<PartyBalance value={s.cash} unit="cash" credit={s.cashCredit} className="text-xl" />} note={s.cash.isZero() ? "Account is settled" : s.cash.gt(0) ? "Customer has to pay" : s.cashCredit === "advance" ? "Advance held by the shop" : "Shop has to pay this"} /></div>
        <Figure label="Orders" value={s.orders.length} note={`${s.orders.filter((o) => o.status !== "Delivered" && o.status !== "Cancelled").length} open`} /><Figure label="Last transaction" value={fmtDate(s.lastDate)} />
      </dl></Card>
      <Tabs label="Customer account" value={tab} onChange={setTab} tabs={[{ id: "overview", label: "Overview" }, { id: "orders", label: "Orders", count: s.orders.length }, { id: "gold", label: "Gold transactions", count: gold.length }, { id: "cash", label: "Cash transactions", count: cash.length }, { id: "ledger", label: "Ledger" }, { id: "documents", label: "Documents", count: statements.length }]}>
        {tab === "overview" && <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Fine gold account"><dl>
            <Row label="Opening balance" value={<PartyBalance value={s.openingGold} unit="gold" words={false} />} /><Row label="Total gold deposited" value={fmtG(s.deposited)} /><Row label="Total fine gold required" value={fmtG(s.required)} /><Row label="Total gold delivered" value={fmtG(s.delivered)} />
            <Row label="Ordered, not yet delivered" value={fmtG(s.undelivered)} />{!s.settled.isZero() && <Row label="Settled in cash" value={fmtG(s.settled.neg())} />}{!goldAdj.isZero() && <Row label="Adjustments" value={fmtG(goldAdj)} />}
            <Row strong label="Current balance" value={<PartyBalance value={s.gold} unit="gold" />} /></dl>
            <p className="mt-2 text-[12.5px] text-muted">Balance = opening + ordered but not delivered + delivered − deposited{!s.settled.isZero() && " − settled in cash"}.</p></Card>
          <Card title="Cash account"><dl>
            <Row label="Opening balance" value={<PartyBalance value={s.openingCash} unit="cash" words={false} />} /><Row label="Charges billed" value={fmtINR(s.charges)} /><Row label="Total cash received" value={fmtINR(s.received)} /><Row label="Total cash paid" value={fmtINR(s.paid)} />{!cashAdj.isZero() && <Row label="Adjustments" value={fmtINR(cashAdj)} />}
            <Row strong label="Current balance" value={<PartyBalance value={s.cash} unit="cash" credit={s.cashCredit} />} /></dl></Card>
          <Card title="Customer details" action={<Button size="sm" variant="ghost" onClick={() => openForm("customer", { id })}><Pencil />Edit</Button>}><dl>
            <Row label="Full name" value={c.name} /><Row label="Mobile" value={<a className="text-gold-deep hover:underline" href={`tel:+91${c.mobile}`}>{c.mobile}</a>} /><Row label="Address" value={<span className="whitespace-normal">{c.address || "—"}</span>} /><Row label="Customer ID" value={c.code} /><Row label="Account opened" value={fmtDate(c.openedOn)} /><Row label="Notes" value={<span className="whitespace-normal">{c.notes || "—"}</span>} /></dl></Card>
          <Card title="Latest entries" flush className="lg:col-span-3"><TxnTable rows={[...txns].sort((a, b) => b.seq - a.seq).slice(0, 6)} party={false} pageSize={6} /></Card>
        </div>}
        {tab === "orders" && <Card flush><OrderTable orders={s.orders} customer={false} /></Card>}
        {tab === "gold" && <Card title="Gold transactions" flush action={<span className="flex gap-2"><Button size="sm" variant="outline" onClick={() => openForm("delivery", props)}>Delivery</Button><Button size="sm" onClick={() => openForm("deposit", props)}>Deposit</Button></span>}><TxnTable rows={gold} party={false} cash={false} /></Card>}
        {tab === "cash" && <Card title="Cash transactions" flush action={<Button size="sm" onClick={() => openForm("customerCash", props)}>Cash entry</Button>}><TxnTable rows={cash} party={false} weights={false} /></Card>}
        {tab === "ledger" && <Card flush title={book === "gold" ? "Customer gold ledger" : "Customer cash ledger"} action={<span className="flex gap-1">{["gold", "cash"].map((b) => <Button key={b} size="sm" variant={book === b ? "primary" : "outline"} aria-pressed={book === b} onClick={() => setBook(b)}>{b === "gold" ? "Gold" : "Cash"}</Button>)}</span>}>
          <LedgerView key={book} title={`${c.name} ${book} ledger`} scope={{ account: book === "gold" ? "customer_gold" : "customer_cash", partyId: id }} meaning={MEANING.customer} /></Card>}
        {tab === "documents" && <Card title="Statements" flush action={<Button size="sm" onClick={() => openForm("statement", { partyType: "customer", partyId: id })}>Generate statement</Button>}><StatementTable rows={statements} party={false} /></Card>}
      </Tabs>
    </>
  );
}
