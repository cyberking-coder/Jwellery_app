"use client";
import { Check } from "lucide-react";
import { topicFor, type Language, type Place } from "@/lib/guide";
import { setGuideLanguage, useGuideLanguage } from "@/lib/guide-language";
import { cn } from "@/lib/utils";

const WORDS = { en: { does: "What it does", helps: "How it helps you", example: "Example" }, hi: { does: "यह क्या करता है", helps: "आपको क्या फ़ायदा होगा", example: "उदाहरण" } };
const LANGUAGES: [Language, string][] = [["en", "English"], ["hi", "हिंदी"]];

export function LanguageSwitch() {
  const now = useGuideLanguage();
  return <div role="group" aria-label="Language of the explanation" className="inline-flex shrink-0 rounded-lg border border-line-strong bg-paper p-0.5 text-[13px]">{LANGUAGES.map(([id, label]) => <button key={id} type="button" lang={id} aria-pressed={now === id} onClick={() => setGuideLanguage(id)} className={cn("h-8 rounded-md px-3 text-muted", now === id && "bg-ink font-medium text-white")}>{label}</button>)}</div>;
}
/** What the open function does and how it helps, in the chosen language. */
export function GuideText({ place, heading }: { place: Place; heading?: boolean }) {
  const lang = useGuideLanguage(), topic = topicFor(place, lang), w = WORDS[lang], label = "text-[13px] font-medium text-gold-deep";
  return (
    <div lang={lang} className={cn("space-y-4", lang === "hi" && "leading-[1.65]")}>
      {heading && <h1 className="font-display text-[34px] leading-tight">{topic.title}{lang === "hi" && <span lang="en" className="mt-1 block font-sans text-[14px] text-muted">{topic.english}</span>}</h1>}
      <div><h3 className={label}>{w.does}</h3><p className="mt-0.5">{topic.does}</p></div>
      {topic.tab && <p className="border-l-2 border-gold pl-3"><b lang="en" className="font-medium">{topic.tab.label}:</b> {topic.tab.text}</p>}
      <div><h3 className={label}>{w.helps}</h3><ul className="mt-1 space-y-1.5">{topic.helps.map((h) => <li key={h} className="flex gap-2"><Check aria-hidden className="mt-1 size-4 shrink-0 text-ok" />{h}</li>)}</ul></div>
      {topic.example && <div className="rounded-xl bg-gold-wash px-4 py-3"><h3 className={label}>{w.example}</h3><p className="num mt-0.5 !whitespace-normal">{topic.example}</p></div>}
    </div>
  );
}
