"use client";
import * as React from "react";
import { Scale } from "lucide-react";
import { Button, Tabs } from "@/components/ui";
import { openForm } from "@/components/forms/core";
import { METALS } from "@/components/forms/stock-forms";
import { DataTable } from "@/components/shared/data-table";
import { Card, Empty, Figure, PageHeader } from "@/components/shared/bits";
import { TxnTable } from "@/components/views/txn-table";
import { fmtG, fmtNum, fmtPct } from "@/lib/domain/decimal";
import { dashboard, stockSummary, type Bucket } from "@/lib/domain/selectors";
import type { Metal } from "@/lib/domain/types";
import { useDb } from "@/lib/store";

export default function StockPage() {
  const db = useDb(), [metal, setMetal] = React.useState<Metal>("gold"), s = stockSummary(db, metal), d = dashboard(db), precious = metal === "gold" || metal === "silver", word = precious ? `fine ${metal}` : metal === "other" ? "other material" : metal;
  const alloy = s.buckets.reduce((a, b) => a.plus(b.gross).minus(b.fine), s.current.minus(s.current));
  return (
    <>
      <PageHeader title="Gold & silver stock" description="Metal in the shop. Each movement leaves one account and enters another, so nothing is counted twice."
        actions={<><Button onClick={() => openForm("stockMove", { metal, movement: "inward" })}>Inward</Button><Button variant="outline" onClick={() => openForm("stockMove", { metal, movement: "outward" })}>Outward</Button><Button variant="outline" onClick={() => openForm("stockMove", { metal, movement: "to_refinery" })}>Transfer</Button><Button variant="outline" onClick={() => openForm("stockMove", { metal, movement: "adjust_add" })}>Adjustment</Button><Button variant="outline" onClick={() => openForm("stockCount", { metal })}><Scale />Stock count</Button></>} />
      <Tabs label="Metal" value={metal} onChange={(v) => setMetal(v as Metal)} tabs={METALS.map((m) => ({ id: m.value, label: m.label }))}>
        <div className="space-y-4">
          <Card><dl className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-5"><Figure label="Opening stock" value={fmtG(s.opening)} /><Figure label="Total inward" value={fmtG(s.inward)} tone="ok" /><Figure label="Total outward" value={fmtG(s.outward)} tone="due" /><div className="border-l-2 border-gold pl-3"><Figure label="Current stock" value={fmtG(s.current)} note={word} /></div>{precious && <Figure label="Out for refining" value={fmtG(s.refinery)} note={word} />}</dl></Card>
          <div className={metal === "gold" ? "grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]" : ""}>
            <Card title={precious ? "Stock by purity" : "Stock"} flush><DataTable<Bucket> caption="Stock by purity" rows={s.buckets} rowKey={(b) => b.form + b.purity} empty={<Empty title="Nothing in stock">Record an inward entry to add stock.</Empty>} columns={[
              { id: "purity", header: "Purity", mobile: "title", cell: (b) => <span className="font-medium">{precious ? fmtPct(b.purity) : metal}</span> }, { id: "form", header: "Form", cell: (b) => (b.form === "raw" ? "Raw / bullion" : "Finished ornaments") },
              { id: "gross", header: "Gross (g)", right: true, cell: (b) => fmtNum(b.gross) }, { id: "fine", header: "Fine (g)", right: true, cell: (b) => <b className="font-medium">{fmtNum(b.fine)}</b> }, { id: "alloy", header: "Alloy content (g)", right: true, cell: (b) => fmtNum(b.gross.minus(b.fine)) },
              { id: "count", header: "", cell: (b) => <Button size="sm" variant="ghost" onClick={() => openForm("stockCount", { metal, form: b.form, purity: b.purity })}>Count</Button> }]} />
              {precious && !alloy.isZero() && <p className="border-t px-4 py-2.5 text-[12.5px] text-muted">Alloy content of {fmtG(alloy)} is already part of the gross weights above and is not loose alloy stock.</p>}</Card>
            {metal === "gold" && <Card title="Where the fine gold is"><dl className="space-y-4"><Figure label="In the shop" value={fmtG(d.gold.current)} note={`${fmtG(d.gold.raw)} raw, ${fmtG(d.gold.finished)} in ornaments`} /><Figure label="With karigars (net)" value={fmtG(d.karigarPending.minus(d.karigarExcess))} note={d.karigarExcess.isZero() ? undefined : `${fmtG(d.karigarPending)} pending less ${fmtG(d.karigarExcess)} excess`} /><Figure label="At refining" value={fmtG(d.gold.refinery)} /></dl><p className="mt-4 text-[12.5px] text-muted">Shop stock includes gold deposited by customers. What is owed to or by them is on the customer ledgers.</p></Card>}
          </div>
          <Card title={`${METALS.find((m) => m.value === metal)!.label} movements`} flush><TxnTable key={metal} rows={db.txns.filter((t) => t.postings.some((p) => (p.account === "shop_metal" || p.account === "refinery") && p.unit === metal) || (t.type === "stock_reconciliation" && t.weight?.metal === metal))} cash={false} empty={<Empty title="No movements yet" />} /></Card>
        </div>
      </Tabs>
    </>
  );
}
