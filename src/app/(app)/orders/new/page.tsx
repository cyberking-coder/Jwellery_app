"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Copy, Plus, Trash2 } from "lucide-react";
import { Button, Input, Select } from "@/components/ui";
import { DuplicateConfirm, F, Field, FineCalc, openForm, orZero, PurityInput, useCommandForm } from "@/components/forms/core";
import { customerOptions } from "@/components/forms/customer-forms";
import { Card, Note, PageHeader, PartyBalance, Row } from "@/components/shared/bits";
import { calcFine, dec, fmtG, fmtINR, sum } from "@/lib/domain/decimal";
import { CATEGORIES, EDITABLE_STATUSES, PAYMENT_MODES } from "@/lib/domain/schemas";
import { addDays } from "@/lib/domain/seed";
import { balance } from "@/lib/domain/selectors";
import { todayISO, useCan, useDb } from "@/lib/store";

let n = 0;
interface Item { key: number; category: string; name: string; description: string; gross: string; purity: string; making: string; rate: string }

function NewOrder() {
  const db = useDb(), can = useCan(), router = useRouter(), q = useSearchParams();
  const blank = (): Item => ({ key: ++n, category: "Necklace", name: "", description: "", gross: "", purity: "91.6", making: "", rate: db.settings.goldRate });
  const f = useCommandForm(() => ({ customerId: q.get("customer") ?? "", date: todayISO(), expectedDelivery: addDays(todayISO(), 15), items: [blank()], advance: "", advanceMode: "Cash", notes: "", status: "New" }),
    (v) => ({ type: "order.create", ...v, advance: orZero(v.advance), items: v.items.map(({ key: _k, ...i }) => ({ ...i, name: i.name.trim() || i.category, making: orZero(i.making), rate: orZero(i.rate) })) }), (r) => router.push(`/orders/${r.id}`));
  const set = (key: number, p: Partial<Item>) => f.set({ items: f.v.items.map((i) => (i.key === key ? { ...i, ...p } : i)) });
  const lines = f.v.items.map((i) => { const fine = dec(calcFine(i.gross, i.purity).fine), gold = fine.times(dec(i.rate)).toDecimalPlaces(2); return { fine, gold, making: dec(i.making), amount: gold.plus(dec(i.making)) }; });
  const total = { gross: sum(f.v.items.map((i) => i.gross)), fine: sum(lines.map((l) => l.fine)), gold: sum(lines.map((l) => l.gold)), making: sum(lines.map((l) => l.making)), amount: sum(lines.map((l) => l.amount)) }, advance = dec(f.v.advance);
  const bal = f.v.customerId ? balance(db, { account: "customer_gold", partyId: f.v.customerId }) : null, next = `ORD-${(db.counters.order ?? 1000) + 1}`;
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); f.submit(); }}>
      <PageHeader back={{ href: "/orders", label: "Orders" }} title="New order" description={<>Order number <span className="num font-medium text-ink">{next}</span>, assigned when saved</>} />
      {!can("orders") && <Note tone="wait" className="mb-4">Your account cannot create orders yet. Ask the Owner to enable it in Settings → Users.</Note>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <Card title="Order details" action={<Button size="sm" variant="ghost" onClick={() => openForm("customer", {})}><Plus />New customer</Button>}><div className="grid gap-4 sm:grid-cols-2">
            <F f={f} name="customerId" label="Customer name" type="select" placeholder="Select customer" options={customerOptions(db)} /><F f={f} name="status" label="Order status" type="select" options={EDITABLE_STATUSES} />
            <F f={f} name="date" label="Order date" type="date" /><F f={f} name="expectedDelivery" label="Expected delivery date" type="date" />
          </div></Card>
          {f.v.items.map((i, x) => { const e = (k: string) => f.errors[`items.${x}.${k}`]; return (
            <Card key={i.key} title={`Item ${x + 1}`} action={<span className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => f.set({ items: [...f.v.items, { ...i, key: ++n }] })}><Copy />Copy</Button>{f.v.items.length > 1 && <Button size="sm" variant="ghost" aria-label={`Remove item ${x + 1}`} onClick={() => f.set({ items: f.v.items.filter((o) => o.key !== i.key) })}><Trash2 /></Button>}</span>}>
              <div className="grid gap-4 sm:grid-cols-6">
                <Field label="Jewellery category" className="sm:col-span-2">{(a) => <Select {...a} value={i.category} onChange={(ev) => set(i.key, { category: ev.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
                <Field label="Item name" error={e("name")} className="sm:col-span-4">{(a) => <Input {...a} value={i.name} placeholder="e.g. Gold Necklace" onChange={(ev) => set(i.key, { name: ev.target.value })} />}</Field>
                <Field label="Gross weight (g)" error={e("gross")} className="sm:col-span-3">{(a) => <Input {...a} inputMode="decimal" placeholder="0.000" value={i.gross} onChange={(ev) => set(i.key, { gross: ev.target.value })} />}</Field>
                <PurityInput label="Required purity" className="sm:col-span-3" value={i.purity} onChange={(purity) => set(i.key, { purity })} error={e("purity")} />
                <FineCalc gross={i.gross} purity={i.purity} />
                <Field label="Gold rate per g, fine (₹)" error={e("rate")} className="sm:col-span-2">{(a) => <Input {...a} inputMode="decimal" value={i.rate} onChange={(ev) => set(i.key, { rate: ev.target.value })} />}</Field>
                <Field label="Making charges (₹)" error={e("making")} className="sm:col-span-2">{(a) => <Input {...a} inputMode="decimal" placeholder="0" value={i.making} onChange={(ev) => set(i.key, { making: ev.target.value })} />}</Field>
                <div className="sm:col-span-2"><p className="mb-1 text-[13px] font-medium">Estimated amount</p><p className="num flex h-10 items-center text-lg font-medium">{fmtINR(lines[x].amount)}</p></div>
                <Field label="Description" error={e("description")} className="sm:col-span-6">{(a) => <Input {...a} value={i.description} placeholder="Design, size, stones" onChange={(ev) => set(i.key, { description: ev.target.value })} />}</Field>
              </div>
            </Card>); })}
          <Button variant="outline" onClick={() => f.set({ items: [...f.v.items, blank()] })}><Plus />Add another item</Button>
          <Card title="Advance and notes"><div className="grid gap-4 sm:grid-cols-2"><F f={f} name="advance" label="Advance received (₹)" type="money" placeholder="0" hint="Saved as a separate cash entry" /><F f={f} name="advanceMode" label="Payment mode" type="select" options={PAYMENT_MODES} /><F f={f} name="notes" label="Order notes" type="area" /></div></Card>
        </div>
        <Card title="Order summary" className="lg:sticky lg:top-20">
          <dl><Row label="Total gross weight" value={fmtG(total.gross)} /><Row label="Total fine gold required" value={<b className="font-semibold" data-testid="order-fine">{fmtG(total.fine)}</b>} /><Row label="Gold value (estimate)" value={fmtINR(total.gold)} /><Row label="Making charges" value={fmtINR(total.making)} /><Row strong label="Estimated amount" value={fmtINR(total.amount)} /><Row label="Advance" value={fmtINR(advance)} /><Row strong label="Pending amount" value={fmtINR(total.amount.minus(advance))} /></dl>
          {bal && <dl className="mt-3 rounded-lg bg-ivory px-3 py-1.5"><Row label="Gold balance now" value={<PartyBalance value={bal} unit="gold" words={false} />} /><Row label="After this order" value={<PartyBalance value={bal.plus(total.fine)} unit="gold" words={false} />} /></dl>}
          <p className="mt-3 text-[12.5px] text-muted">The estimate shows the full value if gold were bought at this rate. Gold itself is tracked in grams. Saving an order does not record any gold as deposited or delivered.</p>
          {f.error && <div role="alert" className="mt-3"><Note tone="due">{f.error}</Note></div>}
          <Button type="submit" className="mt-4 w-full" loading={f.pending} disabled={!can("orders")}>Create order</Button>
        </Card>
      </div>
      <DuplicateConfirm f={f} />
    </form>
  );
}
export default function Page() { return <React.Suspense><NewOrder /></React.Suspense>; }
