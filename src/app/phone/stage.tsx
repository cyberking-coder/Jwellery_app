"use client";
import { BatteryFull, Monitor, SignalHigh, Wifi } from "lucide-react";
import { Button } from "@/components/ui";
import { Gem } from "@/components/shared/brand";
import { GuideText } from "@/components/shared/guide-text";
import { topicFor } from "@/lib/guide";
import { usePlace } from "@/lib/place";
import { setView } from "@/lib/view";

export function PhoneStage({ path }: { path: string }) {
  const topic = topicFor(usePlace(path));
  return (
    <main className="flex h-dvh items-center justify-center gap-12 overflow-hidden bg-sand px-6 xl:gap-24">
      <section aria-label="About this screen" className="hidden max-h-full w-full max-w-md flex-col py-8 lg:flex">
        <p className="flex items-center gap-2.5 font-display uppercase tracking-[.05em]"><Gem className="size-7 text-gold" />Chandni Jewellers</p>
        <div key={topic.title} aria-live="polite" className="my-6 min-h-0 animate-fade overflow-y-auto text-[15px] [scrollbar-width:thin]"><h1 className="mb-4 font-display text-[34px] leading-tight">{topic.title}</h1><GuideText topic={topic} /></div>
        <div className="flex items-center gap-4 border-t border-line-strong pt-4 text-[13px] text-muted"><p className="flex-1">Working prototype with sample data. This note changes with whatever you open on the phone.</p><Button size="sm" variant="outline" onClick={() => setView("wide")}><Monitor />Full desktop view</Button></div>
      </section>
      <div className="phone-fit relative shrink-0"><div className="phone-body flex flex-col overflow-hidden rounded-[54px] border-[11px] border-ink bg-paper shadow-2xl">
        <div aria-hidden className="relative flex h-11 shrink-0 items-center justify-between bg-ivory px-7 text-[14px] font-semibold"><span>9:41</span><span className="absolute left-1/2 top-2.5 h-6 w-24 -translate-x-1/2 rounded-full bg-ink" /><span className="flex items-center gap-1 [&_svg]:size-4"><SignalHigh /><Wifi /><BatteryFull className="!size-5" /></span></div>
        <iframe src={path} title="Chandni Jewellers app" allow="clipboard-write; web-share" className="min-h-0 w-full flex-1 border-0" />
        <div aria-hidden className="relative -mt-px grid h-[21px] shrink-0 bg-paper place-items-center"><span className="h-1 w-32 rounded-full bg-ink" /></div>
      </div></div>
    </main>
  );
}
