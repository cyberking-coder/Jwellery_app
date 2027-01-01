import { ZERO, dec, fmtG, fmtINR, fmtNum, fmtPct, sum, type Dec } from "@/lib/domain/decimal";
import { byDate, databaseAt, describeRules, holdsAdvance, isActive, jobs, ledger, signed } from "@/lib/domain/selectors";
import type { Database, Settings, StatementRecord, TxnType } from "@/lib/domain/types";
import { fmtDate } from "@/lib/utils";

export interface PdfTable { title: string; columns: { label: string; width: number; right?: boolean }[]; rows: string[][]; total?: string[]; note?: string; empty?: string }
export interface SummaryBlock { title: string; lines: { label: string; value: string; strong?: boolean }[]; footer: string }
export interface StatementDoc {
  kind: "customer" | "karigar"; settings: Settings; number: string; date: string; period: string; sample: boolean;
  party: { name: string; code: string; mobile: string; address: string; extra?: string }; tables: PdfTable[]; summary: SummaryBlock[]; notes: string[];
}
const side = (v: Dec, unit: "g" | "₹") => v.isZero() ? "Nil" : `${unit === "g" ? fmtG(v.abs()) : fmtINR(v.abs())} ${v.gt(0) ? "Dr" : "Cr"}`;
const plus = (v: Dec) => `${v.gt(0) ? "+" : ""}${fmtNum(v)}`;

export function buildStatement(live: Database, rec: StatementRecord): StatementDoc {
  const db = databaseAt(live, rec.asOfSeq), cust = rec.partyType === "customer";
  const party = (cust ? db.customers : db.karigars).find((p) => p.id === rec.partyId)!;
  const kar = db.karigars.find((p) => p.id === rec.partyId);
  const inRange = (d: string) => d >= rec.from && d <= rec.to;
  const txns = db.txns.filter((t) => isActive(t) && (cust ? t.customerId === party.id && !t.karigarId : t.karigarId === party.id) && inRange(t.date)).sort(byDate);
  const of = (t: TxnType) => txns.filter((x) => x.type === t);

  const block = (unit: "g" | "₹"): SummaryBlock => {
    const account = `${cust ? "customer" : "karigar"}_${unit === "g" ? "gold" : "cash"}` as const;
    const l = ledger(db, { account, partyId: party.id }, { from: rec.from, to: rec.to });
    const openingInRange = l.rows.filter((r) => r.txn.type === "opening").reduce<Dec>((a, r) => a.plus(signed(r.posting)), ZERO);
    const old = l.oldBalance.plus(openingInRange), net = l.closing.minus(old), f = unit === "g" ? fmtG : fmtINR;
    const rows = l.rows.filter((r) => r.txn.type !== "opening" && isActive(r.txn)), lines: SummaryBlock["lines"] = [];
    let left = net;
    const add = (label: string, v: Dec) => { left = left.minus(v); if (!v.isZero()) lines.push({ label, value: `${v.gt(0) ? "+" : "−"} ${f(v.abs())}` }); };
    const pick = (test: (r: (typeof rows)[number]) => boolean) => rows.filter(test).reduce<Dec>((a, r) => a.plus(signed(r.posting)), ZERO);
    if (cust && unit === "g") {
      add("Gold required for orders", pick((r) => r.txn.type === "order_booking"));
      add("Gold deposited", pick((r) => r.txn.type === "gold_deposit"));
      add("Gold delivered in ornaments", pick((r) => r.txn.type === "gold_delivery" && r.posting.side === "debit"));
      add("Order requirement fulfilled", pick((r) => (r.txn.type === "gold_delivery" && r.posting.side === "credit") || r.txn.type === "order_cancel"));
      add("Settled in cash", pick((r) => r.txn.type === "gold_settlement"));
    } else if (cust) {
      add("Making, charges and gold sold", pick((r) => r.posting.side === "debit" && !r.txn.cash?.direction && r.txn.cash?.kind !== "Payment Adjustment"));
      add("Cash received", pick((r) => r.txn.cash?.direction === "in")); add("Cash paid", pick((r) => r.txn.cash?.direction === "out"));
    } else if (unit === "g") {
      add("Gold issued", pick((r) => r.txn.type === "gold_issue")); add("Gold returned", pick((r) => r.txn.type === "gold_return"));
      add("Cutting deduction accepted", sum(of("reconciliation").map((t) => t.meta?.cuttingAccepted ?? 0)).neg());
      add("Difference adjusted", pick((r) => r.txn.type === "reconciliation").plus(sum(of("reconciliation").map((t) => t.meta?.cuttingAccepted ?? 0))));
    } else {
      add("Making charges earned", pick((r) => r.posting.side === "credit" && r.txn.cash?.kind !== "Payment Adjustment")); add("Payments made", pick((r) => r.txn.cash?.direction === "out"));
    }
    add("Adjustments and corrections", left);
    const v = l.closing;
    return {
      title: unit === "g" ? "Fine gold account" : "Cash account",
      lines: [{ label: "Old balance", value: side(old, unit), strong: true }, ...lines, { label: "Current balance (this period)", value: side(net, unit) }, { label: "Total balance", value: side(v, unit), strong: true }],
      footer: v.isZero() ? "Account is settled" : `${f(v.abs())} ${v.gt(0) ? `to be received from ${party.name}` : unit === "₹" && cust && holdsAdvance(db, party.id) ? `advance from ${party.name}, to be adjusted in the bill` : `to be given to ${party.name}`}`,
    };
  };

  const waiting = cust ? [] : jobs(db, party.id).filter((j) => j.status === "To verify");
  const tables: PdfTable[] = [];
  if (cust) {
    const showRate = db.settings.showRateOnPdf, orders = db.orders.filter((o) => o.customerId === party.id && inRange(o.date)).sort((a, b) => (a.date < b.date ? -1 : 1));
    const live = orders.filter((o) => !db.txns.some((t) => t.type === "order_cancel" && t.orderId === o.id && isActive(t)) && db.txns.some((t) => t.type === "order_booking" && t.orderId === o.id));
    const items = live.flatMap((o) => o.items.map((i) => ({ o, i })));
    tables.push({
      title: "Item details", empty: "No orders in this period",
      columns: [{ label: "Date", width: 12 }, { label: "Order", width: 11 }, { label: "Item", width: showRate ? 21 : 38 }, { label: "Gross (g)", width: 10, right: true }, { label: "Purity", width: 8, right: true }, { label: "Fine (g)", width: 10, right: true }, ...(showRate ? [{ label: "Rate/g", width: 10, right: true }, { label: "Making", width: 9, right: true }] : []), { label: "Amount*", width: showRate ? 9 + 3 : 11, right: true }],
      rows: items.map(({ o, i }) => [fmtDate(o.date), o.number, i.name, fmtNum(i.gross), fmtPct(i.purity), fmtNum(i.fine), ...(showRate ? [fmtINR(i.rate), fmtINR(i.making)] : []), fmtINR(i.amount)]),
      total: items.length ? ["", "", "Total", fmtNum(sum(items.map((x) => x.i.gross))), "", fmtNum(sum(items.map((x) => x.i.fine))), ...(showRate ? ["", fmtINR(sum(items.map((x) => x.i.making)))] : []), fmtINR(sum(items.map((x) => x.i.amount)))] : undefined,
      note: "*Estimate at the rate shown, including gold value and making. Gold is settled in grams; only charges are billed in cash, on delivery.",
    });
    const dep = of("gold_deposit"), del = of("gold_delivery");
    tables.push({
      title: "Gold deposits", empty: "No gold deposited in this period",
      columns: [{ label: "Date", width: 14 }, { label: "Entry", width: 14 }, { label: "Gold type", width: 36 }, { label: "Gross (g)", width: 13, right: true }, { label: "Purity", width: 10, right: true }, { label: "Fine (g)", width: 13, right: true }],
      rows: dep.map((t) => [fmtDate(t.date), t.number, [t.meta?.goldType, t.reference].filter(Boolean).join(" · "), fmtNum(t.weight!.gross), fmtPct(t.weight!.purity), fmtNum(t.weight!.fine)]),
      total: dep.length ? ["", "", "Total", fmtNum(sum(dep.map((t) => t.weight!.gross))), "", fmtNum(sum(dep.map((t) => t.weight!.fine)))] : undefined,
    }, {
      title: "Gold deliveries", empty: "No deliveries in this period",
      columns: [{ label: "Date", width: 14 }, { label: "Entry", width: 14 }, { label: "Item", width: 26 }, { label: "Gross (g)", width: 12, right: true }, { label: "Purity", width: 9, right: true }, { label: "Fine (g)", width: 12, right: true }, { label: "Charges", width: 13, right: true }],
      rows: del.map((t) => [fmtDate(t.date), t.number, t.meta?.itemName ?? "", fmtNum(t.weight!.gross), fmtPct(t.weight!.purity), fmtNum(t.weight!.fine), fmtINR(dec(t.meta?.makingCharges).plus(dec(t.meta?.otherCharges)))]),
      total: del.length ? ["", "", "Total", fmtNum(sum(del.map((t) => t.weight!.gross))), "", fmtNum(sum(del.map((t) => t.weight!.fine))), fmtINR(sum(del.flatMap((t) => [t.meta?.makingCharges ?? 0, t.meta?.otherCharges ?? 0])))] : undefined,
    });
  } else {
    const js = jobs(db, party.id).filter((j) => inRange(j.issue.date) || j.returns.some((r) => inRange(r.date))).reverse();
    const iss = of("gold_issue"), ret = of("gold_return");
    tables.push({
      title: "Gold issued", empty: "No gold issued in this period",
      columns: [{ label: "Date", width: 14 }, { label: "Entry", width: 14 }, { label: "For item", width: 36 }, { label: "Weight (g)", width: 13, right: true }, { label: "Purity", width: 10, right: true }, { label: "Fine (g)", width: 13, right: true }],
      rows: iss.map((t) => [fmtDate(t.date), t.number, [t.meta?.itemName, db.orders.find((o) => o.id === t.orderId)?.number].filter(Boolean).join(" · "), fmtNum(t.weight!.gross), fmtPct(t.weight!.purity), fmtNum(t.weight!.fine)]),
      total: iss.length ? ["", "", "Total", fmtNum(sum(iss.map((t) => t.weight!.gross))), "", fmtNum(sum(iss.map((t) => t.weight!.fine)))] : undefined,
    }, {
      title: "Gold returned", empty: "No gold returned in this period",
      columns: [{ label: "Date", width: 13 }, { label: "Entry", width: 12 }, { label: "Item", width: 24 }, { label: "Gross (g)", width: 11, right: true }, { label: "Purity", width: 8, right: true }, { label: "Fine (g)", width: 11, right: true }, { label: "Alloy (g)", width: 10, right: true }, { label: "Making", width: 11, right: true }],
      rows: ret.map((t) => [fmtDate(t.date), t.number, t.meta?.itemName ?? "", fmtNum(t.weight!.gross), fmtPct(t.weight!.purity), fmtNum(t.weight!.fine), fmtNum(t.weight!.alloy), fmtINR(t.meta?.makingCharges ?? 0)]),
      total: ret.length ? ["", "", "Total", fmtNum(sum(ret.map((t) => t.weight!.gross))), "", fmtNum(sum(ret.map((t) => t.weight!.fine))), fmtNum(sum(ret.map((t) => t.weight!.alloy))), fmtINR(sum(ret.map((t) => t.meta?.makingCharges ?? 0)))] : undefined,
    }, {
      title: "Difference and cutting", empty: "No jobs in this period",
      columns: [{ label: "Issue", width: 11 }, { label: "Issued (g)", width: 12, right: true }, { label: "Returned (g)", width: 13, right: true }, { label: "Difference (g)", width: 14, right: true }, { label: "Cutting rule", width: 25 }, { label: "Cutting (g)", width: 11, right: true }, { label: "Status", width: 14 }],
      rows: js.map((j) => [j.issue.number, fmtNum(j.issuedFine), fmtNum(j.returnedFine), j.returns.length ? plus(j.difference) : "—", describeRules(j.rules).gold, j.returns.length ? fmtNum(j.cutting) : "—", j.status]),
      note: "Cutting is shown separately and affects the balance only once verified by the shop.",
    });
  }
  const cash = ledger(db, { account: cust ? "customer_cash" : "karigar_cash", partyId: party.id }, { from: rec.from, to: rec.to }).rows.filter((r) => r.txn.type !== "opening");
  tables.push({
    title: "Cash transactions", empty: "No cash entries in this period",
    columns: [{ label: "Date", width: 14 }, { label: "Entry", width: 14 }, { label: "Particulars", width: 42 }, { label: "Debit (₹)", width: 15, right: true }, { label: "Credit (₹)", width: 15, right: true }],
    rows: cash.map((r) => [fmtDate(r.date), r.number, r.description, r.debit.isZero() ? "" : fmtNum(r.debit, 2), r.credit.isZero() ? "" : fmtNum(r.credit, 2)]),
    total: cash.length ? ["", "", "Total", fmtNum(sum(cash.map((r) => r.debit)), 2), fmtNum(sum(cash.map((r) => r.credit)), 2)] : undefined,
  });
  return {
    kind: rec.partyType, settings: db.settings, number: rec.number, date: fmtDate(rec.createdAt), period: `${fmtDate(rec.from)} to ${fmtDate(rec.to)}`, sample: !!party.sample,
    party: { name: party.name, code: party.code, mobile: party.mobile, address: party.address, extra: kar?.workType }, tables, summary: [block("g"), block("₹")],
    notes: [...waiting.map((j) => `${j.issue.number}: a difference of ${plus(j.difference)} g is awaiting verification and may change this balance.`), cust ? `Dr = ${party.name} has to give. Cr = held by the shop for ${party.name}.` : `Dr = to be received from ${party.name}. Cr = to be given to ${party.name}.`, db.settings.statementFooter].filter(Boolean),
  };
}
