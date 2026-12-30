"use client";
import * as React from "react";
import { Button, Input, Select, Tabs } from "@/components/ui";
import { openForm } from "@/components/forms/core";
import { Card, PageHeader } from "@/components/shared/bits";
import { TxnTable } from "@/components/views/txn-table";
import type { TxnType } from "@/lib/domain/types";
import { useDb } from "@/lib/store";

const GROUPS: { id: string; label: string; types?: TxnType[]; add?: { label: string; go: () => void } }[] = [
  { id: "all", label: "All" },
  { id: "deposits", label: "Gold deposits", types: ["gold_deposit"], add: { label: "Record gold deposit", go: () => openForm("deposit", {}) } },
  { id: "deliveries", label: "Deliveries", types: ["gold_delivery"], add: { label: "Record delivery", go: () => openForm("delivery", {}) } },
  { id: "customer_cash", label: "Customer cash", types: ["customer_cash", "gold_settlement"], add: { label: "Customer cash entry", go: () => openForm("customerCash", {}) } },
  { id: "issues", label: "Karigar issues", types: ["gold_issue"], add: { label: "Issue gold", go: () => openForm("issue", {}) } },
  { id: "returns", label: "Karigar returns", types: ["gold_return", "reconciliation"], add: { label: "Record return", go: () => openForm("return", {}) } },
  { id: "karigar_cash", label: "Karigar cash", types: ["karigar_cash"], add: { label: "Karigar payment", go: () => openForm("karigarCash", {}) } },
  { id: "reversals", label: "Reversals", types: ["reversal"] },
];
export default function TransactionsPage() {
  const db = useDb(), [tab, setTab] = React.useState("all"), [from, setFrom] = React.useState(""), [to, setTo] = React.useState(""), [party, setParty] = React.useState("");
  const g = GROUPS.find((x) => x.id === tab)!;
  const rows = db.txns.filter((t) => (!g.types || g.types.includes(t.type)) && (!from || t.date >= from) && (!to || t.date <= to) && (!party || t.karigarId === party || (t.customerId === party && !t.karigarId)));
  return (
    <>
      <PageHeader title="Transactions" description="Every entry in one journal. Entries are never deleted; mistakes are corrected with a reversal." actions={g.add && <Button onClick={g.add.go}>{g.add.label}</Button>} />
      <Tabs label="Transaction type" value={tab} onChange={setTab} tabs={GROUPS.map(({ id, label }) => ({ id, label }))}>
        <Card flush><TxnTable key={tab} rows={rows} filters={<>
          <Select aria-label="Party" value={party} onChange={(e) => setParty(e.target.value)} className="w-44"><option value="">All parties</option><optgroup label="Customers">{db.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup><optgroup label="Karigars">{db.karigars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup></Select>
          <Input type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" /><span className="text-muted">to</span><Input type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          {(from || to || party) && <Button variant="ghost" onClick={() => { setFrom(""); setTo(""); setParty(""); }}>Clear</Button>}</>} /></Card>
      </Tabs>
    </>
  );
}
