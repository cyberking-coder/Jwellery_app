import { execute, type Context } from "./engine";
import { ALL_PERMISSIONS } from "./permissions";
import type { Command } from "./schemas";
import type { Database, KarigarRules } from "./types";

export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const rules = (p: Partial<KarigarRules>): KarigarRules => ({ goldRule: "percent_fine", goldBasis: "issued", goldValue: "2", makingRule: "per_gram", makingValue: "350", ...p });

export function emptyDatabase(today: string): Database {
  const gold = ["12180", "12235", "12210", "12290", "12340", "12315", "12400"], silver = ["148", "149.5", "149", "151", "152", "151.5", "153"];
  return {
    version: 1, customers: [], karigars: [], orders: [], txns: [], audit: [], statements: [], counters: {},
    settings: {
      shopName: "Chandni Jewellers", tagline: "Jewellery Business Management System", blessing: "JAI MATA DI",
      address: "Main Bazaar, Sarafa Market (sample address)", phone: "98765 43210", gstin: "", logo: "",
      goldRate: "12400", silverRate: "153", rateHistory: gold.map((g, i) => ({ date: addDays(today, i - 6), gold: g, silver: silver[i] })),
      purities: ["100", "99.9", "91.6", "90", "75", "58.5"], defaultRules: rules({}),
      statementFooter: "Subject to verification. Please report any difference within 7 days.", showRateOnPdf: true,
      ownerName: "Shop Owner", brotherName: "Owner's Brother", lastBackupAt: "",
      whatsappTemplate: "Dear {name},\n\nPlease find attached your latest account statement from {shop}.\n\nThank you for your trust.\n\nJai Mata Di.",
    },
  };
}

/** The sample books are produced by running real commands through the engine, so they always reconcile. */
export function seedDatabase(today: string): Database {
  let db = emptyDatabase(today), n = 0;
  const at = (days: number) => addDays(today, -days);
  const run = (cmd: Command, user = "Shop Owner") => {
    const day = "date" in cmd ? cmd.date : "openedOn" in cmd ? cmd.openedOn : today;
    const ctx: Context = { user, permissions: ALL_PERMISSIONS, now: `${day}T06:30:00.000Z`, today, requestKey: `seed${++n}`, sample: true };
    const r = execute(db, cmd, ctx);
    db = r.db;
    return r.result;
  };
  const bro = "Owner's Brother";
  const none = { openingGold: "0", openingGoldSide: "debit", openingCash: "0", openingCashSide: "debit", status: "active" } as const;
  const stock = (date: string, metal: "gold" | "silver" | "alloy" | "copper", movement: Extract<Command, { type: "stock.move" }>["movement"], gross: string, purity: string, form: "raw" | "finished" = "raw", notes = "") =>
    run({ type: "stock.move", date, metal, movement, gross, purity, form, reference: "", notes });
  stock(at(180), "gold", "opening", "250", "100", "raw", "Opening stock");
  stock(at(180), "gold", "opening", "60", "91.6", "finished", "Opening ornaments");
  stock(at(180), "silver", "opening", "1500", "99.9", "raw", "Opening stock");
  stock(at(180), "alloy", "opening", "120", "100");
  stock(at(180), "copper", "opening", "80", "100");

  const ritesh = run({ type: "customer.create", ...none, name: "Ritesh", mobile: "9810012345", address: "14, Gandhi Nagar", notes: "Prefers traditional necklace designs.", openedOn: at(150), openingCash: "5000" }).id!;
  const rahul = run({ type: "customer.create", ...none, name: "Rahul", mobile: "9810023456", address: "7, Civil Lines", notes: "", openedOn: at(175), openingGold: "4.250" }).id!;
  const amit = run({ type: "customer.create", ...none, name: "Amit", mobile: "9810034567", address: "Plot 22, Model Town", notes: "Old khata balance carried in his favour.", openedOn: at(172), openingGold: "3", openingGoldSide: "credit" }).id!;
  const priya = run({ type: "customer.create", ...none, name: "Priya", mobile: "9810045678", address: "B-3, Shanti Vihar", notes: "", openedOn: at(168), openingCash: "12500" }).id!;
  const sneha = run({ type: "customer.create", ...none, name: "Sneha", mobile: "9810056789", address: "91, Lake Road", notes: "Wedding order in progress.", openedOn: at(100) }).id!;

  const suresh = run({ type: "karigar.create", ...none, name: "Suresh", mobile: "9820011111", address: "Karigar Gali 4", notes: "", workType: "Necklace & Haar", rules: rules({}), openedOn: at(160) }).id!;
  const mahesh = run({ type: "karigar.create", ...none, name: "Mahesh", mobile: "9820022222", address: "Karigar Gali 9", notes: "", workType: "Chain & Bracelet", rules: rules({ goldRule: "percent_gross", goldBasis: "returned", goldValue: "1", makingValue: "300" }), openedOn: at(175), openingGold: "4.250", openingCash: "6500", openingCashSide: "credit" }).id!;
  const rajesh = run({ type: "karigar.create", ...none, name: "Rajesh", mobile: "9820033333", address: "Sunar Mohalla 2", notes: "", workType: "Bangles", rules: rules({ goldRule: "fixed_gold", goldValue: "0.300", makingRule: "fixed", makingValue: "8500" }), openedOn: at(170) }).id!;

  const order = (customerId: string, days: number, due: number, status: "New" | "Gold Pending", advance: string, item: { category: "Necklace" | "Ring" | "Chain" | "Bracelet" | "Bangles" | "Earrings" | "Mangalsutra"; name: string; gross: string; purity: string; making: string; rate: string }) => {
    const orderId = run({ type: "order.create", customerId, date: at(days), expectedDelivery: at(due), items: [{ description: "", ...item }], advance, advanceMode: "UPI", notes: "", status }).id!;
    return { orderId, orderItemId: db.orders.find((o) => o.id === orderId)!.items[0].id, customerId, item };
  };
  type O = ReturnType<typeof order>;
  const deposit = (customerId: string, days: number, gross: string, purity = "100", goldType: "Pure Gold" | "Gold Coin" | "Gold Ornament" | "Gold Bar" = "Pure Gold", user?: string) =>
    run({ type: "gold.deposit", customerId, date: at(days), goldType, gross, purity, reference: "", notes: "" }, user);
  const issue = (karigarId: string, o: O, days: number, due: number, gross: string, user?: string) => {
    run({ type: "karigar.issue", karigarId, orderId: o.orderId, orderItemId: o.orderItemId, date: at(days), gross, purity: "100", itemName: o.item.name, expectedReturn: at(due), notes: "" }, user);
    return db.txns.at(-1)!.id;
  };
  const back = (issueId: string, karigarId: string, o: O, days: number, gross: string, making: string, finalReturn = true) =>
    run({ type: "karigar.return", issueId, date: at(days), itemName: o.item.name, form: "finished", gross, purity: o.item.purity, rules: db.karigars.find((k) => k.id === karigarId)!.rules, making, finalReturn, notes: "" });
  const verify = (issueId: string, days: number, differenceDecision: "adjust" | "carry_forward") =>
    run({ type: "karigar.reconcile", issueId, date: at(days), cuttingDecision: "accept", differenceDecision, notes: "Weighed and verified with karigar" });
  const deliver = (o: O, days: number, gross: string, making: string, other = "0") =>
    run({ type: "gold.delivery", customerId: o.customerId, orderId: o.orderId, orderItemId: o.orderItemId, date: at(days), itemName: o.item.name, form: "finished", gross, purity: o.item.purity, making, other, closesItem: true, notes: "" });
  const cash = (customerId: string, days: number, kind: "Cash Received" | "Cash Paid", amount: string, mode: "Cash" | "UPI" | "Bank Transfer" = "Cash", user?: string) =>
    run({ type: "customer.cash", customerId, date: at(days), kind, amount, mode, adjustSide: "debit", reference: "", notes: "" }, user);
  const pay = (karigarId: string, days: number, amount: string, kind: "Making Charge Payment" | "Advance Payment" = "Making Charge Payment") =>
    run({ type: "karigar.cash", karigarId, date: at(days), kind, amount, mode: "Cash", adjustSide: "debit", reference: "", notes: "" }, bro);

  // Rahul — completed chain order
  const o1 = order(rahul, 160, 140, "Gold Pending", "5000", { category: "Chain", name: "Rope Chain", gross: "15", purity: "91.6", making: "9000", rate: "11600" });
  deposit(rahul, 158, "10");
  const j1 = issue(mahesh, o1, 155, 143, "14");
  back(j1, mahesh, o1, 145, "15.100", "4530"); verify(j1, 144, "adjust"); deliver(o1, 140, "15.100", "9000", "250");
  cash(rahul, 139, "Cash Received", "4000", "UPI"); pay(mahesh, 138, "6000");

  // Priya — completed bangles, balance gold settled in cash
  const o2 = order(priya, 120, 95, "Gold Pending", "15000", { category: "Bangles", name: "Kundan Bangles (pair)", gross: "40", purity: "91.6", making: "26000", rate: "11850" });
  deposit(priya, 118, "35", "100", "Gold Bar");
  const j2 = issue(rajesh, o2, 115, 98, "37");
  back(j2, rajesh, o2, 100, "40.200", "8500"); verify(j2, 99, "adjust"); deliver(o2, 96, "40.200", "26000", "500");
  run({ type: "gold.settle", customerId: priya, date: at(95), direction: "customer_buys", fine: "1.500", rate: "11900", notes: "Balance gold paid in cash" });
  cash(priya, 94, "Cash Received", "12000", "Bank Transfer"); pay(rajesh, 93, "8500");

  // Amit — completed ring
  const o3 = order(amit, 90, 76, "New", "2000", { category: "Ring", name: "Gents Signet Ring", gross: "8", purity: "75", making: "4800", rate: "12000" });
  deposit(amit, 88, "5", "100", "Gold Coin", bro);
  const j3 = issue(mahesh, o3, 86, 78, "6");
  back(j3, mahesh, o3, 79, "8.050", "2415"); verify(j3, 78, "carry_forward"); deliver(o3, 76, "8.050", "4800");
  cash(amit, 75, "Cash Received", "2800"); pay(mahesh, 74, "3500");

  stock(at(70), "silver", "inward", "500", "99.9", "raw", "Purchased from bullion dealer");
  stock(at(45), "silver", "outward", "200", "99.9", "raw", "Issued for silver articles");

  // Sneha — ready, waiting for delivery; her old ornament went to refining
  const o4 = order(sneha, 60, -4, "Gold Pending", "20000", { category: "Mangalsutra", name: "Bridal Mangalsutra", gross: "18", purity: "91.6", making: "14500", rate: "12150" });
  deposit(sneha, 58, "10", "99.9", "Gold Coin"); deposit(sneha, 56, "8", "90", "Gold Ornament");
  stock(at(40), "gold", "to_refinery", "8", "90", "raw", "Old ornament sent for refining");
  stock(at(35), "gold", "from_refinery", "7.190", "100", "raw", "Refined bar received");
  stock(at(35), "gold", "refinery_loss", "0.010", "100", "raw", "Refining loss as per refinery slip");
  const j4 = issue(mahesh, o4, 50, 36, "16.500");
  back(j4, mahesh, o4, 38, "17.800", "5340"); verify(j4, 37, "adjust");

  // Ritesh — the client's sample account: 36 g required, 25 g deposited, 11 g pending
  const o5 = order(ritesh, 30, -2, "Gold Pending", "25000", { category: "Necklace", name: "Gold Necklace (First)", gross: "20", purity: "90", making: "18000", rate: "12200" });
  deposit(ritesh, 28, "15");
  const j5 = issue(suresh, o5, 25, 8, "20");
  order(ritesh, 20, -15, "Gold Pending", "0", { category: "Necklace", name: "Gold Necklace (Second)", gross: "20", purity: "90", making: "18000", rate: "12250" });
  deposit(ritesh, 12, "10", "100", "Pure Gold", bro);
  back(j5, suresh, o5, 6, "23", "8050");
  pay(suresh, 5, "5000");

  // Work in progress
  const o6 = order(amit, 17, -6, "Gold Pending", "10000", { category: "Bangles", name: "Plain Bangles (pair)", gross: "30", purity: "91.6", making: "15000", rate: "12280" });
  deposit(amit, 16, "20");
  const j6 = issue(mahesh, o6, 13, -5, "28");
  back(j6, mahesh, o6, 4, "14.500", "4350", false);
  const o7 = order(rahul, 14, -3, "Gold Pending", "15000", { category: "Bracelet", name: "Kada Bracelet", gross: "22", purity: "91.6", making: "12000", rate: "12290" });
  deposit(rahul, 13, "12"); issue(rajesh, o7, 9, 1, "20", bro);
  order(priya, 8, -18, "New", "8000", { category: "Earrings", name: "Jhumka Earrings", gross: "12", purity: "75", making: "9500", rate: "12340" });
  cash(rahul, 3, "Cash Received", "5000", "Cash", bro);
  cash(priya, 2, "Cash Received", "4500", "UPI", bro);
  // a wrong entry corrected by reversal rather than deletion
  run({ type: "txn.reverse", txnId: db.txns.at(-1)!.id, date: at(1), reason: "Entered against wrong date" });
  cash(priya, 1, "Cash Received", "4500", "UPI", bro);
  return db;
}
