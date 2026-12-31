"use client";
import * as React from "react";
import { FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button, Input, Select } from "@/components/ui";
import { Card, Empty, Note, PageHeader } from "@/components/shared/bits";
import { DataTable } from "@/components/shared/data-table";
import { dec } from "@/lib/domain/decimal";
import { REPORTS, reportTotals, type ReportRow } from "@/lib/domain/reports";
import { addDays } from "@/lib/domain/seed";
import { cellText, reportExcel, rightAligned, toPdfTable } from "@/lib/export";
import { reportBlob } from "@/lib/pdf/render";
import { todayISO, useCan, useDb } from "@/lib/store";
import { useGuideTab } from "@/lib/place";
import { cn, fmtDate, saveBlob } from "@/lib/utils";

export default function ReportsPage() {
  const db = useDb(), can = useCan(), today = todayISO(), [id, setId] = React.useState(REPORTS[0].id), [from, setFrom] = React.useState(addDays(today, -180)), [to, setTo] = React.useState(today), [busy, setBusy] = React.useState("");
  useGuideTab("Reports", id);
  const def = REPORTS.find((r) => r.id === id)!, bad = !to || (!def.asOf && (!from || from > to)), report = React.useMemo(() => (bad ? { columns: [], rows: [] } : def.build(db, from, to)), [db, def, from, to, bad]), totals = reportTotals(report);
  if (!can("reports")) return <><PageHeader title="Reports" /><Note tone="wait">Your account cannot view reports yet. Ask the Owner to enable it in Settings → Users.</Note></>;
  const period = def.asOf ? `As on ${fmtDate(to)}` : `${fmtDate(from)} to ${fmtDate(to)}`, groups = [...new Set(REPORTS.map((r) => r.group))];
  const save = async (kind: "pdf" | "xlsx") => {
    setBusy(kind);
    try { saveBlob(kind === "pdf" ? await reportBlob(db.settings, def.label, period, toPdfTable(report), db.txns.some((t) => t.sample)) : await reportExcel(db.settings.shopName, def.label, period, report), `${def.label.replace(/\s+/g, "-")}-${to}.${kind}`); toast.success(`${kind === "pdf" ? "PDF" : "Excel"} report downloaded`); }
    catch (e) { console.error(e); toast.error("The report could not be created."); }
    setBusy("");
  };
  return (
    <>
      <PageHeader title="Reports" actions={<><Button variant="outline" disabled={bad} loading={busy === "pdf"} onClick={() => void save("pdf")}><FileText />Export PDF</Button><Button variant="outline" disabled={bad} loading={busy === "xlsx"} onClick={() => void save("xlsx")}><FileSpreadsheet />Export Excel</Button></>} />
      <div className="grid items-start gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
        <Select aria-label="Report" className="lg:hidden" value={id} onChange={(e) => setId(e.target.value)}>{groups.map((g) => <optgroup key={g} label={g}>{REPORTS.filter((r) => r.group === g).map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</optgroup>)}</Select>
        <nav aria-label="Reports" className="hidden rounded-xl border bg-paper p-2 lg:block">{groups.map((g) => <div key={g} className="mb-2 last:mb-0"><p className="px-3 py-1 text-[12.5px] text-muted">{g}</p>{REPORTS.filter((r) => r.group === g).map((r) => <button key={r.id} aria-current={r.id === id ? "true" : undefined} onClick={() => setId(r.id)} className={cn("block w-full rounded-lg px-3 py-1.5 text-left hover:bg-sand", r.id === id && "bg-gold-wash font-medium")}>{r.label}</button>)}</div>)}</nav>
        <Card title={def.label} flush>
          {bad && <Note tone="due" className="m-3">Choose a valid date range.</Note>}
          <DataTable<ReportRow & { _k: string }> key={id} caption={def.label} rows={report.rows.map((r, i) => ({ ...r, _k: String(i) }) as ReportRow & { _k: string })} rowKey={(r) => r._k} search={(r) => report.columns.map((c) => cellText(r[c.id], c.kind)).join(" ")} searchPlaceholder="Search this report"
            columns={report.columns.map((c, i) => ({ id: c.id, header: c.label, right: rightAligned(c.kind), mobile: i === 0 ? "title" as const : undefined, className: c.kind === "date" ? "whitespace-nowrap" : undefined, cell: (r: ReportRow) => cellText(r[c.id], c.kind) || "—", sort: (r: ReportRow) => (rightAligned(c.kind) ? dec(r[c.id]).toNumber() : r[c.id] ?? "") }))}
            filters={<>{!def.asOf && <Input type="date" aria-label="From date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} />}<span className="text-muted">{def.asOf ? "As on" : "to"}</span><Input type="date" aria-label={def.asOf ? "As on date" : "To date"} className="w-40" value={to} onChange={(e) => setTo(e.target.value)} /></>}
            foot={Object.keys(totals).length > 0 && report.rows.length > 0 && <tr>{report.columns.map((c, i) => <td key={c.id} className={cn("px-3 py-2.5 first:pl-4 last:pr-4", rightAligned(c.kind) && "num text-right")}>{i === 0 ? "Total" : c.total ? cellText(totals[c.id], c.kind) : ""}</td>)}</tr>}
            empty={<Empty title="Nothing in this period">Try a wider date range.</Empty>} />
          {report.note && <p className="border-t px-4 py-2.5 text-[12.5px] text-muted">{report.note}</p>}
        </Card>
      </div>
    </>
  );
}
