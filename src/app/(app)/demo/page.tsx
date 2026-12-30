"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, buttonStyles, Confirm } from "@/components/ui";
import { openForm } from "@/components/forms/core";
import { Card, PageHeader } from "@/components/shared/bits";
import { seedDatabase } from "@/lib/domain/seed";
import { jobs } from "@/lib/domain/selectors";
import { todayISO, useCan, useDb, useStore } from "@/lib/store";

export default function DemoPage() {
  const db = useDb(), can = useCan(), router = useRouter(), replace = useStore((s) => s.replace), [ask, setAsk] = React.useState(false);
  const ritesh = db.customers.find((c) => c.name === "Ritesh"), suresh = db.karigars.find((k) => k.name === "Suresh");
  const order = db.orders.findLast((o) => o.customerId === ritesh?.id && !o.sample), job = jobs(db, suresh?.id).find((j) => !j.issue.sample);
  if (!ritesh || !suresh) return <><PageHeader title="Demo guide" /><Card><p className="mb-3">The guide uses the sample accounts of Ritesh and Suresh, which are not in the current books.</p><Link className={buttonStyles({})} href="/settings?tab=backup">Load sample data</Link></Card></>;
  const go = (h: string) => () => router.push(h);
  const steps: { title: string; say: string; label: string; act: () => void; off?: boolean }[] = [
    { title: "Open the dashboard", say: "All gold, cash and pending work in one place.", label: "Dashboard", act: go("/") },
    { title: "Open Ritesh's account", say: "Two necklaces of 20 g at 90%: 36 g required, 25 g deposited, 11 g pending.", label: "Ritesh", act: go(`/customers/${ritesh.id}`) },
    { title: "Create a 20 g necklace order at 90%", say: "18.000 g fine gold appears as you type. Pending gold becomes 29 g.", label: "New order", act: go(`/orders/new?customer=${ritesh.id}`) },
    { title: "Record a 10 g deposit at 100%", say: "Ritesh's pending gold falls to 19 g.", label: "Gold deposit", act: () => openForm("deposit", { customerId: ritesh.id }) },
    { title: "Assign the order and issue 20 g to Suresh", say: "Shop stock falls by 20 g and Suresh's pending gold rises by 20 g.", label: "Issue gold", act: () => openForm("issue", { karigarId: suresh.id, orderId: order?.id }), off: !order },
    { title: "Record the 23 g ornament at 90%", say: "20.700 g fine and 2.300 g alloy, so +0.700 g to verify.", label: "Record return", act: () => openForm("return", { karigarId: suresh.id, issueId: job?.issue.id }), off: !job || job.status === "Reconciled" },
    { title: "Verify the cutting and difference", say: "2% cutting on 20 g is 0.400 g. The owner decides what happens to each.", label: "Verify", act: () => openForm("reconcile", { issueId: job!.issue.id }), off: job?.status !== "To verify" },
    { title: "Open the customer ledger", say: "Every entry with debit, credit and running balance.", label: "Customer ledger", act: go("/ledgers?view=customer_gold") },
    { title: "Generate the customer PDF and share it", say: "Preview, download, print, or open WhatsApp with the message ready.", label: "Customer statement", act: () => openForm("statement", { partyType: "customer", partyId: ritesh.id }) },
    { title: "Open the karigar ledger", say: "Issued, returned and verified adjustments.", label: "Karigar ledger", act: go("/ledgers?view=karigar_gold") },
    { title: "Generate the karigar statement", say: "Includes alloy, cutting rule and difference.", label: "Karigar statement", act: () => openForm("statement", { partyType: "karigar", partyId: suresh.id }) },
  ];
  return (
    <>
      <PageHeader title="Demo guide" description="The client walkthrough, in order. Come back here between steps if you lose your place." actions={<Button variant="outline" disabled={!can("settings")} onClick={() => setAsk(true)}>Reset sample data</Button>} />
      <Card flush className="max-w-3xl"><ol className="divide-y">{steps.map((s, i) => <li key={s.title} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"><span className="num w-6 text-right text-lg font-medium text-gold-deep">{i + 1}</span><div className="min-w-0 flex-1 basis-56"><p className="font-medium">{s.title}</p><p className="text-[13px] text-muted">{s.say}</p></div><Button size="sm" variant="outline" disabled={s.off} title={s.off ? "Complete the earlier step first" : undefined} onClick={s.act}>{s.label}</Button></li>)}</ol></Card>
      <Confirm open={ask} danger title="Reset to sample data?" confirmLabel="Reset data" onCancel={() => setAsk(false)} onConfirm={() => { replace(seedDatabase(todayISO())); setAsk(false); toast.success("Sample data loaded"); }}>All {db.txns.length} entries on this device will be replaced with fresh sample data.</Confirm>
    </>
  );
}
