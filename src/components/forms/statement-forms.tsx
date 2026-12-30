"use client";
import * as React from "react";
import { Copy, Download, Loader2, MessageCircle, Printer, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Dialog, Select, Textarea } from "@/components/ui";
import { Note } from "@/components/shared/bits";
import { drawPdf, printPdf, statementBlob } from "@/lib/pdf/render";
import { addDays } from "@/lib/domain/seed";
import { todayISO, useDb, useStore } from "@/lib/store";
import { fmtDate, saveBlob } from "@/lib/utils";
import { closeForm, F, Field, FormDialog, openForm, useCommandForm, type FormProps } from "./core";

export function StatementForm({ partyType = "customer", partyId = "" }: FormProps["statement"]) {
  const db = useDb(), today = todayISO();
  const start = (type: string, id: string) => (type === "customer" ? db.customers : db.karigars).find((p) => p.id === id)?.openedOn ?? addDays(today, -90);
  const f = useCommandForm(() => ({ partyType: partyType as string, partyId, range: "all", from: start(partyType, partyId), to: today }), (v) => ({ type: "statement.create", partyType: v.partyType, partyId: v.partyId, from: v.from, to: v.to }), (r) => openForm("viewStatement", { statementId: r.id! }));
  const list = f.v.partyType === "customer" ? db.customers : db.karigars;
  const range = (r: string, type = f.v.partyType, id = f.v.partyId) => ({ range: r, ...(r === "custom" ? {} : { to: today, from: r === "all" ? start(type, id) : r === "month" ? `${today.slice(0, 7)}-01` : addDays(today, -Number(r)) }) });
  return (
    <FormDialog f={f} title="Generate statement" submitLabel="Generate PDF">
      <F f={f} name="partyType" label="Statement for" type="select" options={[{ value: "customer", label: "Customer" }, { value: "karigar", label: "Karigar" }]} onPick={(t) => f.set({ partyId: "", ...range(f.v.range, t, "") })} />
      <F f={f} name="partyId" label="Name" type="select" placeholder="Select" options={list.map((p) => ({ value: p.id, label: `${p.name} · ${p.code}` }))} onPick={(id) => f.set(range(f.v.range, f.v.partyType, id))} />
      <F f={f} name="range" label="Period" type="select" className="col-span-full" options={[{ value: "all", label: "Since account opened" }, { value: "month", label: "This month" }, { value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }, { value: "custom", label: "Custom dates" }]} onPick={(r) => f.set(range(r))} />
      <F f={f} name="from" label="From" type="date" disabled={f.v.range !== "custom"} /><F f={f} name="to" label="To" type="date" disabled={f.v.range !== "custom"} />
    </FormDialog>
  );
}

export function StatementViewer({ statementId }: FormProps["viewStatement"]) {
  const db = useDb(), run = useStore((s) => s.run), rec = db.statements.find((s) => s.id === statementId)!;
  const parties = [...db.customers, ...db.karigars], party = parties.find((p) => p.id === rec.partyId)!;
  const [blob, setBlob] = React.useState<Blob | null>(null), [failed, setFailed] = React.useState(false), [drawn, setDrawn] = React.useState(false);
  const [number, setNumber] = React.useState(party.mobile), [msg, setMsg] = React.useState(() => db.settings.whatsappTemplate.replaceAll("{name}", party.name).replaceAll("{shop}", db.settings.shopName));
  const host = React.useRef<HTMLDivElement>(null), source = React.useRef(db);
  const file = `${rec.number}-${party.name.replace(/[^\p{L}\p{N}]+/gu, "-")}.pdf`;
  React.useEffect(() => {
    let off = false;
    (async () => {
      try {
        const b = await statementBlob(source.current, rec);
        if (off) return;
        setBlob(b);
        await drawPdf(b, host.current!, () => off);
        if (!off) setDrawn(true);
      } catch (e) { console.error(e); if (!off) setFailed(true); }
    })();
    return () => { off = true; };
    // the statement is a fixed snapshot, so later share-log updates must not redraw it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statementId]);

  const log = async (channel: string, note: string) => { const r = await run({ type: "statement.share", statementId, channel, note }); if (!r.ok) toast.error(`Could not add to the share history: ${r.message}`); };
  const download = () => { saveBlob(blob!, file); toast.success("PDF downloaded"); void log("Download", "PDF downloaded"); };
  const share = async () => {
    const data = { files: [new File([blob!], file, { type: "application/pdf" })], title: `${rec.number} · ${party.name}`, text: msg };
    if (!navigator.canShare?.(data)) return toast.info("This browser cannot share files directly", { description: "Download the PDF, then attach it in WhatsApp." });
    try { await navigator.share(data); toast.success("Handed to the app you chose"); void log("Phone share", "Handed to the chosen app (delivery not confirmed)"); }
    catch (e) { if ((e as Error).name !== "AbortError") toast.error("Sharing failed. Download the PDF instead."); }
  };
  const whatsapp = (web: boolean) => {
    const q = `phone=91${number}&text=${encodeURIComponent(msg)}`;
    // Opened from the click itself so popup blockers allow it.
    window.open(web ? `https://web.whatsapp.com/send?${q}` : `https://api.whatsapp.com/send?${q}`, "_blank", "noopener,noreferrer");
    toast.info("WhatsApp opened with your message", { description: "Attach the downloaded PDF, then press send in WhatsApp." });
    void log(web ? "WhatsApp Web" : "WhatsApp", "Chat opened with message (delivery not confirmed)");
  };
  const copy = async () => { try { await navigator.clipboard.writeText(msg); toast.success("Message copied"); } catch { toast.error("Could not copy. Select the text and copy it manually."); } };
  const canShare = typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [new File(["x"], "x.pdf", { type: "application/pdf" })] });

  return (
    <Dialog open wide onOpenChange={(o) => !o && closeForm()} title={`${rec.number} · ${party.name}`} description={`${rec.partyType === "customer" ? "Customer" : "Karigar"} statement, ${fmtDate(rec.from)} to ${fmtDate(rec.to)}`}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="order-2 lg:order-1">
          {failed ? <Note tone="due">The PDF could not be created. Close this window and open the statement again.</Note> : <>
            {!drawn && <div className="grid aspect-[1/1.414] place-items-center rounded border bg-ivory text-muted"><span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Preparing PDF…</span></div>}
            <div ref={host} data-testid="pdf-preview" className="space-y-3" />
          </>}
        </div>
        <div className="order-1 space-y-4 lg:order-2">
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={!blob} onClick={download}><Download />Download</Button>
            <Button variant="outline" disabled={!blob} onClick={() => printPdf(blob!)}><Printer />Print</Button>
          </div>
          <section className="space-y-3 rounded-xl border p-3.5">
            <h3 className="flex items-center gap-2 font-medium"><MessageCircle className="size-4 text-ok" />Share on WhatsApp</h3>
            <Field label="Send to">{(a) => <Select {...a} value={number} onChange={(e) => setNumber(e.target.value)}>{parties.map((p) => <option key={p.id} value={p.mobile}>{p.name} · +91 {p.mobile}</option>)}</Select>}</Field>
            {number !== party.mobile && <Note tone="wait">This number does not belong to {party.name}.</Note>}
            <Field label="Message">{(a) => <Textarea {...a} rows={8} value={msg} onChange={(e) => setMsg(e.target.value)} />}</Field>
            <Button variant="outline" className="w-full" onClick={copy}><Copy />Copy message</Button>
            {canShare && <Button variant="gold" className="w-full" disabled={!blob} onClick={share}><Share2 />Share PDF from this device</Button>}
            <Button variant={canShare ? "outline" : "gold"} className="w-full" onClick={() => whatsapp(false)}><MessageCircle />Open WhatsApp</Button>
            <Button variant="outline" className="w-full" onClick={() => whatsapp(true)}>Open WhatsApp Web</Button>
            <Note tone="plain">Nothing is sent automatically. WhatsApp links carry only the message, so attach the PDF yourself and press send. Automatic delivery needs the WhatsApp Business API, which is not connected.</Note>
          </section>
          {rec.shares.length > 0 && <section><h3 className="mb-1 text-[13px] font-medium">Share history</h3><ul className="space-y-1 text-[13px] text-muted">{rec.shares.slice(-5).reverse().map((s, i) => <li key={i}>{s.channel}: {s.note}</li>)}</ul></section>}
        </div>
      </div>
    </Dialog>
  );
}
