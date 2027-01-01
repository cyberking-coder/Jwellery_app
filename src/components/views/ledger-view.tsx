"use client";
import * as React from "react";
import { FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button, Input, Select } from "@/components/ui";
import { openForm } from "@/components/forms/core";
import { Empty, Figure } from "@/components/shared/bits";
import { dec, fmtG, fmtINR, fmtNum, type Dec } from "@/lib/domain/decimal";
import type { Report } from "@/lib/domain/reports";
import { ledger, TXN_LABEL, type Scope } from "@/lib/domain/selectors";
import type { TxnType } from "@/lib/domain/types";
import { reportExcel, toPdfTable } from "@/lib/export";
import { reportBlob } from "@/lib/pdf/render";
import { todayISO, useCan, useDb } from "@/lib/store";
import { cn, fmtDate, saveBlob } from "@/lib/utils";

export function LedgerView({ scope, title, partyLabel, meaning }: { scope: Scope; title: string; partyLabel?: boolean; meaning: { dr: string; cr: string } }) {
  const db = useDb(), can = useCan(), cash = scope.unit === "INR" || scope.account.endsWith("cash") || scope.account === "cash_book";
  const [from, setFrom] = React.useState(""), [to, setTo] = React.useState(""), [type, setType] = React.useState<TxnType | "">("");
  const l = React.useMemo(() => ledger(db, scope, { from, to, type, partyLabel }), [db, scope.account, scope.partyId, scope.unit, from, to, type, partyLabel]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = React.useMemo(() => [...new Set(ledger(db, scope).rows.map((r) => r.txn.type))], [db, scope.account, scope.partyId, scope.unit]); // eslint-disable-line react-hooks/exhaustive-deps
  const f = cash ? fmtINR : fmtG, plain = (v: Dec) => (v.isZero() ? "" : fmtNum(v, cash ? 2 : 3));
  const side = (v: Dec) => (v.isZero() ? "Nil" : `${f(v.abs())} ${v.gt(0) ? "Dr" : "Cr"}`), word = (v: Dec) => (v.isZero() ? "Settled" : v.gt(0) ? meaning.dr : meaning.cr);
  const kind = cash ? "money" : "grams", period = `${from ? fmtDate(from) : "Beginning"} to ${fmtDate(to || todayISO())}`;
  const report = (): Report => ({
    columns: [{ id: "date", label: "Date", kind: "date" }, { id: "number", label: "Entry", kind: "text" }, { id: "details", label: "Particulars", kind: "text" }, { id: "dr", label: "Debit", kind, total: true }, { id: "cr", label: "Credit", kind, total: true }, { id: "bal", label: "Balance (Dr +, Cr −)", kind }],
    rows: l.rows.map((r) => ({ date: r.date, number: r.number, details: r.description, dr: r.debit.toString(), cr: r.credit.toString(), bal: r.balance.toString() })), note: `Old balance ${side(l.oldBalance)}. Closing balance ${side(l.closing)}.`,
  });
  const save = async (pdf: boolean) => {
    try { const r = report(); saveBlob(pdf ? await reportBlob(db.settings, title, period, toPdfTable(r), db.txns.some((t) => t.sample)) : await reportExcel(db.settings.shopName, title, period, r), `${title.replace(/[^\p{L}\p{N}]+/gu, "-")}.${pdf ? "pdf" : "xlsx"}`); toast.success(`${pdf ? "PDF" : "Excel"} downloaded`); }
    catch (e) { console.error(e); toast.error("The export could not be created."); }
  };
  return (
    <div>
      <div className="flex flex-wrap items-end gap-2 border-b p-3">
        <label className="flex flex-col text-[12.5px] text-muted">From<Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="mt-0.5 w-40" /></label>
        <label className="flex flex-col text-[12.5px] text-muted">To (balance as of)<Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="mt-0.5 w-40" /></label>
        <label className="flex flex-col text-[12.5px] text-muted">Transaction type<Select value={type} onChange={(e) => setType(e.target.value as TxnType)} className="mt-0.5 w-48"><option value="">All types</option>{all.map((t) => <option key={t} value={t}>{TXN_LABEL[t]}</option>)}</Select></label>
        {(from || to || type) && <Button variant="ghost" onClick={() => { setFrom(""); setTo(""); setType(""); }}>Clear</Button>}
        {can("reports") && <span className="ml-auto flex gap-2"><Button variant="outline" onClick={() => void save(true)}><FileText />PDF</Button><Button variant="outline" onClick={() => void save(false)}><FileSpreadsheet />Excel</Button></span>}
      </div>
      <dl className="grid grid-cols-2 gap-4 border-b px-4 py-3 md:grid-cols-5">
        <Figure label="Opening balance" value={side(l.opening)} note="From the old khata" /><Figure label="Old balance" value={side(l.oldBalance)} note={from ? `Before ${fmtDate(from)}` : "Before the first entry"} />
        <Figure label="Total debit" value={f(l.totalDebit)} note="In this period" /><Figure label="Total credit" value={f(l.totalCredit)} note="In this period" />
        <Figure label="Closing balance" value={side(l.closing)} note={word(l.closing)} tone={l.closing.isZero() || scope.account === "shop_metal" || scope.account === "cash_book" ? undefined : l.closing.gt(0) ? "due" : "ok"} />
      </dl>
      {l.filtered && <p className="border-b bg-wait-wash px-4 py-2 text-[13px] text-wait">Showing one transaction type. Balances and totals still include every entry.</p>}
      {!l.rows.length ? <Empty title="No entries in this view">Change the dates or transaction type to see more.</Empty> : <>
        <div className="hidden overflow-x-auto md:block"><table className="w-full">
          <caption className="sr-only">{title}</caption>
          <thead><tr className="border-b bg-ivory text-left text-[13px] text-muted">{["Date", "Transaction ID", "Description", "Debit", "Credit", "Balance", "Reference", "Created by"].map((h, i) => <th key={h} className={cn("whitespace-nowrap px-3 py-2.5 font-medium first:pl-4", i > 2 && i < 6 && "text-right")}>{h}</th>)}</tr></thead>
          <tbody>
            <tr className="border-b text-muted"><td className="px-4 py-2" colSpan={5}>{from ? "Old balance brought forward" : "Balance at start"}</td><td className="num px-3 py-2 text-right">{side(l.oldBalance)}</td><td colSpan={2} /></tr>
            {l.rows.map((r) => (
              <tr key={r.key} className={cn("border-b align-top last:border-0", (r.txn.status === "reversed" || r.txn.type === "reversal") && "text-muted")}>
                <td className="num px-3 py-2.5 pl-4">{fmtDate(r.date)}</td><td className="px-3 py-2.5"><button className="num text-gold-deep hover:underline" onClick={() => openForm("txn", { txnId: r.txn.id })}>{r.number}</button></td>
                <td className="min-w-64 px-3 py-2.5">{r.description}{r.txn.status === "reversed" && <span className="ml-1 text-[12px] text-due">(reversed)</span>}</td>
                <td className="num px-3 py-2.5 text-right">{plain(r.debit)}</td><td className="num px-3 py-2.5 text-right">{plain(r.credit)}</td><td className="num px-3 py-2.5 text-right font-medium">{side(r.balance)}</td>
                <td className="px-3 py-2.5 whitespace-nowrap text-[13px] text-muted">{r.reference || "—"}</td><td className="whitespace-nowrap px-3 py-2.5 text-[13px] text-muted">{r.createdBy}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-line-strong bg-ivory font-medium"><tr><td className="px-4 py-2.5" colSpan={3}>Closing balance</td><td className="num px-3 text-right">{plain(l.totalDebit) || dec(0).toFixed(cash ? 2 : 3)}</td><td className="num px-3 text-right">{plain(l.totalCredit) || dec(0).toFixed(cash ? 2 : 3)}</td><td className="num px-3 text-right">{side(l.closing)}</td><td colSpan={2} /></tr></tfoot>
        </table></div>
        <ul className="divide-y md:hidden">{l.rows.map((r) => (
          <li key={r.key}><button className="block w-full px-4 py-3 text-left" onClick={() => openForm("txn", { txnId: r.txn.id })}>
            <span className="flex justify-between gap-3"><span className="num text-[13px] text-muted">{fmtDate(r.date)} · {r.number}</span><span className={cn("num font-medium", r.debit.isZero() ? "text-ok" : "text-due")}>{r.debit.isZero() ? `Cr ${plain(r.credit)}` : `Dr ${plain(r.debit)}`}</span></span>
            <span className="flex justify-between gap-3"><span>{r.description}</span><span className="num shrink-0 text-[13px] text-muted">{side(r.balance)}</span></span>
          </button></li>))}</ul>
      </>}
      <p className="border-t px-4 py-2.5 text-[12.5px] text-muted">Debit = received by this account. Credit = given by this account. Dr balance: {meaning.dr.toLowerCase()}. Cr balance: {meaning.cr.toLowerCase()}.</p>
    </div>
  );
}
export const MEANING = {
  customer: { dr: "To receive from customer", cr: "Held by the shop for the customer" }, karigar: { dr: "To receive from karigar", cr: "To give to karigar" }, stock: { dr: "In the shop", cr: "Short" }, book: { dr: "Net received", cr: "Net paid out" },
};
