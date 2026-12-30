"use client";
import { dec, fmtINR, fmtNum, fmtPct } from "@/lib/domain/decimal";
import { reportTotals, type CellKind, type Report } from "@/lib/domain/reports";
import type { PdfTable } from "@/lib/pdf/statement";
import { fmtDate } from "@/lib/utils";

export const cellText = (v: string | undefined, kind: CellKind) => {
  if (v === undefined || v === "") return "";
  switch (kind) { case "date": return fmtDate(v); case "grams": return fmtNum(v); case "money": return fmtINR(v); case "pct": return fmtPct(v); default: return v; }
};
export const rightAligned = (k: CellKind) => k !== "text" && k !== "date";
export function toPdfTable(r: Report): PdfTable {
  const t = reportTotals(r);
  return {
    title: "", note: r.note, empty: "No entries in this period",
    columns: r.columns.map((c) => ({ label: c.label, right: rightAligned(c.kind), width: c.id === "details" ? 30 : c.kind === "text" ? 14 : 12 })),
    rows: r.rows.map((row) => r.columns.map((c) => cellText(row[c.id], c.kind))),
    total: r.rows.length && Object.keys(t).length ? r.columns.map((c, i) => (i === 0 ? "Total" : c.total ? cellText(t[c.id], c.kind) : "")) : undefined,
  };
}
export async function reportExcel(shop: string, title: string, subtitle: string, r: Report): Promise<Blob> {
  const { default: write } = await import("write-excel-file/browser");
  const t = reportTotals(r), num = (v: string, k: CellKind, bold = false) => ({ type: Number, value: dec(v).toNumber(), format: k === "grams" ? "#,##0.000" : k === "money" ? "#,##0.00" : k === "pct" ? "0.###" : "0", ...(bold ? { fontWeight: "bold" as const } : {}) });
  const rows = [
    [{ value: shop, fontWeight: "bold" as const, fontSize: 14 }], [{ value: title, fontWeight: "bold" as const }], [{ value: subtitle }], [],
    r.columns.map((c) => ({ value: c.label, fontWeight: "bold" as const, backgroundColor: "#FAF4E6" })),
    ...r.rows.map((row) => r.columns.map((c) => (!row[c.id] ? null : rightAligned(c.kind) ? num(row[c.id], c.kind) : { type: String, value: cellText(row[c.id], c.kind) }))),
    ...(r.rows.length && Object.keys(t).length ? [r.columns.map((c, i) => (i === 0 ? { value: "Total", fontWeight: "bold" as const } : c.total ? num(t[c.id], c.kind, true) : null))] : []),
    ...(r.note ? [[], [{ value: r.note }]] : []),
  ];
  return write(rows, { columns: r.columns.map((c) => ({ width: c.id === "details" ? 48 : c.kind === "text" ? 20 : 16 })), sheet: title.replace(/[\\/?*[\]:]/g, "").slice(0, 31) }).toBlob();
}
