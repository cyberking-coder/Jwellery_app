"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { buttonStyles } from "@/components/ui";
import { DataTable, type Column } from "@/components/shared/data-table";
import { Empty, ListItem, SampleTag, Status } from "@/components/shared/bits";
import { fmtINR, fmtNum } from "@/lib/domain/decimal";
import { isOpenOrder, orderTotals } from "@/lib/domain/selectors";
import type { Order } from "@/lib/domain/types";
import { todayISO, useDb } from "@/lib/store";
import { fmtDate } from "@/lib/utils";

export function OrderTable({ orders, customer = true, filters }: { orders: Order[]; customer?: boolean; filters?: React.ReactNode }) {
  const db = useDb(), router = useRouter(), today = todayISO(), name = (o: Order) => db.customers.find((c) => c.id === o.customerId)?.name ?? "";
  const cols: Column<Order>[] = [
    { id: "number", header: "Order", mobile: "title", cell: (o) => <Link href={`/orders/${o.id}`} className="num text-gold-deep hover:underline">{o.number}</Link>, sort: (o) => o.number },
    ...(customer ? [{ id: "customer", header: "Customer", cell: (o: Order) => <span className="font-medium">{name(o)} {o.sample && <SampleTag />}</span>, sort: name }] : []),
    { id: "items", header: "Items", cell: (o) => o.items.map((i) => i.name).join(", ") },
    { id: "gross", header: "Gross (g)", right: true, cell: (o) => fmtNum(orderTotals(o.items).gross), sort: (o) => orderTotals(o.items).gross.toNumber() },
    { id: "fine", header: "Fine (g)", right: true, cell: (o) => <b className="font-medium">{fmtNum(orderTotals(o.items).fine)}</b>, sort: (o) => orderTotals(o.items).fine.toNumber() },
    { id: "amount", header: "Estimate", right: true, cell: (o) => fmtINR(orderTotals(o.items).amount), sort: (o) => orderTotals(o.items).amount.toNumber() },
    { id: "due", header: "Expected delivery", cell: (o) => <span className={`num ${isOpenOrder(o) && o.expectedDelivery < today ? "text-due" : "text-muted"}`}>{fmtDate(o.expectedDelivery)}</span>, sort: (o) => o.expectedDelivery },
    { id: "status", header: "Status", cell: (o) => <Status value={o.status} />, sort: (o) => o.status },
  ];
  return <DataTable caption="Orders" rows={orders} columns={cols} rowKey={(o) => o.id} card={(o) => <ListItem name={name(o)} avatar={<ClipboardList />} title={customer ? name(o) : o.items.map((i) => i.name).join(", ")} sub={<span className="num">{o.number} · {fmtDate(o.expectedDelivery)}</span>} value={`${fmtNum(orderTotals(o.items).fine)} g`} note={<Status value={o.status} />} />} onRow={(o) => router.push(`/orders/${o.id}`)} filters={filters} initialSort={{ id: "number", desc: true }} searchPlaceholder="Search orders" search={(o) => `${o.number} ${name(o)} ${o.items.map((i) => `${i.name} ${i.category}`).join(" ")}`}
    empty={<Empty title="No orders here" action={<Link href="/orders/new" className={buttonStyles({})}>Create order</Link>} />} />;
}
