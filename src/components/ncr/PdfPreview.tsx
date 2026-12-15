import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { renderRecord } from "@/lib/ncr/export";
import type { NcrRecord } from "@/lib/ncr/types";

export interface PdfState {
  bytes: Uint8Array | null;
  pages: number;
  warnings: string[];
  busy: boolean;
  error: string | null;
}

/** Regenerates the PDF shortly after the record changes. */
export function usePdf(rec: NcrRecord | null): PdfState {
  const [state, setState] = useState<PdfState>({
    bytes: null,
    pages: 0,
    warnings: [],
    busy: true,
    error: null,
  });
  useEffect(() => {
    if (!rec) return;
    let cancelled = false;
    setState((s) => ({ ...s, busy: true }));
    const t = setTimeout(() => {
      renderRecord(rec)
        .then((r) => {
          if (!cancelled) setState({ ...r, busy: false, error: null });
        })
        .catch((e: unknown) => {
          console.error(e);
          if (!cancelled)
            setState((s) => ({ ...s, busy: false, error: "The PDF could not be generated." }));
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [rec]);
  return state;
}

type PdfDoc = import("pdfjs-dist").PDFDocumentProxy;

export function PdfPreview({ pdf }: { pdf: PdfState }) {
  const [page, setPage] = useState(1);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!pdf.bytes) return;
    let cancelled = false;
    const data = pdf.bytes.slice();
    (async () => {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const worker = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url");
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const d = await pdfjs.getDocument({ data }).promise;
      if (!cancelled) setDoc(d);
    })().catch((e: unknown) => console.error(e));
    return () => {
      cancelled = true;
    };
  }, [pdf.bytes]);

  const total = doc?.numPages ?? pdf.pages;
  const current = Math.min(page, Math.max(1, total));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!doc || !canvas || width <= 0) return;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    let cancelled = false;
    (async () => {
      const pg = await doc.getPage(Math.min(current, doc.numPages));
      if (cancelled) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = pg.getViewport({ scale: (width / 612) * dpr });
      const off = document.createElement("canvas");
      off.width = Math.round(viewport.width);
      off.height = Math.round(viewport.height);
      task = pg.render({ canvas: off, viewport });
      await task.promise;
      if (cancelled) return;
      canvas.width = off.width;
      canvas.height = off.height;
      canvas.getContext("2d")?.drawImage(off, 0, 0);
      canvas.dataset["page"] = String(current);
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, current, width]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          Live PDF preview
          {pdf.busy && (
            <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> updating
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-7"
            aria-label="Previous page"
            disabled={current <= 1}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft />
          </Button>
          <span className="min-w-20 text-center text-xs tabular-nums" data-testid="pdf-page-indicator">
            Page {current} of {total || "–"}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="size-7"
            aria-label="Next page"
            disabled={current >= total}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div
        ref={wrapRef}
        className="overflow-hidden rounded-md border border-border bg-card shadow-panel"
        style={{ aspectRatio: "612 / 792" }}
      >
        <canvas
          ref={canvasRef}
          data-testid="pdf-canvas"
          aria-label={`PDF preview, page ${current}`}
          className="block h-full w-full"
        />
      </div>
      {pdf.error && <p className="text-sm text-destructive">{pdf.error}</p>}
    </div>
  );
}
