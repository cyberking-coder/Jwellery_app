"use client";
import { Checkbox } from "@/components/ui";
import { Note, PartyBalance, Row } from "@/components/shared/bits";
import { calcFine, dec, fmtG, fmtINR, rupees, type Dec } from "@/lib/domain/decimal";
import { CUSTOMER_CASH, GOLD_TYPES, PAYMENT_MODES } from "@/lib/domain/schemas";
import { balance, bucketOf, customerSummary, holdsAdvance, isOpenOrder, itemProgress } from "@/lib/domain/selectors";
import type { Database } from "@/lib/domain/types";
import { todayISO, useDb } from "@/lib/store";
import { closeForm, F, FineCalc, FormDialog, orZero, PurityInput, useCommandForm, type FormProps } from "./core";

export const customerOptions = (db: Database, keep?: string) => db.customers.filter((c) => c.status === "active" || c.id === keep).map((c) => ({ value: c.id, label: `${c.name} · ${c.code}` }));

export function BalanceLine({ customerId, after }: { customerId: string; after?: Dec }) {
  const db = useDb();
  if (!customerId) return null;
  const b = balance(db, { account: "customer_gold", partyId: customerId });
  return (
    <dl className="col-span-full rounded-lg border px-3.5 py-1.5">
      <Row label="Current fine gold balance" value={<PartyBalance value={b} unit="gold" />} />
      {after && <Row strong label="Balance after saving" value={<PartyBalance value={b.plus(after)} unit="gold" />} />}
    </dl>
  );
}


export function DepositForm({ customerId = "" }: FormProps["deposit"]) {
  const db = useDb();
  const f = useCommandForm({ customerId, date: todayISO(), goldType: "Pure Gold", gross: "", purity: "100", reference: "", notes: "" }, (v) => ({ type: "gold.deposit", ...v }), closeForm);
  const fine = calcFine(f.v.gross, f.v.purity).fine;
  return (
    <FormDialog f={f} title="Record gold deposit" description="Gold received from a customer into shop stock.">
      <F f={f} name="customerId" label="Customer" type="select" placeholder="Select customer" options={customerOptions(db)} />
      <F f={f} name="date" label="Transaction date" type="date" />
      <F f={f} name="goldType" label="Gold type" type="select" options={GOLD_TYPES} />
      <F f={f} name="reference" label="Reference number" placeholder="Optional" />
      <F f={f} name="gross" label="Gross weight (g)" type="weight" placeholder="0.000" />
      <PurityInput value={f.v.purity} onChange={(purity) => f.set({ purity })} error={f.errors.purity} />
      <FineCalc gross={f.v.gross} purity={f.v.purity} />
      <BalanceLine customerId={f.v.customerId} after={dec(fine).neg()} />
      <F f={f} name="notes" label="Remarks" type="area" placeholder="Optional" />
    </FormDialog>
  );
}

export function DeliveryForm({ customerId = "", orderId = "" }: FormProps["delivery"]) {
  const db = useDb();
  const pick = (oid: string, iid?: string) => {
    const o = db.orders.find((x) => x.id === oid), i = o && (o.items.find((x) => x.id === iid) ?? o.items.find((x) => !itemProgress(db, o, x).done));
    if (!o || !i) return { orderId: oid, orderItemId: "" };
    // Prefer the weight the karigar actually returned for this item over the booked weight.
    const ret = db.txns.findLast((t) => t.type === "gold_return" && t.status === "posted" && t.meta?.form === "finished" && t.orderId === o.id && (!t.orderItemId || t.orderItemId === i.id));
    return { orderId: oid, orderItemId: i.id, customerId: o.customerId, itemName: i.name, gross: ret?.weight?.gross ?? i.gross, purity: ret?.weight?.purity ?? i.purity, making: dec(i.making).toString(), closesItem: true };
  };
  const f = useCommandForm(() => ({ customerId, orderId, orderItemId: "", date: todayISO(), itemName: "", form: "finished" as "finished" | "raw", gross: "", purity: "91.6", making: "", other: "", closesItem: true, notes: "", ...(orderId ? pick(orderId) : {}) }),
    (v) => ({ type: "gold.delivery", ...v, making: orZero(v.making), other: orZero(v.other), orderId: v.orderId || undefined, orderItemId: v.orderItemId || undefined }), closeForm);
  const orders = db.orders.filter((o) => o.customerId === f.v.customerId && isOpenOrder(o)), order = orders.find((o) => o.id === f.v.orderId), item = order?.items.find((i) => i.id === f.v.orderItemId);
  const s = f.v.customerId ? customerSummary(db, f.v.customerId) : null, w = calcFine(f.v.gross, f.v.purity);
  const remaining = item && order ? itemProgress(db, order, item).remaining : dec(0), released = item ? (f.v.closesItem || remaining.lte(w.fine) ? remaining : dec(w.fine)) : dec(0);
  const stock = bucketOf(db, "gold", f.v.form, f.v.purity || "0").gross;
  return (
    <FormDialog f={f} title="Record delivery" description="Ornament or gold handed over to a customer." submitLabel="Save delivery">
      <F f={f} name="customerId" label="Customer" type="select" placeholder="Select customer" options={customerOptions(db)} onPick={() => f.set({ orderId: "", orderItemId: "" })} />
      <F f={f} name="date" label="Delivery date" type="date" />
      <F f={f} name="orderId" label="Related order" type="select" placeholder="Not against an order" options={orders.map((o) => ({ value: o.id, label: `${o.number} · ${o.status}` }))} onPick={(o) => f.set(o ? pick(o) : { orderItemId: "" })} />
      {order ? <F f={f} name="orderItemId" label="Order item" type="select" placeholder="Select item" options={order.items.filter((i) => !itemProgress(db, order, i).done).map((i) => ({ value: i.id, label: `${i.name} · ${fmtG(i.fine)} fine` }))} onPick={(i) => i && f.set(pick(order.id, i))} />
        : <F f={f} name="form" label="What is being given" type="select" options={[{ value: "finished", label: "Finished ornament" }, { value: "raw", label: "Raw gold returned to customer" }]} />}
      <F f={f} name="itemName" label="Item name" className="col-span-full" />
      <F f={f} name="gross" label="Gross weight (g)" type="weight" placeholder="0.000" hint={`${fmtG(stock)} at this purity in the shop`} />
      <PurityInput key={f.v.orderItemId} label="Actual purity" value={f.v.purity} onChange={(purity) => f.set({ purity })} error={f.errors.purity} />
      <FineCalc gross={f.v.gross} purity={f.v.purity} />
      <F f={f} name="making" label="Making charges (₹)" type="money" placeholder="0" />
      <F f={f} name="other" label="Other charges (₹)" type="money" placeholder="0" hint="Stones, hallmarking, polish" />
      {item && <Checkbox className="col-span-full" checked={f.v.closesItem} onCheckedChange={(c) => f.set({ closesItem: c === true })} label="This completes the item" hint="Untick for a part delivery; the rest of the requirement stays open." />}
      {s && <dl className="col-span-full rounded-lg border px-3.5 py-1.5">
        <Row label="Total gold requirement" value={fmtG(s.required)} /><Row label="Total gold deposited" value={fmtG(s.deposited)} />
        <Row label="Fine gold delivered (incl. this)" value={fmtG(s.delivered.plus(w.fine))} />
        {item && !released.eq(w.fine) && <Row label="Actual vs booked weight" value={`${dec(w.fine).gt(released) ? "+" : ""}${fmtG(dec(w.fine).minus(released))}`} />}
        <Row strong label="Fine gold balance after delivery" value={<PartyBalance value={s.gold.plus(w.fine).minus(released)} unit="gold" />} />
        <Row label="Added to cash ledger" value={fmtINR(dec(f.v.making).plus(dec(f.v.other)))} />
      </dl>}
      <F f={f} name="notes" label="Remarks" type="area" placeholder="Optional" />
    </FormDialog>
  );
}

export function CustomerCashForm({ customerId = "", kind = "Cash Received", orderId = "" }: FormProps["customerCash"]) {
  const db = useDb();
  const f = useCommandForm({ customerId, orderId, date: todayISO(), kind, amount: "", mode: "Cash", adjustSide: "credit", reference: "", notes: "" }, (v) => ({ type: "customer.cash", ...v, orderId: v.orderId || undefined }), closeForm);
  const charge = f.v.kind === "Making Charges" || f.v.kind === "Other Charges", adj = f.v.kind === "Payment Adjustment";
  const debit = charge || f.v.kind === "Cash Paid" || f.v.kind === "Refund" || (adj && f.v.adjustSide === "debit");
  const b = f.v.customerId ? balance(db, { account: "customer_cash", partyId: f.v.customerId }) : null, amt = dec(f.v.amount);
  return (
    <FormDialog f={f} title="Customer cash entry" description="Cash ledger only. Gold balances are not affected.">
      <F f={f} name="customerId" label="Customer" type="select" placeholder="Select customer" options={customerOptions(db)} onPick={() => f.set({ orderId: "" })} />
      <F f={f} name="date" label="Date" type="date" />
      <F f={f} name="kind" label="Transaction type" type="select" options={CUSTOMER_CASH} />
      <F f={f} name="amount" label="Amount (₹)" type="money" placeholder="0" />
      {adj ? <F f={f} name="adjustSide" label="Adjustment effect" type="select" options={[{ value: "credit", label: "Reduce what customer owes (Cr)" }, { value: "debit", label: "Increase what customer owes (Dr)" }]} />
        : !charge && <F f={f} name="mode" label="Payment mode" type="select" options={PAYMENT_MODES} />}
      <F f={f} name="orderId" label="Against order" type="select" placeholder="None" options={db.orders.filter((o) => o.customerId === f.v.customerId && o.status !== "Cancelled").map((o) => ({ value: o.id, label: o.number }))} />
      <F f={f} name="reference" label="Reference number" placeholder="Optional" />
      {charge && <Note tone="info" className="col-span-full">This bills the customer. No money changes hands. Making charges entered on a delivery are billed automatically, so do not repeat them here.</Note>}
      {b && <dl className="col-span-full rounded-lg border px-3.5 py-1.5"><Row label="Current cash balance" value={<PartyBalance value={b} unit="cash" credit={holdsAdvance(db, f.v.customerId) ? "advance" : "to give"} />} /><Row strong label="Balance after saving" value={<PartyBalance value={debit ? b.plus(amt) : b.minus(amt)} unit="cash" credit={holdsAdvance(db, f.v.customerId) ? "advance" : "to give"} />} /></dl>}
      <F f={f} name="notes" label={adj ? "Reason (required)" : "Notes"} type="area" />
    </FormDialog>
  );
}

export function SettleForm({ customerId = "" }: FormProps["settle"]) {
  const db = useDb();
  const guess = (id: string) => { const b = id ? balance(db, { account: "customer_gold", partyId: id }) : dec(0); return { direction: b.lt(0) ? "shop_buys" : "customer_buys", fine: b.isZero() ? "" : b.abs().toFixed(3) }; };
  const f = useCommandForm(() => ({ customerId, date: todayISO(), rate: db.settings.goldRate, notes: "", ...guess(customerId) }), (v) => ({ type: "gold.settle", ...v }), closeForm);
  const g = f.v.customerId ? balance(db, { account: "customer_gold", partyId: f.v.customerId }) : dec(0), amount = rupees(dec(f.v.fine).times(dec(f.v.rate))), buys = f.v.direction === "customer_buys";
  return (
    <FormDialog f={f} title="Settle gold in cash" description="The only entry that converts between the gold and cash ledgers, at a rate you enter." submitLabel="Convert and save">
      <F f={f} name="customerId" label="Customer" type="select" placeholder="Select customer" options={customerOptions(db)} onPick={(id) => f.set(guess(id))} />
      <F f={f} name="date" label="Date" type="date" />
      <F f={f} name="direction" label="Settlement" type="select" className="col-span-full" options={[{ value: "customer_buys", label: "Customer pays cash for gold they owe" }, { value: "shop_buys", label: "Shop pays cash for gold it holds for customer" }]} />
      <F f={f} name="fine" label="Fine gold (g)" type="weight" /><F f={f} name="rate" label="Rate per gram, fine (₹)" type="money" />
      <dl className="col-span-full rounded-lg border px-3.5 py-1.5">
        <Row label="Gold balance after" value={<PartyBalance value={buys ? g.minus(dec(f.v.fine)) : g.plus(dec(f.v.fine))} unit="gold" />} />
        <Row strong label={buys ? "Added to what customer owes in cash" : "Added to what shop owes in cash"} value={fmtINR(amount)} />
      </dl>
      <Note className="col-span-full">Record the payment itself separately as a cash entry when the money changes hands.</Note>
      <F f={f} name="notes" label="Notes" type="area" />
    </FormDialog>
  );
}

export function CancelOrderForm({ orderId }: FormProps["cancelOrder"]) {
  const db = useDb(), o = db.orders.find((x) => x.id === orderId)!;
  const f = useCommandForm({ orderId, date: todayISO(), reason: "" }, (v) => ({ type: "order.cancel", ...v }), closeForm);
  const rem = o.items.reduce((a, i) => a.plus(itemProgress(db, o, i).remaining), dec(0));
  const out = db.txns.some((t) => t.type === "gold_issue" && t.status === "posted" && t.orderId === orderId && !db.txns.some((r) => r.type === "gold_return" && r.status === "posted" && r.issueId === t.id));
  return (
    <FormDialog f={f} title={`Cancel ${o.number}?`} submitLabel="Cancel order" danger description="The order stays on record as cancelled.">
      <Note tone="wait" className="col-span-full"><b className="num font-medium">{fmtG(rem)}</b> of undelivered gold requirement will be released from the customer&apos;s ledger. Deposits and advances stay on their account.</Note>
      {out && <Note tone="due" className="col-span-full">Gold is still with a karigar for this order. Cancelling does not bring it back; record the return separately.</Note>}
      <F f={f} name="date" label="Cancellation date" type="date" /><F f={f} name="reason" label="Reason" type="area" />
    </FormDialog>
  );
}
