import type { Command } from "./schemas";

export const PERMISSIONS = {
  parties: { label: "Add & edit customers and karigars", hint: "Create and update account details" },
  orders: { label: "Create & manage orders", hint: "New orders, status changes, cancellation" },
  customer_gold: { label: "Customer gold entries", hint: "Deposits, deliveries, gold settled in cash" },
  karigar_gold: { label: "Karigar gold entries", hint: "Issue gold and record returns" },
  reconcile: { label: "Verify karigar differences", hint: "Approve cutting deductions and excess/short gold" },
  cash: { label: "Cash entries", hint: "Customer and karigar payments" },
  stock: { label: "Stock movements", hint: "Inward, outward, refining, adjustments" },
  reverse: { label: "Reverse transactions", hint: "Post correcting reversal entries" },
  reports: { label: "Reports & exports", hint: "View and export reports" },
  settings: { label: "Shop settings & backup", hint: "Rates, shop details, backup and restore" },
} as const;
export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];
export const DEFAULT_BROTHER: Permission[] = ["parties", "orders", "customer_gold", "karigar_gold", "cash", "reports"];

export function permissionFor(type: Command["type"]): Permission | null {
  switch (type) {
    case "customer.create": case "customer.update": case "karigar.create": case "karigar.update": case "party.opening": return "parties";
    case "order.create": case "order.status": case "order.cancel": return "orders";
    case "gold.deposit": case "gold.delivery": case "gold.settle": return "customer_gold";
    case "karigar.issue": case "karigar.return": return "karigar_gold";
    case "karigar.reconcile": return "reconcile";
    case "customer.cash": case "karigar.cash": return "cash";
    case "stock.move": case "stock.reconcile": return "stock";
    case "txn.reverse": return "reverse";
    case "settings.update": case "backup.mark": return "settings";
    case "statement.create": case "statement.share": return null;
  }
}
