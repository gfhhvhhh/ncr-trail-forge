// PDF export: download, open, print and ZIP.
import { fileName } from "./logic";
import type { NcrRecord } from "./types";

export function pdfBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes.slice().buffer], { type: "application/pdf" });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function openBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
}

export function printBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.src = url;
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      window.open(url, "_blank");
    }
  };
  document.body.appendChild(frame);
  setTimeout(() => {
    frame.remove();
    URL.revokeObjectURL(url);
  }, 300_000);
}

export async function renderRecord(rec: NcrRecord) {
  const { renderNcrPdf } = await import("@/pdf-template/render");
  return renderNcrPdf(rec);
}

export async function zipRecords(records: NcrRecord[]): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const used = new Set<string>();
  for (const r of records) {
    const { bytes } = await renderRecord(r);
    let name = fileName(r);
    let n = 2;
    while (used.has(name)) name = fileName(r).replace(/\.pdf$/, `_${n++}.pdf`);
    used.add(name);
    zip.file(name, bytes);
  }
  return zip.generateAsync({ type: "blob" });
}
