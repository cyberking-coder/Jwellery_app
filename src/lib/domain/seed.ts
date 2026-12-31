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

/** One customer and one karigar with their own entries, so the demo stays easy to follow. The books are produced by running real commands through the engine, so they always reconcile. */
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
  const suresh = run({ type: "karigar.create", ...none, name: "Suresh", mobile: "9820011111", address: "Karigar Gali 4", notes: "", workType: "Necklace & Haar", rules: rules({}), openedOn: at(160) }).id!;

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
  const back = (issueId: string, karigarId: string, o: O, days: number, gross: string, making: string) =>
    run({ type: "karigar.return", issueId, date: at(days), itemName: o.item.name, form: "finished", gross, purity: o.item.purity, rules: db.karigars.find((k) => k.id === karigarId)!.rules, making, finalReturn: true, notes: "" });
  const pay = (karigarId: string, days: number, amount: string, kind: "Making Charge Payment" | "Advance Payment" = "Making Charge Payment") =>
    run({ type: "karigar.cash", karigarId, date: at(days), kind, amount, mode: "Cash", adjustSide: "debit", reference: "", notes: "" }, bro);

  // Ritesh — the client's sample account: 36 g required, 25 g deposited, 11 g pending
  const o5 = order(ritesh, 30, -2, "Gold Pending", "25000", { category: "Necklace", name: "Gold Necklace (First)", gross: "20", purity: "90", making: "18000", rate: "12200" });
  deposit(ritesh, 28, "15");
  const j5 = issue(suresh, o5, 25, 8, "20");
  order(ritesh, 20, -15, "Gold Pending", "0", { category: "Necklace", name: "Gold Necklace (Second)", gross: "20", purity: "90", making: "18000", rate: "12250" });
  deposit(ritesh, 12, "10", "100", "Pure Gold", bro);
  back(j5, suresh, o5, 6, "23", "8050");
  pay(suresh, 5, "5000");
  return db;
}
