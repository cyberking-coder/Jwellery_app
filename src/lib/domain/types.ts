export type Role = "owner" | "brother";
export type Side = "debit" | "credit";
export type Metal = "gold" | "silver" | "alloy" | "copper" | "other";
export type Unit = "INR" | Metal;
export type Form = "raw" | "finished";

/**
 * Every transaction is a balanced double-entry journal entry: for each unit
 * (₹, gold-fine, silver, …) total debits equal total credits.
 *
 * Convention, used everywhere: DEBIT the account that receives, CREDIT the
 * account that gives. Balance = Debits − Credits.
 *   Dr balance on a customer/karigar → they owe the shop.
 *   Cr balance on a customer/karigar → the shop owes them.
 *   Dr balance on shop stock / cash book → quantity on hand.
 */
export type Account =
  | "customer_gold" | "customer_cash" | "karigar_gold" | "karigar_cash"
  | "shop_metal" | "refinery" | "cash_book"
  // contra accounts (keep every entry balanced)
  | "order_commitment" | "opening_equity" | "external" | "metal_adjustment"
  | "making_income" | "making_expense" | "gold_settlement" | "cash_adjustment";

export interface Posting {
  account: Account; partyId?: string; unit: Unit; side: Side; amount: string;
  gross?: string; purity?: string; form?: Form; memo?: string;
}

export type TxnType =
  | "opening" | "order_booking" | "order_cancel" | "gold_deposit" | "gold_delivery" | "gold_settlement"
  | "customer_cash" | "gold_issue" | "gold_return" | "reconciliation" | "karigar_cash"
  | "stock_movement" | "stock_reconciliation" | "reversal";

export interface Weight { metal: Metal; gross: string; purity: string; fine: string; fineExact: string; alloy: string }

export type GoldRuleType = "none" | "percent_fine" | "percent_gross" | "fixed_gold";
export type MakingRuleType = "none" | "fixed" | "per_gram";
export interface KarigarRules {
  goldRule: GoldRuleType; goldBasis: "issued" | "returned"; goldValue: string;
  makingRule: MakingRuleType; makingValue: string;
}

export interface Txn {
  id: string; seq: number; number: string; type: TxnType; date: string; createdAt: string;
  createdBy: string; description: string;
  customerId?: string; karigarId?: string; orderId?: string; orderItemId?: string; issueId?: string;
  reference?: string; notes?: string;
  weight?: Weight;
  cash?: { kind: string; amount: string; mode?: string; direction?: "in" | "out" };
  meta?: {
    itemName?: string; goldType?: string; form?: Form; movement?: string;
    makingCharges?: string; otherCharges?: string; releasedFine?: string; closesItem?: boolean;
    expectedReturn?: string; finalReturn?: boolean; rules?: KarigarRules;
    cuttingDecision?: "accept" | "reject"; cuttingAccepted?: string;
    differenceDecision?: "carry_forward" | "adjust"; differenceAdjusted?: string;
    rate?: string; counted?: string; book?: string;
  };
  postings: Posting[];
  status: "posted" | "reversed"; reversesId?: string; reversedById?: string; reversalReason?: string;
  requestKey: string; sample?: boolean;
}

export interface Customer {
  id: string; code: string; name: string; mobile: string; address: string; notes: string;
  openedOn: string; status: "active" | "inactive"; sample?: boolean;
}
export interface Karigar extends Customer { workType: string; rules: KarigarRules }

export type OrderStatus = "New" | "Gold Pending" | "In Production" | "Ready" | "Delivered" | "Cancelled";
export interface OrderItem {
  id: string; category: string; name: string; description: string;
  gross: string; purity: string; fine: string; making: string; rate: string; amount: string;
}
export interface Order {
  id: string; number: string; customerId: string; date: string; expectedDelivery: string;
  items: OrderItem[]; notes: string; status: OrderStatus; createdBy: string; createdAt: string; sample?: boolean;
}

export interface AuditEntry { id: string; at: string; user: string; action: string; detail: string; txnId?: string }
export interface StatementRecord {
  id: string; number: string; partyType: "customer" | "karigar"; partyId: string;
  from: string; to: string; createdAt: string; createdBy: string;
  /** journal position when generated, so the same statement can be reproduced exactly later */
  asOfSeq: number;
  shares: { at: string; channel: string; note: string }[]; sample?: boolean;
}
export interface RatePoint { date: string; gold: string; silver: string }
export interface Settings {
  shopName: string; tagline: string; blessing: string; address: string; phone: string; gstin: string; logo: string;
  goldRate: string; silverRate: string; rateHistory: RatePoint[]; purities: string[];
  defaultRules: KarigarRules; statementFooter: string; showRateOnPdf: boolean;
  ownerName: string; brotherName: string; lastBackupAt: string; whatsappTemplate: string;
}
export interface Database {
  version: 1; settings: Settings; customers: Customer[]; karigars: Karigar[]; orders: Order[];
  txns: Txn[]; audit: AuditEntry[]; statements: StatementRecord[]; counters: Record<string, number>;
}
export const EMPTY_RULES: KarigarRules = { goldRule: "none", goldBasis: "issued", goldValue: "0", makingRule: "none", makingValue: "0" };
