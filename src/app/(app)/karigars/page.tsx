"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { Button, Select } from "@/components/ui";
import { DataTable, type Column } from "@/components/shared/data-table";
import { Card, Empty, ListItem, PageHeader, SampleTag, Status } from "@/components/shared/bits";
import { openForm } from "@/components/forms/core";
import { fmtG, fmtINR } from "@/lib/domain/decimal";
import { karigarSummary } from "@/lib/domain/selectors";
import { useDb } from "@/lib/store";

export default function KarigarsPage() {
  const db = useDb(), router = useRouter(), [filter, setFilter] = React.useState("");
  const rows = React.useMemo(() => db.karigars.map((k) => ({ k, s: karigarSummary(db, k.id) })), [db]);
  type R = (typeof rows)[number];
  const shown = rows.filter(({ k, s }) => !filter || (filter === "active" || filter === "inactive" ? k.status === filter : filter === "gold" ? s.pending.gt(0) : filter === "pay" ? s.payable.gt(0) : s.toVerify.length > 0));
  const cols: Column<R>[] = [
    { id: "code", header: "Karigar ID", cell: (r) => <span className="num text-muted">{r.k.code}</span>, sort: (r) => r.k.code },
    { id: "name", header: "Name", mobile: "title", cell: (r) => <span className="font-medium">{r.k.name} {r.k.sample && <SampleTag />}</span>, sort: (r) => r.k.name },
    { id: "mobile", header: "Mobile", cell: (r) => <span className="num">{r.k.mobile}</span> }, { id: "work", header: "Work type", cell: (r) => r.k.workType, sort: (r) => r.k.workType },
    { id: "gold", header: "Pending fine gold", right: true, cell: (r) => <>{r.s.pending.isZero() ? <span className="text-ok">None</span> : <b className="font-medium text-wait">{fmtG(r.s.pending)}</b>}{!r.s.excess.isZero() && <span className="block text-[12.5px] text-muted">{fmtG(r.s.excess)} excess returned</span>}</>, sort: (r) => r.s.pending.toNumber() },
    { id: "pay", header: "Pending payment", right: true, cell: (r) => (r.s.payable.isZero() ? (r.s.advance.isZero() ? "None" : `${fmtINR(r.s.advance)} advance`) : fmtINR(r.s.payable)), sort: (r) => r.s.payable.toNumber() },
    { id: "jobs", header: "Active jobs", right: true, cell: (r) => r.s.activeJobs, sort: (r) => r.s.activeJobs },
    { id: "status", header: "Status", cell: (r) => <span className="flex flex-wrap gap-1"><Status value={r.k.status} />{r.s.toVerify.length > 0 && <Status value="To verify" />}</span> },
  ];
  return (
    <>
      <PageHeader title="Karigars" description="Gold given out, gold returned and making charges for each karigar." actions={<Button onClick={() => openForm("karigar", {})}><UserPlus />Add karigar</Button>} />
      <Card flush><DataTable caption="Karigars" rows={shown} columns={cols} rowKey={(r) => r.k.id} card={(r) => <ListItem name={r.k.name} title={r.k.name} sub={r.k.workType} value={r.s.pending.isZero() ? <span className="text-ok">No gold due</span> : <b className="font-medium text-wait">{fmtG(r.s.pending)}</b>} note={r.s.toVerify.length > 0 ? <Status value="To verify" /> : r.s.payable.isZero() ? "Nothing to pay" : `${fmtINR(r.s.payable)} to pay`} />} onRow={(r) => router.push(`/karigars/${r.k.id}`)} searchPlaceholder="Search name, mobile or work" search={(r) => `${r.k.name} ${r.k.code} ${r.k.mobile} ${r.k.workType}`}
        filters={<Select aria-label="Filter karigars" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-52"><option value="">All karigars</option><option value="gold">Gold pending</option><option value="pay">Payment pending</option><option value="verify">Difference to verify</option><option value="active">Active accounts</option><option value="inactive">Inactive accounts</option></Select>}
        empty={<Empty title={filter ? "No karigars in this filter" : "No karigars yet"} action={!filter && <Button onClick={() => openForm("karigar", {})}>Add karigar</Button>} />} /></Card>
    </>
  );
}
