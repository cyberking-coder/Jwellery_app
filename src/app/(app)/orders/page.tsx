"use client";
import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonStyles, Tabs } from "@/components/ui";
import { Card, PageHeader } from "@/components/shared/bits";
import { OrderTable } from "@/components/views/order-table";
import { isOpenOrder } from "@/lib/domain/selectors";
import type { OrderStatus } from "@/lib/domain/types";
import { useDb } from "@/lib/store";

const STATUSES: OrderStatus[] = ["New", "Gold Pending", "In Production", "Ready", "Delivered", "Cancelled"];
export default function OrdersPage() {
  const db = useDb(), [tab, setTab] = React.useState("open");
  const rows = db.orders.filter((o) => (tab === "all" ? true : tab === "open" ? isOpenOrder(o) : o.status === tab));
  return (
    <>
      <PageHeader title="Orders" description="Booking an order records the gold required. Deposits and deliveries are separate entries." actions={<Link href="/orders/new" className={buttonStyles({})}><Plus />New order</Link>} />
      <Tabs label="Order status" value={tab} onChange={setTab} tabs={[{ id: "open", label: "Open", count: db.orders.filter(isOpenOrder).length }, ...STATUSES.map((s) => ({ id: s, label: s, count: db.orders.filter((o) => o.status === s).length })), { id: "all", label: "All", count: db.orders.length }]}><Card flush><OrderTable orders={rows} /></Card></Tabs>
    </>
  );
}
