import { Check } from "lucide-react";
import type { topicFor } from "@/lib/guide";

/** What the open function does and how it helps, without its title. */
export function GuideText({ topic }: { topic: ReturnType<typeof topicFor> }) {
  return (
    <div className="space-y-4">
      <div><h3 className="text-[13px] font-medium text-gold-deep">What it does</h3><p className="mt-0.5">{topic.does}</p></div>
      {topic.tab && <p className="border-l-2 border-gold pl-3"><b className="font-medium">{topic.tab.label}:</b> {topic.tab.text}</p>}
      <div><h3 className="text-[13px] font-medium text-gold-deep">How it helps you</h3><ul className="mt-1 space-y-1.5">{topic.helps.map((h) => <li key={h} className="flex gap-2"><Check aria-hidden className="mt-1 size-4 shrink-0 text-ok" />{h}</li>)}</ul></div>
      {topic.example && <div className="rounded-xl bg-gold-wash px-4 py-3"><h3 className="text-[13px] font-medium text-gold-deep">Example</h3><p className="num mt-0.5 !whitespace-normal">{topic.example}</p></div>}
    </div>
  );
}
