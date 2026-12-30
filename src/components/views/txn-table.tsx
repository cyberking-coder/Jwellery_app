"use client";
import { ArrowLeftRight, Coins, Gem } from "lucide-react";
import { DataTable, type Column } from "@/components/shared/data-table";
import { Badge, Empty, ListItem, SampleTag, Status } from "@/components/shared/bits";
import { openForm } from "@/components/forms/core";
import { fmtINR, fmtNum, fmtPct } from "@/lib/domain/decimal";
import { partyName, refOf, TXN_LABEL } from "@/lib/domain/selectors";
import type { Txn } from "@/lib/domain/types";
import { useDb } from "@/lib/store";
import { fmtDate } from "@/lib/utils";

export function TxnTable({ rows, filters, party = true, weights = true, cash = true, empty, pageSize, compact }: { compact?: boolean; rows: Txn[]; filters?: React.ReactNode; party?: boolean; weights?: boolean; cash?: boolean; empty?: React.ReactNode; pageSize?: number }) {
  const db = useDb();
  const cols: Column<Txn>[] = [
    { id: "date", header: "Date", cell: (t) => <span className="num">{fmtDate(t.date)}</span>, sort: (t) => t.date + String(t.seq).padStart(6, "0") },
    { id: "number", header: "Transaction ID", cell: (t) => <button className="num text-gold-deep hover:underline" onClick={() => openForm("txn", { txnId: t.id })}>{t.number}</button>, sort: (t) => t.number },
    ...(party ? [{ id: "party", header: "Party", cell: (t: Txn) => partyName(db, t), sort: (t: Txn) => partyName(db, t) }] : []),
    { id: "what", header: "Description", mobile: "title", className: "min-w-52", cell: (t) => <span className={t.status === "reversed" ? "text-muted line-through" : ""}>{t.description}</span> },
    ...(weights ? [{ id: "gross", header: "Gross (g)", right: true, cell: (t: Txn) => (t.weight ? fmtNum(t.weight.gross) : "—"), sort: (t: Txn) => Number(t.weight?.gross ?? 0) }, { id: "purity", header: "Purity", right: true, cell: (t: Txn) => (t.weight ? fmtPct(t.weight.purity) : "—") }, { id: "fine", header: "Fine (g)", right: true, cell: (t: Txn) => (t.weight ? <b className="font-medium">{fmtNum(t.weight.fine)}</b> : "—"), sort: (t: Txn) => Number(t.weight?.fine ?? 0) }] : []),
    ...(cash ? [{ id: "cash", header: "Amount", right: true, cell: (t: Txn) => (t.cash ? fmtINR(t.cash.amount) : "—"), sort: (t: Txn) => Number(t.cash?.amount ?? 0) }] : []),
    ...(compact ? [] : [{ id: "ref", header: "Reference", cell: (t: Txn) => <span className="text-[13px] text-muted">{refOf(db, t) || "—"}</span> }]),
    { id: "status", header: "Status", cell: (t) => (t.type === "reversal" ? <Badge tone="info">Reversal</Badge> : <Status value={t.status} />) },
    ...(compact ? [] : [{ id: "by", header: "Entered by", mobile: "hide" as const, cell: (t: Txn) => <span className="whitespace-nowrap text-[13px] text-muted">{t.createdBy} {t.sample && <SampleTag />}</span> }]),
  ];
  return <DataTable caption="Transactions" rows={rows} columns={cols} rowKey={(t) => t.id} card={(t) => <ListItem name={partyName(db, t)} avatar={t.cash ? <Coins /> : t.weight ? <Gem /> : <ArrowLeftRight />} title={<span className={t.status === "reversed" ? "text-muted line-through" : ""}>{party ? partyName(db, t) : TXN_LABEL[t.type]}</span>} sub={party ? TXN_LABEL[t.type] : t.description} value={t.cash && (cash || !t.weight) ? fmtINR(t.cash.amount) : t.weight ? `${fmtNum(t.weight.fine)} g` : t.type === "order_booking" ? `${fmtNum(t.postings[0]?.amount ?? 0)} g` : ""} note={t.status === "reversed" ? "Reversed" : fmtDate(t.date)} />} onRow={(t) => openForm("txn", { txnId: t.id })} filters={filters} pageSize={pageSize} initialSort={{ id: "date", desc: true }}
    searchPlaceholder="Search entries" search={compact ? undefined : (t) => `${t.number} ${t.description} ${partyName(db, t)} ${refOf(db, t)} ${TXN_LABEL[t.type]} ${t.notes ?? ""}`} empty={empty ?? <Empty title="No entries yet" />} />;
}
