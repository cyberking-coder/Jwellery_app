"use client";
import { Checkbox, Input, Select } from "@/components/ui";
import { Note, PartyBalance, Row } from "@/components/shared/bits";
import { calcFine, dec, fmtG, fmtINR, type Dec } from "@/lib/domain/decimal";
import { KARIGAR_CASH, PAYMENT_MODES } from "@/lib/domain/schemas";
import { balance, bucketOf, cuttingDeduction, describeRules, isOpenOrder, jobs, jobSummary, makingCharge } from "@/lib/domain/selectors";
import { EMPTY_RULES, type Database, type KarigarRules } from "@/lib/domain/types";
import { addDays } from "@/lib/domain/seed";
import { todayISO, useCan, useDb, useStore } from "@/lib/store";
import { closeForm, F, Field, FineCalc, FormDialog, openForm, orZero, PurityInput, useCommandForm, type FormProps } from "./core";

const karigarOptions = (db: Database) => db.karigars.filter((c) => c.status === "active").map((c) => ({ value: c.id, label: `${c.name} · ${c.workType}` }));
const plus = (v: Dec) => `${v.gt(0) ? "+" : ""}${fmtG(v)}`;

export function RulesFields({ rules, onChange, errors = {}, prefix = "rules" }: { rules: KarigarRules; onChange: (r: KarigarRules) => void; errors?: Record<string, string>; prefix?: string }) {
  const set = (p: Partial<KarigarRules>) => onChange({ ...rules, ...p }), pct = rules.goldRule.startsWith("percent");
  return (
    <fieldset className="col-span-full grid gap-x-4 gap-y-3.5 rounded-lg border p-3.5 sm:grid-cols-2">
      <legend className="px-1 text-[13px] font-medium">Cutting and making rules</legend>
      <Field label="Cutting deduction">{(a) => <Select {...a} value={rules.goldRule} onChange={(e) => set({ goldRule: e.target.value as KarigarRules["goldRule"], ...(e.target.value === "none" ? { goldValue: "0" } : {}) })}>
        <option value="none">None</option><option value="percent_fine">Percentage of fine gold</option><option value="percent_gross">Percentage of gross weight</option><option value="fixed_gold">Fixed gold per job</option></Select>}</Field>
      {rules.goldRule !== "none" && <Field label={pct ? "Cutting percentage (%)" : "Deduction (g)"} error={errors[`${prefix}.goldValue`]}>{(a) => <Input {...a} inputMode="decimal" value={rules.goldValue} onChange={(e) => set({ goldValue: e.target.value })} />}</Field>}
      {pct && <Field label="Calculate on" className="col-span-full">{(a) => <Select {...a} value={rules.goldBasis} onChange={(e) => set({ goldBasis: e.target.value as KarigarRules["goldBasis"] })}>
        <option value="issued">Gold issued to karigar</option><option value="returned">Gold returned by karigar</option></Select>}</Field>}
      <Field label="Making charge" className="sm:col-start-1">{(a) => <Select {...a} value={rules.makingRule} onChange={(e) => set({ makingRule: e.target.value as KarigarRules["makingRule"], ...(e.target.value === "none" ? { makingValue: "0" } : {}) })}>
        <option value="none">None</option><option value="fixed">Fixed amount per job</option><option value="per_gram">Per gram of finished weight</option></Select>}</Field>
      {rules.makingRule !== "none" && <Field label={rules.makingRule === "fixed" ? "Amount (₹)" : "Rate per gram (₹)"} error={errors[`${prefix}.makingValue`]}>{(a) => <Input {...a} inputMode="decimal" value={rules.makingValue} onChange={(e) => set({ makingValue: e.target.value })} />}</Field>}
    </fieldset>
  );
}

export function IssueForm({ karigarId = "", orderId = "" }: FormProps["issue"]) {
  const db = useDb();
  const pick = (oid: string, iid?: string) => {
    const o = db.orders.find((x) => x.id === oid); if (!o) return { orderId: oid, orderItemId: "" };
    const used = new Set(jobs(db).map((j) => j.issue.orderItemId)), i = o.items.find((x) => x.id === iid) ?? o.items.find((x) => !used.has(x.id)) ?? o.items[0];
    return { orderId: oid, orderItemId: i.id, itemName: i.name };
  };
  const f = useCommandForm(() => ({ karigarId, orderId, orderItemId: "", date: todayISO(), gross: "", purity: "100", itemName: "", expectedReturn: addDays(todayISO(), 10), notes: "", ...(orderId ? pick(orderId) : {}) }),
    (v) => ({ type: "karigar.issue", ...v, orderId: v.orderId || undefined, orderItemId: v.orderItemId || undefined }), closeForm);
  const orders = db.orders.filter(isOpenOrder), order = orders.find((o) => o.id === f.v.orderId), item = order?.items.find((i) => i.id === f.v.orderItemId);
  const stock = bucketOf(db, "gold", "raw", f.v.purity || "0").gross, k = f.v.karigarId, b = k ? balance(db, { account: "karigar_gold", partyId: k }) : null;
  return (
    <FormDialog f={f} title="Issue gold to karigar" description="Moves gold from shop stock to the karigar's account." submitLabel="Issue gold">
      <F f={f} name="karigarId" label="Karigar" type="select" placeholder="Select karigar" options={karigarOptions(db)} />
      <F f={f} name="date" label="Issue date" type="date" />
      <F f={f} name="orderId" label="Customer order" type="select" placeholder="Shop stock work (no order)" options={orders.map((o) => ({ value: o.id, label: `${o.number} · ${db.customers.find((c) => c.id === o.customerId)?.name}` }))} onPick={(o) => f.set(pick(o))} />
      {order ? <F f={f} name="orderItemId" label="Order item" type="select" options={order.items.map((i) => ({ value: i.id, label: `${i.name} · ${fmtG(i.fine)} fine` }))} onPick={(i) => f.set(pick(order.id, i))} /> : <div className="hidden sm:block" />}
      <F f={f} name="itemName" label="Item to manufacture" /><F f={f} name="expectedReturn" label="Expected return date" type="date" />
      <F f={f} name="gross" label="Gold weight (g)" type="weight" placeholder="0.000" hint={`${fmtG(stock)} at this purity in the shop`} />
      <PurityInput label="Gold purity" value={f.v.purity} onChange={(purity) => f.set({ purity })} error={f.errors.purity} />
      <FineCalc gross={f.v.gross} purity={f.v.purity} />
      {(item || b) && <dl className="col-span-full rounded-lg border px-3.5 py-1.5">
        {item && <Row label="Fine gold needed for this item" value={fmtG(item.fine)} />}
        {b && <Row label="Karigar's gold ledger now" value={<PartyBalance value={b} unit="gold" />} />}
        {b && <Row strong label="After issuing" value={<PartyBalance value={b.plus(calcFine(f.v.gross, f.v.purity).fine)} unit="gold" />} />}
      </dl>}
      <F f={f} name="notes" label="Notes" type="area" placeholder="Design, size, finishing instructions" />
    </FormDialog>
  );
}

export function ReturnForm({ issueId = "", karigarId = "" }: FormProps["return"]) {
  const db = useDb(), can = useCan();
  const open = jobs(db, karigarId || undefined).filter((j) => j.status !== "Reconciled");
  const pick = (id: string) => {
    const t = db.txns.find((x) => x.id === id), k = db.karigars.find((x) => x.id === t?.karigarId), o = db.orders.find((x) => x.id === t?.orderId), i = o?.items.find((x) => x.id === t?.orderItemId);
    return { issueId: id, itemName: t?.meta?.itemName ?? "", purity: i?.purity ?? "91.6", rules: k?.rules ?? EMPTY_RULES, making: null as string | null };
  };
  const first = issueId || (open.length === 1 ? open[0].issue.id : "");
  const auto = (v: { form: string; rules: KarigarRules; gross: string }) => (v.form === "finished" ? makingCharge(v.rules, dec(v.gross)).toString() : "0");
  const f = useCommandForm(() => ({ date: todayISO(), form: "finished", gross: "", finalReturn: true, notes: "", ...pick(first) }), (v) => ({ type: "karigar.return", ...v, making: orZero(v.making ?? auto(v)) }), (r) => {
    // Go straight to verification when the job closed with a difference.
    const now = useStore.getState().db!, saved = now.txns.find((t) => t.id === r.txnIds[0])!, issue = now.txns.find((t) => t.id === saved.issueId)!;
    if (jobSummary(now, issue).status === "To verify" && can("reconcile")) openForm("reconcile", { issueId: issue.id }); else closeForm();
  });
  const w = calcFine(f.v.gross, f.v.purity), autoMaking = auto(f.v);
  const job = open.find((j) => j.issue.id === f.v.issueId);
  const returned = job ? job.returnedFine.plus(w.fine) : dec(0), diff = job ? returned.minus(job.issuedFine) : dec(0);
  const cutting = job ? cuttingDeduction(f.v.rules, { issuedGross: job.issuedGross, issuedFine: job.issuedFine, returnedGross: job.returnedGross.plus(dec(f.v.gross)), returnedFine: returned }) : dec(0);
  return (
    <FormDialog f={f} title="Record gold return" description="Gross weight is never treated as fine gold; only the fine weight is credited." submitLabel="Save return">
      <F f={f} name="issueId" label="Related gold issue" type="select" className="col-span-full" placeholder={open.length ? "Select gold issue" : "No open gold issues"} onPick={(id) => f.set(pick(id))}
        options={open.map((j) => ({ value: j.issue.id, label: `${j.issue.number} · ${db.karigars.find((k) => k.id === j.issue.karigarId)?.name} · ${j.issue.meta?.itemName} · ${fmtG(j.issuedFine)}` }))} />
      <F f={f} name="date" label="Return date" type="date" />
      <F f={f} name="form" label="Returned as" type="select" options={[{ value: "finished", label: "Finished ornament" }, { value: "raw", label: "Unused / scrap gold" }]} />
      <F f={f} name="itemName" label="Finished item" className="col-span-full" />
      <F f={f} name="gross" label="Gross weight (g)" type="weight" placeholder="0.000" />
      <PurityInput key={f.v.issueId} label="Actual purity" value={f.v.purity} onChange={(purity) => f.set({ purity })} error={f.errors.purity} />
      <FineCalc gross={f.v.gross} purity={f.v.purity} alloy />
      <RulesFields rules={f.v.rules} onChange={(rules) => f.set({ rules, making: null })} errors={f.errors} />
      <Field label="Making charge for this return (₹)" error={f.errors.making} hint={f.v.making === null ? "From the rule above. You can change it." : "Edited manually"}>{(a) => <Input {...a} inputMode="decimal" value={f.v.making ?? autoMaking} onChange={(e) => f.set({ making: e.target.value })} />}</Field>
      <Checkbox className="self-center" checked={f.v.finalReturn} onCheckedChange={(c) => f.set({ finalReturn: c === true })} label="Job is complete" hint="Untick if more gold is still to come back." />
      {job && dec(f.v.gross).gt(0) && <div className="col-span-full"><Comparison issued={job.issuedFine} returned={returned} difference={diff} cutting={cutting} closing={f.v.finalReturn || diff.gte(0)} /></div>}
      <F f={f} name="notes" label="Notes" type="area" />
    </FormDialog>
  );
}
export function Comparison({ issued, returned, difference, cutting, closing }: { issued: Dec; returned: Dec; difference: Dec; cutting: Dec; closing: boolean }) {
  return (
    <div className="rounded-lg border">
      <dl className="px-3.5 py-1.5">
        <Row label="Gold issued (fine)" value={fmtG(issued)} /><Row label="Gold returned (fine)" value={fmtG(returned)} />
        <Row strong label="Fine gold difference" value={plus(difference)} tone={difference.isZero() ? undefined : difference.gt(0) ? "ok" : "due"} />
        <Row label="Pending fine gold" value={fmtG(difference.lt(0) ? difference.neg() : 0)} /><Row label="Excess fine gold" value={fmtG(difference.gt(0) ? difference : 0)} />
        {!cutting.isZero() && <><Row label="Cutting deduction, not yet applied" value={fmtG(cutting)} /><Row label="Expected back after cutting" value={fmtG(issued.minus(cutting))} /></>}
      </dl>
      {closing && !(difference.isZero() && cutting.isZero()) && <Note tone="wait" className="rounded-t-none">{difference.gt(0) ? "More fine gold came back than was issued. " : difference.lt(0) ? "Less fine gold came back than was issued. " : ""}This needs verification before the job is closed.</Note>}
    </div>
  );
}

export function ReconcileForm({ issueId }: FormProps["reconcile"]) {
  const db = useDb(), j = jobSummary(db, db.txns.find((t) => t.id === issueId)!), k = db.karigars.find((x) => x.id === j.issue.karigarId)!;
  const f = useCommandForm({ issueId, date: todayISO(), cuttingDecision: j.cutting.isZero() ? "reject" : "", differenceDecision: "", notes: "" }, (v) => ({ type: "karigar.reconcile", ...v }), closeForm);
  const after = f.v.cuttingDecision === "accept" ? j.net.minus(j.cutting) : j.net;
  return (
    <FormDialog f={f} title="Verify karigar difference" description={`${k.name} · ${j.issue.number} · ${j.issue.meta?.itemName}`} submitLabel="Verify and close job">
      <div className="col-span-full"><Comparison issued={j.issuedFine} returned={j.returnedFine} difference={j.difference} cutting={j.cutting} closing={false} /></div>
      <dl className="num col-span-full -mt-1 flex flex-wrap gap-x-5 text-[13px] text-muted"><span>Gross returned {fmtG(j.returnedGross)}</span><span>Alloy {fmtG(j.alloy)}</span><span>Rule: {describeRules(j.rules).gold}</span></dl>
      {!j.cutting.isZero() && <F f={f} name="cuttingDecision" label={`Cutting deduction of ${fmtG(j.cutting)}`} type="select" className="col-span-full" placeholder="Choose what to do" options={[{ value: "accept", label: `Accept: credit ${fmtG(j.cutting)} to the karigar` }, { value: "reject", label: "Do not apply" }]} hint="Recorded as its own adjustment, not as profit or loss." />}
      <F f={f} name="differenceDecision" label="Remaining difference" type="select" className="col-span-full" placeholder="Choose what to do" options={[{ value: "carry_forward", label: "Carry forward on the karigar's ledger" }, { value: "adjust", label: "Adjust to zero (post a metal adjustment)" }]} />
      <dl className="col-span-full rounded-lg border px-3.5 py-1.5">
        <Row label="After cutting decision" value={<PartyBalance value={after} unit="gold" />} />
        <Row strong label="Left on this job after closing" value={!f.v.differenceDecision ? "—" : <PartyBalance value={f.v.differenceDecision === "adjust" ? 0 : after} unit="gold" />} />
      </dl>
      <F f={f} name="date" label="Verification date" type="date" /><F f={f} name="notes" label="Verification note" type="area" placeholder="e.g. Weighed again with Suresh, purity confirmed" />
    </FormDialog>
  );
}

export function KarigarCashForm({ karigarId = "", kind = "Payment" }: FormProps["karigarCash"]) {
  const db = useDb();
  const f = useCommandForm({ karigarId, date: todayISO(), kind, amount: "", mode: "Cash", adjustSide: "credit", reference: "", notes: "" }, (v) => ({ type: "karigar.cash", ...v }), closeForm);
  const adj = f.v.kind === "Payment Adjustment", due = f.v.kind === "Making Charge Due", debit = !due && (!adj || f.v.adjustSide === "debit");
  const b = f.v.karigarId ? balance(db, { account: "karigar_cash", partyId: f.v.karigarId }) : null;
  return (
    <FormDialog f={f} title="Karigar cash entry" description="Cash ledger only. Gold balances are not affected.">
      <F f={f} name="karigarId" label="Karigar" type="select" placeholder="Select karigar" options={karigarOptions(db)} /><F f={f} name="date" label="Date" type="date" />
      <F f={f} name="kind" label="Transaction type" type="select" options={KARIGAR_CASH} /><F f={f} name="amount" label="Amount (₹)" type="money" placeholder="0" />
      {adj ? <F f={f} name="adjustSide" label="Adjustment effect" type="select" options={[{ value: "credit", label: "Increase what shop owes (Cr)" }, { value: "debit", label: "Reduce what shop owes (Dr)" }]} /> : !due && <F f={f} name="mode" label="Payment mode" type="select" options={PAYMENT_MODES} />}
      <F f={f} name="reference" label="Reference number" placeholder="Optional" />
      {due && <Note className="col-span-full">Making charges on a gold return are added automatically. Use this only for extra work.</Note>}
      {b && <dl className="col-span-full rounded-lg border px-3.5 py-1.5"><Row label="Current balance" value={b.isZero() ? "Settled" : b.lt(0) ? `${fmtINR(b.neg())} payable to karigar` : `${fmtINR(b)} advance with karigar`} /><Row strong label="Balance after saving" value={<PartyBalance unit="cash" value={debit ? b.plus(dec(f.v.amount)) : b.minus(dec(f.v.amount))} />} /></dl>}
      <F f={f} name="notes" label={adj ? "Reason (required)" : "Notes"} type="area" />
    </FormDialog>
  );
}
