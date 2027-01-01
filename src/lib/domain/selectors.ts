import { D, ZERO, dec, sum, type Dec } from "./decimal";
import type { Account, Database, Form, KarigarRules, Metal, Order, OrderItem, Posting, Txn, TxnType, Unit } from "./types";
import { EMPTY_RULES } from "./types";

export const signed = (p: Posting): Dec => (p.side === "debit" ? dec(p.amount) : dec(p.amount).neg());
export const isActive = (t: Txn) => t.status === "posted" && t.type !== "reversal";
export const byDate = (a: Txn, b: Txn) => (a.date === b.date ? a.seq - b.seq : a.date < b.date ? -1 : 1);

export interface Scope { account: Account; partyId?: string; unit?: Unit }
const inScope = (p: Posting, s: Scope) =>
  p.account === s.account && (!s.partyId || p.partyId === s.partyId) && (!s.unit || p.unit === s.unit);

/** Debits − Credits. Optionally as of the close of a given date. */
export function balance(db: Database, scope: Scope, asOf?: string): Dec {
  let b: Dec = ZERO;
  for (const t of db.txns) if (!asOf || t.date <= asOf) for (const p of t.postings) if (inScope(p, scope)) b = b.plus(signed(p));
  return b;
}

/** The database as it stood when the journal was at `seq`; used to reproduce an issued statement exactly. */
export function databaseAt(db: Database, seq: number): Database {
  const txns = db.txns.filter((t) => t.seq <= seq);
  const reversed = new Set(txns.map((t) => t.reversesId).filter(Boolean));
  return { ...db, txns: txns.map((t) => ({ ...t, status: reversed.has(t.id) ? ("reversed" as const) : ("posted" as const) })) };
}

export interface LedgerRow {
  key: string; txn: Txn; date: string; number: string; description: string;
  debit: Dec; credit: Dec; balance: Dec; reference: string; createdBy: string; posting: Posting;
}
export interface Ledger { opening: Dec; oldBalance: Dec; rows: LedgerRow[]; totalDebit: Dec; totalCredit: Dec; closing: Dec; filtered: boolean }

export function ledger(db: Database, scope: Scope, opts: { from?: string; to?: string; type?: TxnType | ""; partyLabel?: boolean } = {}): Ledger {
  let running: Dec = ZERO, opening: Dec = ZERO, old: Dec = ZERO, td: Dec = ZERO, tc: Dec = ZERO;
  const rows: LedgerRow[] = [];
  for (const t of [...db.txns].sort(byDate)) {
    if (opts.to && t.date > opts.to) break;
    t.postings.forEach((p, i) => {
      if (!inScope(p, scope)) return;
      running = running.plus(signed(p));
      if (t.type === "opening") opening = opening.plus(signed(p));
      if (opts.from && t.date < opts.from) { old = running; return; }
      const debit = p.side === "debit" ? dec(p.amount) : ZERO, credit = p.side === "credit" ? dec(p.amount) : ZERO;
      td = td.plus(debit); tc = tc.plus(credit);
      if (opts.type && t.type !== opts.type) return;
      rows.push({
        key: `${t.id}-${i}`, txn: t, date: t.date, number: t.number, posting: p,
        description: (opts.partyLabel ? `${partyName(db, t)} — ` : "") + (p.memo ?? t.description),
        debit, credit, balance: running, reference: refOf(db, t), createdBy: t.createdBy,
      });
    });
  }
  return { opening, oldBalance: old, rows, totalDebit: td, totalCredit: tc, closing: running, filtered: !!opts.type };
}

export function partyName(db: Database, t: Pick<Txn, "customerId" | "karigarId">): string {
  if (t.karigarId) return db.karigars.find((k) => k.id === t.karigarId)?.name ?? "Karigar";
  if (t.customerId) return db.customers.find((c) => c.id === t.customerId)?.name ?? "Customer";
  return "Shop";
}
export function refOf(db: Database, t: Txn): string {
  const parts = [t.reference, t.orderId && db.orders.find((o) => o.id === t.orderId)?.number,
    t.reversesId && `Reverses ${db.txns.find((x) => x.id === t.reversesId)?.number}`,
    t.issueId && t.issueId !== t.id && t.type !== "reversal" && db.txns.find((x) => x.id === t.issueId)?.number];
  return parts.filter(Boolean).join(" · ");
}

/* ---------- customers ---------- */
const sumPostings = (txns: Txn[], account: Account, side: "debit" | "credit") =>
  sum(txns.flatMap((t) => t.postings.filter((p) => p.account === account && p.side === side).map((p) => p.amount)));
const openingOf = (txns: Txn[], account: Account) =>
  txns.filter((t) => t.type === "opening").flatMap((t) => t.postings).filter((p) => p.account === account).reduce<Dec>((a, p) => a.plus(signed(p)), ZERO);

/** Cash on a customer's side is their advance, unless it came from the shop buying gold: then the shop really has to pay it. */
export const holdsAdvance = (db: Database, customerId: string) => !db.txns.some((t) => t.customerId === customerId && t.type === "gold_settlement" && isActive(t) && t.postings.some((p) => p.account === "customer_cash" && p.side === "credit"));
export function customerSummary(db: Database, id: string) {
  const all = db.txns.filter((t) => t.customerId === id && !t.karigarId), live = all.filter(isActive);
  const of = (...types: TxnType[]) => live.filter((t) => types.includes(t.type));
  const cash = of("customer_cash");
  const moved = (dir: "in" | "out") => sum(cash.filter((t) => t.cash?.direction === dir).map((t) => t.cash!.amount));
  const required = sumPostings(of("order_booking"), "customer_gold", "debit").minus(sumPostings(of("order_cancel"), "customer_gold", "credit"));
  const deliveredFulfilled = sum(of("gold_delivery").map((t) => t.meta?.releasedFine ?? 0));
  const dates = all.map((t) => t.date).sort();
  return {
    openingGold: openingOf(live, "customer_gold"), deposited: sum(of("gold_deposit").map((t) => t.weight!.fine)),
    required, delivered: sum(of("gold_delivery").map((t) => t.weight!.fine)),
    undelivered: required.minus(deliveredFulfilled),
    settled: of("gold_settlement").flatMap((t) => t.postings).filter((p) => p.account === "customer_gold").reduce<Dec>((a, p) => a.plus(signed(p)), ZERO),
    gold: balance(db, { account: "customer_gold", partyId: id }),
    openingCash: openingOf(live, "customer_cash"), received: moved("in"), paid: moved("out"),
    charges: sumPostings(live.filter((t) => t.type === "gold_delivery" || (t.type === "customer_cash" && !t.cash?.direction && t.cash?.kind !== "Payment Adjustment") || t.type === "gold_settlement"), "customer_cash", "debit"),
    cash: balance(db, { account: "customer_cash", partyId: id }), cashCredit: holdsAdvance(db, id) ? "advance" : "to give",
    orders: db.orders.filter((o) => o.customerId === id), lastDate: dates.at(-1) ?? "",
  };
}

/* ---------- orders ---------- */
export function orderTotals(items: Pick<OrderItem, "gross" | "fine" | "amount" | "making">[]) {
  return { gross: sum(items.map((i) => i.gross)), fine: sum(items.map((i) => i.fine)), amount: sum(items.map((i) => i.amount)), making: sum(items.map((i) => i.making)) };
}
export function itemProgress(db: Database, order: Order, item: OrderItem) {
  const ds = db.txns.filter((t) => isActive(t) && t.type === "gold_delivery" && t.orderItemId === item.id);
  const released = sum(ds.map((t) => t.meta?.releasedFine ?? 0));
  const remaining = order.status === "Cancelled" ? ZERO : dec(item.fine).minus(released);
  return { released, remaining, deliveredFine: sum(ds.map((t) => t.weight!.fine)), deliveredGross: sum(ds.map((t) => t.weight!.gross)), done: remaining.lte(0) };
}
export function orderAdvance(db: Database, orderId: string) {
  return sum(db.txns.filter((t) => isActive(t) && t.type === "customer_cash" && t.orderId === orderId && t.cash?.direction === "in").map((t) => t.cash!.amount));
}
export const isOpenOrder = (o: Order) => o.status !== "Delivered" && o.status !== "Cancelled";

/* ---------- karigars ---------- */
export function cuttingDeduction(rules: KarigarRules, w: { issuedGross: Dec; issuedFine: Dec; returnedGross: Dec; returnedFine: Dec }): Dec {
  const v = dec(rules.goldValue), issued = rules.goldBasis === "issued";
  switch (rules.goldRule) {
    case "percent_fine": return (issued ? w.issuedFine : w.returnedFine).times(v).div(100).toDecimalPlaces(3, D.ROUND_HALF_UP);
    case "percent_gross": return (issued ? w.issuedGross : w.returnedGross).times(v).div(100).toDecimalPlaces(3, D.ROUND_HALF_UP);
    case "fixed_gold": return v;
    default: return ZERO;
  }
}
export function makingCharge(rules: KarigarRules, returnedGross: Dec): Dec {
  const v = dec(rules.makingValue);
  return rules.makingRule === "fixed" ? v : rules.makingRule === "per_gram" ? v.times(returnedGross).toDecimalPlaces(2, D.ROUND_HALF_UP) : ZERO;
}
export function describeRules(r: KarigarRules): { gold: string; making: string } {
  const basis = r.goldBasis === "issued" ? "issued" : "returned";
  return {
    gold: r.goldRule === "none" ? "No cutting deduction" : r.goldRule === "fixed_gold" ? `${dec(r.goldValue).toFixed(3)} g fixed per job` : `${dec(r.goldValue)}% of ${basis} ${r.goldRule === "percent_fine" ? "fine" : "gross"} gold`,
    making: r.makingRule === "none" ? "No making charge" : r.makingRule === "fixed" ? `₹${dec(r.makingValue)} per job` : `₹${dec(r.makingValue)} per gram`,
  };
}

export type JobStatus = "Issued" | "Part returned" | "To verify" | "Reconciled";
export function jobSummary(db: Database, issue: Txn) {
  const linked = db.txns.filter((t) => t.id !== issue.id && t.issueId === issue.id && isActive(t));
  const returns = linked.filter((t) => t.type === "gold_return"), recon = linked.find((t) => t.type === "reconciliation");
  const last = returns.at(-1);
  const rules = last?.meta?.rules ?? db.karigars.find((k) => k.id === issue.karigarId)?.rules ?? EMPTY_RULES;
  const issuedGross = dec(issue.weight!.gross), issuedFine = dec(issue.weight!.fine);
  const returnedGross = sum(returns.map((t) => t.weight!.gross)), returnedFine = sum(returns.map((t) => t.weight!.fine));
  const alloy = sum(returns.map((t) => t.weight!.alloy));
  const cutting = returns.length ? cuttingDeduction(rules, { issuedGross, issuedFine, returnedGross, returnedFine }) : ZERO;
  const difference = returnedFine.minus(issuedFine);
  const isLive = isActive(issue);
  /** net effect of this job on the karigar's gold ledger, including accepted adjustments */
  const net = isLive ? [issue, ...linked].flatMap((t) => t.postings).filter((p) => p.account === "karigar_gold").reduce<Dec>((a, p) => a.plus(signed(p)), ZERO) : ZERO;
  const complete = returns.length > 0 && (!!last?.meta?.finalReturn || returns.some((r) => r.meta?.finalReturn) || returnedFine.gte(issuedFine));
  const status: JobStatus = recon ? "Reconciled" : !returns.length ? "Issued" : !complete ? "Part returned" : difference.isZero() && cutting.isZero() ? "Reconciled" : "To verify";
  return {
    issue, returns, recon, rules, issuedGross, issuedFine, returnedGross, returnedFine, alloy, cutting, difference,
    expected: issuedFine.minus(cutting), pending: D.max(net, 0), excess: D.max(net.neg(), 0), net, status, isLive,
    making: sum(returns.map((t) => t.meta?.makingCharges ?? 0)),
  };
}
export type Job = ReturnType<typeof jobSummary>;
export const jobs = (db: Database, karigarId?: string): Job[] =>
  db.txns.filter((t) => t.type === "gold_issue" && isActive(t) && (!karigarId || t.karigarId === karigarId)).sort((a, b) => byDate(b, a)).map((t) => jobSummary(db, t));

export function karigarSummary(db: Database, id: string) {
  const live = db.txns.filter((t) => t.karigarId === id && isActive(t)), js = jobs(db, id);
  const net = balance(db, { account: "karigar_gold", partyId: id });
  const nonJob = net.minus(sum(js.map((j) => j.net)));
  const parts = [...js.map((j) => j.net), nonJob];
  const cash = balance(db, { account: "karigar_cash", partyId: id });
  return {
    openingGold: openingOf(live, "karigar_gold"), openingCash: openingOf(live, "karigar_cash"),
    issued: sum(live.filter((t) => t.type === "gold_issue").map((t) => t.weight!.fine)),
    returned: sum(live.filter((t) => t.type === "gold_return").map((t) => t.weight!.fine)),
    alloy: sum(live.filter((t) => t.type === "gold_return").map((t) => t.weight!.alloy)),
    cuttingAccepted: sum(live.map((t) => t.meta?.cuttingAccepted ?? 0)),
    pending: sum(parts.filter((p) => p.gt(0))), excess: sum(parts.filter((p) => p.lt(0))).neg(), net,
    earned: sumPostings(live.filter((t) => t.type !== "opening"), "karigar_cash", "credit"),
    paid: sum(live.filter((t) => t.type === "karigar_cash" && t.cash?.direction === "out").map((t) => t.cash!.amount)),
    cash, payable: D.max(cash.neg(), 0), advance: D.max(cash, 0),
    jobs: js, activeJobs: js.filter((j) => j.status !== "Reconciled").length, toVerify: js.filter((j) => j.status === "To verify"),
  };
}

/* ---------- stock ---------- */
export interface Bucket { metal: Metal; form: Form; purity: string; gross: Dec; fine: Dec }
export function stockBuckets(db: Database, metal?: Metal, asOf?: string): Bucket[] {
  const map = new Map<string, Bucket>();
  for (const t of db.txns) if (!asOf || t.date <= asOf) for (const p of t.postings) {
    if (p.account !== "shop_metal" || (metal && p.unit !== metal)) continue;
    const key = `${p.unit}|${p.form}|${p.purity}`, s = p.side === "debit" ? 1 : -1;
    const b = map.get(key) ?? { metal: p.unit as Metal, form: p.form ?? "raw", purity: p.purity ?? "100", gross: ZERO, fine: ZERO };
    map.set(key, { ...b, gross: b.gross.plus(dec(p.gross).times(s)), fine: b.fine.plus(dec(p.amount).times(s)) });
  }
  return [...map.values()].filter((b) => !b.gross.isZero() || !b.fine.isZero()).sort((a, b) => a.form === b.form ? dec(b.purity).cmp(a.purity) : a.form === "raw" ? -1 : 1);
}
export function bucketOf(db: Database, metal: Metal, form: Form, purity: string): Bucket {
  const p = dec(purity).toString();
  return stockBuckets(db, metal).find((b) => b.form === form && b.purity === p) ?? { metal, form, purity: p, gross: ZERO, fine: ZERO };
}
export function stockSummary(db: Database, metal: Metal) {
  const l = ledger(db, { account: "shop_metal", unit: metal }), b = stockBuckets(db, metal);
  // Inward/outward exclude reversed pairs so a corrected mistake does not inflate the totals.
  const live = db.txns.filter((t) => isActive(t) && t.type !== "opening").flatMap((t) => t.postings).filter((p) => p.account === "shop_metal" && p.unit === metal);
  return {
    opening: l.opening, current: l.closing,
    inward: sum(live.filter((p) => p.side === "debit").map((p) => p.amount)), outward: sum(live.filter((p) => p.side === "credit").map((p) => p.amount)),
    raw: sum(b.filter((x) => x.form === "raw").map((x) => x.fine)), finished: sum(b.filter((x) => x.form === "finished").map((x) => x.fine)),
    refinery: balance(db, { account: "refinery", unit: metal }), buckets: b,
  };
}

/* ---------- dashboard ---------- */
export function dashboard(db: Database) {
  const cs = db.customers.map((c) => ({ c, s: customerSummary(db, c.id) })), ks = db.karigars.map((k) => ({ k, s: karigarSummary(db, k.id) }));
  const live = db.txns.filter(isActive), cashIn = live.filter((t) => t.cash?.direction === "in"), cashOut = live.filter((t) => t.cash?.direction === "out");
  const pos = (xs: Dec[]) => sum(xs.filter((x) => x.gt(0))), neg = (xs: Dec[]) => sum(xs.filter((x) => x.lt(0))).neg();
  return {
    customers: db.customers.length, activeCustomers: db.customers.filter((c) => c.status === "active").length, karigars: db.karigars.length,
    activeOrders: db.orders.filter(isOpenOrder).length, pendingOrders: db.orders.filter((o) => o.status === "New" || o.status === "Gold Pending").length,
    completedOrders: db.orders.filter((o) => o.status === "Delivered").length,
    goldDue: pos(cs.map((x) => x.s.gold)), goldHeld: neg(cs.map((x) => x.s.gold)),
    issued: sum(ks.map((x) => x.s.issued)), returned: sum(ks.map((x) => x.s.returned)),
    karigarPending: sum(ks.map((x) => x.s.pending)), karigarExcess: sum(ks.map((x) => x.s.excess)),
    toVerify: ks.reduce((n, x) => n + x.s.toVerify.length, 0),
    gold: stockSummary(db, "gold"), silver: stockSummary(db, "silver"),
    cashDue: pos(cs.map((x) => x.s.cash)), cashAdvance: neg(cs.map((x) => x.s.cash)),
    karigarPaid: sum(ks.map((x) => x.s.paid)), karigarPayable: sum(ks.map((x) => x.s.payable)),
    received: sum(cashIn.map((t) => t.cash!.amount)), paid: sum(cashOut.map((t) => t.cash!.amount)),
  };
}
export function monthly(db: Database, today: string, months = 6) {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (months - 1 - i), 1)), key = d.toISOString().slice(0, 7);
    const ts = db.txns.filter((t) => isActive(t) && t.date.startsWith(key));
    const w = (type: TxnType) => sum(ts.filter((t) => t.type === type).map((t) => t.weight!.fine));
    return {
      key, label: d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }), deposited: w("gold_deposit").toNumber(), delivered: w("gold_delivery").toNumber(),
      orders: db.orders.filter((o) => o.date.startsWith(key) && o.status !== "Cancelled").length,
      received: sum(ts.filter((t) => t.cash?.direction === "in").map((t) => t.cash!.amount)).toNumber(),
    };
  });
}

export const TXN_LABEL: Record<TxnType, string> = {
  opening: "Opening balance", order_booking: "Order booked", order_cancel: "Order cancelled", gold_deposit: "Gold deposit",
  gold_delivery: "Delivery", gold_settlement: "Gold settled in cash", customer_cash: "Customer cash", gold_issue: "Gold issued",
  gold_return: "Karigar return", reconciliation: "Reconciliation", karigar_cash: "Karigar cash", stock_movement: "Stock movement",
  stock_reconciliation: "Stock count", reversal: "Reversal",
};
