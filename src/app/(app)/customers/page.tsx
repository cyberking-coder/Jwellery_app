"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { Button, Select } from "@/components/ui";
import { DataTable, type Column } from "@/components/shared/data-table";
import { Card, Empty, ListItem, PageHeader, PartyBalance, SampleTag, Status } from "@/components/shared/bits";
import { openForm } from "@/components/forms/core";
import { customerSummary } from "@/lib/domain/selectors";
import { useDb } from "@/lib/store";
import { fmtDate } from "@/lib/utils";

export default function CustomersPage() {
  const db = useDb(), router = useRouter(), [filter, setFilter] = React.useState("");
  const rows = React.useMemo(() => db.customers.map((c) => ({ c, s: customerSummary(db, c.id) })), [db]);
  type R = (typeof rows)[number];
  const shown = rows.filter(({ c, s }) => !filter || (filter === "active" || filter === "inactive" ? c.status === filter : filter === "gold" ? s.gold.gt(0) : filter === "cash" ? s.cash.gt(0) : filter === "credit" ? s.gold.lt(0) || s.cash.lt(0) : s.gold.isZero() && s.cash.isZero()));
  const cols: Column<R>[] = [
    { id: "code", header: "Customer ID", cell: (r) => <span className="num text-muted">{r.c.code}</span>, sort: (r) => r.c.code },
    { id: "name", header: "Customer name", mobile: "title", cell: (r) => <span className="font-medium">{r.c.name} {r.c.sample && <SampleTag />}</span>, sort: (r) => r.c.name },
    { id: "mobile", header: "Mobile", cell: (r) => <span className="num">{r.c.mobile}</span> },
    { id: "orders", header: "Orders", right: true, cell: (r) => r.s.orders.length, sort: (r) => r.s.orders.length },
    { id: "gold", header: "Fine gold balance", right: true, cell: (r) => <PartyBalance value={r.s.gold} unit="gold" />, sort: (r) => r.s.gold.toNumber() },
    { id: "cash", header: "Cash balance", right: true, cell: (r) => <PartyBalance value={r.s.cash} unit="cash" credit={r.s.cashCredit} />, sort: (r) => r.s.cash.toNumber() },
    { id: "last", header: "Last transaction", cell: (r) => <span className="num text-muted">{fmtDate(r.s.lastDate)}</span>, sort: (r) => r.s.lastDate },
    { id: "status", header: "Status", cell: (r) => <Status value={r.c.status} /> },
  ];
  return (
    <>
      <PageHeader title="Customers" description="Gold and cash accounts, kept separately for each customer." actions={<Button onClick={() => openForm("customer", {})}><UserPlus />Add customer</Button>} />
      <Card flush><DataTable caption="Customers" rows={shown} columns={cols} rowKey={(r) => r.c.id} card={(r) => <ListItem name={r.c.name} title={r.c.name} sub={`${r.c.code} · ${r.c.mobile}`} value={<PartyBalance value={r.s.gold} unit="gold" words={false} />} note={<PartyBalance value={r.s.cash} unit="cash" words={false} className="text-[12.5px]" />} />} onRow={(r) => router.push(`/customers/${r.c.id}`)} search={(r) => `${r.c.name} ${r.c.code} ${r.c.mobile} ${r.c.address}`} searchPlaceholder="Search name, mobile or ID"
        filters={<Select aria-label="Filter customers" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-52"><option value="">All customers</option><option value="gold">Gold to receive</option><option value="cash">Cash to receive</option><option value="credit">Shop owes them</option><option value="settled">Fully settled</option><option value="active">Active accounts</option><option value="inactive">Inactive accounts</option></Select>}
        empty={<Empty title={filter ? "No customers in this filter" : "No customers yet"} action={!filter && <Button onClick={() => openForm("customer", {})}>Add customer</Button>} />} /></Card>
    </>
  );
}
