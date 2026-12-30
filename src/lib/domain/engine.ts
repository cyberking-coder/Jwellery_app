import { D, ZERO, calcFine, dec, fmtG, fmtINR, fmtPct, grams, rupees, sum, type Dec, type Num } from "./decimal";
import { commandSchema, MOVEMENTS, type Command, type CommandOf } from "./schemas";
import { permissionFor, PERMISSIONS, type Permission } from "./permissions";
import { balance, bucketOf, isActive, itemProgress, jobSummary, orderTotals, signed } from "./selectors";
import type { Account, Database, Form, Metal, Order, Posting, Txn, TxnType, Unit, Weight } from "./types";

export type ErrorCode = "INVALID" | "FORBIDDEN" | "NOT_FOUND" | "RULE" | "DUPLICATE_REQUEST" | "POSSIBLE_DUPLICATE";
export class DomainError extends Error {
  constructor(public code: ErrorCode, message: string, public field?: string) { super(message); }
}
export interface Context {
  user: string; permissions: Permission[]; now: string; today: string;
  /** one per opened form: replaying the same submission can never post twice */
  requestKey: string; allowDuplicate?: boolean; sample?: boolean;
}
export interface Result { message: string; id?: string; txnIds: string[] }

const PREFIX: Record<TxnType, string> = {
  opening: "OPN", order_booking: "OBK", order_cancel: "OCN", gold_deposit: "GDP", gold_delivery: "DLV", gold_settlement: "GST",
  customer_cash: "CSH", gold_issue: "ISS", gold_return: "RET", reconciliation: "REC", karigar_cash: "KCH",
  stock_movement: "STK", stock_reconciliation: "CNT", reversal: "REV",
};
type Extra = Partial<Omit<Posting, "account" | "unit" | "side" | "amount">>;
const post = (side: "debit" | "credit") => (account: Account, unit: Unit, amount: Num, x: Extra = {}): Posting =>
  ({ account, unit, side, amount: unit === "INR" ? rupees(amount) : grams(amount), ...x });
const dr = post("debit"), cr = post("credit");
const flip = (s: "debit" | "credit") => (s === "debit" ? "credit" : "debit");

function assertBalanced(postings: Posting[]) {
  const totals = new Map<Unit, Dec>();
  for (const p of postings) totals.set(p.unit, dec(totals.get(p.unit) ?? 0).plus(signed(p)));
  for (const [unit, t] of totals) if (!dec(t).isZero()) throw new DomainError("RULE", `Entry is out of balance for ${unit}; nothing was saved.`);
}

/**
 * Runs one command atomically: works on a private copy and returns it only if
 * every rule passes. An exception leaves the original database untouched.
 */
export function execute(current: Database, raw: unknown, ctx: Context): { db: Database; result: Result } {
  const parsed = commandSchema.safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    throw new DomainError("INVALID", i.message, i.path.join("."));
  }
  const cmd = parsed.data, need = permissionFor(cmd.type);
  if (need && !ctx.permissions.includes(need)) throw new DomainError("FORBIDDEN", `You do not have permission: ${PERMISSIONS[need].label}. Ask the Owner to enable it.`);
  if (current.txns.some((t) => t.requestKey === ctx.requestKey)) throw new DomainError("DUPLICATE_REQUEST", "This entry has already been saved. It was not posted again.");
  const run = new Run(structuredClone(current), ctx);
  const result = run.dispatch(cmd);
  run.finish();
  return { db: run.db, result: { ...result, txnIds: run.created.map((t) => t.id) } };
}

class Run {
  created: Txn[] = [];
  private n = 0;
  constructor(public db: Database, private ctx: Context) {}

  private uid() { return `${this.ctx.requestKey}-${++this.n}`; }
  private next(key: string, start = 0) { return (this.db.counters[key] = (this.db.counters[key] ?? start) + 1); }
  private notFuture(date: string) { if (date > this.ctx.today) throw new DomainError("RULE", "The date cannot be in the future.", "date"); }
  private customer(id: string) { const c = this.db.customers.find((x) => x.id === id); if (!c) throw new DomainError("NOT_FOUND", "Customer not found.", "customerId"); return c; }
  private karigar(id: string) { const k = this.db.karigars.find((x) => x.id === id); if (!k) throw new DomainError("NOT_FOUND", "Karigar not found.", "karigarId"); return k; }
  private activeCustomer(id: string) { const c = this.customer(id); if (c.status !== "active") throw new DomainError("RULE", `${c.name}'s account is inactive. Reactivate it first.`, "customerId"); return c; }
  private activeKarigar(id: string) { const k = this.karigar(id); if (k.status !== "active") throw new DomainError("RULE", `${k.name}'s account is inactive. Reactivate it first.`, "karigarId"); return k; }
  private order(id: string) { const o = this.db.orders.find((x) => x.id === id); if (!o) throw new DomainError("NOT_FOUND", "Order not found.", "orderId"); return o; }
  private txn(id: string) { const t = this.db.txns.find((x) => x.id === id); if (!t) throw new DomainError("NOT_FOUND", "Transaction not found."); return t; }
  private audit(action: string, detail: string, txnId?: string) {
    this.db.audit.push({ id: this.uid(), at: this.ctx.now, user: this.ctx.user, action, detail, txnId });
  }
  private weight(metal: Metal, gross: string, purity: string): Weight { return { metal, ...calcFine(gross, purity) }; }
  private metal(w: Weight, form: Form): Extra { return { gross: w.gross, purity: w.purity, form }; }

  private post(t: Pick<Txn, "type" | "date" | "description" | "postings"> & Partial<Txn>): Txn {
    this.notFuture(t.date);
    const postings = t.postings.filter((p) => !dec(p.amount).isZero() || !dec(p.gross).isZero());
    assertBalanced(postings);
    const seq = this.next("seq");
    const txn: Txn = {
      ...t, id: this.uid(), seq, number: `${PREFIX[t.type]}-${String(this.next(t.type)).padStart(4, "0")}`,
      createdAt: this.ctx.now, createdBy: this.ctx.user, status: "posted", requestKey: this.ctx.requestKey, postings,
      ...(this.ctx.sample ? { sample: true } : {}),
    };
    if (txn.type === "gold_issue") txn.issueId = txn.id;
    this.duplicateCheck(txn);
    this.db.txns.push(txn);
    this.created.push(txn);
    this.audit(t.type === "reversal" ? "Reversed" : "Posted", `${txn.number} · ${txn.description}`, txn.id);
    return txn;
  }

  private duplicateCheck(t: Txn) {
    if (this.ctx.allowDuplicate || ["opening", "reversal", "stock_reconciliation", "reconciliation", "order_cancel"].includes(t.type)) return;
    const sig = (x: Txn) => [x.type, x.customerId, x.karigarId, x.date, x.cash?.kind, x.meta?.movement, x.weight?.gross, x.weight?.purity,
      ...x.postings.map((p) => `${p.account}${p.side}${p.amount}`)].join("|");
    const twin = this.db.txns.find((x) => isActive(x) && x.type === t.type && sig(x) === sig(t));
    if (twin) throw new DomainError("POSSIBLE_DUPLICATE", `${twin.number} already records an identical entry (${twin.description}) on the same date.`);
  }

  /** Physical stock can never go below zero in any purity bucket. */
  finish() {
    const seen = new Set<string>();
    for (const p of this.created.flatMap((t) => t.postings)) {
      if (p.side !== "credit") continue;
      if (p.account === "shop_metal") {
        const key = `${p.unit}|${p.form}|${p.purity}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const b = bucketOf(this.db, p.unit as Metal, p.form!, p.purity!);
        if (b.gross.lt(0)) {
          const had = b.gross.plus(sum(this.created.flatMap((t) => t.postings).filter((x) => x.account === "shop_metal" && `${x.unit}|${x.form}|${x.purity}` === key).map((x) => signed({ ...x, amount: x.gross! }))).neg());
          throw new DomainError("RULE", `Not enough stock: only ${fmtG(D.max(had, 0))} of ${fmtPct(p.purity!)} ${p.form === "finished" ? "finished ornaments" : `raw ${p.unit}`} is in the shop.${p.form === "finished" ? " Record the karigar's return first." : ""}`, "gross");
        }
      }
      if (p.account === "refinery" && balance(this.db, { account: "refinery", unit: p.unit }).lt(0))
        throw new DomainError("RULE", "That is more fine metal than is currently out for refining.", "gross");
    }
  }

  dispatch(c: Command): Omit<Result, "txnIds"> {
    switch (c.type) {
      case "customer.create": return this.createParty("customer", c);
      case "karigar.create": return this.createParty("karigar", c);
      case "customer.update": case "karigar.update": return this.updateParty(c);
      case "party.opening": {
        const p = c.partyType === "customer" ? this.customer(c.partyId) : this.karigar(c.partyId);
        const key = c.partyType === "customer" ? "customerId" : "karigarId";
        if (this.db.txns.some((t) => t.type === "opening" && isActive(t) && t[key] === p.id)) throw new DomainError("RULE", "An opening balance already exists. Reverse it first to enter a corrected one.");
        if (!this.opening(c.partyType, p.id, p.name, c)) throw new DomainError("INVALID", "Enter an opening gold or cash balance.", "openingGold");
        return { message: `Opening balance set for ${p.name}`, id: p.id };
      }
      case "order.create": return this.createOrder(c);
      case "order.status": {
        const o = this.order(c.orderId);
        if (o.status === "Delivered" || o.status === "Cancelled") throw new DomainError("RULE", `A ${o.status.toLowerCase()} order cannot change status.`);
        this.audit("Order status", `${o.number}: ${o.status} → ${c.status}`);
        o.status = c.status;
        return { message: `${o.number} marked ${c.status}`, id: o.id };
      }
      case "order.cancel": return this.cancelOrder(c);
      case "gold.deposit": {
        const p = this.activeCustomer(c.customerId), w = this.weight("gold", c.gross, c.purity);
        this.post({
          type: "gold_deposit", date: c.date, customerId: p.id, weight: w, reference: c.reference, notes: c.notes, meta: { goldType: c.goldType },
          description: `${c.goldType} deposited · ${fmtG(w.gross)} @ ${fmtPct(w.purity)}`,
          postings: [dr("shop_metal", "gold", w.fine, this.metal(w, "raw")), cr("customer_gold", "gold", w.fine, { partyId: p.id, ...this.metal(w, "raw") })],
        });
        return { message: `${fmtG(w.fine)} fine gold deposited for ${p.name}`, id: p.id };
      }
      case "gold.delivery": return this.deliver(c);
      case "gold.settle": return this.settle(c);
      case "customer.cash": {
        const p = this.activeCustomer(c.customerId), x = { partyId: p.id };
        if (c.orderId && this.order(c.orderId).customerId !== p.id) throw new DomainError("RULE", "That order belongs to another customer.", "orderId");
        this.customerCash(p.id, c, x);
        return { message: `${c.kind} of ${fmtINR(c.amount)} saved for ${p.name}`, id: p.id };
      }
      case "karigar.issue": return this.issue(c);
      case "karigar.return": return this.returnGold(c);
      case "karigar.reconcile": return this.reconcile(c);
      case "karigar.cash": {
        const k = this.activeKarigar(c.karigarId), x = { partyId: k.id }, pays = ["Payment", "Advance Payment", "Making Charge Payment"].includes(c.kind);
        this.post({
          type: "karigar_cash", date: c.date, karigarId: k.id, reference: c.reference, notes: c.notes, description: `${c.kind}${pays ? ` · ${c.mode}` : ""}`,
          cash: { kind: c.kind, amount: rupees(c.amount), mode: pays ? c.mode : undefined, direction: pays ? "out" : undefined },
          postings: pays ? [dr("karigar_cash", "INR", c.amount, x), cr("cash_book", "INR", c.amount)]
            : c.kind === "Making Charge Due" ? [dr("making_expense", "INR", c.amount), cr("karigar_cash", "INR", c.amount, x)]
            : [post(c.adjustSide)("karigar_cash", "INR", c.amount, x), post(flip(c.adjustSide))("cash_adjustment", "INR", c.amount)],
        });
        return { message: `${c.kind} of ${fmtINR(c.amount)} saved for ${k.name}`, id: k.id };
      }
      case "stock.move": return this.moveStock(c);
      case "stock.reconcile": {
        const w = (g: Num) => this.weight(c.metal, dec(g).toFixed(3), c.metal === "gold" || c.metal === "silver" ? c.purity : "100");
        const book = bucketOf(this.db, c.metal, c.form, w(0).purity), diff = dec(c.counted).minus(book.gross), d = w(diff.abs());
        // At zero counted, clear the whole fine balance so no rounding residue is stranded.
        const fine = dec(c.counted).isZero() ? book.fine.abs() : dec(d.fine);
        const x = this.metal(d, c.form);
        this.post({
          type: "stock_reconciliation", date: c.date, notes: c.notes, weight: d, meta: { counted: c.counted, book: book.gross.toFixed(3), form: c.form },
          description: `Stock count ${c.metal} ${fmtPct(d.purity)} ${c.form}: ${diff.isZero() ? "matched" : `${diff.gt(0) ? "excess" : "short"} ${fmtG(diff.abs())}`}`,
          postings: diff.isZero() ? [] : diff.gt(0) ? [dr("shop_metal", c.metal, fine, x), cr("metal_adjustment", c.metal, fine)] : [dr("metal_adjustment", c.metal, fine), cr("shop_metal", c.metal, fine, x)],
        });
        return { message: diff.isZero() ? "Physical stock matches the books" : `Difference of ${fmtG(diff.abs())} posted as an adjustment` };
      }
      case "txn.reverse": return this.reverse(c);
      case "settings.update": {
        const s = this.db.settings;
        Object.assign(s, c.patch);
        if (c.patch.purities) s.purities = [...new Set(c.patch.purities.map((p) => dec(p).toString()))].sort((a, b) => dec(b).cmp(a));
        if (c.patch.goldRate || c.patch.silverRate)
          s.rateHistory = [...s.rateHistory.filter((r) => r.date !== this.ctx.today), { date: this.ctx.today, gold: s.goldRate, silver: s.silverRate }].slice(-60);
        this.audit("Settings", `Updated ${Object.keys(c.patch).join(", ")}`);
        return { message: "Settings saved" };
      }
      case "backup.mark": this.db.settings.lastBackupAt = this.ctx.now; this.audit("Backup", "Backup file downloaded"); return { message: "Backup file downloaded" };
      case "statement.create": {
        const p = c.partyType === "customer" ? this.customer(c.partyId) : this.karigar(c.partyId);
        const id = this.uid(), number = `STM-${String(this.next("statement")).padStart(4, "0")}`;
        this.db.statements.push({ id, number, partyType: c.partyType, partyId: p.id, from: c.from, to: c.to, createdAt: this.ctx.now, createdBy: this.ctx.user, asOfSeq: this.db.counters.seq ?? 0, shares: [], ...(this.ctx.sample ? { sample: true } : {}) });
        this.audit("Statement", `${number} generated for ${p.name}`);
        return { message: `${number} generated for ${p.name}`, id };
      }
      case "statement.share": {
        const s = this.db.statements.find((x) => x.id === c.statementId);
        if (!s) throw new DomainError("NOT_FOUND", "Statement not found.");
        s.shares.push({ at: this.ctx.now, channel: c.channel, note: c.note });
        this.audit("Statement", `${s.number}: ${c.channel} — ${c.note}`);
        return { message: c.note, id: s.id };
      }
    }
  }

  private createParty(kind: "customer" | "karigar", c: CommandOf<"customer.create"> | CommandOf<"karigar.create">) {
    this.notFuture(c.openedOn);
    const list = kind === "customer" ? this.db.customers : this.db.karigars;
    const same = list.find((x) => x.mobile === c.mobile);
    if (same) throw new DomainError("RULE", `${same.name} (${same.code}) already uses this mobile number.`, "mobile");
    const base = {
      id: this.uid(), code: `${kind === "customer" ? "CJ-C" : "CJ-K"}${String(this.next(kind)).padStart(3, "0")}`, name: c.name, mobile: c.mobile,
      address: c.address, notes: c.notes, openedOn: c.openedOn, status: c.status, ...(this.ctx.sample ? { sample: true } : {}),
    };
    if (c.type === "karigar.create") this.db.karigars.push({ ...base, workType: c.workType, rules: c.rules }); else this.db.customers.push(base);
    this.audit("Account opened", `${base.code} · ${base.name}`);
    this.opening(kind, base.id, base.name, c);
    return { message: `${base.name} added as ${base.code}`, id: base.id };
  }
  private opening(kind: "customer" | "karigar", partyId: string, name: string, c: { openedOn: string; openingGold: string; openingGoldSide: "debit" | "credit"; openingCash: string; openingCashSide: "debit" | "credit" }) {
    const g = dec(c.openingGold), m = dec(c.openingCash);
    if (g.isZero() && m.isZero()) return false;
    const x = { partyId, memo: "Opening balance (old khata)" };
    this.post({
      type: "opening", date: c.openedOn, [kind === "customer" ? "customerId" : "karigarId"]: partyId, description: `Opening balance · ${name}`,
      postings: [post(c.openingGoldSide)(`${kind}_gold`, "gold", g, x), post(flip(c.openingGoldSide))("opening_equity", "gold", g),
        post(c.openingCashSide)(`${kind}_cash`, "INR", m, x), post(flip(c.openingCashSide))("opening_equity", "INR", m)],
    });
    return true;
  }
  private updateParty(c: CommandOf<"customer.update"> | CommandOf<"karigar.update">) {
    const list = c.type === "customer.update" ? this.db.customers : this.db.karigars;
    const p = c.type === "customer.update" ? this.customer(c.id) : this.karigar(c.id);
    const same = list.find((x) => x.mobile === c.mobile && x.id !== p.id);
    if (same) throw new DomainError("RULE", `${same.name} already uses this mobile number.`, "mobile");
    const { type: _type, id: _id, ...fields } = c;
    const changed = Object.entries(fields).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(p[k as keyof typeof p])).map(([k]) => k);
    Object.assign(p, fields);
    this.audit("Account edited", `${p.code} · ${p.name}: ${changed.join(", ") || "no changes"}`);
    return { message: `${p.name}'s details saved`, id: p.id };
  }

  private createOrder(c: CommandOf<"order.create">) {
    const p = this.activeCustomer(c.customerId);
    const id = this.uid(), number = `ORD-${this.next("order", 1000)}`;
    const items = c.items.map((i) => {
      const w = calcFine(i.gross, i.purity);
      return { ...i, id: this.uid(), gross: w.gross, purity: w.purity, fine: w.fine, making: rupees(i.making), rate: rupees(i.rate), amount: rupees(dec(w.fine).times(i.rate).plus(i.making)) };
    });
    const o: Order = { id, number, customerId: p.id, date: c.date, expectedDelivery: c.expectedDelivery, items, notes: c.notes, status: c.status, createdBy: this.ctx.user, createdAt: this.ctx.now, ...(this.ctx.sample ? { sample: true } : {}) };
    this.db.orders.push(o);
    const fine = orderTotals(items).fine;
    // A booking is a commitment only. No metal moves until a deposit, issue or delivery is recorded.
    this.post({
      type: "order_booking", date: c.date, customerId: p.id, orderId: id, notes: c.notes,
      description: `Order ${number} booked · ${items.map((i) => `${i.name} ${fmtG(i.gross)} @ ${fmtPct(i.purity)}`).join(", ")}`,
      postings: [dr("customer_gold", "gold", fine, { partyId: p.id }), cr("order_commitment", "gold", fine)],
    });
    if (dec(c.advance).gt(0)) this.customerCash(p.id, { date: c.date, kind: "Advance Received", amount: c.advance, mode: c.advanceMode, adjustSide: "credit", reference: "", notes: "Advance with order", orderId: id }, { partyId: p.id });
    return { message: `${number} created · ${fmtG(fine)} fine gold required`, id };
  }
  private cancelOrder(c: CommandOf<"order.cancel">) {
    const o = this.order(c.orderId);
    if (o.status === "Delivered" || o.status === "Cancelled") throw new DomainError("RULE", `This order is already ${o.status.toLowerCase()}.`);
    if (c.date < o.date) throw new DomainError("RULE", "Cancellation cannot be before the order date.", "date");
    const remaining = sum(o.items.map((i) => itemProgress(this.db, o, i).remaining));
    this.post({
      type: "order_cancel", date: c.date, customerId: o.customerId, orderId: o.id, notes: c.reason, description: `Order ${o.number} cancelled · requirement released (${c.reason})`,
      postings: [dr("order_commitment", "gold", remaining), cr("customer_gold", "gold", remaining, { partyId: o.customerId })],
    });
    o.status = "Cancelled";
    return { message: `${o.number} cancelled; ${fmtG(remaining)} requirement released`, id: o.id };
  }

  private customerCash(customerId: string, c: { date: string; kind: string; amount: string; mode: string; adjustSide: "debit" | "credit"; reference: string; notes: string; orderId?: string }, x: Extra) {
    const inward = c.kind === "Cash Received" || c.kind === "Advance Received", outward = c.kind === "Cash Paid" || c.kind === "Refund";
    this.post({
      type: "customer_cash", date: c.date, customerId, orderId: c.orderId || undefined, reference: c.reference, notes: c.notes,
      description: `${c.kind}${inward || outward ? ` · ${c.mode}` : ""}`,
      cash: { kind: c.kind, amount: rupees(c.amount), mode: inward || outward ? c.mode : undefined, direction: inward ? "in" : outward ? "out" : undefined },
      postings: inward ? [dr("cash_book", "INR", c.amount), cr("customer_cash", "INR", c.amount, x)]
        : outward ? [dr("customer_cash", "INR", c.amount, x), cr("cash_book", "INR", c.amount)]
        : c.kind === "Payment Adjustment" ? [post(c.adjustSide)("customer_cash", "INR", c.amount, x), post(flip(c.adjustSide))("cash_adjustment", "INR", c.amount)]
        : [dr("customer_cash", "INR", c.amount, x), cr("making_income", "INR", c.amount)],
    });
  }

  private deliver(c: CommandOf<"gold.delivery">) {
    const p = this.activeCustomer(c.customerId), w = this.weight("gold", c.gross, c.purity), x = { partyId: p.id };
    let released: Dec = ZERO, closes = false;
    const o = c.orderId ? this.order(c.orderId) : undefined;
    if (o) {
      if (o.customerId !== p.id) throw new DomainError("RULE", "That order belongs to another customer.", "orderId");
      if (o.status === "Cancelled") throw new DomainError("RULE", "This order is cancelled.", "orderId");
      if (c.date < o.date) throw new DomainError("RULE", "Delivery cannot be before the order date.", "date");
      const item = o.items.find((i) => i.id === c.orderItemId);
      if (!item) throw new DomainError("NOT_FOUND", "Order item not found.", "orderItemId");
      const { remaining, done } = itemProgress(this.db, o, item);
      if (done) throw new DomainError("RULE", "This item has already been delivered in full.", "orderItemId");
      closes = c.closesItem || remaining.lte(w.fine);
      released = closes ? remaining : dec(w.fine);
    }
    const charges = dec(c.making).plus(c.other);
    this.post({
      type: "gold_delivery", date: c.date, customerId: p.id, orderId: o?.id, orderItemId: o ? c.orderItemId : undefined, notes: c.notes, weight: w,
      meta: { itemName: c.itemName, form: c.form, makingCharges: rupees(c.making), otherCharges: rupees(c.other), releasedFine: grams(released), closesItem: closes },
      description: `Delivered ${c.itemName} · ${fmtG(w.gross)} @ ${fmtPct(w.purity)}`,
      postings: [
        cr("shop_metal", "gold", w.fine, this.metal(w, c.form)), dr("customer_gold", "gold", w.fine, { ...x, ...this.metal(w, c.form) }),
        // The booked requirement is replaced by the actual weight handed over, never counted twice.
        dr("order_commitment", "gold", released), cr("customer_gold", "gold", released, { ...x, memo: `Booked requirement of ${o?.number ?? ""} fulfilled` }),
        dr("customer_cash", "INR", charges, { ...x, memo: `Making & other charges · ${c.itemName}` }), cr("making_income", "INR", charges),
      ],
    });
    if (o) this.refreshOrder(o);
    return { message: `${c.itemName} delivered to ${p.name} · ${fmtG(w.fine)} fine gold`, id: p.id };
  }

  private settle(c: CommandOf<"gold.settle">) {
    const p = this.activeCustomer(c.customerId), bal = balance(this.db, { account: "customer_gold", partyId: p.id }), buys = c.direction === "customer_buys";
    const limit = buys ? D.max(bal, 0) : D.max(bal.neg(), 0);
    if (dec(c.fine).gt(limit)) throw new DomainError("RULE", buys ? `${p.name} has only ${fmtG(limit)} of gold due.` : `The shop holds only ${fmtG(limit)} for ${p.name}.`, "fine");
    const amount = rupees(dec(c.fine).times(c.rate)), x = { partyId: p.id }, s = buys ? cr : dr, o = buys ? dr : cr;
    this.post({
      type: "gold_settlement", date: c.date, customerId: p.id, notes: c.notes, meta: { rate: rupees(c.rate) },
      weight: this.weight("gold", c.fine, "100"), description: `${fmtG(c.fine)} fine gold settled in cash @ ${fmtINR(c.rate)}/g`,
      postings: [s("customer_gold", "gold", c.fine, x), o("gold_settlement", "gold", c.fine), o("customer_cash", "INR", amount, x), s("gold_settlement", "INR", amount)],
    });
    return { message: `${fmtG(c.fine)} converted to ${fmtINR(amount)} on the cash ledger`, id: p.id };
  }

  private issue(c: CommandOf<"karigar.issue">) {
    const k = this.activeKarigar(c.karigarId), w = this.weight("gold", c.gross, c.purity), o = c.orderId ? this.order(c.orderId) : undefined;
    if (o && !["New", "Gold Pending", "In Production", "Ready"].includes(o.status)) throw new DomainError("RULE", `Order ${o.number} is ${o.status.toLowerCase()}.`, "orderId");
    if (o && c.orderItemId && !o.items.some((i) => i.id === c.orderItemId)) throw new DomainError("NOT_FOUND", "Order item not found.", "orderItemId");
    this.post({
      type: "gold_issue", date: c.date, karigarId: k.id, customerId: o?.customerId, orderId: o?.id, orderItemId: o ? c.orderItemId || undefined : undefined, weight: w, notes: c.notes,
      meta: { itemName: c.itemName, expectedReturn: c.expectedReturn }, description: `Gold issued for ${c.itemName} · ${fmtG(w.gross)} @ ${fmtPct(w.purity)}`,
      postings: [dr("karigar_gold", "gold", w.fine, { partyId: k.id, ...this.metal(w, "raw") }), cr("shop_metal", "gold", w.fine, this.metal(w, "raw"))],
    });
    if (o) this.refreshOrder(o);
    return { message: `${fmtG(w.fine)} fine gold issued to ${k.name}`, id: k.id };
  }
  private returnGold(c: CommandOf<"karigar.return">) {
    const issue = this.txn(c.issueId), k = this.karigar(issue.karigarId ?? "");
    if (issue.type !== "gold_issue" || !isActive(issue)) throw new DomainError("RULE", "Choose an active gold issue.", "issueId");
    if (jobSummary(this.db, issue).status === "Reconciled") throw new DomainError("RULE", `${issue.number} is already reconciled.`, "issueId");
    if (c.date < issue.date) throw new DomainError("RULE", "Return cannot be before the issue date.", "date");
    const w = this.weight("gold", c.gross, c.purity);
    this.post({
      type: "gold_return", date: c.date, karigarId: k.id, customerId: issue.customerId, orderId: issue.orderId, orderItemId: issue.orderItemId, issueId: issue.id, weight: w, notes: c.notes,
      meta: { itemName: c.itemName, form: c.form, finalReturn: c.finalReturn, rules: c.rules, makingCharges: rupees(c.making) },
      description: `Returned ${c.itemName} · ${fmtG(w.gross)} @ ${fmtPct(w.purity)} (alloy ${fmtG(w.alloy)})`,
      postings: [dr("shop_metal", "gold", w.fine, this.metal(w, c.form)), cr("karigar_gold", "gold", w.fine, { partyId: k.id, ...this.metal(w, c.form) }),
        dr("making_expense", "INR", c.making), cr("karigar_cash", "INR", c.making, { partyId: k.id, memo: `Making charge · ${c.itemName}` })],
    });
    const j = jobSummary(this.db, issue), o = issue.orderId ? this.order(issue.orderId) : undefined;
    if (o) this.refreshOrder(o);
    return { message: j.status === "To verify" ? `Return saved. Difference of ${j.difference.gt(0) ? "+" : ""}${fmtG(j.difference)} needs verification` : `${fmtG(w.fine)} fine gold returned by ${k.name}`, id: k.id };
  }
  private reconcile(c: CommandOf<"karigar.reconcile">) {
    const issue = this.txn(c.issueId), j = jobSummary(this.db, issue), k = this.karigar(issue.karigarId ?? "");
    if (j.status !== "To verify") throw new DomainError("RULE", `${issue.number} is not awaiting verification.`);
    if (c.date < j.returns.at(-1)!.date) throw new DomainError("RULE", "Verification cannot be before the last return.", "date");
    const cutting = c.cuttingDecision === "accept" ? j.cutting : ZERO, after = j.net.minus(cutting), x = { partyId: k.id };
    const postings = [dr("metal_adjustment", "gold", cutting), cr("karigar_gold", "gold", cutting, { ...x, memo: "Cutting deduction accepted" })];
    if (c.differenceDecision === "adjust" && !after.isZero()) {
      const s = after.gt(0) ? cr : dr, o = after.gt(0) ? dr : cr;
      postings.push(s("karigar_gold", "gold", after.abs(), { ...x, memo: after.gt(0) ? "Short gold written off after verification" : "Excess gold adjusted after verification" }), o("metal_adjustment", "gold", after.abs()));
    }
    this.post({
      type: "reconciliation", date: c.date, karigarId: k.id, customerId: issue.customerId, orderId: issue.orderId, issueId: issue.id, notes: c.notes, postings,
      meta: { cuttingDecision: c.cuttingDecision, cuttingAccepted: grams(cutting), differenceDecision: c.differenceDecision, differenceAdjusted: c.differenceDecision === "adjust" ? grams(after) : "0.000" },
      description: `${issue.number} verified · difference ${j.difference.gt(0) ? "+" : ""}${fmtG(j.difference)} ${c.differenceDecision === "adjust" ? "adjusted" : "carried forward"}`,
    });
    return { message: `${issue.number} reconciled for ${k.name}`, id: k.id };
  }

  private moveStock(c: CommandOf<"stock.move">) {
    const w = this.weight(c.metal, c.gross, c.metal === "gold" || c.metal === "silver" ? c.purity : "100"), m = c.metal, x = this.metal(w, c.form);
    const shopIn = dr("shop_metal", m, w.fine, x), shopOut = cr("shop_metal", m, w.fine, x);
    const postings: Posting[] = {
      opening: [shopIn, cr("opening_equity", m, w.fine)],
      inward: [shopIn, cr("external", m, w.fine)], outward: [dr("external", m, w.fine), shopOut],
      to_refinery: [dr("refinery", m, w.fine, x), shopOut], from_refinery: [shopIn, cr("refinery", m, w.fine, x)],
      refinery_loss: [dr("metal_adjustment", m, w.fine), cr("refinery", m, w.fine, x)],
      adjust_add: [shopIn, cr("metal_adjustment", m, w.fine)], adjust_less: [dr("metal_adjustment", m, w.fine), shopOut],
    }[c.movement];
    this.post({
      type: c.movement === "opening" ? "opening" : "stock_movement", date: c.date, reference: c.reference, notes: c.notes, weight: w, meta: { movement: c.movement, form: c.form }, postings,
      description: `${m[0].toUpperCase()}${m.slice(1)} · ${MOVEMENTS[c.movement]} · ${fmtG(w.gross)}${m === "gold" || m === "silver" ? ` @ ${fmtPct(w.purity)}` : ""}`,
    });
    return { message: `${fmtG(w.fine)} ${m} recorded` };
  }

  private reverse(c: CommandOf<"txn.reverse">) {
    const t = this.txn(c.txnId), o = t.orderId ? this.order(t.orderId) : undefined;
    if (t.type === "reversal") throw new DomainError("RULE", "A reversal cannot be reversed. Post a fresh entry instead.");
    if (t.status === "reversed") throw new DomainError("RULE", `${t.number} is already reversed.`);
    if (t.type === "order_booking") throw new DomainError("RULE", "Cancel the order instead of reversing its booking.");
    if (c.date < t.date) throw new DomainError("RULE", "The reversal cannot be dated before the original entry.", "date");
    const linked = this.db.txns.filter((x) => x.issueId === (t.issueId ?? "-") && x.id !== t.id && isActive(x));
    if (t.type === "gold_issue" && linked.length) throw new DomainError("RULE", `Reverse the linked entries first: ${linked.map((x) => x.number).join(", ")}.`);
    if (t.type === "gold_return" && linked.some((x) => x.type === "reconciliation")) throw new DomainError("RULE", "This job has been reconciled. Reverse the reconciliation first.");
    if (t.type === "gold_delivery" && o?.status === "Cancelled") throw new DomainError("RULE", "The order was cancelled after this delivery. Reverse the cancellation first.");
    const r = this.post({
      type: "reversal", date: c.date, reversesId: t.id, reversalReason: c.reason, customerId: t.customerId, karigarId: t.karigarId, orderId: t.orderId, notes: c.reason,
      description: `Reversal of ${t.number} · ${c.reason}`,
      postings: t.postings.map((p) => ({ ...p, side: flip(p.side), memo: `Reversal of ${t.number}: ${p.memo ?? t.description}` })),
    });
    t.status = "reversed"; t.reversedById = r.id;
    if (o) { if (t.type === "order_cancel") o.status = "New"; this.refreshOrder(o, true); }
    return { message: `${t.number} reversed by ${r.number}`, id: r.id };
  }

  /** Moves the order status along with what has actually been recorded. */
  private refreshOrder(o: Order, reversing = false) {
    if (o.status === "Cancelled") return;
    const before = o.status, js = this.db.txns.filter((t) => t.type === "gold_issue" && t.orderId === o.id && isActive(t)).map((t) => jobSummary(this.db, t));
    if (o.items.every((i) => itemProgress(this.db, o, i).done)) o.status = "Delivered";
    else if (js.length) o.status = js.every((j) => j.status === "To verify" || j.status === "Reconciled") && this.itemsCovered(o, js) ? "Ready" : "In Production";
    else if (reversing && before !== "New" && before !== "Gold Pending") o.status = "Gold Pending";
    if (before !== o.status) this.audit("Order status", `${o.number}: ${before} → ${o.status}`);
  }
  private itemsCovered(o: Order, js: { issue: Txn }[]) {
    const ids = js.map((j) => j.issue.orderItemId);
    return ids.includes(undefined) || o.items.every((i) => ids.includes(i.id) || itemProgress(this.db, o, i).done);
  }
}
