import { dec, fmtG, fmtINR } from "./decimal";
import type { Account, Database, Posting, Txn } from "./types";

/** One line of an entry in everyday words: something changed hands, or an account changed. */
export type Move = { amount: string; from: string; to: string } | { text: string };

const PLACES: Account[] = ["shop_metal", "cash_book", "refinery"];
const NAME: Partial<Record<Account, string>> = { shop_metal: "Shop stock", cash_book: "Shop cash", refinery: "Refining", opening_equity: "Old account", external: "Outside the shop", metal_adjustment: "Stock correction" };
const amountOf = (p: Posting) => p.unit === "INR" ? fmtINR(p.amount) : `${fmtG(p.amount)} ${p.unit === "gold" || p.unit === "silver" ? "fine " : ""}${p.unit}`;

/** Explains an entry without debit and credit. It only reads the postings; it never calculates a balance. */
export function plainMoves(db: Database, t: Txn): Move[] {
  const person = (p: Posting) => [...db.customers, ...db.karigars].find((x) => x.id === p.partyId)?.name ?? "";
  const source = t.reversesId ? db.txns.find((x) => x.id === t.reversesId) ?? t : t;
  const used = new Set<Posting>(), moves: Move[] = [];
  // Gold or cash that really went from one place to another.
  for (const p of t.postings) {
    if (used.has(p) || !PLACES.includes(p.account)) continue;
    const other = t.postings.find((x) => !used.has(x) && x !== p && x.unit === p.unit && x.side !== p.side && dec(x.amount).eq(p.amount));
    if (!other) continue;
    used.add(p).add(other);
    const name = (x: Posting) => person(x) || NAME[x.account] || "Other", [from, to] = p.side === "credit" ? [p, other] : [other, p];
    moves.push({ amount: amountOf(p), from: name(from), to: name(to) });
  }
  // The shop buying gold it was holding for the customer: here the shop is the one who owes.
  const shopOwes = source.type === "gold_settlement" && source.postings.some((p) => p.account === "customer_gold" && p.side === "debit");
  for (const p of t.postings) {
    if (used.has(p) || !p.partyId) continue;
    const who = person(p), a = amountOf(p), debit = p.side === "debit", change = (up: boolean) => up ? "added to" : "taken off";
    const booking = p.account === "customer_gold" && t.postings.some((x) => x.account === "order_commitment");
    moves.push({ text:
      booking && source.type === "gold_delivery" ? `${a} booked for this order is ${debit ? "open again" : "now complete"}`
      : booking ? (debit ? `${who} has to give ${a} for this order` : `${who} no longer has to give ${a} for this order`)
      : t.type === "opening" ? (debit ? `From the old account, ${who} owes ${a}` : `From the old account, the shop owes ${who} ${a}`)
      : p.account === "karigar_gold" ? `${a} ${change(debit)} what ${who} has to return`
      : p.account === "karigar_cash" || shopOwes ? `${a} ${change(!debit)} what the shop owes ${who}`
      : p.account === "customer_cash" ? `${a} ${change(debit)} ${who}'s bill` // true even while the shop holds an advance
      : `${a} ${change(debit)} what ${who} owes` });
  }
  return moves;
}
