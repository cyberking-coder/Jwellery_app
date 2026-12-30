import { dec, fmtNum, sum, type Dec } from "./decimal";
import { byDate, customerSummary, isActive, jobs, karigarSummary, ledger, partyName, refOf, TXN_LABEL } from "./selectors";
import type { Database, Txn, TxnType } from "./types";

export type CellKind = "text" | "date" | "grams" | "money" | "count" | "pct";
export interface ReportColumn { id: string; label: string; kind: CellKind; total?: boolean }
export type ReportRow = Record<string, string>;
export interface Report { columns: ReportColumn[]; rows: ReportRow[]; note?: string }
export interface ReportDef { id: string; label: string; group: string; /** balances are as at the end date rather than for a range */ asOf?: boolean; build: (db: Database, from: string, to: string) => Report }

const c = (id: string, label: string, kind: CellKind = "text", total = kind === "grams" || kind === "money" || kind === "count"): ReportColumn => ({ id, label, kind, total });
const s = (v: Dec) => v.toString();
/** Cuts the journal at a date so balance reports are true historical positions. */
const upTo = (db: Database, to: string): Database => {
  const txns = db.txns.filter((t) => t.date <= to), rev = new Set(txns.map((t) => t.reversesId).filter(Boolean));
  return { ...db, txns: txns.map((t) => ({ ...t, status: rev.has(t.id) ? "reversed" : "posted" })) };
};
const live = (db: Database, from: string, to: string, ...types: TxnType[]) => db.txns.filter((t) => isActive(t) && t.date >= from && t.date <= to && (!types.length || types.includes(t.type))).sort(byDate);
const weightCols = [c("gross", "Gross (g)", "grams"), c("purity", "Purity", "pct"), c("fine", "Fine (g)", "grams")];
const w = (t: Txn) => ({ gross: t.weight!.gross, purity: t.weight!.purity, fine: t.weight!.fine });
const split = (v: Dec) => ({ due: v.gt(0) ? s(v) : "0", held: v.lt(0) ? s(v.neg()) : "0" });

const stock = (unit: "gold" | "silver") => (db: Database, from: string, to: string): Report => {
  const l = ledger(db, { account: "shop_metal", unit }, { from, to });
  return {
    columns: [c("date", "Date", "date"), c("number", "Entry"), c("details", "Particulars"), c("in", "Inward (g)", "grams"), c("out", "Outward (g)", "grams"), c("balance", "Balance (g)", "grams", false)],
    rows: l.rows.map((r) => ({ date: r.date, number: r.number, details: r.description, in: s(r.debit), out: s(r.credit), balance: s(r.balance) })),
    note: `Fine weight. Opening ${fmtNum(l.oldBalance)} g, closing ${fmtNum(l.closing)} g.`,
  };
};

export const REPORTS: ReportDef[] = [
  { id: "customer-gold", label: "Customer gold outstanding", group: "Outstanding", asOf: true, build: (d, _f, to) => {
    const db = upTo(d, to);
    return { columns: [c("name", "Customer"), c("mobile", "Mobile"), c("required", "Required (g)", "grams"), c("deposited", "Deposited (g)", "grams"), c("delivered", "Delivered (g)", "grams"), c("due", "To receive (g)", "grams"), c("held", "To give (g)", "grams")],
      rows: db.customers.map((p) => { const x = customerSummary(db, p.id); return { name: p.name, mobile: p.mobile, required: s(x.required), deposited: s(x.deposited), delivered: s(x.delivered), ...split(x.gold) }; }), note: "Fine weight, including opening balances." };
  } },
  { id: "customer-cash", label: "Customer cash outstanding", group: "Outstanding", asOf: true, build: (d, _f, to) => {
    const db = upTo(d, to);
    return { columns: [c("name", "Customer"), c("mobile", "Mobile"), c("charges", "Billed (₹)", "money"), c("received", "Received (₹)", "money"), c("paid", "Paid (₹)", "money"), c("due", "To receive (₹)", "money"), c("held", "Advance held (₹)", "money")],
      rows: db.customers.map((p) => { const x = customerSummary(db, p.id); return { name: p.name, mobile: p.mobile, charges: s(x.charges), received: s(x.received), paid: s(x.paid), ...split(x.cash) }; }), note: "Balances include opening balances." };
  } },
  { id: "karigar-gold", label: "Karigar gold outstanding", group: "Outstanding", asOf: true, build: (d, _f, to) => {
    const db = upTo(d, to);
    return { columns: [c("name", "Karigar"), c("work", "Work type"), c("issued", "Issued (g)", "grams"), c("returned", "Returned (g)", "grams"), c("pending", "Pending (g)", "grams"), c("excess", "Excess (g)", "grams"), c("verify", "To verify", "count")],
      rows: db.karigars.map((p) => { const x = karigarSummary(db, p.id); return { name: p.name, work: p.workType, issued: s(x.issued), returned: s(x.returned), pending: s(x.pending), excess: s(x.excess), verify: String(x.toVerify.length) }; }), note: "Fine weight. Pending includes opening balances." };
  } },
  { id: "karigar-cash", label: "Karigar payment outstanding", group: "Outstanding", asOf: true, build: (d, _f, to) => {
    const db = upTo(d, to);
    return { columns: [c("name", "Karigar"), c("mobile", "Mobile"), c("earned", "Earned (₹)", "money"), c("paid", "Paid (₹)", "money"), c("payable", "Payable (₹)", "money"), c("advance", "Advance (₹)", "money")],
      rows: db.karigars.map((p) => { const x = karigarSummary(db, p.id); return { name: p.name, mobile: p.mobile, earned: s(x.earned), paid: s(x.paid), payable: s(x.payable), advance: s(x.advance) }; }) };
  } },
  { id: "daily", label: "Daily transactions", group: "Transactions", build: (db, from, to) => ({
    columns: [c("date", "Date", "date"), c("number", "Entry"), c("type", "Type"), c("party", "Party"), c("details", "Particulars"), c("fine", "Fine metal (g)", "grams", false), c("cash", "Cash (₹)", "money", false), c("by", "Entered by")],
    rows: db.txns.filter((t) => t.date >= from && t.date <= to).sort(byDate).map((t) => ({ date: t.date, number: t.number, type: TXN_LABEL[t.type], party: partyName(db, t), details: t.description + (t.status === "reversed" ? " (reversed)" : ""), fine: t.weight?.fine ?? "", cash: t.cash?.amount ?? "", by: t.createdBy })), note: "Every entry in the journal, including reversals." }) },
  { id: "monthly", label: "Monthly transactions", group: "Transactions", build: (db, from, to) => {
    const ts = live(db, from, to), months = [...new Set([...ts.map((t) => t.date.slice(0, 7)), ...db.orders.filter((o) => o.date >= from && o.date <= to).map((o) => o.date.slice(0, 7))])].sort();
    const f = (m: string, type: TxnType) => s(sum(ts.filter((t) => t.type === type && t.date.startsWith(m)).map((t) => t.weight!.fine)));
    const cash = (m: string, dir: string) => s(sum(ts.filter((t) => t.cash?.direction === dir && t.date.startsWith(m)).map((t) => t.cash!.amount)));
    return { columns: [c("month", "Month"), c("orders", "Orders", "count"), c("deposited", "Deposited (g)", "grams"), c("delivered", "Delivered (g)", "grams"), c("issued", "Issued (g)", "grams"), c("returned", "Returned (g)", "grams"), c("in", "Cash in (₹)", "money"), c("out", "Cash out (₹)", "money")],
      rows: months.map((m) => ({ month: m, orders: String(db.orders.filter((o) => o.date.startsWith(m) && o.date >= from && o.date <= to && o.status !== "Cancelled").length), deposited: f(m, "gold_deposit"), delivered: f(m, "gold_delivery"), issued: f(m, "gold_issue"), returned: f(m, "gold_return"), in: cash(m, "in"), out: cash(m, "out") })) };
  } },
  { id: "deposits", label: "Gold deposit report", group: "Gold", build: (db, from, to) => ({ columns: [c("date", "Date", "date"), c("number", "Entry"), c("party", "Customer"), c("type", "Gold type"), ...weightCols], rows: live(db, from, to, "gold_deposit").map((t) => ({ date: t.date, number: t.number, party: partyName(db, t), type: t.meta?.goldType ?? "", ...w(t) })) }) },
  { id: "deliveries", label: "Gold delivery report", group: "Gold", build: (db, from, to) => ({ columns: [c("date", "Date", "date"), c("number", "Entry"), c("party", "Customer"), c("item", "Item"), c("ref", "Order"), ...weightCols, c("charges", "Charges (₹)", "money")], rows: live(db, from, to, "gold_delivery").map((t) => ({ date: t.date, number: t.number, party: partyName(db, t), item: t.meta?.itemName ?? "", ref: refOf(db, t), ...w(t), charges: s(dec(t.meta?.makingCharges).plus(dec(t.meta?.otherCharges))) })) }) },
  { id: "karigar-performance", label: "Karigar performance", group: "Gold", build: (db, from, to) => ({
    columns: [c("name", "Karigar"), c("jobs", "Jobs", "count"), c("done", "Completed", "count"), c("late", "Returned late", "count"), c("open", "Overdue now", "count"), c("issued", "Issued (g)", "grams"), c("returned", "Returned (g)", "grams"), c("cutting", "Cutting accepted (g)", "grams"), c("making", "Making (₹)", "money")],
    rows: db.karigars.map((k) => {
      const js = jobs(db, k.id).filter((j) => j.issue.date >= from && j.issue.date <= to), done = js.filter((j) => j.status === "To verify" || j.status === "Reconciled");
      return { name: k.name, jobs: String(js.length), done: String(done.length), late: String(done.filter((j) => j.returns.at(-1)!.date > j.issue.meta!.expectedReturn!).length), open: String(js.filter((j) => !done.includes(j) && j.issue.meta!.expectedReturn! < to).length),
        issued: s(sum(js.map((j) => j.issuedFine))), returned: s(sum(js.map((j) => j.returnedFine))), cutting: s(sum(js.map((j) => j.recon?.meta?.cuttingAccepted ?? 0))), making: s(sum(js.map((j) => j.making))) };
    }), note: "Jobs issued in the selected period." }) },
  { id: "gold-stock", label: "Gold stock report", group: "Stock", build: stock("gold") },
  { id: "silver-stock", label: "Silver stock report", group: "Stock", build: stock("silver") },
  { id: "making", label: "Profit and making charges", group: "Profit", build: (db, from, to) => {
    const ps = live(db, from, to).flatMap((t) => t.postings.map((p) => ({ t, p })));
    const months = [...new Set(ps.filter((x) => x.p.account === "making_income" || x.p.account === "making_expense").map((x) => x.t.date.slice(0, 7)))].sort();
    const tot = (m: string, a: string) => sum(ps.filter((x) => x.p.account === a && x.t.date.startsWith(m)).map((x) => x.p.amount));
    const loss = (m: string) => ps.filter((x) => x.p.account === "metal_adjustment" && x.p.unit === "gold" && x.t.date.startsWith(m)).reduce((a, x) => (x.p.side === "debit" ? a.plus(x.p.amount) : a.minus(x.p.amount)), dec(0));
    return { columns: [c("month", "Month"), c("income", "Charged to customers (₹)", "money"), c("expense", "Making paid to karigars (₹)", "money"), c("margin", "Making margin (₹)", "money"), c("loss", "Net gold adjusted out (g)", "grams")],
      rows: months.map((m) => { const i = tot(m, "making_income"), e = tot(m, "making_expense"); return { month: m, income: s(i), expense: s(e), margin: s(i.minus(e)), loss: s(loss(m)) }; }),
      note: "Making margin only. Gold cutting and adjustments are shown in grams and not valued as profit or loss; rent, salaries and gold price changes are not included." };
  } },
];
export const reportTotals = (r: Report) => Object.fromEntries(r.columns.filter((x) => x.total).map((x) => [x.id, s(sum(r.rows.map((row) => row[x.id] || 0)))]));
