import { z } from "zod";
import { dec } from "./decimal";

/** One set of schemas, used by the forms, the server action and the engine. */
const decimalStr = (int: number, dp: number, what: string) => z.string().trim()
  .regex(new RegExp(`^\\d{1,${int}}(\\.\\d{1,${dp}})?$`), `Enter a valid ${what} (up to ${dp} decimals)`);
const weight0 = decimalStr(6, 3, "weight in grams");
const weight = weight0.refine((v) => dec(v).gt(0), "Weight must be more than 0");
const money0 = decimalStr(10, 2, "amount");
const money = money0.refine((v) => dec(v).gt(0), "Amount must be more than 0");
const purity = decimalStr(3, 3, "purity").refine((v) => dec(v).gt(0) && dec(v).lte(100), "Purity must be between 0 and 100%");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date").refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date");
const id = z.string().min(1, "Please select").max(64);
const optId = z.string().max(64).optional();
const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`);
const name = text(80).min(2, "Enter at least 2 characters");
const mobile = z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number");

export const CATEGORIES = ["Necklace", "Ring", "Chain", "Bracelet", "Bangles", "Earrings", "Mangalsutra", "Pendant", "Other"] as const;
export const GOLD_TYPES = ["Pure Gold", "Gold Ornament", "Gold Coin", "Gold Bar", "Other"] as const;
export const PAYMENT_MODES = ["Cash", "UPI", "Bank Transfer", "Cheque", "Other"] as const;
export const CUSTOMER_CASH = ["Cash Received", "Advance Received", "Cash Paid", "Refund", "Making Charges", "Other Charges", "Payment Adjustment"] as const;
export const KARIGAR_CASH = ["Payment", "Advance Payment", "Making Charge Payment", "Making Charge Due", "Payment Adjustment"] as const;
export const WORK_TYPES = ["Necklace & Haar", "Chain & Bracelet", "Rings & Stone Setting", "Bangles", "Polishing", "General"] as const;
export const EDITABLE_STATUSES = ["New", "Gold Pending", "In Production", "Ready"] as const;
export const MOVEMENTS = {
  inward: "Inward (purchase / received)",
  outward: "Outward (sale / given out)",
  to_refinery: "Transfer: Shop → Refining",
  from_refinery: "Transfer: Refining → Shop",
  refinery_loss: "Refining loss write-off",
  opening: "Opening stock",
  adjust_add: "Adjustment: add to stock",
  adjust_less: "Adjustment: reduce stock",
} as const;
export type Movement = keyof typeof MOVEMENTS;

export const rulesSchema = z.object({
  goldRule: z.enum(["none", "percent_fine", "percent_gross", "fixed_gold"]),
  goldBasis: z.enum(["issued", "returned"]), goldValue: weight0,
  makingRule: z.enum(["none", "fixed", "per_gram"]), makingValue: money0,
}).refine((r) => !r.goldRule.startsWith("percent") || dec(r.goldValue).lte(100), { path: ["goldValue"], message: "Percentage cannot exceed 100" });

const party = { name, mobile, address: text(200), notes: text(500), status: z.enum(["active", "inactive"]) };
const opening = {
  openedOn: date, openingGold: weight0, openingGoldSide: z.enum(["debit", "credit"]),
  openingCash: money0, openingCashSide: z.enum(["debit", "credit"]),
};
export const orderItemSchema = z.object({
  category: z.enum(CATEGORIES), name, description: text(200), gross: weight, purity, making: money0, rate: money0,
});
const image = z.string().max(300_000, "Logo must be under 200 KB")
  .refine((v) => v === "" || /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v), "Use a PNG or JPG logo");

export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("customer.create"), ...party, ...opening }),
  z.object({ type: z.literal("customer.update"), id, ...party }),
  z.object({ type: z.literal("karigar.create"), ...party, ...opening, workType: text(60).min(1, "Choose a work type"), rules: rulesSchema }),
  z.object({ type: z.literal("karigar.update"), id, ...party, workType: text(60).min(1, "Choose a work type"), rules: rulesSchema }),
  z.object({ type: z.literal("party.opening"), partyType: z.enum(["customer", "karigar"]), partyId: id, ...opening }),
  z.object({
    type: z.literal("order.create"), customerId: id, date, expectedDelivery: date, items: z.array(orderItemSchema).min(1).max(30),
    advance: money0, advanceMode: z.enum(PAYMENT_MODES), notes: text(500), status: z.enum(EDITABLE_STATUSES),
  }).refine((o) => o.expectedDelivery >= o.date, { path: ["expectedDelivery"], message: "Delivery cannot be before the order date" }),
  z.object({ type: z.literal("order.status"), orderId: id, status: z.enum(EDITABLE_STATUSES) }),
  z.object({ type: z.literal("order.cancel"), orderId: id, date, reason: text(200).min(3, "Give a reason") }),
  z.object({ type: z.literal("gold.deposit"), customerId: id, date, goldType: z.enum(GOLD_TYPES), gross: weight, purity, reference: text(60), notes: text(300) }),
  z.object({
    type: z.literal("gold.delivery"), customerId: id, orderId: optId, orderItemId: optId, date, itemName: name, form: z.enum(["finished", "raw"]), gross: weight, purity,
    making: money0, other: money0, closesItem: z.boolean(), notes: text(300),
  }).refine((d) => !d.orderId || !!d.orderItemId, { path: ["orderItemId"], message: "Select the order item" }),
  z.object({ type: z.literal("gold.settle"), customerId: id, date, direction: z.enum(["customer_buys", "shop_buys"]), fine: weight, rate: money, notes: text(300) }),
  z.object({
    type: z.literal("customer.cash"), customerId: id, orderId: optId, date, kind: z.enum(CUSTOMER_CASH), amount: money, mode: z.enum(PAYMENT_MODES),
    adjustSide: z.enum(["debit", "credit"]), reference: text(60), notes: text(300),
  }).refine((c) => c.kind !== "Payment Adjustment" || c.notes.length >= 3, { path: ["notes"], message: "An adjustment needs a reason" }),
  z.object({
    type: z.literal("karigar.issue"), karigarId: id, orderId: optId, orderItemId: optId, date, gross: weight, purity,
    itemName: name, expectedReturn: date, notes: text(300),
  }).refine((o) => o.expectedReturn >= o.date, { path: ["expectedReturn"], message: "Return cannot be before the issue date" }),
  z.object({
    type: z.literal("karigar.return"), issueId: id, date, itemName: name, form: z.enum(["finished", "raw"]), gross: weight, purity,
    rules: rulesSchema, making: money0, finalReturn: z.boolean(), notes: text(300),
  }),
  z.object({
    type: z.literal("karigar.reconcile"), issueId: id, date, cuttingDecision: z.enum(["accept", "reject"], "Choose what to do"),
    differenceDecision: z.enum(["carry_forward", "adjust"], "Choose what to do"), notes: text(300).min(3, "Add a verification note"),
  }),
  z.object({
    type: z.literal("karigar.cash"), karigarId: id, date, kind: z.enum(KARIGAR_CASH), amount: money, mode: z.enum(PAYMENT_MODES),
    adjustSide: z.enum(["debit", "credit"]), reference: text(60), notes: text(300),
  }).refine((c) => c.kind !== "Payment Adjustment" || c.notes.length >= 3, { path: ["notes"], message: "An adjustment needs a reason" }),
  z.object({
    type: z.literal("stock.move"), date, metal: z.enum(["gold", "silver", "alloy", "copper", "other"]),
    movement: z.enum(Object.keys(MOVEMENTS) as [Movement, ...Movement[]]), form: z.enum(["raw", "finished"]),
    gross: weight, purity, reference: text(60), notes: text(300),
  }).refine((m) => !m.movement.startsWith("adjust") && m.movement !== "refinery_loss" || m.notes.length >= 3, { path: ["notes"], message: "Adjustments need a reason" }),
  z.object({
    type: z.literal("stock.reconcile"), date, metal: z.enum(["gold", "silver", "alloy", "copper", "other"]), form: z.enum(["raw", "finished"]),
    purity, counted: weight0, notes: text(300).min(3, "Add a stock-count note"),
  }),
  z.object({ type: z.literal("txn.reverse"), txnId: id, date, reason: text(200).min(3, "Give a reason for the reversal") }),
  z.object({
    type: z.literal("settings.update"),
    patch: z.object({
      shopName: name, tagline: text(100), blessing: text(60), address: text(250), phone: text(40),
      gstin: z.string().trim().toUpperCase().refine((v) => v === "" || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(v), "Enter a valid 15-character GSTIN or leave blank"),
      logo: image, goldRate: money, silverRate: money, purities: z.array(purity).min(1, "Keep at least one purity").max(20),
      defaultRules: rulesSchema, statementFooter: text(200), showRateOnPdf: z.boolean(), ownerName: name, brotherName: name,
      whatsappTemplate: text(600).min(5, "Message cannot be empty"),
    }).partial(),
  }),
  z.object({ type: z.literal("backup.mark") }),
  z.object({ type: z.literal("statement.create"), partyType: z.enum(["customer", "karigar"]), partyId: id, from: date, to: date })
    .refine((s) => s.to >= s.from, { path: ["to"], message: "End date must be after start date" }),
  z.object({ type: z.literal("statement.share"), statementId: id, channel: text(40), note: text(200) }),
]);
export type Command = z.infer<typeof commandSchema>;
export type CommandOf<T extends Command["type"]> = Extract<Command, { type: T }>;
