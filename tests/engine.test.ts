import { describe, expect, it } from "vitest";
import { calcFine, dec, fmtINR, fmtG } from "@/lib/domain/decimal";
import { DomainError, execute, type Context } from "@/lib/domain/engine";
import { ALL_PERMISSIONS } from "@/lib/domain/permissions";
import { balance, customerSummary, dashboard, databaseAt, jobSummary, jobs, karigarSummary, ledger, signed, stockSummary } from "@/lib/domain/selectors";
import { seedDatabase } from "@/lib/domain/seed";
import type { Database } from "@/lib/domain/types";

const today = "2026-06-15";
let k = 0;
const ctx = (x: Partial<Context> = {}): Context => ({ user: "Owner", permissions: ALL_PERMISSIONS, now: `${today}T10:00:00Z`, today, requestKey: `t${++k}`, ...x });
const id = (db: Database, n: string) => (db.customers.find((c) => c.name === n) ?? db.karigars.find((c) => c.name === n))!.id;
const code = (fn: () => unknown) => { try { fn(); return "OK"; } catch (e) { return e instanceof DomainError ? e.code : String(e); } };
const seed = seedDatabase(today);
const rules = { goldRule: "percent_fine", goldBasis: "issued", goldValue: "2", makingRule: "none", makingValue: "0" } as const;
const invariant = (db: Database) => {
  for (const t of db.txns) {
    const m: Record<string, ReturnType<typeof dec>> = {};
    for (const p of t.postings) m[p.unit] = (m[p.unit] ?? dec(0)).plus(signed(p));
    for (const v of Object.values(m)) expect(v.isZero(), t.number).toBe(true);
  }
};

describe("purity", () => {
  it("matches the client's examples", () => {
    expect(calcFine(20, 90)).toMatchObject({ fine: "18.000", alloy: "2.000", rounded: false });
    expect(calcFine("23", "90")).toMatchObject({ fine: "20.700", alloy: "2.300" });
  });
  it("keeps the exact value when rounding", () => expect(calcFine("10.555", "91.6")).toMatchObject({ fine: "9.668", fineExact: "9.66838", rounded: true }));
  it("formats", () => { expect(fmtINR("1234567.5")).toBe("₹12,34,567.50"); expect(fmtG("-0.7")).toBe("−0.700 g"); });
});

describe("seed", () => {
  it("has one customer and one karigar", () => { expect(seed.customers.map((c) => c.name)).toEqual(["Ritesh"]); expect(seed.karigars.map((c) => c.name)).toEqual(["Suresh"]); });
  it("every entry balances and ids are unique", () => { invariant(seed); expect(new Set(seed.txns.map((t) => t.number)).size).toBe(seed.txns.length); });
  it("Ritesh: 36 required, 25 deposited, 11 pending", () => {
    const s = customerSummary(seed, id(seed, "Ritesh"));
    expect([s.required, s.deposited, s.gold].map((x) => x.toFixed(3))).toEqual(["36.000", "25.000", "11.000"]);
  });
  it("Suresh: 20 issued, 20.700 returned, +0.700 to verify", () => {
    const s = karigarSummary(seed, id(seed, "Suresh")), j = s.jobs[0];
    expect([j.issuedFine, j.returnedFine, j.alloy, j.difference, j.cutting, j.excess].map((x) => x.toFixed(3))).toEqual(["20.000", "20.700", "2.300", "0.700", "0.400", "0.700"]);
    expect(j.status).toBe("To verify");
  });
  it("gold is conserved: shop + refinery + karigars + customers + contra = 0", () => {
    const all = seed.txns.flatMap((t) => t.postings).filter((p) => p.unit === "gold").reduce((a, p) => a.plus(signed(p)), dec(0));
    expect(all.toFixed(3)).toBe("0.000");
  });
});

describe("demo journey", () => {
  let db = seed;
  const go = (c: object) => { const r = execute(db, c, ctx()); db = r.db; return r.result; };
  const ritesh = id(seed, "Ritesh"), suresh = id(seed, "Suresh"), item = { category: "Necklace", name: "Demo", description: "", gross: "20", purity: "90", making: "1000", rate: "12000" };
  const gold = () => customerSummary(db, ritesh).gold.toFixed(3);
  it("runs end to end with correct balances", () => {
    const stock0 = stockSummary(db, "gold").current;
    const orderId = go({ type: "order.create", customerId: ritesh, date: today, expectedDelivery: today, items: [item], advance: "0", advanceMode: "Cash", notes: "", status: "New" }).id!;
    expect(gold()).toBe("29.000");
    expect(stockSummary(db, "gold").current.eq(stock0)).toBe(true); // booking moves no metal
    go({ type: "gold.deposit", customerId: ritesh, date: today, goldType: "Pure Gold", gross: "10", purity: "100", reference: "", notes: "" });
    expect(gold()).toBe("19.000");
    const o = () => db.orders.find((x) => x.id === orderId)!;
    go({ type: "karigar.issue", karigarId: suresh, orderId, orderItemId: o().items[0].id, date: today, gross: "20", purity: "100", itemName: "Demo", expectedReturn: today, notes: "" });
    expect(o().status).toBe("In Production");
    expect(karigarSummary(db, suresh).pending.toFixed(3)).toBe("20.000");
    expect(stockSummary(db, "gold").current.minus(stock0).toFixed(3)).toBe("-10.000");
    const issue = db.txns.at(-1)!;
    go({ type: "karigar.return", issueId: issue.id, date: today, itemName: "Demo", form: "finished", gross: "23", purity: "90", rules, making: "0", finalReturn: true, notes: "" });
    expect(o().status).toBe("Ready");
    expect(code(() => execute(db, { type: "txn.reverse", txnId: issue.id, date: today, reason: "test" }, ctx()))).toBe("RULE");
    go({ type: "karigar.reconcile", issueId: issue.id, date: today, cuttingDecision: "accept", differenceDecision: "adjust", notes: "checked" });
    const j = jobSummary(db, issue);
    expect(j.status).toBe("Reconciled"); expect(j.net.isZero()).toBe(true);
    // requirement 18 replaced by the 20.700 actually handed over
    go({ type: "gold.delivery", customerId: ritesh, orderId, orderItemId: o().items[0].id, date: today, itemName: "Demo", form: "finished", gross: "23", purity: "90", making: "1000", other: "0", closesItem: true, notes: "" });
    expect(gold()).toBe("21.700"); expect(o().status).toBe("Delivered");
    const before = db; const dlv = db.txns.at(-1)!;
    go({ type: "txn.reverse", txnId: dlv.id, date: today, reason: "test" });
    expect(gold()).toBe("19.000"); expect(o().status).toBe("Ready");
    expect(databaseAt(db, before.counters.seq).txns.find((t) => t.id === dlv.id)!.status).toBe("posted");
    expect(code(() => execute(db, { type: "txn.reverse", txnId: dlv.id, date: today, reason: "test" }, ctx()))).toBe("RULE");
    invariant(db);
  });
});

describe("safety", () => {
  const ritesh = id(seed, "Ritesh"), suresh = id(seed, "Suresh");
  const dep = { type: "gold.deposit", customerId: ritesh, date: today, goldType: "Pure Gold", gross: "10", purity: "100", reference: "", notes: "" };
  it("blocks replays and flags identical entries", () => {
    const c = ctx(), a = execute(seed, dep, c).db;
    expect(code(() => execute(a, dep, c))).toBe("DUPLICATE_REQUEST");
    expect(code(() => execute(a, dep, ctx()))).toBe("POSSIBLE_DUPLICATE");
    expect(code(() => execute(a, dep, ctx({ allowDuplicate: true })))).toBe("OK");
  });
  it("rejects bad input, future dates, missing permission", () => {
    for (const x of [{ gross: "10.5555" }, { gross: "0" }, { gross: "-5" }, { purity: "101" }, { gross: "1e3" }]) expect(code(() => execute(seed, { ...dep, ...x }, ctx()))).toBe("INVALID");
    expect(code(() => execute(seed, { ...dep, date: "2026-06-16" }, ctx()))).toBe("RULE");
    expect(code(() => execute(seed, dep, ctx({ permissions: [] })))).toBe("FORBIDDEN");
  });
  it("never lets stock go negative and leaves the original untouched", () => {
    const n = seed.txns.length;
    expect(code(() => execute(seed, { type: "karigar.issue", karigarId: suresh, date: today, gross: "9999", purity: "100", itemName: "Too much", expectedReturn: today, notes: "" }, ctx()))).toBe("RULE");
    expect(seed.txns.length).toBe(n);
  });
  it("cancelling releases the requirement; deposits stay", () => {
    const o = seed.orders.find((x) => x.customerId === ritesh && x.status === "Gold Pending")!;
    const { db } = execute(seed, { type: "order.cancel", orderId: o.id, date: today, reason: "changed mind" }, ctx());
    const s = customerSummary(db, ritesh);
    expect([s.required, s.deposited, s.gold].map((x) => x.toFixed(3))).toEqual(["18.000", "25.000", "-7.000"]);
  });
  it("cash and gold never mix; settlement is explicit", () => {
    const c0 = customerSummary(seed, ritesh);
    const a = customerSummary(execute(seed, dep, ctx()).db, ritesh);
    expect(a.cash.eq(c0.cash)).toBe(true);
    const b = customerSummary(execute(seed, { type: "gold.settle", customerId: ritesh, date: today, direction: "customer_buys", fine: "11", rate: "12000", notes: "" }, ctx()).db, ritesh);
    expect(b.gold.isZero()).toBe(true); expect(b.cash.minus(c0.cash).toFixed(2)).toBe("132000.00");
  });
  it("ledger old balance + movement = closing, and as-of matches", () => {
    for (const p of [...seed.customers, ...seed.karigars]) for (const u of ["gold", "cash"] as const) {
      const scope = { account: `${seed.customers.includes(p) ? "customer" : "karigar"}_${u}` as const, partyId: p.id };
      const l = ledger(seed, scope, { from: "2026-05-01", to: "2026-06-05" });
      expect(l.oldBalance.plus(l.totalDebit).minus(l.totalCredit).eq(l.closing)).toBe(true);
      expect(l.closing.eq(balance(seed, scope, "2026-06-05"))).toBe(true);
    }
  });
  it("karigar pending − excess = net ledger balance", () => {
    for (const p of seed.karigars) { const s = karigarSummary(seed, p.id); expect(s.pending.minus(s.excess).eq(s.net)).toBe(true); }
    expect(jobs(seed).length).toBe(1); expect(dashboard(seed).toVerify).toBe(1);
  });
  it("stock count posts the difference as an adjustment", () => {
    const cur = stockSummary(seed, "silver").buckets[0];
    const { db } = execute(seed, { type: "stock.reconcile", date: today, metal: "silver", form: "raw", purity: "99.9", counted: cur.gross.minus(1).toFixed(3), notes: "monthly count" }, ctx());
    expect(stockSummary(db, "silver").buckets[0].gross.toFixed(3)).toBe(cur.gross.minus(1).toFixed(3));
  });
});
