"use client";
import Link from "next/link";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CircleCheck, Clock, Inbox } from "lucide-react";
import { dec, fmtG, fmtINR, type Num } from "@/lib/domain/decimal";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions, back }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 md:mb-5">
      <div className="min-w-0">
        {back && <Link href={back.href} className="text-[13px] text-gold-deep hover:underline">← {back.label}</Link>}
        <h1 className="font-display text-[28px] leading-tight">{title}</h1>
        {description && <div className={cn("mt-0.5 text-muted", typeof description === "string" && "max-md:hidden")}>{description}</div>}
      </div>
      {actions && <div className="flex gap-2 max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 max-md:py-0.5 max-md:[scrollbar-width:none] max-md:[&>*]:shrink-0 md:flex-wrap">{actions}</div>}
    </header>
  );
}
export function Card({ title, action, children, className, flush }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn("min-w-0 rounded-2xl border bg-paper md:rounded-xl", className)}>
      {title && <div className="flex min-h-13 items-center justify-between gap-3 border-b px-4 py-2.5"><h2 className="font-medium">{title}</h2>{action}</div>}
      <div className={flush ? "" : "p-4"}>{children}</div>
    </section>
  );
}
type Tone = "ok" | "due" | "wait" | "info" | "plain";
const tones: Record<Tone, string> = { ok: "bg-ok-wash text-ok", due: "bg-due-wash text-due", wait: "bg-wait-wash text-wait", info: "bg-info-wash text-info", plain: "bg-sand text-muted" };
export const Badge = ({ tone = "plain", children }: { tone?: Tone; children: React.ReactNode }) => <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md font-sans px-2 py-0.5 text-[12.5px] font-medium [&_svg]:size-3.5", tones[tone])}>{children}</span>;
const statusTone: Record<string, Tone> = {
  New: "info", "Gold Pending": "wait", "In Production": "info", Ready: "ok", Delivered: "plain", Cancelled: "due", active: "ok", inactive: "plain",
  Issued: "info", "Part returned": "wait", "To verify": "wait", Reconciled: "ok", posted: "ok", reversed: "due",
};
export const Status = ({ value }: { value: string }) => <Badge tone={statusTone[value] ?? "plain"}>{value === "To verify" && <AlertTriangle />}{value[0].toUpperCase() + value.slice(1)}</Badge>;

/** Signed party balance shown in words as well as colour. Debit = they owe the shop. */
export function PartyBalance({ value, unit, className, words = true, credit = "to give" }: { value: Num; unit: "gold" | "cash"; className?: string; words?: boolean; credit?: string }) {
  const v = dec(value), f = unit === "gold" ? fmtG : fmtINR;
  if (v.isZero()) return <span className={cn("num inline-flex items-center gap-1 text-muted", className)}><CircleCheck aria-hidden className="size-3.5" />Settled</span>;
  const due = v.gt(0);
  return <span className={cn("num", due ? "text-due" : "text-ok", className)}><b className="font-medium">{f(v.abs())}</b> <span className="text-[12px]">{due ? "Dr" : "Cr"}{words && ` · ${due ? "to receive" : credit}`}</span></span>;
}
export function Figure({ label, value, note, tone, icon }: { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: "due" | "ok" | "wait"; icon?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-[13px] text-muted">{icon}{label}</dt>
      <dd className={cn("num mt-0.5 text-lg font-medium leading-snug", tone === "due" && "text-due", tone === "ok" && "text-ok", tone === "wait" && "text-wait")}>{value}</dd>
      {note && <dd className="text-[12.5px] leading-snug text-muted">{note}</dd>}
    </div>
  );
}
/** One compact line of a phone list: avatar, two lines of text, figures on the right. */
export function ListItem({ name, avatar = name, title, sub, value, note }: { name: string; avatar?: React.ReactNode; title: React.ReactNode; sub: React.ReactNode; value?: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-gold-wash font-medium text-gold-deep [&_svg]:size-5">{typeof avatar === "string" ? avatar[0] : avatar}</span>
      <div className="min-w-0 flex-1"><div className="truncate text-[15px] font-medium">{title}</div><div className="truncate text-[13px] text-muted">{sub}</div></div>
      <div className="shrink-0 text-right"><div className="num text-[15px]">{value}</div><div className="num text-[12.5px] text-muted">{note}</div></div>
    </div>
  );
}
export const Row = ({ label, value, strong, tone }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; tone?: "due" | "ok" | "wait" }) => (
  <div className={cn("flex items-baseline justify-between gap-4 py-1.5", strong && "border-t border-line-strong pt-2 font-medium")}>
    <dt className={strong ? "" : "text-muted"}>{label}</dt><dd className={cn("num text-right", tone === "due" && "text-due", tone === "ok" && "text-ok", tone === "wait" && "text-wait")}>{value}</dd>
  </div>
);
export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return <div className="flex flex-col items-center px-4 py-10 text-center"><Inbox className="mb-2 size-7 text-line-strong" /><p className="font-medium">{title}</p>{children && <p className="mt-0.5 max-w-sm text-muted">{children}</p>}{action && <div className="mt-4">{action}</div>}</div>;
}
export const Note = ({ tone = "info", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) => (
  <div className={cn("flex gap-2 rounded-lg px-3 py-2.5 text-[13px] leading-snug", tones[tone], tone === "plain" && "text-ink", className)}>
    {tone === "wait" || tone === "due" ? <AlertTriangle className="mt-px size-4 shrink-0" /> : tone === "ok" ? <CircleCheck className="mt-px size-4 shrink-0" /> : null}<div className="min-w-0">{children}</div>
  </div>
);
export const DirIcon = ({ inward }: { inward: boolean }) => inward ? <ArrowDownLeft className="size-4 text-ok" aria-label="In" /> : <ArrowUpRight className="size-4 text-due" aria-label="Out" />;
export const PendingIcon = () => <Clock className="size-4 text-wait" aria-hidden />;
export const SampleTag = () => <span className="rounded border border-line-strong px-1.5 font-sans text-[11px] text-muted">Sample</span>;
