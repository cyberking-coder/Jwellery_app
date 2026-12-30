"use client";
import * as React from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search, SlidersHorizontal } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { Empty } from "./bits";
import { cn } from "@/lib/utils";

export interface Column<T> {
  id: string; header: string; cell: (row: T) => React.ReactNode; sort?: (row: T) => string | number;
  right?: boolean; className?: string; /** card layout on phones: title, or hidden */ mobile?: "title" | "hide";
}
export function DataTable<T>({ rows, columns, rowKey, search, searchPlaceholder = "Search", filters, onRow, empty, pageSize = 25, foot, caption, initialSort, card }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; search?: (r: T) => string; searchPlaceholder?: string; filters?: React.ReactNode;
  onRow?: (r: T) => void; empty?: React.ReactNode; pageSize?: number; foot?: React.ReactNode; caption: string; initialSort?: { id: string; desc: boolean };
  /** compact phone row; without it every column is listed */ card?: (r: T) => React.ReactNode;
}) {
  const [q, setQ] = React.useState(""), [sort, setSort] = React.useState(initialSort), [page, setPage] = React.useState(0), [more, setMore] = React.useState(!search);
  const shown = React.useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const out = words.length && search ? rows.filter((r) => { const t = search(r).toLowerCase(); return words.every((w) => t.includes(w)); }) : [...rows];
    const col = columns.find((c) => c.id === sort?.id);
    if (col?.sort) out.sort((a, b) => { const x = col.sort!(a), y = col.sort!(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort!.desc ? -1 : 1); });
    return out;
  }, [rows, q, sort, columns, search]);
  const pages = Math.max(1, Math.ceil(shown.length / pageSize)), p = Math.min(page, pages - 1), view = shown.slice(p * pageSize, (p + 1) * pageSize);
  const open = (r: T) => (e: React.MouseEvent) => { if (onRow && !(e.target as HTMLElement).closest("a,button,input")) onRow(r); };
  const title = columns.find((c) => c.mobile === "title") ?? columns[0];
  return (
    <div>
      {(search || filters) && (
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          {search && <div className="relative min-w-0 flex-1 sm:max-w-xs"><Search aria-hidden className="absolute left-3 top-3 size-4 text-muted" /><Input type="search" aria-label={searchPlaceholder} placeholder={searchPlaceholder} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="pl-9" /></div>}
          {search && filters && <Button variant={more ? "primary" : "outline"} size="icon" className="md:hidden" aria-label="Filters" aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal /></Button>}
          {filters && <div className={cn("flex flex-wrap items-center gap-2 max-md:w-full md:contents", !more && "max-md:hidden")}>{filters}</div>}
        </div>
      )}
      {!view.length ? (empty && !q ? empty : <Empty title="Nothing matches">Try a different search or filter.</Empty>) : <>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse">
            <caption className="sr-only">{caption}</caption>
            <thead><tr className="border-b bg-ivory text-left text-[13px] text-muted">
              {columns.map((c) => (
                <th key={c.id} scope="col" aria-sort={sort?.id === c.id ? (sort.desc ? "descending" : "ascending") : undefined} className={cn("whitespace-nowrap px-3 py-2.5 font-medium first:pl-4 last:pr-4", c.right && "text-right")}>
                  {c.sort ? <button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => setSort((s) => ({ id: c.id, desc: s?.id === c.id ? !s.desc : false }))}>{c.header}{sort?.id === c.id && (sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}</button> : c.header}
                </th>
              ))}
            </tr></thead>
            <tbody>
              {view.map((r) => (
                <tr key={rowKey(r)} onClick={open(r)} className={cn("border-b last:border-0", onRow && "cursor-pointer hover:bg-gold-wash/60")}>
                  {columns.map((c) => <td key={c.id} className={cn("px-3 py-2.5 align-top first:pl-4 last:pr-4", c.right && "num text-right", c.className)}>{c.cell(r)}</td>)}
                </tr>
              ))}
            </tbody>
            {foot && <tfoot className="border-t border-line-strong bg-ivory font-medium">{foot}</tfoot>}
          </table>
        </div>
        <ul className="divide-y md:hidden">
          {view.map((r) => (
            <li key={rowKey(r)} onClick={open(r)} className={cn("px-4 py-3", onRow && "active:bg-sand")}>{card ? (onRow ? <button type="button" className="block w-full text-left" onClick={() => onRow(r)}>{card(r)}</button> : card(r)) : <>
              <div className="mb-1.5 font-medium">{title.cell(r)}</div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                {columns.filter((c) => c !== title && c.mobile !== "hide").map((c) => <div key={c.id} className="min-w-0">{c.header && <dt className="text-[12px] text-muted">{c.header}</dt>}<dd className="break-words">{c.cell(r)}</dd></div>)}
              </dl></>}
            </li>
          ))}
        </ul>
      </>}
      {shown.length > pageSize && (
        <div className="flex items-center justify-between border-t px-4 py-2 text-[13px] text-muted">
          <span className="num">{p * pageSize + 1}–{Math.min((p + 1) * pageSize, shown.length)} of {shown.length}</span>
          <span className="flex gap-1"><Button size="sm" variant="ghost" aria-label="Previous page" disabled={p === 0} onClick={() => setPage(p - 1)}><ChevronLeft /></Button><Button size="sm" variant="ghost" aria-label="Next page" disabled={p >= pages - 1} onClick={() => setPage(p + 1)}><ChevronRight /></Button></span>
        </div>
      )}
    </div>
  );
}
