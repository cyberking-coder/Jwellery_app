"use client";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeftRight, FileText, Hammer, HandCoins, MoreHorizontal, Pencil, Scale } from "lucide-react";
import { Button, Menu, Tabs } from "@/components/ui";
import { openForm } from "@/components/forms/core";
import { Card, Empty, Figure, Note, PageHeader, PartyBalance, Row, SampleTag, Status } from "@/components/shared/bits";
import { JobTable } from "@/components/views/job-table";
import { LedgerView, MEANING } from "@/components/views/ledger-view";
import { StatementTable } from "@/components/views/statement-table";
import { TxnTable } from "@/components/views/txn-table";
import { fmtG, fmtINR, sum } from "@/lib/domain/decimal";
import { describeRules, isActive, karigarSummary } from "@/lib/domain/selectors";
import { useDb } from "@/lib/store";
import { fmtDate } from "@/lib/utils";

export default function KarigarPage() {
  const { id } = useParams<{ id: string }>(), db = useDb(), [tab, setTab] = React.useState("overview"), [book, setBook] = React.useState("gold"), k = db.karigars.find((x) => x.id === id);
  if (!k) return <Empty title="Karigar not found" action={<Link className="text-gold-deep underline" href="/karigars">Back to karigars</Link>}>This account may belong to data that has been reset.</Empty>;
  const s = karigarSummary(db, id), txns = db.txns.filter((t) => t.karigarId === id), r = describeRules(k.rules), statements = db.statements.filter((x) => x.partyId === id), p = { karigarId: id };
  const gold = txns.filter((t) => t.postings.some((x) => x.account === "karigar_gold")), cash = txns.filter((t) => t.postings.some((x) => x.account === "karigar_cash"));
  const adjusted = s.net.minus(s.openingGold).minus(s.issued).plus(s.returned), diff = sum(s.jobs.filter((j) => j.status === "To verify" || j.status === "Reconciled").map((j) => j.difference));
  return (
    <>
      <PageHeader back={{ href: "/karigars", label: "Karigars" }} title={<span className="flex flex-wrap items-center gap-2.5">{k.name}<Status value={k.status} />{k.sample && <SampleTag />}</span>} description={<span className="num">{k.code} · {k.workType} · {k.mobile}</span>}
        actions={<><Button onClick={() => openForm("issue", p)}><Hammer />Issue gold</Button><Button variant="outline" onClick={() => openForm("return", p)}><ArrowLeftRight />Record return</Button><Button variant="outline" onClick={() => openForm("karigarCash", p)}><HandCoins />Payment</Button><Button variant="outline" onClick={() => openForm("statement", { partyType: "karigar", partyId: id })}><FileText />Statement</Button>
          <Menu trigger={<Button variant="outline" size="icon" aria-label="More actions"><MoreHorizontal /></Button>} items={[{ label: "Edit details and rules", icon: <Pencil />, onSelect: () => openForm("karigar", { id }) }, { label: "Set opening balance", icon: <Scale />, disabled: txns.some((t) => t.type === "opening" && isActive(t)), onSelect: () => openForm("opening", { partyType: "karigar", partyId: id }) }]} /></>} />
      {s.toVerify.map((j) => <Note key={j.issue.id} tone="wait" className="mb-3 items-center"><span className="flex flex-wrap items-center justify-between gap-2"><span>{j.issue.meta?.itemName}: <b className="num font-medium">{j.difference.gt(0) && "+"}{fmtG(j.difference)}</b> fine gold difference{!j.cutting.isZero() && <> and {fmtG(j.cutting)} cutting</>} to verify.</span><Button size="sm" variant="gold" onClick={() => openForm("reconcile", { issueId: j.issue.id })}>Verify</Button></span></Note>)}
      <Card className="mb-5"><dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-5">
        <div className="border-l-2 border-gold pl-3"><Figure label="Pending fine gold" value={fmtG(s.pending)} tone={s.pending.isZero() ? "ok" : "wait"} note="Still with karigar" /></div>
        <Figure label="Excess returned" value={fmtG(s.excess)} note={s.toVerify.length ? "Not yet verified" : "On ledger"} /><Figure label="Net gold ledger" value={<PartyBalance value={s.net} unit="gold" />} />
        <Figure label="Pending payment" value={fmtINR(s.payable)} note={s.advance.isZero() ? "Payable to karigar" : `${fmtINR(s.advance)} advance given`} /><Figure label="Active jobs" value={s.activeJobs} note={`${s.jobs.length} in total`} />
      </dl></Card>
      <Tabs label="Karigar account" value={tab} onChange={setTab} tabs={[{ id: "overview", label: "Overview" }, { id: "jobs", label: "Job history", count: s.jobs.length }, { id: "gold", label: "Gold transactions", count: gold.length }, { id: "cash", label: "Cash transactions", count: cash.length }, { id: "ledger", label: "Ledger" }, { id: "documents", label: "Documents", count: statements.length }]}>
        {tab === "overview" && <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Fine gold account"><dl><Row label="Opening balance" value={<PartyBalance value={s.openingGold} unit="gold" words={false} />} /><Row label="Gold issued" value={fmtG(s.issued)} /><Row label="Gold returned" value={fmtG(s.returned)} /><Row label="Cutting accepted" value={fmtG(s.cuttingAccepted)} /><Row label="All verified adjustments" value={fmtG(adjusted)} /><Row strong label="Net balance" value={<PartyBalance value={s.net} unit="gold" />} /><Row label="Difference on completed jobs" value={`${diff.gt(0) ? "+" : ""}${fmtG(diff)}`} /><Row label="Alloy in returned items" value={fmtG(s.alloy)} /></dl></Card>
          <Card title="Payment account"><dl><Row label="Opening balance" value={<PartyBalance value={s.openingCash} unit="cash" words={false} />} /><Row label="Making charges earned" value={fmtINR(s.earned)} /><Row label="Total paid" value={fmtINR(s.paid)} /><Row strong label="Current balance" value={<PartyBalance value={s.cash} unit="cash" />} /></dl></Card>
          <Card title="Work and personal details" action={<Button size="sm" variant="ghost" onClick={() => openForm("karigar", { id })}><Pencil />Edit</Button>}><dl><Row label="Work type" value={k.workType} /><Row label="Cutting rule" value={r.gold} /><Row label="Making rule" value={r.making} /><Row label="Mobile" value={<a className="text-gold-deep hover:underline" href={`tel:+91${k.mobile}`}>{k.mobile}</a>} /><Row label="Address" value={<span className="whitespace-normal">{k.address || "—"}</span>} /><Row label="Account opened" value={fmtDate(k.openedOn)} />{k.notes && <Row label="Notes" value={<span className="whitespace-normal">{k.notes}</span>} />}</dl></Card>
          <Card title="Latest jobs" flush className="lg:col-span-3"><JobTable rows={s.jobs.slice(0, 5)} karigar={false} compact /></Card>
        </div>}
        {tab === "jobs" && <Card flush><JobTable rows={s.jobs} karigar={false} /></Card>}
        {tab === "gold" && <Card flush><TxnTable rows={gold} party={false} cash={false} /></Card>}
        {tab === "cash" && <Card flush title="Payment history" action={<Button size="sm" onClick={() => openForm("karigarCash", p)}>Cash entry</Button>}><TxnTable rows={cash} party={false} weights={false} /></Card>}
        {tab === "ledger" && <Card flush title={book === "gold" ? "Karigar gold ledger" : "Karigar cash ledger"} action={<span className="flex gap-1">{["gold", "cash"].map((b) => <Button key={b} size="sm" variant={book === b ? "primary" : "outline"} aria-pressed={book === b} onClick={() => setBook(b)}>{b === "gold" ? "Gold" : "Cash"}</Button>)}</span>}><LedgerView key={book} title={`${k.name} ${book} ledger`} scope={{ account: book === "gold" ? "karigar_gold" : "karigar_cash", partyId: id }} meaning={MEANING.karigar} /></Card>}
        {tab === "documents" && <Card title="Statements" flush action={<Button size="sm" onClick={() => openForm("statement", { partyType: "karigar", partyId: id })}>Generate statement</Button>}><StatementTable rows={statements} party={false} /></Card>}
      </Tabs>
    </>
  );
}
