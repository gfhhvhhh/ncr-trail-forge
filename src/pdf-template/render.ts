// PDF template engine: redraws the MRPL-GRPL NCR form (US Letter, 612 x 792 pt)
// with the measurements taken from the reference NCR documents.
import {
  PDFDocument,
  StandardFonts,
  clip,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  type Color,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";

import { dataUrlBytes } from "@/lib/ncr/images";
import { affectedText, avgAspect, docNumber, gridFor, splitPhotos } from "@/lib/ncr/logic";
import {
  DISPOSITIONS,
  RISKS,
  SIG_COLS,
  type ActionRow,
  type NcrRecord,
  type Photo,
} from "@/lib/ncr/types";

import { LOGO_JPEG_BASE64 } from "./logo";

const PW = 612;
const PH = 792;
const CONTENT_TOP = 100.8;
const BOTTOM = 756;
const BLACK = rgb(0, 0, 0);
const RED = rgb(0.929, 0, 0);
const YELLOW = rgb(1, 1, 0);
const HEAD_FILL = rgb(0.855, 0.91, 0.965); // DAE8F6
const BORDER_BLUE = rgb(0.282, 0.431, 0.565); // 486E90
const HEADING_BLUE = rgb(0.059, 0.278, 0.38); // 0F4761
export const FOOTER_TEXT =
  "ArcelorMittal proprietary information \u2013 all rights reserved for all countries.";
/** Photos whose cell is smaller than this (pt) are too small to read. */
const MIN_PHOTO_SIDE = 52;

interface Run {
  text: string;
  font: PDFFont;
  size: number;
  color?: Color;
}
interface Tok extends Run {
  w: number;
}

export interface RenderResult {
  bytes: Uint8Array;
  pages: number;
  warnings: string[];
}

const REPLACE: Record<string, string> = {
  "\u2192": "->",
  "\u2264": "<=",
  "\u2265": ">=",
  "\u2713": "v",
  "\u00a0": " ",
  "\t": "    ",
};

class Engine {
  doc!: PDFDocument;
  page!: PDFPage;
  r!: PDFFont;
  b!: PDFFont;
  h!: PDFFont;
  logo!: PDFImage;
  y = CONTENT_TOP;
  warnings: string[] = [];
  private charset = new Set<number>();
  private images = new Map<string, PDFImage>();

  constructor(private rec: NcrRecord) {}

  async init() {
    this.doc = await PDFDocument.create();
    this.r = await this.doc.embedFont(StandardFonts.TimesRoman);
    this.b = await this.doc.embedFont(StandardFonts.TimesRomanBold);
    this.h = await this.doc.embedFont(StandardFonts.Helvetica);
    this.charset = new Set(this.r.getCharacterSet());
    this.logo = await this.doc.embedJpg(LOGO_JPEG_BASE64);
    this.doc.setTitle(`${docNumber(this.rec)} - Non-Conformance Report`);
    this.doc.setCreator("MRPL-GRPL NCR PDF Builder");
  }

  /** Keeps only characters the form's fonts can print. */
  clean(s: string): string {
    let out = "";
    for (const ch of s.replace(/\r/g, "")) {
      if (ch === "\n") out += ch;
      else if (REPLACE[ch] !== undefined) out += REPLACE[ch];
      else if (this.charset.has(ch.codePointAt(0) ?? 0)) out += ch;
      else out += "?";
    }
    return out;
  }

  async image(dataUrl: string): Promise<PDFImage | null> {
    const hit = this.images.get(dataUrl);
    if (hit) return hit;
    try {
      const bytes = dataUrlBytes(dataUrl);
      const img = dataUrl.startsWith("data:image/png")
        ? await this.doc.embedPng(bytes)
        : await this.doc.embedJpg(bytes);
      this.images.set(dataUrl, img);
      return img;
    } catch {
      return null;
    }
  }

  // ---- drawing primitives (y measured from the top of the page) ----
  box(x: number, y: number, w: number, h: number, lw = 0.75, fill?: Color) {
    this.page.drawRectangle({
      x,
      y: PH - y - h,
      width: w,
      height: h,
      borderColor: BLACK,
      borderWidth: lw,
      ...(fill ? { color: fill } : {}),
    });
  }
  fill(x: number, y: number, w: number, h: number, color: Color) {
    this.page.drawRectangle({ x, y: PH - y - h, width: w, height: h, color });
  }
  line(x1: number, y1: number, x2: number, y2: number, lw = 0.75, color: Color = BLACK) {
    this.page.drawLine({
      start: { x: x1, y: PH - y1 },
      end: { x: x2, y: PH - y2 },
      thickness: lw,
      color,
    });
  }
  text(s: string, x: number, baseline: number, font: PDFFont, size: number, color: Color = BLACK) {
    if (!s) return;
    this.page.drawText(s, { x, y: PH - baseline, font, size, color });
  }
  run(text: string, font: PDFFont, size: number, color?: Color): Run {
    return { text: this.clean(text), font, size, ...(color ? { color } : {}) };
  }

  layout(runs: Run[], maxW: number): Tok[][] {
    const lines: Tok[][] = [[]];
    let x = 0;
    const push = (t: Tok) => {
      (lines[lines.length - 1] as Tok[]).push(t);
      x += t.w;
    };
    const br = () => {
      lines.push([]);
      x = 0;
    };
    for (const r of runs) {
      const width = (s: string) => r.font.widthOfTextAtSize(s, r.size);
      r.text.split("\n").forEach((para, pi) => {
        if (pi > 0) br();
        for (let word of para.split(/( +)/)) {
          if (word === "") continue;
          let w = width(word);
          if (word.trim() === "") {
            if (x === 0 || x + w > maxW) continue;
            push({ ...r, text: word, w });
            continue;
          }
          if (x > 0 && x + w > maxW) br();
          while (w > maxW && word.length > 1) {
            let n = word.length - 1;
            while (n > 1 && width(word.slice(0, n)) > maxW) n--;
            push({ ...r, text: word.slice(0, n), w: width(word.slice(0, n)) });
            br();
            word = word.slice(n);
            w = width(word);
          }
          push({ ...r, text: word, w });
        }
      });
    }
    return lines;
  }

  lineWidth(toks: Tok[]): number {
    let end = toks.length;
    while (end > 0 && (toks[end - 1] as Tok).text.trim() === "") end--;
    let w = 0;
    for (let i = 0; i < end; i++) w += (toks[i] as Tok).w;
    return w;
  }

  drawLine(
    toks: Tok[],
    x: number,
    baseline: number,
    opt: { align?: "left" | "center"; width?: number; highlight?: Color; underline?: boolean } = {},
  ) {
    const w = this.lineWidth(toks);
    let cx = opt.align === "center" && opt.width !== undefined ? x + (opt.width - w) / 2 : x;
    const size = toks[0]?.size ?? 10;
    if (opt.highlight && w > 0)
      this.fill(cx - 0.5, baseline - size * 0.82, w + 1, size * 1.08, opt.highlight);
    if (opt.underline && w > 0) this.line(cx, baseline + 1.2, cx + w, baseline + 1.2, 0.5);
    for (const t of toks) {
      this.text(t.text, cx, baseline, t.font, t.size, t.color ?? BLACK);
      cx += t.w;
    }
  }

  // ---- page furniture ----
  newPage() {
    this.page = this.doc.addPage([PW, PH]);
    // page border
    this.page.drawRectangle({
      x: 24,
      y: 24,
      width: PW - 48,
      height: PH - 48,
      borderColor: BORDER_BLUE,
      borderWidth: 0.5,
    });
    // header table: logo | title | document info
    const x = 28.85;
    const y = 27;
    const h = 60;
    const w = [78.1, 290.6, 176];
    let cx = x;
    for (const cw of w) {
      this.box(cx, y, cw, h, 0.9);
      cx += cw;
    }
    this.page.drawImage(this.logo, { x: 38.6, y: PH - 34.5 - 35.44, width: 59.57, height: 35.44 });
    const title = "Non-Conformance Report (NCR)";
    this.text(title, x + w[0]! + (w[1]! - this.r.widthOfTextAtSize(title, 14)) / 2, 53, this.r, 14);
    const dx = x + w[0]! + w[1]! + 5.5;
    const docLines = this.layout([this.run(`Doc No: ${docNumber(this.rec)}`, this.r, 10)], 166);
    let by = 46;
    for (const l of docLines.slice(0, 2)) {
      this.drawLine(l, dx, by);
      by += 11.5;
    }
    this.text(this.clean(`Issue:${this.rec.issue}, Rev:${this.rec.rev}`), dx, by, this.r, 10);
    this.text(this.clean(`Date: ${this.rec.docDate}`), dx, by + 12.5, this.r, 10);
    // footer
    const fw = this.h.widthOfTextAtSize(FOOTER_TEXT, 6.5);
    this.text(FOOTER_TEXT, (PW - fw) / 2, 775, this.h, 6.5);
    this.y = CONTENT_TOP;
  }

  ensure(h: number): boolean {
    if (this.y + h <= BOTTOM) return false;
    this.newPage();
    return true;
  }

  // ---- page 1 ----
  infoTable() {
    const r = this.rec;
    const x = 29.05;
    const wl = 124.5;
    const wv = 429.7;
    const risk = RISKS.find((k) => k.key === r.risk)?.label ?? "";
    const rows: { label: string; value: Run; min: number }[] = [
      { label: "Project Name", value: this.run(r.projectName, this.r, 10), min: 14.4 },
      { label: "Location", value: this.run(r.projectLocation, this.r, 10), min: 14.4 },
      { label: "NC No", value: this.run(r.ncNo, this.b, 10), min: 14.4 },
      { label: "NC Date", value: this.run(r.ncDate, this.b, 10), min: 14.4 },
      { label: "Work Activity:", value: this.run(r.workActivity, this.r, 10), min: 19 },
      { label: "Contractor/ Vendor Details:", value: this.run(r.contractor, this.r, 10), min: 25 },
      { label: "Risk Level:", value: this.run(risk, this.b, 10, RED), min: 15 },
    ];
    for (const row of rows) {
      const lines = this.layout([row.value], wv - 12);
      const h = Math.max(row.min, lines.length * 11.5 + 3.5);
      this.ensure(h);
      this.box(x, this.y, wl, h);
      this.box(x + wl, this.y, wv, h);
      this.text(row.label, x + 1.5, this.y + Math.min(h - 3, Math.max(11.5, h - 5.5)), this.r, 11);
      lines.forEach((l, i) => this.drawLine(l, x + wl + 6, this.y + 10.3 + i * 11.5));
      this.y += h;
    }
    // "Non-conformity Details" row
    const head = this.layout(
      [
        this.run("Non-conformity Details: ", this.r, 12),
        this.run(`DRAW No: ${r.drawingNo} ,`, this.r, 11),
      ],
      wl + wv - 6,
    );
    const hh = Math.max(23, head.length * 14 + 9);
    this.ensure(hh + 40);
    this.box(x, this.y, wl + wv, hh);
    head.forEach((l, i) => this.drawLine(l, x + 1.5, this.y + hh - 5.5 - (head.length - 1 - i) * 14));
    this.y += hh;
    this.detailsBox(x, wl + wv);
  }

  detailsBox(x: number, w: number) {
    const r = this.rec;
    type Item = { h: number; draw: (y: number) => void };
    const items: Item[] = [];
    const addLines = (lines: Tok[][], lh: number, indent: number, first?: (y: number) => void) =>
      lines.forEach((l, i) =>
        items.push({
          h: lh,
          draw: (y) => {
            if (i === 0 && first) first(y);
            this.drawLine(l, x + indent, y + lh - 3);
          },
        }),
      );
    const gap = (h: number) => items.push({ h, draw: () => undefined });

    addLines(
      this.layout([this.run("Location: ", this.b, 11), this.run(r.location, this.r, 11)], w - 10),
      12.6,
      4,
    );
    const aff = affectedText(r);
    if (aff)
      addLines(
        this.layout(
          [this.run("Affected Locations: ", this.b, 11), this.run(aff, this.r, 11)],
          w - 10,
        ),
        12.6,
        5,
      );
    gap(11);
    const problems = r.problems.filter((p) => p.text.trim());
    problems.forEach((p, i) => {
      const lines = this.layout([this.run(p.text.trim(), this.r, 11)], w - 46);
      addLines(lines, 12.6, 40, (y) => this.text(`${i + 1}.`, x + 23, y + 9.6, this.r, 11));
    });
    gap(9);
    if (r.instruction.trim())
      addLines(this.layout([this.run(r.instruction.trim(), this.r, 12)], w - 6), 14, 1.5);
    gap(5);

    let start = this.y;
    const close = () => {
      const h = this.y - start;
      this.box(x, start, w, h, 0.75);
      this.line(x, start + h, x + w, start + h, 1.5);
      this.line(x + w, start, x + w, start + h, 1.5);
    };
    for (const it of items) {
      if (this.y + it.h > BOTTOM) {
        close();
        this.newPage();
        start = this.y;
      }
      it.draw(this.y);
      this.y += it.h;
    }
    close();
  }

  checkbox(x: number, baseline: number, checked: boolean) {
    const s = 7.2;
    const top = baseline - s + 0.6;
    this.box(x, top, s, s, 0.6);
    if (checked) {
      this.line(x + 1.4, top + 3.9, x + 3, top + 5.7, 0.9);
      this.line(x + 3, top + 5.7, x + 6, top + 1.5, 0.9);
    }
  }

  dispositionTable() {
    const r = this.rec;
    const x = 33.5;
    const w = [115.5, 108.3, 89.25, 84.6, 70.2, 80.9];
    const total = w.reduce((a, c) => a + c, 0);
    const cells = DISPOSITIONS.map((d, i) => {
      const selected = r.dispositions.includes(d.key);
      const label =
        d.key === "others" && selected && r.othersText.trim()
          ? `Others: ${r.othersText.trim()}`
          : d.label;
      // the first line starts after the checkbox, so reserve its width with spaces
      const lines = this.layout([this.run(`    ${label}`, this.r, 10)], (w[i + 1] as number) - 18);
      return { selected, lines };
    });
    const h1 = Math.max(25, ...cells.map((c) => c.lines.length * 11.5 + 4));
    this.y += 20.5;
    this.ensure(h1 + 46.5);
    let cx = x;
    this.box(cx, this.y, w[0] as number, h1);
    this.text("Deviation Disposition:", cx + 9, this.y + 10.5, this.r, 11);
    cx += w[0] as number;
    cells.forEach((c, i) => {
      const cw = w[i + 1] as number;
      this.box(cx, this.y, cw, h1);
      c.lines.forEach((l, li) => {
        const base = this.y + 10.3 + li * 11.5;
        const toks = li === 0 ? l.filter((t, ti) => ti > 0 || t.text.trim() !== "") : l;
        const lx = li === 0 ? cx + 14.5 : cx + 4.5;
        const lw = this.lineWidth(toks);
        if (c.selected) {
          const hx = li === 0 ? cx + 3.5 : lx - 0.5;
          this.fill(hx, base - 8.3, lx + lw + 1 - hx, 10.9, YELLOW);
        }
        if (li === 0) this.checkbox(cx + 4.5, base, c.selected);
        this.drawLine(toks, lx, base);
      });
      cx += cw;
    });
    this.y += h1;
    const rows: [string, string][] = [
      ["NC Raised by", r.raisedBy],
      ["Department", r.department],
      ["NCR Status", r.ncrStatus],
    ];
    rows.forEach(([label, value], i) => {
      const lines = this.layout([this.run(value, this.r, 10)], total - (w[0] as number) - 10);
      const h = Math.max(15.5, lines.length * 11.5 + 4);
      this.box(x, this.y, w[0] as number, h);
      this.box(x + (w[0] as number), this.y, total - (w[0] as number), h);
      this.text(label, x + 9, this.y + 11, this.r, 11);
      const status = value.trim().toUpperCase();
      const hl = i === 2 ? (status === "OPEN" ? rgb(1, 0, 0) : status === "CLOSED" ? rgb(0.57, 0.82, 0.31) : undefined) : undefined;
      lines.forEach((l, li) =>
        this.drawLine(l, x + (w[0] as number) + 5, this.y + 11 + li * 11.5, hl ? { highlight: hl } : {}),
      );
      this.y += h;
    });
  }

  actionTable(title: string, firstCol: string, rows: ActionRow[], minBody: number) {
    const x = 36.2;
    const w = [311.9, 85.05, 148.85];
    const total = w[0]! + w[1]! + w[2]!;
    const heads = [firstCol, "Timelines", "Remarks"];
    const header = () => {
      let cx = x;
      heads.forEach((hd, i) => {
        const cw = w[i] as number;
        this.box(cx, this.y, cw, 18, 0.75, HEAD_FILL);
        this.drawLine(this.layout([this.run(hd, this.r, 10)], cw)[0] ?? [], cx, this.y + 12.3, {
          align: "center",
          width: cw,
          underline: true,
        });
        cx += cw;
      });
      this.y += 18;
    };
    this.ensure(20 + 18 + 30);
    this.box(x, this.y, total, 20);
    this.text(this.clean(title), x + 6.5, this.y + 13.2, this.b, 10.5);
    this.y += 20;
    header();
    let used = 0;
    const filled = rows.filter((r) => r.item.trim() || r.timeline.trim() || r.remarks.trim());
    for (const row of filled) {
      const cols = [row.item, row.timeline, row.remarks].map((t, i) =>
        this.layout([this.run(t.trim(), this.r, 10)], (w[i] as number) - 9),
      );
      const h = Math.max(16, ...cols.map((c) => c.length * 11.5 + 5));
      if (this.ensure(h)) header();
      let cx = x;
      cols.forEach((lines, i) => {
        this.box(cx, this.y, w[i] as number, h);
        lines.forEach((l, li) => this.drawLine(l, cx + 4.5, this.y + 11 + li * 11.5));
        cx += w[i] as number;
      });
      this.y += h;
      used += h;
    }
    const rest = Math.min(minBody - used, BOTTOM - this.y);
    if (rest > 6) {
      let cx = x;
      for (const cw of w) {
        this.box(cx, this.y, cw, rest);
        cx += cw;
      }
      this.y += rest;
    }
  }

  // ---- last page: signatures + photographs ----
  async signatureTable() {
    const x = 36;
    const y0 = 112.5;
    const w = [74.05, 92.35, 88.8, 92.1, 99.3, 99.25];
    const hs = [23.5, 54, 23.5, 23.5, 23.5];
    const labels = ["Details", "Signature &\nStamp", "Name", "Designation", "Date"];
    let y = y0;
    for (let ri = 0; ri < hs.length; ri++) {
      const h = hs[ri] as number;
      let cx = x;
      for (let ci = 0; ci < w.length; ci++) {
        const cw = w[ci] as number;
        this.box(cx, y, cw, h);
        if (ci === 0) {
          if (ri === 0)
            this.drawLine(this.layout([this.run("Details", this.b, 10)], cw)[0] ?? [], cx, y + 15, {
              align: "center",
              width: cw,
            });
          else {
            const ls = (labels[ri] as string).split("\n");
            ls.forEach((s, i) =>
              this.text(s, cx + 12, y + h - 4 - (ls.length - 1 - i) * 11.5 - (ri === 1 ? 9 : 0), this.r, 10),
            );
          }
        } else {
          const col = SIG_COLS[ci - 1];
          if (!col) continue;
          const sig = this.rec.signatures[col.key];
          if (ri === 0) {
            const lines = this.layout([this.run(col.label, this.b, 10)], cw - 6);
            const top = y + (h - lines.length * 10.5) / 2 + 8.2;
            lines.forEach((l, i) =>
              this.drawLine(l, cx, top + i * 10.5, { align: "center", width: cw }),
            );
          } else if (ri === 1) {
            if (sig.signature) {
              const img = await this.image(sig.signature);
              if (img) {
                const s = Math.min((cw - 8) / img.width, (h - 6) / img.height);
                const iw = img.width * s;
                const ih = img.height * s;
                this.page.drawImage(img, {
                  x: cx + (cw - iw) / 2,
                  y: PH - (y + (h - ih) / 2) - ih,
                  width: iw,
                  height: ih,
                });
              }
            }
          } else {
            const value = [sig.name, sig.designation, sig.date][ri - 2] ?? "";
            let size = 9.5;
            let lines = this.layout([this.run(value.trim(), this.r, size)], cw - 6);
            if (lines.length > 2) {
              size = 7.5;
              lines = this.layout([this.run(value.trim(), this.r, size)], cw - 6).slice(0, 2);
            }
            const lh = size + 1.2;
            const top = y + (h - lines.length * lh) / 2 + size * 0.82;
            lines.forEach((l, i) =>
              this.drawLine(l, cx, top + i * lh, { align: "center", width: cw }),
            );
          }
        }
        cx += cw;
      }
      y += h;
    }
  }

  async photoSection() {
    const photos = this.rec.photos;
    this.text("NON-CONFORMITY PHOTOGRAPHS:", 41, 310, this.h, 20, HEADING_BLUE);
    const x = 43;
    const top = 362;
    const w = [261.75, 268.75];
    const [nl] = splitPhotos(photos.length);
    const groups: Photo[][] = [photos.slice(0, nl), photos.slice(nl)];

    // captions: one per photo, listed under the box that holds the photo
    const capLines = groups.map((g, gi) => {
      const withCap = g.map((p, i) => ({ p, i })).filter((e) => e.p.caption.trim());
      const numbered = g.length > 1;
      const runs = withCap.map((e, k) =>
        this.run(
          `${k > 0 ? "\n" : ""}${numbered ? `${e.i + 1}. ` : ""}${e.p.caption.trim()}`,
          this.b,
          10,
        ),
      );
      return runs.length ? this.layout(runs, (w[gi] as number) - 10) : [];
    });
    const maxAvail = BOTTOM - top;
    let capH = Math.max(46.6, ...capLines.map((l) => l.length * 11.5 + 12));
    if (capH > maxAvail - 150) {
      capH = maxAvail - 150;
      this.warnings.push(
        "The photograph captions are too long to fit under the photograph boxes. Shorten the captions.",
      );
    }
    const crowded = groups.some((g) => g.length > 2);
    const photoH = crowded ? maxAvail - capH : Math.min(275, maxAvail - capH);

    let tooSmall = false;
    let cx = x;
    for (let gi = 0; gi < 2; gi++) {
      const g = groups[gi] as Photo[];
      const cw = w[gi] as number;
      this.box(cx, top, cw, photoH);
      this.box(cx, top + photoH, cw, capH);
      if (g.length) {
        const pad = 3;
        const gap = 3;
        const grid = gridFor(g.length, cw - pad * 2, photoH - pad * 2, gap, avgAspect(g));
        if (Math.min(grid.cellW, grid.cellH) < MIN_PHOTO_SIDE) tooSmall = true;
        const numbered = g.length > 1 && g.some((p) => p.caption.trim());
        for (let i = 0; i < g.length; i++) {
          const p = g[i] as Photo;
          const img = await this.image(p.dataUrl);
          const col = i % grid.cols;
          const row = Math.floor(i / grid.cols);
          const ix = cx + pad + col * (grid.cellW + gap);
          const iy = top + pad + row * (grid.cellH + gap);
          let dx = ix;
          let dy = iy;
          if (img) {
            const fit = p.mode !== "crop";
            const s = fit
              ? Math.min(grid.cellW / img.width, grid.cellH / img.height)
              : Math.max(grid.cellW / img.width, grid.cellH / img.height);
            const iw = img.width * s;
            const ih = img.height * s;
            dx = ix + (grid.cellW - iw) / 2;
            dy = fit ? iy + (grid.cellH - ih) / 2 : iy + (grid.cellH - ih) / 2;
            this.page.pushOperators(
              pushGraphicsState(),
              rectangle(ix, PH - iy - grid.cellH, grid.cellW, grid.cellH),
              clip(),
              endPath(),
            );
            this.page.drawImage(img, { x: dx, y: PH - dy - ih, width: iw, height: ih });
            this.page.pushOperators(popGraphicsState());
            dx = Math.max(dx, ix);
            dy = Math.max(dy, iy);
          } else {
            this.warnings.push(`Photograph ${i + 1} could not be read and was left out.`);
          }
          if (numbered) {
            this.fill(dx, dy, 10, 10, rgb(1, 1, 1));
            const label = String(i + 1);
            this.text(label, dx + (10 - this.b.widthOfTextAtSize(label, 7.5)) / 2, dy + 7.6, this.b, 7.5);
          }
        }
      }
      const lines = (capLines[gi] as Tok[][]).slice(0, Math.floor((capH - 6) / 11.5));
      lines.forEach((l, li) => this.drawLine(l, cx + 4, top + photoH + 13 + li * 11.5));
      cx += cw;
    }
    if (tooSmall)
      this.warnings.push(
        `${photos.length} photographs make each picture too small to read inside the two photograph boxes. Reduce the number of photographs.`,
      );
  }

  async build(): Promise<RenderResult> {
    await this.init();
    this.newPage();
    this.infoTable();
    this.dispositionTable();
    // title sits 40pt below the table, 13pt above the action tables
    this.ensure(40 + 13 + 20 + 18 + 40);
    this.y += 40;
    this.text("Action Taken by WRTL Details:", 47, this.y, this.h, 28);
    this.y += 13;
    this.actionTable("WRTL Corrective Action Taken: -", "Action Item", this.rec.correctiveActions, 96);
    this.actionTable(
      "WRTL Root Cause Analysis and Prevent Inadvertent to avoid future Occurrence:",
      "Action Items",
      this.rec.rootCauseActions,
      105,
    );
    this.newPage();
    await this.signatureTable();
    await this.photoSection();
    const bytes = await this.doc.save();
    return { bytes, pages: this.doc.getPageCount(), warnings: this.warnings };
  }
}

export function renderNcrPdf(rec: NcrRecord): Promise<RenderResult> {
  return new Engine(rec).build();
}
