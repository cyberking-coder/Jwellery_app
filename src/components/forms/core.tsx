"use client";
import * as React from "react";
import { create } from "zustand";
import { toast } from "sonner";
import { Button, Confirm, Dialog, Input, Select, Textarea } from "@/components/ui";
import { Note } from "@/components/shared/bits";
import { calcFine, dec, fmtG } from "@/lib/domain/decimal";
import { commandSchema, type Command } from "@/lib/domain/schemas";
import type { Result } from "@/lib/domain/engine";
import { newKey, useDb, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export interface FormProps {
  customer: { id?: string }; karigar: { id?: string }; opening: { partyType: "customer" | "karigar"; partyId: string };
  deposit: { customerId?: string }; delivery: { customerId?: string; orderId?: string }; customerCash: { customerId?: string; kind?: string; orderId?: string };
  settle: { customerId?: string }; issue: { karigarId?: string; orderId?: string }; return: { issueId?: string; karigarId?: string };
  reconcile: { issueId: string }; karigarCash: { karigarId?: string; kind?: string }; stockMove: { metal?: string; movement?: string }; stockCount: { metal?: string; form?: string; purity?: string };
  reverse: { txnId: string }; cancelOrder: { orderId: string }; statement: { partyType?: "customer" | "karigar"; partyId?: string };
  viewStatement: { statementId: string }; txn: { txnId: string };
}
export type FormKind = keyof FormProps;
type Open = { [K in FormKind]: { kind: K; props: FormProps[K]; key: number } }[FormKind];
export const useForms = create<{ open: Open | null }>(() => ({ open: null }));
let n = 0;
export const openForm = <K extends FormKind>(kind: K, props: FormProps[K]) => useForms.setState({ open: { kind, props, key: ++n } as Open });
export const closeForm = () => useForms.setState({ open: null });

export const orZero = (v: string) => v.trim() || "0";

export interface FormApi<T> {
  v: T; set: (p: Partial<T>) => void; errors: Record<string, string>; error: string; pending: boolean;
  submit: () => void; duplicate: string; confirmDuplicate: (yes: boolean) => void;
}
export function useCommandForm<T extends object>(init: T | (() => T), build: (v: T) => object, onDone: (r: Result) => void): FormApi<T> {
  const run = useStore((s) => s.run);
  const [v, setV] = React.useState(init), [errors, setErrors] = React.useState<Record<string, string>>({}), [error, setError] = React.useState("");
  const [pending, setPending] = React.useState(false), [duplicate, setDuplicate] = React.useState("");
  const key = React.useRef(""), busy = React.useRef(false);
  const send = async (allowDuplicate = false) => {
    if (busy.current) return;
    setError(""); setErrors({});
    const p = commandSchema.safeParse(build(v));
    if (!p.success) {
      const e: Record<string, string> = {};
      for (const i of p.error.issues) e[i.path.join(".")] ??= i.message;
      setErrors(e);
      setError(Object.keys(e).length > 1 ? "Please correct the highlighted fields." : Object.values(e)[0]);
      return;
    }
    busy.current = true; setPending(true);
    key.current ||= newKey();
    const r = await run(p.data as Command, { requestKey: key.current, allowDuplicate });
    busy.current = false; setPending(false);
    if (r.ok) { key.current = ""; toast.success(r.result.message); onDone(r.result); }
    else if (r.code === "POSSIBLE_DUPLICATE") setDuplicate(r.message);
    else { setError(r.message); if (r.field) setErrors({ [r.field]: r.message }); }
  };
  return {
    v, set: (p) => setV((x) => ({ ...x, ...p })), errors, error, pending, submit: () => void send(), duplicate,
    confirmDuplicate: (yes) => { setDuplicate(""); if (yes) void send(true); },
  };
}

export function FormDialog<T extends object>({ f, title, description, submitLabel = "Save entry", danger, wide, children }: {
  f: FormApi<T>; title: string; description?: React.ReactNode; submitLabel?: string; danger?: boolean; wide?: boolean; children: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <>
      <Dialog open wide={wide} onOpenChange={(o) => !o && !f.pending && closeForm()} title={title} description={description}
        footer={<><Button variant="outline" onClick={closeForm} disabled={f.pending}>Cancel</Button><Button type="submit" form={id} loading={f.pending} variant={danger ? "danger" : "primary"}>{submitLabel}</Button></>}>
        <form id={id} noValidate onSubmit={(e) => { e.preventDefault(); f.submit(); }} className="grid gap-x-4 gap-y-3.5 sm:grid-cols-2">
          {children}
          {f.error && <div role="alert" className="col-span-full"><Note tone="due">{f.error}</Note></div>}
        </form>
      </Dialog>
      <DuplicateConfirm f={f} />
    </>
  );
}
export const DuplicateConfirm = ({ f }: { f: Pick<FormApi<object>, "duplicate" | "confirmDuplicate"> }) => (
  <Confirm open={!!f.duplicate} title="Is this a duplicate?" confirmLabel="Save as a separate entry" cancelLabel="Go back" onConfirm={() => f.confirmDuplicate(true)} onCancel={() => f.confirmDuplicate(false)}>
    <p>{f.duplicate}</p><p className="mt-2">Nothing has been saved yet. Continue only if this is a genuinely separate transaction.</p>
  </Confirm>
);

export function Field({ label, error, hint, className, children }: { label: string; error?: string; hint?: React.ReactNode; className?: string; children: (id: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode }) {
  const id = React.useId();
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1 block text-[13px] font-medium">{label}</label>
      {children({ id, ...(error ? { "aria-invalid": true as const } : {}), ...(error || hint ? { "aria-describedby": `${id}-h` } : {}) })}
      {(error || hint) && <p id={`${id}-h`} className={cn("mt-1 text-[12.5px] leading-snug", error ? "text-due" : "text-muted")}>{error || hint}</p>}
    </div>
  );
}
type Opt = string | { value: string; label: string };
export function F<T extends object>({ f, name, label, type = "text", options, placeholder, hint, className, disabled, onPick }: {
  f: FormApi<T>; name: keyof T & string; label: string; type?: "text" | "weight" | "money" | "date" | "area" | "select" | "tel"; options?: readonly Opt[];
  placeholder?: string; hint?: React.ReactNode; className?: string; disabled?: boolean; onPick?: (v: string) => void;
}) {
  const value = String(f.v[name] ?? ""), change = (e: { target: { value: string } }) => { f.set({ [name]: e.target.value } as Partial<T>); onPick?.(e.target.value); };
  return (
    <Field label={label} error={f.errors[name]} hint={hint} className={cn((type === "area") && "col-span-full", className)}>
      {(a) => type === "select" ? (
        <Select {...a} value={value} onChange={change} disabled={disabled}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options!.map((o) => { const x = typeof o === "string" ? { value: o, label: o } : o; return <option key={x.value} value={x.value}>{x.label}</option>; })}
        </Select>
      ) : type === "area" ? <Textarea {...a} value={value} onChange={change} placeholder={placeholder} />
        : <Input {...a} type={type === "date" ? "date" : type === "tel" ? "tel" : "text"} inputMode={type === "weight" || type === "money" ? "decimal" : undefined} autoComplete="off" value={value} onChange={change} placeholder={placeholder} disabled={disabled} />}
    </Field>
  );
}
export function PurityInput({ value, onChange, error, label = "Purity", className, extra }: { value: string; onChange: (v: string) => void; error?: string; label?: string; className?: string; extra?: string[] }) {
  const saved = useDb().settings.purities, presets = extra ?? saved;
  const known = presets.includes(value), [custom, setCustom] = React.useState(!known && value !== "");
  return (
    <Field label={label} error={error} className={className}>
      {(a) => (
        <div className="flex gap-2">
          <Select {...a} className="flex-1" value={custom ? "custom" : value} onChange={(e) => { const c = e.target.value === "custom"; setCustom(c); onChange(c ? "" : e.target.value); }}>
            {presets.map((p) => <option key={p} value={p}>{p}%</option>)}
            <option value="custom">Custom purity…</option>
          </Select>
          {custom && <Input aria-label="Custom purity %" inputMode="decimal" autoFocus={value === ""} placeholder="e.g. 83.3" className="w-24" value={value} onChange={(e) => onChange(e.target.value)} />}
        </div>
      )}
    </Field>
  );
}
/** The live Gross × Purity = Fine working, always visible while typing. */
export function FineCalc({ gross, purity, className, alloy }: { gross: string; purity: string; className?: string; alloy?: boolean }) {
  const ok = /^\d+(\.\d+)?$/.test(gross.trim()) && /^\d+(\.\d+)?$/.test(purity.trim()) && dec(purity).lte(100), r = calcFine(ok ? gross : 0, ok ? purity : 0);
  return (
    <div aria-live="polite" className={cn("col-span-full rounded-lg border border-gold/50 bg-gold-wash px-3.5 py-2.5", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="num text-[13px] text-muted">{ok ? `${dec(gross)} g × ${dec(purity)}% ÷ 100` : "Enter weight and purity"}</span>
        <span className="num"><span className="mr-2 text-[13px] text-muted">Fine gold</span><b className="text-lg font-semibold" data-testid="fine">{fmtG(r.fine)}</b></span>
      </div>
      {ok && (alloy || r.rounded) && <div className="num flex flex-wrap justify-between gap-x-4 text-[12.5px] text-muted"><span>{r.rounded ? `Exact ${r.fineExact} g, rounded to 3 decimals` : ""}</span>{alloy && <span>Alloy {fmtG(r.alloy)}</span>}</div>}
    </div>
  );
}
