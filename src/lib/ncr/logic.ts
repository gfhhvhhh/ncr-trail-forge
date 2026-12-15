// Pure rules for NCR numbering, photo arrangement, validation and reuse.
import {
  uid,
  type ListKey,
  type Meta,
  type NcrRecord,
  type Photo,
} from "./types";

export function docNumber(r: Pick<NcrRecord, "docPrefix" | "docSeq">): string {
  return `${r.docPrefix}${r.docSeq}`;
}

export function padSeq(n: number, width = 3): string {
  return String(n).padStart(width, "0");
}

/** Sequential numbers from start to end inclusive, e.g. 008..020 gives 13 numbers. */
export function seqRange(start: string, end: string): string[] {
  const a = Number.parseInt(start, 10);
  const b = Number.parseInt(end, 10);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return [];
  const width = Math.max(start.trim().length, 3);
  const out: string[] = [];
  for (let i = a; i <= b; i++) out.push(padSeq(i, width));
  return out;
}

/** Highest numeric sequence already used with this prefix, or null. */
export function lastUsedSeq(records: NcrRecord[], prefix: string): string | null {
  let best: string | null = null;
  let bestN = -1;
  for (const r of records) {
    if (r.docPrefix !== prefix) continue;
    const n = Number.parseInt(r.docSeq, 10);
    if (Number.isFinite(n) && n > bestN) {
      bestN = n;
      best = r.docSeq;
    }
  }
  return best;
}

export function nextSeq(records: NcrRecord[], prefix: string, fallback: string): string {
  const last = lastUsedSeq(records, prefix);
  if (last === null) return fallback;
  return padSeq(Number.parseInt(last, 10) + 1, Math.max(last.length, 3));
}

/** Records (other than `selfId`) that already use this document number. */
export function findDuplicates(records: NcrRecord[], number: string, selfId?: string) {
  const key = number.trim().toLowerCase();
  return records.filter((r) => r.id !== selfId && docNumber(r).trim().toLowerCase() === key);
}

/** How many photos go in the left and right photograph boxes. */
export function splitPhotos(n: number): [number, number] {
  return [Math.ceil(n / 2), Math.floor(n / 2)];
}

export interface Grid {
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
}

/** Best grid for k images of average aspect ratio `ar` (w/h) inside a W x H box. */
export function gridFor(k: number, W: number, H: number, gap: number, ar: number): Grid {
  let best: (Grid & { score: number; empty: number }) | null = null;
  for (let cols = 1; cols <= Math.max(1, k); cols++) {
    const rows = Math.max(1, Math.ceil(k / cols));
    const cellW = (W - gap * (cols - 1)) / cols;
    const cellH = (H - gap * (rows - 1)) / rows;
    const score = Math.min(cellW / ar, cellH);
    const empty = cols * rows - k;
    if (
      !best ||
      score > best.score + 0.01 ||
      (Math.abs(score - best.score) <= 0.01 && empty < best.empty)
    ) {
      best = { cols, rows, cellW, cellH, score, empty };
    }
  }
  const g = best ?? { cols: 1, rows: 1, cellW: W, cellH: H };
  return { cols: g.cols, rows: g.rows, cellW: g.cellW, cellH: g.cellH };
}

export function avgAspect(photos: Photo[]): number {
  if (photos.length === 0) return 4 / 3;
  const sum = photos.reduce((s, p) => s + (p.height > 0 ? p.width / p.height : 4 / 3), 0);
  return sum / photos.length;
}

export function affectedText(r: NcrRecord): string {
  const parts: string[] = [];
  const rows = r.rowNos.map((s) => s.trim()).filter(Boolean);
  if (rows.length) parts.push(`ROW no.-${rows.join(",")}`);
  if (r.tableNo.trim()) parts.push(`Table no.-${r.tableNo.trim()}`);
  if (r.columnPostNo.trim()) parts.push(`Column post no.-${r.columnPostNo.trim()}`);
  if (r.affectedNote.trim()) parts.push(r.affectedNote.trim());
  return parts.join(", ");
}

/** yyyy-mm-dd -> dd.mm.yyyy, the date style used in the NCR form. */
export function isoToDots(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
}

export function dotsToIso(s: string): string {
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s.trim());
  if (!m) return "";
  return `${m[3]}-${(m[2] ?? "").padStart(2, "0")}-${(m[1] ?? "").padStart(2, "0")}`;
}

export interface Issue {
  level: "error" | "warning";
  step: number;
  message: string;
}

export function validate(r: NcrRecord, all: NcrRecord[]): Issue[] {
  const out: Issue[] = [];
  const err = (step: number, message: string) => out.push({ level: "error", step, message });
  const warn = (step: number, message: string) => out.push({ level: "warning", step, message });

  if (!r.docPrefix.trim()) err(0, "Document number prefix is empty.");
  if (!r.docSeq.trim()) err(0, "Document number sequence is empty.");
  const dups = findDuplicates(all, docNumber(r), r.id);
  if (dups.length) err(0, `Document number ${docNumber(r)} is already used by another NCR.`);
  if (!r.projectName.trim()) err(0, "Project name is missing.");
  if (!r.projectLocation.trim()) warn(0, "Project location is empty.");

  if (!r.ncNo.trim()) err(1, "NC No is missing.");
  if (!r.ncDate.trim()) err(1, "NC Date is missing.");
  if (!r.workActivity.trim()) err(1, "Work Activity is missing.");
  if (!r.contractor.trim()) warn(1, "Contractor / Vendor details are empty.");
  if (!r.risk) err(1, "Risk Level is not selected.");

  if (!r.drawingNo.trim()) warn(2, "Drawing number (DRAW No) is empty.");
  if (!r.location.trim()) warn(2, "Non-conformity location is empty.");
  if (!r.problems.some((p) => p.text.trim())) err(2, "Add at least one non-conformity problem.");

  if (r.dispositions.length === 0) warn(3, "No Deviation Disposition option is selected.");
  if (r.dispositions.includes("others") && !r.othersText.trim())
    warn(3, "\u201cOthers\u201d is selected but not specified.");
  if (!r.raisedBy.trim()) warn(3, "NC Raised By is empty.");

  if (r.photos.length === 0) warn(6, "No photographs uploaded.");
  else if (r.photos.some((p) => !p.caption.trim())) warn(6, "Some photographs have no caption.");
  return out;
}

export type Suggestions = Record<ListKey, string[]> & {
  projectName: string[];
  projectLocation: string[];
};

function uniq(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const t = v.trim();
    if (!t) continue;
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

/** Saved values offered in dropdowns: everything added by hand plus every value used in records. */
export function collectSuggestions(records: NcrRecord[], meta: Meta): Suggestions {
  const from = (f: (r: NcrRecord) => string | string[]) => records.flatMap((r) => f(r));
  const l = meta.lists;
  return {
    projectName: uniq([...meta.projects.map((p) => p.name), ...from((r) => r.projectName)]),
    projectLocation: uniq([
      ...meta.projects.map((p) => p.location),
      ...from((r) => r.projectLocation),
    ]),
    drawingNo: uniq([...l.drawingNo, ...from((r) => r.drawingNo)]),
    location: uniq([...l.location, ...from((r) => r.location)]),
    rowNo: uniq([...l.rowNo, ...from((r) => r.rowNos)]),
    tableNo: uniq([...l.tableNo, ...from((r) => r.tableNo)]),
    columnPostNo: uniq([...l.columnPostNo, ...from((r) => r.columnPostNo)]),
    raisedBy: uniq([...l.raisedBy, meta.defaults.raisedBy, ...from((r) => r.raisedBy)]),
    contractor: uniq([...l.contractor, ...from((r) => r.contractor)]),
    department: uniq([...l.department, meta.defaults.department, ...from((r) => r.department)]),
    workActivity: uniq([...l.workActivity, ...from((r) => r.workActivity)]),
    ncNo: uniq([...l.ncNo, ...from((r) => r.ncNo)]),
  };
}

export const SECTIONS = [
  { key: "project", label: "Project name & location" },
  { key: "ncInfo", label: "Work activity, contractor & risk level" },
  { key: "details", label: "Drawing number, location & affected locations" },
  { key: "problems", label: "Non-conformity problems" },
  { key: "disposition", label: "Deviation disposition" },
  { key: "raisedBy", label: "NC raised by, department & status" },
  { key: "actions", label: "WRTL action tables" },
  { key: "signatures", label: "Signature table" },
  { key: "photos", label: "Photographs & captions" },
] as const;
export type SectionKey = (typeof SECTIONS)[number]["key"];

/** Copies only the chosen sections of `src` onto `target`. Nothing else is touched. */
export function copySections(
  src: NcrRecord,
  target: NcrRecord,
  sections: readonly SectionKey[],
): NcrRecord {
  const s = new Set(sections);
  const out: NcrRecord = { ...target };
  if (s.has("project")) {
    out.projectName = src.projectName;
    out.projectLocation = src.projectLocation;
  }
  if (s.has("ncInfo")) {
    out.workActivity = src.workActivity;
    out.contractor = src.contractor;
    out.risk = src.risk;
  }
  if (s.has("details")) {
    out.drawingNo = src.drawingNo;
    out.location = src.location;
    out.rowNos = [...src.rowNos];
    out.tableNo = src.tableNo;
    out.columnPostNo = src.columnPostNo;
    out.affectedNote = src.affectedNote;
  }
  if (s.has("problems")) {
    out.problems = src.problems.map((p) => ({ ...p, id: uid() }));
    out.instruction = src.instruction;
  }
  if (s.has("disposition")) {
    out.dispositions = [...src.dispositions];
    out.othersText = src.othersText;
  }
  if (s.has("raisedBy")) {
    out.raisedBy = src.raisedBy;
    out.department = src.department;
    out.ncrStatus = src.ncrStatus;
  }
  if (s.has("actions")) {
    out.correctiveActions = src.correctiveActions.map((a) => ({ ...a, id: uid() }));
    out.rootCauseActions = src.rootCauseActions.map((a) => ({ ...a, id: uid() }));
  }
  if (s.has("signatures")) {
    out.signatures = {
      vendor: { ...src.signatures.vendor },
      wrtlQa: { ...src.signatures.wrtlQa },
      wrtlProject: { ...src.signatures.wrtlProject },
      mrplQa: { ...src.signatures.mrplQa },
      mrplProject: { ...src.signatures.mrplProject },
    };
  }
  if (s.has("photos")) out.photos = src.photos.map((p) => ({ ...p, id: uid() }));
  return out;
}

export function fileName(r: NcrRecord): string {
  return `${docNumber(r).replace(/[^\w.-]+/g, "_")}.pdf`;
}
