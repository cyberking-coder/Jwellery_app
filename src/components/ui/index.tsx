"use client";
import * as React from "react";
import { AlertDialog as A, Checkbox as C, Dialog as Dg, DropdownMenu as M, Switch as Sw, Tabs as T } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, ChevronDown, Info, Loader2, X } from "lucide-react";
import { useGuideTab } from "@/lib/place";
import { cn } from "@/lib/utils";

/* shadcn/ui-style primitives on Radix, themed for Chandni Jewellers */
export const buttonStyles = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  { variants: {
    variant: {
      primary: "bg-ink text-white hover:bg-[#3a3833]", gold: "bg-gold text-ink hover:bg-[#b8934b]",
      outline: "border border-line-strong bg-paper hover:bg-sand", ghost: "hover:bg-sand", danger: "bg-due text-white hover:bg-[#8a3022]",
      link: "text-gold-deep underline-offset-4 hover:underline !p-0 !h-auto",
    },
    size: { md: "h-10 px-4", sm: "h-9 px-3 text-[13px]", icon: "size-10" },
  }, defaultVariants: { variant: "primary", size: "md" } },
);
export function Button({ className, variant, size, loading, children, ...p }: React.ComponentProps<"button"> & VariantProps<typeof buttonStyles> & { loading?: boolean }) {
  return <button type="button" {...p} disabled={p.disabled || loading} className={cn(buttonStyles({ variant, size }), className)}>{loading && <Loader2 className="animate-spin" />}{children}</button>;
}
const control = "w-full rounded-lg border border-line-strong bg-paper px-3 text-ink placeholder:text-[#8d877b] transition-colors hover:border-gold focus-visible:border-gold-deep focus-visible:outline-1 focus-visible:outline-offset-0 disabled:bg-sand disabled:text-muted aria-invalid:border-due";
export const Input = ({ className, ...p }: React.ComponentProps<"input">) => <input {...p} className={cn(control, "h-10", className)} />;
export const Textarea = ({ className, ...p }: React.ComponentProps<"textarea">) => <textarea rows={2} {...p} className={cn(control, "py-2", className)} />;
export const Select = ({ className, children, ...p }: React.ComponentProps<"select">) => (
  <div className={cn("relative", className)}>
    <select {...p} className={cn(control, "h-10 appearance-none truncate pr-8")}>{children}</select>
    <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-3 size-4 text-muted" />
  </div>
);
export function Checkbox({ label, hint, className, ...p }: React.ComponentProps<typeof C.Root> & { label: React.ReactNode; hint?: string }) {
  const id = React.useId();
  return (
    <div className={cn("flex items-start gap-2.5", className)}>
      <C.Root id={id} {...p} className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded border border-line-strong bg-paper data-[state=checked]:border-ink data-[state=checked]:bg-ink"><C.Indicator><Check className="size-3 text-white" strokeWidth={3} /></C.Indicator></C.Root>
      <label htmlFor={id} className="cursor-pointer">{label}{hint && <span className="block text-[13px] text-muted">{hint}</span>}</label>
    </div>
  );
}
export const Switch = (p: React.ComponentProps<typeof Sw.Root>) => (
  <Sw.Root {...p} className="relative h-6 w-10 shrink-0 rounded-full bg-line-strong transition-colors data-[state=checked]:bg-ok disabled:opacity-60"><Sw.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[18px]" /></Sw.Root>
);

/** Explanation of the open form; adds an info button to its header. */
export const DialogInfo = React.createContext<React.ReactNode>(null);
export function Dialog({ open, onOpenChange, title, description, children, footer, wide }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean;
}) {
  const info = React.useContext(DialogInfo), [about, setAbout] = React.useState(false);
  return (
    <Dg.Root open={open} onOpenChange={onOpenChange}>
      <Dg.Portal>
        <Dg.Overlay className="fixed inset-0 z-40 animate-fade bg-ink/40" />
        <Dg.Content onInteractOutside={(e) => e.preventDefault()} {...(description ? {} : { "aria-describedby": undefined })}
          className={cn("fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] animate-in flex-col rounded-t-3xl bg-paper shadow-2xl outline-none sm:inset-x-4 sm:bottom-auto sm:top-[50dvh] sm:mx-auto sm:max-h-[92dvh] sm:-translate-y-1/2 sm:rounded-2xl sm:animate-fade", wide ? "sm:max-w-5xl" : "sm:max-w-xl")}>
          <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden" />
          <header className="flex items-start gap-3 border-b px-5 pb-4 pt-3 sm:pt-4">
            <div className="min-w-0 flex-1">
              <Dg.Title className="font-medium text-lg leading-tight">{title}</Dg.Title>
              {description && <Dg.Description className="mt-0.5 text-[13px] text-muted">{description}</Dg.Description>}
            </div>
            {info && <button type="button" aria-label="What is this?" aria-expanded={about} onClick={() => setAbout(!about)} className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-gold-deep hover:bg-sand", about && "bg-gold-wash")}><Info className="size-5" /></button>}
            <Dg.Close className="-mr-2 grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-sand" aria-label="Close"><X className="size-5" /></Dg.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{info && about && <div className="mb-5 rounded-xl border p-4">{info}</div>}{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-2 border-t px-5 py-3 max-sm:[&>button]:h-12 max-sm:[&>button]:flex-1 pb-[max(.75rem,env(safe-area-inset-bottom))]">{footer}</footer>}
        </Dg.Content>
      </Dg.Portal>
    </Dg.Root>
  );
}
export function Confirm({ open, title, children, confirmLabel, cancelLabel = "Go back", danger, onConfirm, onCancel }: {
  open: boolean; title: string; children: React.ReactNode; confirmLabel: string; cancelLabel?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <A.Root open={open} onOpenChange={(o) => !o && onCancel()}>
      <A.Portal>
        <A.Overlay className="fixed inset-0 z-[60] animate-fade bg-ink/50" />
        <A.Content className="fixed inset-x-4 top-1/2 z-[70] mx-auto max-w-md -translate-y-1/2 animate-fade rounded-2xl bg-paper p-5 shadow-2xl">
          <A.Title className="text-lg font-medium">{title}</A.Title>
          <A.Description asChild><div className="mt-2 text-muted">{children}</div></A.Description>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <A.Cancel className={buttonStyles({ variant: "outline" })}>{cancelLabel}</A.Cancel>
            <A.Action onClick={onConfirm} className={buttonStyles({ variant: danger ? "danger" : "primary" })}>{confirmLabel}</A.Action>
          </div>
        </A.Content>
      </A.Portal>
    </A.Root>
  );
}
export function Tabs({ tabs, value, onChange, children, label }: { tabs: { id: string; label: string; count?: number }[]; value: string; onChange: (v: string) => void; children: React.ReactNode; label: string }) {
  useGuideTab(label, value);
  return (
    <T.Root value={value} onValueChange={onChange}>
      <T.List aria-label={label} className="-mx-4 mb-4 flex gap-1 overflow-x-auto border-b px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {tabs.map((t) => (
          <T.Trigger key={t.id} value={t.id} className="-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 font-medium text-muted hover:text-ink data-[state=active]:border-gold data-[state=active]:text-ink">
            {t.label}{t.count !== undefined && <span className="ml-1.5 text-[13px] font-normal text-muted">{t.count}</span>}
          </T.Trigger>
        ))}
      </T.List>
      <T.Content value={value} className="outline-none">{children}</T.Content>
    </T.Root>
  );
}
export interface MenuItem { label: string; icon?: React.ReactNode; onSelect: () => void; danger?: boolean; disabled?: boolean }
export function Menu({ trigger, items, align = "end" }: { trigger: React.ReactNode; items: MenuItem[]; align?: "start" | "end" }) {
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align={align} sideOffset={6} className="z-50 min-w-52 animate-fade rounded-xl border bg-paper p-1 shadow-xl">
          {items.map((i) => (
            <M.Item key={i.label} disabled={i.disabled} onSelect={i.onSelect} className={cn("flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-3 outline-none data-[highlighted]:bg-sand data-[disabled]:opacity-45 [&_svg]:size-4", i.danger && "text-due")}>{i.icon}{i.label}</M.Item>
          ))}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}
