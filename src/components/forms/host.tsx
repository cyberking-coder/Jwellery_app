"use client";
import { closeForm, useForms, type FormKind, type FormProps } from "./core";
import { CancelOrderForm, CustomerCashForm, DeliveryForm, DepositForm, SettleForm } from "./customer-forms";
import { IssueForm, KarigarCashForm, ReconcileForm, ReturnForm } from "./karigar-forms";
import { CustomerForm, KarigarForm, OpeningForm } from "./party-forms";
import { ReverseForm, StockCountForm, StockMoveForm, TxnDetail } from "./stock-forms";
import { StatementForm, StatementViewer } from "./statement-forms";
import { Dialog, DialogInfo } from "@/components/ui";
import { GuideText, LanguageSwitch } from "@/components/shared/guide-text";
import { Note } from "@/components/shared/bits";
import { permissionFor, PERMISSIONS } from "@/lib/domain/permissions";
import type { Command } from "@/lib/domain/schemas";
import { useCan } from "@/lib/store";

const FORMS: { [K in FormKind]: React.ComponentType<FormProps[K]> } = {
  customer: CustomerForm, karigar: KarigarForm, opening: OpeningForm, deposit: DepositForm, delivery: DeliveryForm, customerCash: CustomerCashForm, settle: SettleForm,
  issue: IssueForm, return: ReturnForm, reconcile: ReconcileForm, karigarCash: KarigarCashForm, stockMove: StockMoveForm, stockCount: StockCountForm,
  reverse: ReverseForm, cancelOrder: CancelOrderForm, statement: StatementForm, viewStatement: StatementViewer, txn: TxnDetail,
};
const POSTS: Partial<Record<FormKind, Command["type"]>> = {
  customer: "customer.create", karigar: "karigar.create", opening: "party.opening", deposit: "gold.deposit", delivery: "gold.delivery", customerCash: "customer.cash", settle: "gold.settle",
  issue: "karigar.issue", return: "karigar.return", reconcile: "karigar.reconcile", karigarCash: "karigar.cash", stockMove: "stock.move", stockCount: "stock.reconcile", reverse: "txn.reverse", cancelOrder: "order.cancel",
};
export function FormHost() {
  const open = useForms((s) => s.open), can = useCan();
  if (!open) return null;
  const type = POSTS[open.kind], need = type && permissionFor(type);
  if (need && !can(need)) return <Dialog open onOpenChange={closeForm} title="Permission needed"><Note tone="wait">Your account cannot do this yet. Ask the Owner to enable “{PERMISSIONS[need].label}” in Settings → Users.</Note></Dialog>;
  const C = FORMS[open.kind] as React.ComponentType<object>;
  return <DialogInfo.Provider value={<><div className="mb-3"><LanguageSwitch /></div><GuideText place={{ path: "", form: open.kind, tab: "", sheet: "" }} /></>}><C key={open.key} {...open.props} /></DialogInfo.Provider>;
}
