"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { FileText } from "lucide-react";
import { Button, Select, Tabs } from "@/components/ui";
import { openForm } from "@/components/forms/core";
import { Card, PageHeader } from "@/components/shared/bits";
import { LedgerView, MEANING } from "@/components/views/ledger-view";
import type { Scope } from "@/lib/domain/selectors";
import { useDb } from "@/lib/store";

type View = { id: string; label: string; scope: Scope; party?: "customer" | "karigar"; meaning: { dr: string; cr: string } };
const VIEWS: View[] = [
  { id: "customer_gold", label: "Customer gold", scope: { account: "customer_gold" }, party: "customer", meaning: MEANING.customer }, { id: "customer_cash", label: "Customer cash", scope: { account: "customer_cash" }, party: "customer", meaning: MEANING.customer },
  { id: "karigar_gold", label: "Karigar gold", scope: { account: "karigar_gold" }, party: "karigar", meaning: MEANING.karigar }, { id: "karigar_cash", label: "Karigar cash", scope: { account: "karigar_cash" }, party: "karigar", meaning: MEANING.karigar },
  { id: "shop_gold", label: "Shop gold stock", scope: { account: "shop_metal", unit: "gold" }, meaning: MEANING.stock }, { id: "shop_silver", label: "Shop silver stock", scope: { account: "shop_metal", unit: "silver" }, meaning: MEANING.stock },
  { id: "cash_book", label: "Cash book", scope: { account: "cash_book" }, meaning: MEANING.book },
];
function Ledgers() {
  const db = useDb(), q = useSearchParams(), [id, setId] = React.useState(VIEWS.some((v) => v.id === q.get("view")) ? q.get("view")! : "customer_gold"), v = VIEWS.find((x) => x.id === id)!;
  const people = v.party === "customer" ? db.customers : db.karigars, [picked, setPicked] = React.useState<Record<string, string>>({}), who = v.party ? picked[v.party] ?? people[0]?.id ?? "" : "", name = people.find((p) => p.id === who)?.name ?? "All";
  return (
    <>
      <PageHeader title="Ledgers" description="Set “To” to see any balance as it stood on that date." actions={v.party && <>
        <Select aria-label={v.party} className="w-52" value={who} onChange={(e) => setPicked({ ...picked, [v.party!]: e.target.value })}><option value="">All {v.party}s together</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}</Select>
        <Button disabled={!who} onClick={() => openForm("statement", { partyType: v.party, partyId: who })}><FileText />Statement</Button></>} />
      <Tabs label="Ledger" value={id} onChange={setId} tabs={VIEWS.map(({ id, label }) => ({ id, label }))}><Card flush><LedgerView key={id} title={`${v.label} ledger${v.party ? ` ${name}` : ""}`} scope={{ ...v.scope, partyId: who || undefined }} partyLabel={!who} meaning={v.meaning} /></Card></Tabs>
    </>
  );
}
export default function Page() { return <React.Suspense><Ledgers /></React.Suspense>; }
