"use client";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui";
import { DataTable, type Column } from "@/components/shared/data-table";
import { Badge, Empty, ListItem } from "@/components/shared/bits";
import { openForm } from "@/components/forms/core";
import type { StatementRecord } from "@/lib/domain/types";
import { useDb } from "@/lib/store";
import { fmtDate, fmtDateTime } from "@/lib/utils";

export function StatementTable({ rows, party = true, filters }: { rows: StatementRecord[]; party?: boolean; filters?: React.ReactNode }) {
  const db = useDb(), name = (s: StatementRecord) => [...db.customers, ...db.karigars].find((p) => p.id === s.partyId)?.name ?? "", open = (s: StatementRecord) => openForm("viewStatement", { statementId: s.id });
  const cols: Column<StatementRecord>[] = [
    { id: "number", header: "Statement", mobile: "title", cell: (s) => <span className="num font-medium">{s.number}</span>, sort: (s) => s.number },
    ...(party ? [{ id: "party", header: "Party", cell: name, sort: name }, { id: "type", header: "Type", cell: (s: StatementRecord) => <Badge tone={s.partyType === "customer" ? "info" : "wait"}>{s.partyType === "customer" ? "Customer" : "Karigar"}</Badge> }] : []),
    { id: "period", header: "Period", cell: (s) => <span className="num">{fmtDate(s.from)} – {fmtDate(s.to)}</span> },
    { id: "made", header: "Generated", cell: (s) => <span className="text-muted">{fmtDateTime(s.createdAt)}, {s.createdBy}</span>, sort: (s) => s.createdAt },
    { id: "share", header: "Last action", cell: (s) => <span className="text-muted">{s.shares.at(-1)?.note ?? "Not shared yet"}</span> },
    { id: "open", header: "", cell: (s) => <Button size="sm" variant="outline" onClick={() => open(s)}>Preview & share</Button> },
  ];
  return <DataTable caption="Statements" rows={rows} columns={cols} rowKey={(s) => s.id} card={(s) => <ListItem name={name(s)} avatar={<FileText />} title={name(s)} sub={<span className="num">{s.number} · {fmtDate(s.from)} – {fmtDate(s.to)}</span>} value={<span className="text-[13px] text-gold-deep">Open</span>} />} onRow={open} filters={filters} initialSort={{ id: "number", desc: true }} search={(s) => `${s.number} ${name(s)}`} searchPlaceholder="Search statements"
    empty={<Empty title="No statements yet">Generated statements are listed here and can be opened again exactly as issued.</Empty>} />;
}
