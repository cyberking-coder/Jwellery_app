import { expect, it } from "vitest";
import { execute, type Context } from "@/lib/domain/engine";
import { plainMoves } from "@/lib/domain/moves";
import { ALL_PERMISSIONS } from "@/lib/domain/permissions";
import { seedDatabase } from "@/lib/domain/seed";
import type { Database, Posting, Txn } from "@/lib/domain/types";

const today = "2026-06-15", db = seedDatabase(today), R = db.customers[0].id, S = db.karigars[0].id;
const p = (account: Posting["account"], side: Posting["side"], amount: string, unit: Posting["unit"] = "gold", partyId?: string): Posting => ({ account, side, amount, unit, partyId });
const say = (type: Txn["type"], postings: Posting[], d: Database = db, x: Partial<Txn> = {}) => plainMoves(d, { ...db.txns[0], id: "x", reversesId: undefined, type, postings, ...x }).map((m) => "text" in m ? m.text : `${m.amount}: ${m.from} → ${m.to}`);

it("says who gave and who received", () => {
  expect(say("gold_deposit", [p("shop_metal", "debit", "10"), p("customer_gold", "credit", "10", "gold", R)])).toEqual(["10.000 g fine gold: Ritesh → Shop stock"]);
  expect(say("gold_issue", [p("karigar_gold", "debit", "20", "gold", S), p("shop_metal", "credit", "20")])).toEqual(["20.000 g fine gold: Shop stock → Suresh"]);
  expect(say("gold_return", [p("shop_metal", "debit", "20.7"), p("karigar_gold", "credit", "20.7", "gold", S), p("making_expense", "debit", "500", "INR"), p("karigar_cash", "credit", "500", "INR", S)])).toEqual(["20.700 g fine gold: Suresh → Shop stock", "₹500 added to what the shop owes Suresh"]);
  expect(say("customer_cash", [p("cash_book", "debit", "500", "INR"), p("customer_cash", "credit", "500", "INR", R)])).toEqual(["₹500: Ritesh → Shop cash"]);
  expect(say("stock_movement", [p("refinery", "debit", "5"), p("shop_metal", "credit", "5")])).toEqual(["5.000 g fine gold: Shop stock → Refining"]);
});
it("explains entries where nothing changes hands", () => {
  expect(say("order_booking", [p("customer_gold", "debit", "18", "gold", R), p("order_commitment", "credit", "18")])).toEqual(["Ritesh has to give 18.000 g fine gold for this order"]);
  expect(say("gold_settlement", [p("customer_gold", "credit", "1", "gold", R), p("gold_settlement", "debit", "1"), p("customer_cash", "debit", "9000", "INR", R), p("gold_settlement", "credit", "9000", "INR")])).toEqual(["1.000 g fine gold taken off what Ritesh owes", "₹9,000 added to Ritesh's bill"]);
  expect(say("gold_settlement", [p("customer_gold", "debit", "1", "gold", R), p("gold_settlement", "credit", "1"), p("customer_cash", "credit", "9000", "INR", R), p("gold_settlement", "debit", "9000", "INR")])).toEqual(["1.000 g fine gold taken off what the shop owes Ritesh", "₹9,000 added to what the shop owes Ritesh"]);
});
it("delivery with equal weights, and its reversal", () => {
  const post = [p("shop_metal", "credit", "18"), p("customer_gold", "debit", "18", "gold", R), p("order_commitment", "debit", "18"), p("customer_gold", "credit", "18", "gold", R), p("customer_cash", "debit", "700", "INR", R), p("making_income", "credit", "700", "INR")];
  expect(say("gold_delivery", post)).toEqual(["18.000 g fine gold: Shop stock → Ritesh", "18.000 g fine gold booked for this order is now complete", "₹700 added to Ritesh's bill"]);
  const original = { ...db.txns[0], id: "d", type: "gold_delivery" as const, postings: post }, flipped = post.map((x) => ({ ...x, side: x.side === "debit" ? "credit" as const : "debit" as const }));
  expect(say("reversal", flipped, { ...db, txns: [original] }, { reversesId: "d" })).toEqual(["18.000 g fine gold: Ritesh → Shop stock", "18.000 g fine gold booked for this order is open again", "₹700 taken off Ritesh's bill"]);
});
it("every sample entry, and a real reversal, has an explanation", () => {
  const t = db.txns.find((x) => x.type === "customer_cash")!, ctx: Context = { user: "Owner", permissions: ALL_PERMISSIONS, now: `${today}T10:00:00Z`, today, requestKey: "m1" };
  const after = execute(db, { type: "txn.reverse", txnId: t.id, date: today, reason: "Wrong amount entered" }, ctx).db;
  for (const x of after.txns) if (x.postings.length) { const m = plainMoves(after, x); expect(m.length, x.number).toBeGreaterThan(0); expect(JSON.stringify(m), x.number).not.toMatch(/Other|undefined|""/); }
});
