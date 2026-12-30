"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Dialog as Dg, Popover } from "radix-ui";
import { ArrowLeftRight, BarChart3, BookOpenText, Boxes, ChevronDown, ClipboardList, FileText, Gem as GemIcon, Hammer, HandCoins, LayoutDashboard, LogOut, Menu as MenuIcon, PlayCircle, Plus, Search, Settings, UserCog, UserPlus, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { logout, switchDemoUser } from "@/app/actions";
import { Button, Confirm, Input, Menu } from "@/components/ui";
import { FormHost } from "@/components/forms/host";
import { openForm } from "@/components/forms/core";
import { Logo } from "@/components/shared/brand";
import { Note } from "@/components/shared/bits";
import { partyName, TXN_LABEL } from "@/lib/domain/selectors";
import { seedDatabase } from "@/lib/domain/seed";
import type { Session } from "@/lib/server/session";
import { todayISO, useDb, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/orders", label: "Orders", icon: ClipboardList },
  { href: "/karigars", label: "Karigars", icon: Hammer },
  { href: "/jobs", label: "Karigar jobs", icon: ArrowLeftRight },
  { href: "/transactions", label: "Transactions", icon: Wallet },
  { href: "/stock", label: "Gold & silver stock", icon: Boxes },
  { href: "/ledgers", label: "Ledgers", icon: BookOpenText },
  { href: "/statements", label: "Statements", icon: FileText },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];
const isOn = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

function NavLinks({ onGo }: { onGo?: () => void }) {
  const path = usePathname(), demo = useStore((s) => s.session?.demo);
  const link = (n: { href: string; label: string; icon: React.ElementType }) => (
    <Link key={n.href} href={n.href} onClick={onGo} aria-current={isOn(path, n.href) ? "page" : undefined}
      className={cn("flex h-10 items-center gap-3 rounded-lg px-3 text-[#4d4940] transition-colors hover:bg-sand hover:text-ink", isOn(path, n.href) && "bg-gold-wash font-medium text-ink")}>
      <n.icon className={cn("size-[18px] text-muted", isOn(path, n.href) && "text-gold-deep")} />{n.label}
    </Link>
  );
  return <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-3">{NAV.map(link)}{demo && <div className="mt-auto border-t pt-2">{link({ href: "/demo", label: "Demo guide", icon: PlayCircle })}</div>}</nav>;
}

export const quickActions = (go: (h: string) => void) => [
  { label: "Create new order", icon: <ClipboardList />, onSelect: () => go("/orders/new") },
  { label: "Record gold deposit", icon: <GemIcon />, onSelect: () => openForm("deposit", {}) },
  { label: "Issue gold to karigar", icon: <Hammer />, onSelect: () => openForm("issue", {}) },
  { label: "Record gold return", icon: <ArrowLeftRight />, onSelect: () => openForm("return", {}) },
  { label: "Record delivery", icon: <Boxes />, onSelect: () => openForm("delivery", {}) },
  { label: "Customer cash entry", icon: <Wallet />, onSelect: () => openForm("customerCash", {}) },
  { label: "Karigar payment", icon: <HandCoins />, onSelect: () => openForm("karigarCash", {}) },
  { label: "Add customer", icon: <UserPlus />, onSelect: () => openForm("customer", {}) },
  { label: "Add karigar", icon: <UserCog />, onSelect: () => openForm("karigar", {}) },
  { label: "Generate statement", icon: <FileText />, onSelect: () => openForm("statement", {}) },
];

function GlobalSearch() {
  const db = useDb(), router = useRouter(), [q, setQ] = React.useState(""), [open, setOpen] = React.useState(false), [at, setAt] = React.useState(0);
  const hits = React.useMemo(() => {
    const t = q.trim().toLowerCase(); if (t.length < 2) return [];
    const has = (...v: string[]) => v.join(" ").toLowerCase().includes(t);
    return [
      ...db.customers.filter((c) => has(c.name, c.code, c.mobile)).map((c) => ({ id: c.id, title: c.name, sub: `Customer · ${c.code} · ${c.mobile}`, go: () => router.push(`/customers/${c.id}`) })),
      ...db.karigars.filter((c) => has(c.name, c.code, c.mobile, c.workType)).map((c) => ({ id: c.id, title: c.name, sub: `Karigar · ${c.code} · ${c.workType}`, go: () => router.push(`/karigars/${c.id}`) })),
      ...db.orders.filter((o) => has(o.number, ...o.items.map((i) => i.name))).map((o) => ({ id: o.id, title: o.number, sub: `${db.customers.find((c) => c.id === o.customerId)?.name} · ${o.items.map((i) => i.name).join(", ")}`, go: () => router.push(`/orders/${o.id}`) })),
      ...db.txns.filter((x) => has(x.number, x.reference ?? "")).map((x) => ({ id: x.id, title: x.number, sub: `${TXN_LABEL[x.type]} · ${partyName(db, x)}`, go: () => openForm("txn", { txnId: x.id }) })),
    ].slice(0, 8);
  }, [q, db, router]);
  const pick = (h: (typeof hits)[number]) => { setOpen(false); setQ(""); h.go(); };
  return (
    <Popover.Root open={open && q.trim().length >= 2} onOpenChange={setOpen}>
      <Popover.Anchor asChild><div className="relative w-full max-w-md">
        <Search aria-hidden className="absolute left-3 top-3 size-4 text-muted" />
        <Input type="search" role="combobox" aria-expanded={open && hits.length > 0} aria-controls="global-hits" aria-label="Search everything" placeholder="Search name, mobile, order or entry" className="bg-ivory pl-9" value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setAt(0); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => Math.min(a + 1, hits.length - 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => Math.max(a - 1, 0)); } if (e.key === "Enter" && hits[at]) pick(hits[at]); if (e.key === "Escape") setOpen(false); }} />
      </div></Popover.Anchor>
      <Popover.Portal><Popover.Content id="global-hits" role="listbox" align="start" sideOffset={6} onOpenAutoFocus={(e) => e.preventDefault()} onInteractOutside={(e) => (e.target as HTMLElement).closest("[role=combobox]") && e.preventDefault()} className="z-50 w-[var(--radix-popover-trigger-width)] rounded-xl border bg-paper p-1 shadow-xl">
        {hits.map((h, i) => <button key={h.id} role="option" aria-selected={i === at} onMouseEnter={() => setAt(i)} onClick={() => pick(h)} className={cn("block w-full rounded-lg px-3 py-2 text-left", i === at && "bg-sand")}><span className="font-medium">{h.title}</span><span className="block truncate text-[13px] text-muted">{h.sub}</span></button>)}
        {!hits.length && <p className="px-3 py-3 text-muted">No match for “{q}”.</p>}
      </Popover.Content></Popover.Portal>
    </Popover.Root>
  );
}

export function Shell({ session, children }: { session: Session; children: React.ReactNode }) {
  const boot = useStore((s) => s.boot), db = useStore((s) => s.db), loadError = useStore((s) => s.loadError), replace = useStore((s) => s.replace), live = useStore((s) => s.session);
  const [menu, setMenu] = React.useState(false), [reset, setReset] = React.useState(false), router = useRouter(), path = usePathname();
  React.useEffect(() => boot(session), [boot, session]);
  if (loadError) return (
    <main className="mx-auto max-w-lg px-4 py-20"><h1 className="mb-3 font-display text-2xl">Saved data could not be opened</h1><Note tone="due">{loadError} Nothing has been deleted. If you have a backup file you can restore it after resetting to the sample data.</Note><Button className="mt-4" onClick={() => setReset(true)}>Reset to sample data</Button>
      <Confirm open={reset} danger title="Replace the saved data?" confirmLabel="Replace with sample data" onCancel={() => setReset(false)} onConfirm={() => { replace(seedDatabase(todayISO())); setReset(false); }}>The unreadable data on this device will be overwritten.</Confirm></main>
  );
  if (!db || !live) return <div className="grid min-h-dvh place-items-center" role="status"><Logo className="animate-pulse" /></div>;
  const name = live.role === "owner" ? db.settings.ownerName : db.settings.brotherName;
  const swap = async () => {
    const r = await switchDemoUser(live.role === "owner" ? "brother" : "owner");
    if (!r.ok) return toast.error(r.message);
    router.refresh(); toast.success(`Now using the ${live.role === "owner" ? "Brother" : "Owner"} account`);
  };
  const bottom = [NAV[0], NAV[1], NAV[2], NAV[3]];
  return (
    <div className="lg:pl-60">
      <a href="#main" className="sr-only z-50 rounded bg-ink px-3 py-2 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r bg-paper lg:flex"><Link href="/" className="border-b px-4 py-4"><Logo name={db.settings.shopName} logo={db.settings.logo} /></Link><NavLinks /></aside>
      <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b bg-paper/95 px-4 backdrop-blur sm:gap-3 lg:px-6">
        <Dg.Root open={menu} onOpenChange={setMenu}>
          <Dg.Trigger asChild><Button variant="ghost" size="icon" className="-ml-2 lg:hidden" aria-label="Open menu"><MenuIcon className="!size-5" /></Button></Dg.Trigger>
          <Dg.Portal><Dg.Overlay className="fixed inset-0 z-40 animate-fade bg-ink/40 lg:hidden" /><Dg.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 flex w-72 animate-fade flex-col bg-paper lg:hidden"><Dg.Title className="border-b px-4 py-4"><Logo name={db.settings.shopName} logo={db.settings.logo} /></Dg.Title><NavLinks onGo={() => setMenu(false)} /></Dg.Content></Dg.Portal>
        </Dg.Root>
        <GlobalSearch />
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <Menu trigger={<Button className="max-sm:w-10 max-sm:px-0" aria-label="New entry"><Plus /><span className="max-sm:hidden">New entry</span></Button>} items={quickActions((h) => router.push(h))} />
          <Menu trigger={<Button variant="ghost" className="max-sm:px-2" aria-label={`Account: ${name}`}><span className="grid size-7 place-items-center rounded-full bg-gold-wash text-[13px] font-medium text-gold-deep">{name[0]}</span><span className="max-w-36 truncate max-md:hidden">{name}</span><ChevronDown className="max-sm:hidden" /></Button>}
            items={[...(live.demo ? [{ label: `Switch to ${live.role === "owner" ? "Brother" : "Owner"} (demo)`, icon: <UserCog />, onSelect: () => void swap() }] : []), { label: "Settings", icon: <Settings />, onSelect: () => router.push("/settings") }, { label: "Log out", icon: <LogOut />, onSelect: () => void logout().then(() => location.assign("/login")) }]} />
        </div>
      </header>
      <main id="main" className="mx-auto max-w-[1320px] px-4 pb-28 pt-5 lg:px-6 lg:pb-12">{children}</main>
      <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden">
        {bottom.map((n) => <Link key={n.href} href={n.href} aria-current={isOn(path, n.href) ? "page" : undefined} className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[11.5px] text-muted", isOn(path, n.href) && "font-medium text-gold-deep")}><n.icon className="size-5" />{n.label}</Link>)}
      </nav>
      <FormHost />
    </div>
  );
}
