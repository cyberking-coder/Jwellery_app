"use client";
import type { Database, Settings, StatementRecord } from "@/lib/domain/types";
import type { PdfTable } from "./statement";

/** PDF code is loaded only when a document is actually produced. */
export async function statementBlob(db: Database, rec: StatementRecord): Promise<Blob> {
  const [{ pdf }, docs, { buildStatement }] = await Promise.all([import("@react-pdf/renderer"), import("./documents"), import("./statement")]);
  docs.registerFonts(location.origin);
  const d = buildStatement(db, rec);
  return pdf(rec.partyType === "customer" ? <docs.CustomerStatement d={d} /> : <docs.KarigarStatement d={d} />).toBlob();
}
export async function reportBlob(settings: Settings, title: string, subtitle: string, table: PdfTable, sample: boolean): Promise<Blob> {
  const [{ pdf }, docs] = await Promise.all([import("@react-pdf/renderer"), import("./documents")]);
  docs.registerFonts(location.origin);
  return pdf(<docs.ReportDocument settings={settings} title={title} subtitle={subtitle} table={table} sample={sample} />).toBlob();
}
/** Draws pages on canvas so the preview works on phones, where browsers cannot show an embedded PDF. */
export async function drawPdf(blob: Blob, host: HTMLElement, cancelled: () => boolean): Promise<void> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: await blob.arrayBuffer() }), doc = await task.promise;
  try {
    const pages: HTMLCanvasElement[] = [];
    for (let i = 1; i <= doc.numPages && !cancelled(); i++) {
      const page = await doc.getPage(i), view = page.getViewport({ scale: 2 }), c = document.createElement("canvas");
      c.width = view.width; c.height = view.height; c.className = "block w-full rounded border bg-white shadow-sm";
      c.setAttribute("role", "img"); c.setAttribute("aria-label", `Statement page ${i} of ${doc.numPages}`);
      await page.render({ canvas: c, viewport: view }).promise;
      pages.push(c);
    }
    if (!cancelled()) host.replaceChildren(...pages);
  } finally { await task.destroy(); }
}
export function printPdf(blob: Blob) {
  const url = URL.createObjectURL(blob), frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
  frame.src = url;
  frame.onload = () => { try { frame.contentWindow!.focus(); frame.contentWindow!.print(); } catch { window.open(url, "_blank"); } };
  document.body.appendChild(frame);
  setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 120_000);
}
