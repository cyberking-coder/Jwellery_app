"use client";
import { BatteryFull, Monitor, SignalHigh, Wifi } from "lucide-react";
import { Button } from "@/components/ui";
import { Gem } from "@/components/shared/brand";
import { setView } from "@/lib/view";

export function PhoneStage({ path }: { path: string }) {
  return (
    <main className="flex h-dvh items-center justify-center gap-16 overflow-hidden bg-sand px-6 xl:gap-24">
      <div className="hidden max-w-xs lg:block">
        <Gem className="size-11 text-gold" />
        <h1 className="mt-4 font-display text-[34px] uppercase leading-tight tracking-[.05em]">Chandni Jewellers</h1>
        <p className="mt-3 text-[15px] text-muted">A working prototype with sample data. Use it just as you would on your phone.</p>
        <Button variant="outline" className="mt-6" onClick={() => setView("wide")}><Monitor />Full desktop view</Button>
      </div>
      <div className="phone-fit relative shrink-0"><div className="phone-body flex flex-col overflow-hidden rounded-[54px] border-[11px] border-ink bg-paper shadow-2xl">
        <div aria-hidden className="relative flex h-11 shrink-0 items-center justify-between bg-ivory px-7 text-[14px] font-semibold"><span>9:41</span><span className="absolute left-1/2 top-2.5 h-6 w-24 -translate-x-1/2 rounded-full bg-ink" /><span className="flex items-center gap-1 [&_svg]:size-4"><SignalHigh /><Wifi /><BatteryFull className="!size-5" /></span></div>
        <iframe src={path} title="Chandni Jewellers app" allow="clipboard-write; web-share" className="min-h-0 w-full flex-1 border-0" />
        <div aria-hidden className="relative -mt-px grid h-[21px] shrink-0 bg-paper place-items-center"><span className="h-1 w-32 rounded-full bg-ink" /></div>
      </div></div>
    </main>
  );
}
