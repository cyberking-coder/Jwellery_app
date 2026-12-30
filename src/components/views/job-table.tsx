"use client";
import Link from "next/link";
import { Button } from "@/components/ui";
import { DataTable, type Column } from "@/components/shared/data-table";
import { Empty, ListItem, Status } from "@/components/shared/bits";
import { openForm } from "@/components/forms/core";
import { fmtNum } from "@/lib/domain/decimal";
import { partyName, type Job } from "@/lib/domain/selectors";
import { todayISO, useDb } from "@/lib/store";
import { fmtDate } from "@/lib/utils";

export function JobTable({ rows, compact, karigar = true, filters }: { rows: Job[]; compact?: boolean; karigar?: boolean; filters?: React.ReactNode }) {
  const db = useDb(), today = todayISO(), order = (j: Job) => db.orders.find((o) => o.id === j.issue.orderId);
  const act = (j: Job) => j.status === "Reconciled" ? <Button size="sm" variant="ghost" onClick={() => openForm("txn", { txnId: j.recon?.id ?? j.issue.id })}>View</Button> : j.status === "To verify" ? <Button size="sm" variant="gold" onClick={() => openForm("reconcile", { issueId: j.issue.id })}>Verify</Button> : <Button size="sm" variant="outline" onClick={() => openForm("return", { issueId: j.issue.id })}>Record return</Button>;
  const cols: Column<Job>[] = [
    { id: "item", header: "Job", mobile: "title", cell: (j) => <><span className="font-medium">{j.issue.meta?.itemName}</span><span className="num block text-[13px] text-muted">{j.issue.number}{order(j) && <> · <Link href={`/orders/${order(j)!.id}`} className="text-gold-deep hover:underline">{order(j)!.number}</Link></>}</span></>, sort: (j) => j.issue.seq },
    ...(karigar ? [{ id: "k", header: "Karigar", cell: (j: Job) => <Link href={`/karigars/${j.issue.karigarId}`} className="hover:underline">{partyName(db, j.issue)}</Link>, sort: (j: Job) => partyName(db, j.issue) }] : []),
    { id: "issued", header: "Issued fine (g)", right: true, cell: (j) => fmtNum(j.issuedFine), sort: (j) => j.issuedFine.toNumber() },
    { id: "ret", header: "Returned fine (g)", right: true, cell: (j) => (j.returns.length ? <>{fmtNum(j.returnedFine)}<span className="block text-[12.5px] text-muted">{fmtNum(j.returnedGross)} gross, {fmtNum(j.alloy)} alloy</span></> : "—"), sort: (j) => j.returnedFine.toNumber() },
    { id: "diff", header: "Difference (g)", right: true, cell: (j) => j.returns.length ? <><span className={j.difference.isZero() ? "" : j.difference.gt(0) ? "text-ok" : "text-due"}>{j.difference.gt(0) && "+"}{fmtNum(j.difference)}</span>{!j.cutting.isZero() && <span className="block text-[12.5px] text-muted">{fmtNum(j.cutting)} cutting</span>}</> : "—", sort: (j) => j.difference.toNumber() },
    ...(compact ? [] : [{ id: "due", header: "Expected", cell: (j: Job) => <span className={`num ${j.status !== "Reconciled" && j.status !== "To verify" && j.issue.meta!.expectedReturn! < today ? "text-due" : "text-muted"}`}>{fmtDate(j.issue.meta!.expectedReturn!)}</span>, sort: (j: Job) => j.issue.meta!.expectedReturn! }]),
    { id: "status", header: "Status", cell: (j) => <Status value={j.status} />, sort: (j) => j.status }, { id: "act", header: "", cell: act },
  ];
  return <DataTable caption="Karigar jobs" rows={rows} columns={cols} rowKey={(j) => j.issue.id} card={(j) => { const late = j.status !== "Reconciled" && j.status !== "To verify" && j.issue.meta!.expectedReturn! < today; return <><ListItem name={partyName(db, j.issue)} title={j.issue.meta?.itemName} sub={`${partyName(db, j.issue)} · ${j.issue.number}`} value={`${fmtNum(j.issuedFine)} g`} note="issued fine" />
      <div className="mt-2 flex items-center gap-2 text-[13px]"><Status value={j.status} /><span className={`num min-w-0 flex-1 truncate ${late ? "text-due" : "text-muted"}`}>{j.status === "Part returned" ? `${fmtNum(j.pending)} g left` : j.returns.length ? `${j.difference.gt(0) ? "+" : ""}${fmtNum(j.difference)} g` : `${late ? "Overdue" : "Due"} ${fmtDate(j.issue.meta!.expectedReturn!)}`}</span>{act(j)}</div></>; }} filters={filters} initialSort={{ id: "item", desc: true }} searchPlaceholder="Search jobs" search={compact ? undefined : (j) => `${j.issue.number} ${partyName(db, j.issue)} ${j.issue.meta?.itemName} ${order(j)?.number ?? ""}`} empty={<Empty title="No jobs here" action={<Button onClick={() => openForm("issue", {})}>Issue gold</Button>} />} />;
}
