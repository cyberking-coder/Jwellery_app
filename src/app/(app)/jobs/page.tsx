"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeftRight, Hammer } from "lucide-react";
import { Button, Tabs } from "@/components/ui";
import { openForm } from "@/components/forms/core";
import { Card, PageHeader } from "@/components/shared/bits";
import { JobTable } from "@/components/views/job-table";
import { jobs } from "@/lib/domain/selectors";
import { todayISO, useDb } from "@/lib/store";

function Jobs() {
  const db = useDb(), q = useSearchParams(), all = jobs(db), today = todayISO();
  // Start on the jobs that need checking when nothing is out with a karigar.
  const [tab, setTab] = React.useState(() => (q.get("show") === "verify" || (!all.some((j) => j.status === "Issued" || j.status === "Part returned") && all.some((j) => j.status === "To verify")) ? "verify" : "open"));
  const sets = { open: all.filter((j) => j.status === "Issued" || j.status === "Part returned"), late: all.filter((j) => (j.status === "Issued" || j.status === "Part returned") && j.issue.meta!.expectedReturn! < today), verify: all.filter((j) => j.status === "To verify"), done: all.filter((j) => j.status === "Reconciled"), all };
  return (
    <>
      <PageHeader title="Karigar jobs" description="Gold issued, returned and reconciled, job by job. Weights are fine gold unless marked gross." actions={<><Button onClick={() => openForm("issue", {})}><Hammer />Issue gold</Button><Button variant="outline" onClick={() => openForm("return", {})}><ArrowLeftRight />Record return</Button></>} />
      <Tabs label="Job status" value={tab} onChange={setTab} tabs={[{ id: "open", label: "With karigar", count: sets.open.length }, { id: "late", label: "Overdue", count: sets.late.length }, { id: "verify", label: "To verify", count: sets.verify.length }, { id: "done", label: "Reconciled", count: sets.done.length }, { id: "all", label: "All", count: all.length }]}><Card flush><JobTable rows={sets[tab as keyof typeof sets]} /></Card></Tabs>
    </>
  );
}
export default function Page() { return <React.Suspense><Jobs /></React.Suspense>; }
