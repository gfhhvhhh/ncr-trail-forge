// Data model for an NCR (Non-Conformance Report) record.

export type Risk = "LOW" | "MEDIUM" | "HIGH";

export const RISKS: { key: Risk; label: string }[] = [
  { key: "LOW", label: "LOW (L)" },
  { key: "MEDIUM", label: "MEDIUM (M)" },
  { key: "HIGH", label: "HIGH (H)" },
];

export const DISPOSITIONS = [
  { key: "useAsIs", label: "Use As-Is (With Approved Deviation)" },
  { key: "modify", label: "Modify (Rework)" },
  { key: "hold", label: "Hold / Reject & Return" },
  { key: "scrap", label: "Scrap" },
  { key: "others", label: "Others (Specify)" },
] as const;
export type DispositionKey = (typeof DISPOSITIONS)[number]["key"];

export const SIG_COLS = [
  { key: "vendor", label: "Vendor / Contractor" },
  { key: "wrtlQa", label: "WRTL \u2013 QA" },
  { key: "wrtlProject", label: "WRTL \u2013 Project" },
  { key: "mrplQa", label: "MRPL \u2013 QA" },
  { key: "mrplProject", label: "MRPL \u2013 Project" },
] as const;
export type SigKey = (typeof SIG_COLS)[number]["key"];

export interface Photo {
  id: string;
  dataUrl: string; // JPEG data URL, already downscaled
  width: number;
  height: number;
  caption: string;
  mode: "fit" | "crop";
}

export interface ActionRow {
  id: string;
  item: string;
  timeline: string;
  remarks: string;
}

export interface Problem {
  id: string;
  text: string;
}

export interface SignCol {
  name: string;
  designation: string;
  date: string;
  signature: string; // PNG/JPEG data URL or ""
}

export interface HistoryEntry {
  at: string;
  action: string;
}

export interface NcrRecord {
  id: string;
  status: "draft" | "completed";
  createdAt: string;
  updatedAt: string;

  docPrefix: string;
  docSeq: string;
  issue: string;
  rev: string;
  docDate: string;

  projectName: string;
  projectLocation: string;

  ncNo: string;
  ncDate: string;
  workActivity: string;
  contractor: string;
  risk: Risk | "";

  drawingNo: string;
  location: string;
  rowNos: string[];
  tableNo: string;
  columnPostNo: string;
  affectedNote: string;
  problems: Problem[];
  instruction: string;

  dispositions: DispositionKey[];
  othersText: string;

  raisedBy: string;
  department: string;
  ncrStatus: string;

  correctiveActions: ActionRow[];
  rootCauseActions: ActionRow[];

  signatures: Record<SigKey, SignCol>;
  photos: Photo[];
  history: HistoryEntry[];
}

export interface Project {
  id: string;
  name: string;
  location: string;
}

export type ListKey =
  | "drawingNo"
  | "location"
  | "rowNo"
  | "tableNo"
  | "columnPostNo"
  | "raisedBy"
  | "contractor"
  | "department"
  | "workActivity"
  | "ncNo";

export interface Meta {
  projects: Project[];
  lists: Record<ListKey, string[]>;
  defaults: { raisedBy: string; department: string; ncrStatus: string };
}

export const DEFAULT_PREFIX = "MRPL-GRPL-QMS-NCR-";
export const DEFAULT_SEQ = "008";
export const DEFAULT_PROJECT = "Garuda & Macha 124.2 MW Solar Project";
export const DEFAULT_LOCATION = "Gulyam Site";
export const DEFAULT_WORK_ACTIVITY = "Pile column including cap";
export const DEFAULT_CONTRACTOR = "WAREERTL";
export const DEFAULT_INSTRUCTION =
  "Submit a corrective action plan and rectify all identified defects in accordance with the approved drawings.";

/** Today's date on the user's device as DD<sep>MM<sep>YYYY. */
export function todayDate(sep: string, now: Date = new Date()): string {
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return [dd, mm, String(now.getFullYear())].join(sep);
}

export function uid(): string {
  return crypto.randomUUID();
}

export function emptyMeta(): Meta {
  return {
    projects: [{ id: "default", name: DEFAULT_PROJECT, location: DEFAULT_LOCATION }],
    lists: {
      drawingNo: [],
      location: [],
      rowNo: [],
      tableNo: [],
      columnPostNo: [],
      raisedBy: [],
      contractor: [],
      department: [],
      workActivity: [],
      ncNo: [],
    },
    defaults: { raisedBy: "Ravi Prakash singh", department: "projects", ncrStatus: "OPEN" },
  };
}

function emptySig(): SignCol {
  return { name: "", designation: "", date: "", signature: "" };
}

export function newRecord(meta: Meta, over: Partial<NcrRecord> = {}): NcrRecord {
  const now = new Date().toISOString();
  return {
    id: uid(),
    status: "draft",
    createdAt: now,
    updatedAt: now,
    docPrefix: DEFAULT_PREFIX,
    docSeq: DEFAULT_SEQ,
    issue: "01",
    rev: "00",
    docDate: todayDate("-"),
    projectName: DEFAULT_PROJECT,
    projectLocation: DEFAULT_LOCATION,
    ncNo: "",
    ncDate: todayDate("."),
    workActivity: DEFAULT_WORK_ACTIVITY,
    contractor: DEFAULT_CONTRACTOR,
    risk: "",
    drawingNo: "",
    location: "",
    rowNos: [],
    tableNo: "",
    columnPostNo: "",
    affectedNote: "",
    problems: [{ id: uid(), text: "" }],
    instruction: DEFAULT_INSTRUCTION,
    dispositions: [],
    othersText: "",
    raisedBy: meta.defaults.raisedBy,
    department: meta.defaults.department,
    ncrStatus: meta.defaults.ncrStatus,
    correctiveActions: [],
    rootCauseActions: [],
    signatures: {
      vendor: emptySig(),
      wrtlQa: emptySig(),
      wrtlProject: emptySig(),
      mrplQa: emptySig(),
      mrplProject: emptySig(),
    },
    photos: [],
    history: [{ at: now, action: "Created" }],
    ...over,
  };
}
