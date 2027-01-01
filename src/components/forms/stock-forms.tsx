"use client";
import { ArrowRight } from "lucide-react";
import { Button, Dialog } from "@/components/ui";
import { Note, Row, Status } from "@/components/shared/bits";
import { dec, fmtG, fmtINR, fmtNum, fmtPct } from "@/lib/domain/decimal";
import { plainMoves } from "@/lib/domain/moves";
import { MOVEMENTS } from "@/lib/domain/schemas";
import { balance, bucketOf, partyName, refOf, TXN_LABEL } from "@/lib/domain/selectors";
import type { Account, Form, Metal } from "@/lib/domain/types";
import { todayISO, useCan, useDb } from "@/lib/store";
import { fmtDate, fmtDateTime } from "@/lib/utils";
import { closeForm, F, FineCalc, FormDialog, openForm, PurityInput, useCommandForm, type FormProps } from "./core";

export const METALS = [{ value: "gold", label: "Gold" }, { value: "silver", label: "Silver" }, { value: "alloy", label: "Alloy" }, { value: "copper", label: "Copper" }, { value: "other", label: "Other material" }];
const SILVER = ["100", "99.9", "92.5", "80"];
const FORMS = [{ value: "raw", label: "Raw / bullion" }, { value: "finished", label: "Finished ornaments" }];
const pure = (m: string) => m === "gold" || m === "silver";

export function StockMoveForm({ metal = "gold", movement = "inward" }: FormProps["stockMove"]) {
  const db = useDb();
  const f = useCommandForm({ date: todayISO(), metal, movement, form: "raw", gross: "", purity: metal === "silver" ? "99.9" : "100", reference: "", notes: "" }, (v) => ({ type: "stock.move", ...v, purity: pure(v.metal) ? v.purity : "100" }), closeForm);
  const m = f.v.metal as Metal, purity = pure(m) ? f.v.purity : "100", b = bucketOf(db, m, f.v.form as Form, purity || "0"), out = balance(db, { account: "refinery", unit: m });
  const reason = f.v.movement.startsWith("adjust") || f.v.movement === "refinery_loss";
  return (
    <FormDialog f={f} title="Metal movement" description="Customer deposits, deliveries and karigar issues update stock on their own. Do not repeat them here.">
      <F f={f} name="movement" label="Movement" type="select" className="col-span-full" options={Object.entries(MOVEMENTS).map(([value, label]) => ({ value, label }))} />
      <F f={f} name="metal" label="Metal" type="select" options={METALS} onPick={(x) => f.set({ purity: x === "silver" ? "99.9" : "100" })} /><F f={f} name="date" label="Date" type="date" />
      <F f={f} name="form" label="Form" type="select" options={FORMS} /><F f={f} name="gross" label="Weight (g)" type="weight" placeholder="0.000" hint={f.v.movement === "from_refinery" || f.v.movement === "refinery_loss" ? `${fmtG(out)} fine out for refining` : `${fmtG(b.gross)} in the shop now`} />
      {pure(m) && <PurityInput key={m} value={f.v.purity} onChange={(p) => f.set({ purity: p })} error={f.errors.purity} extra={m === "silver" ? SILVER : undefined} />}
      <F f={f} name="reference" label="Reference number" placeholder="Bill or slip number" />
      {m === "gold" && <FineCalc gross={f.v.gross} purity={f.v.purity} />}
      <F f={f} name="notes" label={reason ? "Reason (required)" : "Notes"} type="area" />
    </FormDialog>
  );
}
export function StockCountForm({ metal = "gold", form = "raw", purity }: FormProps["stockCount"]) {
  const db = useDb();
  const f = useCommandForm({ date: todayISO(), metal, form, purity: purity ?? (metal === "silver" ? "99.9" : "100"), counted: "", notes: "" }, (v) => ({ type: "stock.reconcile", ...v, purity: pure(v.metal) ? v.purity : "100" }), closeForm);
  const m = f.v.metal as Metal, b = bucketOf(db, m, f.v.form as Form, pure(m) ? f.v.purity || "0" : "100"), diff = dec(f.v.counted).minus(b.gross);
  return (
    <FormDialog f={f} title="Stock reconciliation" description="Weigh the physical stock and compare it with the books." submitLabel={f.v.counted && !diff.isZero() ? "Post difference" : "Confirm count"}>
      <F f={f} name="metal" label="Metal" type="select" options={METALS} onPick={(x) => f.set({ purity: x === "silver" ? "99.9" : "100" })} /><F f={f} name="form" label="Form" type="select" options={FORMS} />
      {pure(m) && <PurityInput key={m} value={f.v.purity} onChange={(p) => f.set({ purity: p })} error={f.errors.purity} extra={m === "silver" ? SILVER : undefined} />}
      <F f={f} name="date" label="Count date" type="date" /><F f={f} name="counted" label="Counted weight (g)" type="weight" placeholder="0.000" className="col-span-full" />
      <dl className="col-span-full rounded-lg border px-3.5 py-1.5"><Row label="Weight as per books" value={fmtG(b.gross)} /><Row strong label="Difference" value={f.v.counted ? `${diff.gt(0) ? "+" : ""}${fmtG(diff)}` : "—"} tone={!f.v.counted || diff.isZero() ? undefined : diff.gt(0) ? "ok" : "due"} /></dl>
      <F f={f} name="notes" label="Count note (required)" type="area" placeholder="e.g. Month-end count by both brothers" />
    </FormDialog>
  );
}

const ACCOUNT: Record<Account, string> = {
  customer_gold: "Customer gold", customer_cash: "Customer cash", karigar_gold: "Karigar gold", karigar_cash: "Karigar cash", shop_metal: "Shop stock", refinery: "Refining", cash_book: "Cash book",
  order_commitment: "Order commitments", opening_equity: "Opening balances", external: "Purchases / sales", metal_adjustment: "Metal adjustments", making_income: "Making & charges income",
  making_expense: "Karigar making expense", gold_settlement: "Gold settled in cash", cash_adjustment: "Cash adjustments",
};
export function TxnDetail({ txnId }: FormProps["txn"]) {
  const db = useDb(), can = useCan(), t = db.txns.find((x) => x.id === txnId)!;
  const link = (id?: string) => db.txns.find((x) => x.id === id);
  const reversible = t.type !== "reversal" && t.type !== "order_booking" && t.status === "posted";
  return (
    <Dialog open onOpenChange={(o) => !o && closeForm()} title={`${TXN_LABEL[t.type]} · ${t.number}`} description={`${partyName(db, t)} · ${fmtDate(t.date)}`}
      footer={<>{reversible && <Button variant="outline" className="mr-auto text-due" disabled={!can("reverse")} title={can("reverse") ? undefined : "Needs permission from the Owner"} onClick={() => openForm("reverse", { txnId })}>Reverse entry</Button>}<Button onClick={closeForm}>Close</Button></>}>
      <dl className="mb-4">
        <Row label="Status" value={<Status value={t.status} />} />
        <Row label="Description" value={<span className="whitespace-normal">{t.description}</span>} />
        {t.weight && <><Row label="Gross weight" value={fmtG(t.weight.gross)} /><Row label="Purity" value={fmtPct(t.weight.purity)} /><Row strong label="Fine weight" value={fmtG(t.weight.fine)} />{t.weight.fineExact !== dec(t.weight.fine).toString() && <Row label="Before rounding" value={`${t.weight.fineExact} g`} />}{!dec(t.weight.alloy).isZero() && <Row label="Alloy" value={fmtG(t.weight.alloy)} />}</>}
        {t.cash && <Row label="Amount" value={fmtINR(t.cash.amount)} />}
        {refOf(db, t) && <Row label="Reference" value={refOf(db, t)} />}
        {t.reversedById && <Row label="Reversed by" value={link(t.reversedById)?.number} tone="due" />}
        {t.notes && <Row label="Notes" value={<span className="whitespace-normal">{t.notes}</span>} />}
        <Row label="Entered by" value={`${t.createdBy}, ${fmtDateTime(t.createdAt)}`} />
      </dl>
      <h3 className="mb-1.5 text-[13px] font-medium">What changed</h3>
      <ul className="divide-y rounded-lg border bg-gold-wash">{plainMoves(db, t).map((m, i) => <li key={i} className="px-3.5 py-2.5">{"text" in m ? m.text : <><b className="num font-medium">{m.amount}</b><span className="mt-0.5 flex flex-wrap items-center gap-2">{m.from}<ArrowRight role="img" aria-label="to" className="size-4 shrink-0 text-gold-deep" />{m.to}</span></>}</li>)}
        {!t.postings.length && <li className="px-3.5 py-2.5 text-muted">No balances changed.</li>}</ul>
      {t.postings.length > 0 && <details className="mt-2 text-[13px]"><summary className="w-fit cursor-pointer py-2 text-muted">For accountant</summary>
      <div className="mt-1 overflow-x-auto rounded-lg border"><table className="w-full text-[13px]">
        <thead><tr className="border-b bg-ivory text-left text-muted"><th className="px-3 py-2 font-medium">Account</th><th className="px-3 py-2 text-right font-medium">Debit</th><th className="px-3 py-2 text-right font-medium">Credit</th></tr></thead>
        <tbody>{t.postings.map((p, i) => { const v = p.unit === "INR" ? fmtINR(p.amount) : `${fmtNum(p.amount)} g ${p.unit}`; return <tr key={i} className="border-b last:border-0"><td className="px-3 py-2">{ACCOUNT[p.account]}</td><td className="num px-3 py-2 text-right">{p.side === "debit" && v}</td><td className="num px-3 py-2 text-right">{p.side === "credit" && v}</td></tr>; })}</tbody>
      </table></div></details>}
      {t.type === "order_booking" && <Note className="mt-3">To undo an order booking, cancel the order itself.</Note>}
    </Dialog>
  );
}
export function ReverseForm({ txnId }: FormProps["reverse"]) {
  const t = useDb().txns.find((x) => x.id === txnId)!;
  const f = useCommandForm({ txnId, date: todayISO(), reason: "" }, (v) => ({ type: "txn.reverse", ...v }), closeForm);
  return (
    <FormDialog f={f} title={`Reverse ${t.number}?`} description={t.description} submitLabel="Post reversal" danger>
      <Note tone="wait" className="col-span-full">The original entry stays on record. An equal and opposite entry is posted, and both remain visible in the ledger.</Note>
      <F f={f} name="date" label="Reversal date" type="date" /><F f={f} name="reason" label="Reason" type="area" placeholder="e.g. Wrong weight entered" />
    </FormDialog>
  );
}
