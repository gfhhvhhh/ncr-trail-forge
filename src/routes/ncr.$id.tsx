import { Link, createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FolderPlus,
  ImagePlus,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ProjectDialog, ReuseDialog } from "@/components/ncr/dialogs";
import { PdfPreview, usePdf } from "@/components/ncr/PdfPreview";
import { Sortable } from "@/components/ncr/Sortable";
import { ChipsInput, SuggestInput } from "@/components/ncr/SuggestInput";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { downloadBlob, openBlob, pdfBlob, printBlob } from "@/lib/ncr/export";
import { fileToPhoto, fileToSignature } from "@/lib/ncr/images";
import {
  collectSuggestions,
  docNumber,
  dotsToIso,
  fileName,
  findDuplicates,
  isoToDots,
  splitPhotos,
  validate,
} from "@/lib/ncr/logic";
import { addToList, saveMeta, saveRecord, useNcrStore } from "@/lib/ncr/store";
import {
  DEFAULT_INSTRUCTION,
  DISPOSITIONS,
  RISKS,
  SIG_COLS,
  uid,
  type ActionRow,
  type ListKey,
  type NcrRecord,
  type Photo,
} from "@/lib/ncr/types";

export const Route = createFileRoute("/ncr/$id")({
  head: () => ({
    meta: [
      { title: "Edit NCR — MRPL-GRPL NCR PDF Builder" },
      { name: "description", content: "Fill in the NCR step by step with a live preview of the PDF." },
      { property: "og:title", content: "Edit NCR — MRPL-GRPL NCR PDF Builder" },
      { property: "og:description", content: "Fill in the NCR step by step with a live preview of the PDF." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Editor,
});

const STEPS = [
  "Document & Project",
  "NCR Information",
  "Non-Conformity Details",
  "Deviation & Raised By",
  "WRTL Actions",
  "Signatures",
  "Photographs",
  "Review & Export",
];

function Field(p: { label: string; htmlFor?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`space-y-1.5 ${p.className ?? ""}`}>
      <Label htmlFor={p.htmlFor}>{p.label}</Label>
      {p.children}
      {p.hint && <p className="text-xs text-muted-foreground">{p.hint}</p>}
    </div>
  );
}

function Card(p: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-panel sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{p.title}</h2>
        {p.action}
      </div>
      {p.children}
    </section>
  );
}

function ActionsEditor(p: {
  title: string;
  firstCol: string;
  rows: ActionRow[];
  onChange: (rows: ActionRow[]) => void;
}) {
  const set = (id: string, patch: Partial<ActionRow>) =>
    p.onChange(p.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <Card
      title={p.title}
      action={
        <Button
          variant="outline"
          size="sm"
          onClick={() => p.onChange([...p.rows, { id: uid(), item: "", timeline: "", remarks: "" }])}
        >
          <Plus /> Add row
        </Button>
      }
    >
      {p.rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No rows — the table is left blank in the PDF, as in the original form.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="hidden grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1.5fr)_2rem] gap-2 rounded-md bg-accent px-2 py-1.5 text-xs font-semibold text-accent-foreground sm:grid">
            <span>{p.firstCol}</span>
            <span>Timelines</span>
            <span>Remarks</span>
            <span />
          </div>
          {p.rows.map((r, i) => (
            <div key={r.id} className="grid gap-2 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1.5fr)_2rem]">
              <Textarea rows={1} aria-label={`${p.firstCol} ${i + 1}`} placeholder={p.firstCol} value={r.item} onChange={(e) => set(r.id, { item: e.target.value })} />
              <Input aria-label={`Timelines ${i + 1}`} placeholder="Timelines" value={r.timeline} onChange={(e) => set(r.id, { timeline: e.target.value })} />
              <Input aria-label={`Remarks ${i + 1}`} placeholder="Remarks" value={r.remarks} onChange={(e) => set(r.id, { remarks: e.target.value })} />
              <Button variant="ghost" size="icon" aria-label={`Remove row ${i + 1}`} className="text-destructive hover:text-destructive" onClick={() => p.onChange(p.rows.filter((x) => x.id !== r.id))}>
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Editor() {
  const { id } = Route.useParams();
  const { ready, records, meta } = useNcrStore();
  const [rec, setRec] = useState<NcrRecord | null>(null);
  const [missing, setMissing] = useState(false);
  const [step, setStep] = useState(0);
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const [showPreview, setShowPreview] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [reuseOpen, setReuseOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const dirty = useRef(false);
  const latest = useRef<NcrRecord | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // load the record once the saved data is ready
  useEffect(() => {
    if (!ready) return;
    const found = records.find((r) => r.id === id) ?? null;
    setRec(found);
    latest.current = found;
    setMissing(found === null);
    setStep(0);
    dirty.current = false;
    // records are read once per NCR; later edits live in local state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, id]);

  // autosave
  useEffect(() => {
    latest.current = rec;
    if (!rec || !dirty.current) return;
    setSaveState("saving");
    const t = setTimeout(() => {
      dirty.current = false;
      void saveRecord(rec).then(() => setSaveState("saved"));
    }, 600);
    return () => clearTimeout(t);
  }, [rec]);

  // flush pending edits when leaving the page or switching NCR
  useEffect(
    () => () => {
      if (dirty.current && latest.current) {
        dirty.current = false;
        void saveRecord(latest.current);
      }
    },
    [id],
  );

  const pdf = usePdf(rec);
  const sug = useMemo(() => collectSuggestions(records, meta), [records, meta]);
  const others = useMemo(() => records.filter((r) => r.id !== id), [records, id]);
  const issues = useMemo(
    () => (rec ? validate(rec, [...others, rec]) : []),
    [rec, others],
  );
  const ordered = useMemo(
    () => [...records].sort((a, b) => docNumber(a).localeCompare(docNumber(b), undefined, { numeric: true })),
    [records],
  );

  if (!ready || (!rec && !missing)) {
    return (
      <div className="flex items-center justify-center gap-2 p-16 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading NCR…
      </div>
    );
  }
  if (!rec) {
    return (
      <div className="mx-auto max-w-md p-16 text-center">
        <h1 className="text-xl font-semibold">NCR not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This record does not exist in this browser. It may have been deleted.
        </p>
        <Button asChild className="mt-6">
          <Link to="/">Back to dashboard</Link>
        </Button>
      </div>
    );
  }

  const update = (patch: Partial<NcrRecord>) => {
    dirty.current = true;
    setRec((r) => (r ? { ...r, ...patch } : r));
  };
  const add = (key: ListKey) => (v: string) => {
    void addToList(key, v).then(() => toast.success(`“${v}” saved for reuse`));
  };
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");
  const dupDoc = findDuplicates(others, docNumber(rec)).length > 0;
  const idx = ordered.findIndex((r) => r.id === rec.id);
  const prev = idx > 0 ? ordered[idx - 1] : undefined;
  const next = idx >= 0 ? ordered[idx + 1] : undefined;
  const [leftCount] = splitPhotos(rec.photos.length);
  const pdfReady = pdf.bytes !== null && !pdf.busy;

  const commit = async (patch: Partial<NcrRecord>, action: string) => {
    dirty.current = false;
    const saved = await saveRecord({ ...rec, ...patch }, action);
    setRec(saved);
    setSaveState("saved");
    return saved;
  };

  const addPhotos = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    if (!imgs.length) return;
    setUploading(true);
    const added: Photo[] = [];
    for (const f of imgs) {
      try {
        added.push(await fileToPhoto(f));
      } catch {
        toast.error(`${f.name} could not be read as an image.`);
      }
    }
    setUploading(false);
    if (added.length) {
      dirty.current = true;
      setRec((r) => (r ? { ...r, photos: [...r.photos, ...added] } : r));
    }
  };

  const download = () => {
    if (!pdf.bytes) return;
    downloadBlob(pdfBlob(pdf.bytes), fileName(rec));
    toast.success(`${fileName(rec)} downloaded`);
    void commit({ status: "completed" }, "PDF generated");
  };

  const stepBody = () => {
    switch (step) {
      case 0:
        return (
          <>
            <Card title="Document Information">
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
                <Field label="Document number prefix" htmlFor="e-prefix">
                  <Input id="e-prefix" className="font-mono" value={rec.docPrefix} onChange={(e) => update({ docPrefix: e.target.value })} />
                </Field>
                <Field label="Number" htmlFor="e-seq">
                  <Input id="e-seq" className="font-mono" value={rec.docSeq} onChange={(e) => update({ docSeq: e.target.value })} />
                </Field>
              </div>
              <p className="text-sm">
                Document Number: <span className="font-mono font-semibold">{docNumber(rec)}</span>
              </p>
              {dupDoc && (
                <p className="flex items-start gap-2 rounded-md bg-destructive/10 p-2 text-sm text-destructive">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  This document number is already used by another NCR. Change the number before exporting.
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-[6rem_6rem_minmax(0,1fr)]">
                <Field label="Issue" htmlFor="e-issue">
                  <Input id="e-issue" value={rec.issue} onChange={(e) => update({ issue: e.target.value })} />
                </Field>
                <Field label="Rev" htmlFor="e-rev">
                  <Input id="e-rev" value={rec.rev} onChange={(e) => update({ rev: e.target.value })} />
                </Field>
                <Field label="Document date" htmlFor="e-docdate">
                  <div className="flex gap-2">
                    <Input id="e-docdate" value={rec.docDate} onChange={(e) => update({ docDate: e.target.value })} />
                    <Input type="date" aria-label="Pick Document date" className="w-40 shrink-0" value={dotsToIso(rec.docDate)} onChange={(e) => e.target.value && update({ docDate: isoToDots(e.target.value).replaceAll(".", "-") })} />
                  </div>
                </Field>
              </div>
            </Card>
            <Card
              title="Project Information"
              action={
                <Button variant="outline" size="sm" onClick={() => setProjectOpen(true)}>
                  <FolderPlus /> Add New
                </Button>
              }
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Project Name" htmlFor="e-proj">
                  <SuggestInput id="e-proj" label="Project Name" value={rec.projectName} onChange={(v) => update({ projectName: v })} options={sug.projectName} />
                </Field>
                <Field label="Location" htmlFor="e-projloc">
                  <SuggestInput id="e-projloc" label="Project Location" value={rec.projectLocation} onChange={(v) => update({ projectLocation: v })} options={sug.projectLocation} />
                </Field>
              </div>
            </Card>
          </>
        );
      case 1:
        return (
          <Card title="NCR Information">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="NC No" htmlFor="e-ncno" hint="Separate from the document number. Type it or pick one used before.">
                <SuggestInput id="e-ncno" label="NC No" value={rec.ncNo} onChange={(v) => update({ ncNo: v })} options={sug.ncNo} placeholder="e.g. 008" />
              </Field>
              <Field label="NC Date" htmlFor="e-ncdate" hint="Type the date (dd.mm.yyyy) or pick it from the calendar.">
                <div className="flex gap-2">
                  <Input id="e-ncdate" value={rec.ncDate} placeholder="15.12.2026" onChange={(e) => update({ ncDate: e.target.value })} />
                  <Input type="date" aria-label="Pick NC Date" className="w-40 shrink-0" value={dotsToIso(rec.ncDate)} onChange={(e) => e.target.value && update({ ncDate: isoToDots(e.target.value) })} />
                </div>
              </Field>
              <Field label="Work Activity" htmlFor="e-work">
                <SuggestInput id="e-work" label="Work Activity" value={rec.workActivity} onChange={(v) => update({ workActivity: v })} options={sug.workActivity} onAddNew={add("workActivity")} placeholder="e.g. Pile column including cap" />
              </Field>
              <Field label="Contractor / Vendor Details" htmlFor="e-contractor">
                <SuggestInput id="e-contractor" label="Contractor / Vendor Details" value={rec.contractor} onChange={(v) => update({ contractor: v })} options={sug.contractor} onAddNew={add("contractor")} placeholder="e.g. WAREERTL" />
              </Field>
            </div>
            <div>
              <div className="mb-1.5 text-sm font-medium">Risk Level</div>
              <div role="radiogroup" aria-label="Risk Level" className="grid gap-2 sm:grid-cols-3">
                {RISKS.map((r) => {
                  const on = rec.risk === r.key;
                  const tone = r.key === "HIGH" ? "text-destructive" : r.key === "MEDIUM" ? "text-warning" : "text-success";
                  return (
                    <button
                      key={r.key}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => update({ risk: r.key })}
                      className={`flex items-center justify-between rounded-md border px-3 py-2.5 text-sm font-semibold ${on ? "border-primary bg-accent ring-1 ring-primary" : "border-border hover:bg-muted"}`}
                    >
                      <span className={tone}>{r.label}</span>
                      {on && <Check className="size-4 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>
        );
      case 2:
        return (
          <>
            <Card
              title="Non-Conformity Details"
              action={
                <Button variant="outline" size="sm" onClick={() => setReuseOpen(true)}>
                  Reuse from earlier NCR
                </Button>
              }
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="DRAW No" htmlFor="e-draw">
                  <SuggestInput id="e-draw" label="DRAW No" value={rec.drawingNo} onChange={(v) => update({ drawingNo: v })} options={sug.drawingNo} onAddNew={add("drawingNo")} placeholder="e.g. WRTL-2607-ELE-LAY-13C" />
                </Field>
                <Field label="Location" htmlFor="e-loc">
                  <SuggestInput id="e-loc" label="Non-conformity Location" value={rec.location} onChange={(v) => update({ location: v })} options={sug.location} onAddNew={add("location")} placeholder="e.g. Block no.-01" />
                </Field>
              </div>
              <div>
                <div className="mb-2 text-sm font-semibold">Affected Locations <span className="font-normal text-muted-foreground">(all optional)</span></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="ROW No." htmlFor="e-row" hint="Add as many ROW numbers as needed." className="sm:col-span-2">
                    <ChipsInput id="e-row" label="ROW No." values={rec.rowNos} onChange={(v) => update({ rowNos: v })} options={sug.rowNo} onAddNew={add("rowNo")} placeholder="e.g. 55" />
                  </Field>
                  <Field label="Table No." htmlFor="e-table">
                    <SuggestInput id="e-table" label="Table No." value={rec.tableNo} onChange={(v) => update({ tableNo: v })} options={sug.tableNo} onAddNew={add("tableNo")} placeholder="e.g. 19" />
                  </Field>
                  <Field label="Column Post No." htmlFor="e-post">
                    <SuggestInput id="e-post" label="Column Post No." value={rec.columnPostNo} onChange={(v) => update({ columnPostNo: v })} options={sug.columnPostNo} onAddNew={add("columnPostNo")} placeholder="e.g. 8" />
                  </Field>
                  <Field label="Other affected location" htmlFor="e-affnote" className="sm:col-span-2">
                    <Input id="e-affnote" value={rec.affectedNote} placeholder="e.g. PTR column works" onChange={(e) => update({ affectedNote: e.target.value })} />
                  </Field>
                </div>
              </div>
            </Card>
            <Card
              title="Non-Conformity Problems"
              action={
                <Button variant="outline" size="sm" onClick={() => update({ problems: [...rec.problems, { id: uid(), text: "" }] })}>
                  <Plus /> Add Problem
                </Button>
              }
            >
              {rec.problems.length === 0 && <p className="text-sm text-muted-foreground">No problems added yet.</p>}
              <Sortable
                items={rec.problems}
                itemLabel="problem"
                onReorder={(problems) => update({ problems })}
                render={(p, i) => (
                  <div className="flex items-start gap-2">
                    <span className="mt-2 w-6 shrink-0 text-right text-sm font-semibold tabular-nums">{i + 1}.</span>
                    <Textarea
                      rows={2}
                      aria-label={`Problem ${i + 1}`}
                      placeholder="Describe the non-conformity"
                      value={p.text}
                      onChange={(e) => update({ problems: rec.problems.map((x) => (x.id === p.id ? { ...x, text: e.target.value } : x)) })}
                    />
                    <Button variant="ghost" size="icon" aria-label={`Remove problem ${i + 1}`} className="shrink-0 text-destructive hover:text-destructive" onClick={() => update({ problems: rec.problems.filter((x) => x.id !== p.id) })}>
                      <Trash2 />
                    </Button>
                  </div>
                )}
              />
              <Field label="Corrective action instruction" htmlFor="e-instr">
                <Textarea id="e-instr" rows={2} value={rec.instruction} onChange={(e) => update({ instruction: e.target.value })} />
              </Field>
              {rec.instruction !== DEFAULT_INSTRUCTION && (
                <Button variant="ghost" size="sm" onClick={() => update({ instruction: DEFAULT_INSTRUCTION })}>
                  <RotateCcw /> Restore standard instruction
                </Button>
              )}
            </Card>
          </>
        );
      case 3:
        return (
          <>
            <Card title="Deviation Disposition">
              <div className="space-y-2">
                {DISPOSITIONS.map((d, i) => {
                  const on = rec.dispositions.includes(d.key);
                  return (
                    <label key={d.key} className={`flex items-center gap-3 rounded-md border px-3 py-2 text-sm ${on ? "border-primary bg-accent" : "border-border"}`}>
                      <Checkbox
                        checked={on}
                        onCheckedChange={(c) => update({ dispositions: c ? [...rec.dispositions, d.key] : rec.dispositions.filter((k) => k !== d.key) })}
                      />
                      <span>
                        {i + 1}. {d.label}
                      </span>
                    </label>
                  );
                })}
              </div>
              {rec.dispositions.includes("others") && (
                <Field label="Others — specify" htmlFor="e-others">
                  <Input id="e-others" value={rec.othersText} onChange={(e) => update({ othersText: e.target.value })} />
                </Field>
              )}
            </Card>
            <Card
              title="NCR Raised By"
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void saveMeta({ ...meta, defaults: { raisedBy: rec.raisedBy, department: rec.department, ncrStatus: rec.ncrStatus } }).then(() =>
                      toast.success("Saved as the default for new NCRs"),
                    )
                  }
                >
                  <Save /> Save as default
                </Button>
              }
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="NC Raised By" htmlFor="e-raised">
                  <SuggestInput id="e-raised" label="NC Raised By" value={rec.raisedBy} onChange={(v) => update({ raisedBy: v })} options={sug.raisedBy} onAddNew={add("raisedBy")} />
                </Field>
                <Field label="Department" htmlFor="e-dept">
                  <SuggestInput id="e-dept" label="Department" value={rec.department} onChange={(v) => update({ department: v })} options={sug.department} onAddNew={add("department")} />
                </Field>
                <Field label="NCR Status" htmlFor="e-status">
                  <SuggestInput id="e-status" label="NCR Status" value={rec.ncrStatus} onChange={(v) => update({ ncrStatus: v })} options={["OPEN", "CLOSED"]} />
                </Field>
              </div>
            </Card>
          </>
        );
      case 4:
        return (
          <>
            <p className="text-sm font-semibold">Action Taken by WRTL Details</p>
            <ActionsEditor title="WRTL Corrective Action Taken" firstCol="Action Item" rows={rec.correctiveActions} onChange={(correctiveActions) => update({ correctiveActions })} />
            <ActionsEditor title="WRTL Root Cause Analysis and Prevent Inadvertent to Avoid Future Occurrence" firstCol="Action Items" rows={rec.rootCauseActions} onChange={(rootCauseActions) => update({ rootCauseActions })} />
          </>
        );
      case 5:
        return (
          <Card title="Signature & Stamp">
            <p className="text-sm text-muted-foreground">
              Signature areas stay empty in the PDF unless you add a signature image.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {SIG_COLS.map((c) => {
                const s = rec.signatures[c.key];
                const set = (patch: Partial<typeof s>) => update({ signatures: { ...rec.signatures, [c.key]: { ...s, ...patch } } });
                return (
                  <div key={c.key} className="space-y-2 rounded-md border border-border p-3">
                    <div className="text-sm font-semibold">{c.label}</div>
                    <Input aria-label={`${c.label} name`} placeholder="Name" value={s.name} onChange={(e) => set({ name: e.target.value })} />
                    <Input aria-label={`${c.label} designation`} placeholder="Designation" value={s.designation} onChange={(e) => set({ designation: e.target.value })} />
                    <Input aria-label={`${c.label} date`} placeholder="Date" value={s.date} onChange={(e) => set({ date: e.target.value })} />
                    {s.signature ? (
                      <div className="flex items-center gap-2">
                        <img src={s.signature} alt={`${c.label} signature`} className="h-12 max-w-32 rounded border border-border bg-card object-contain" />
                        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => set({ signature: "" })}>
                          Remove
                        </Button>
                      </div>
                    ) : (
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-primary hover:underline">
                        <ImagePlus className="size-4" /> Add signature image
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) void fileToSignature(f).then((signature) => set({ signature })).catch(() => toast.error("The image could not be read."));
                          }}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        );
      case 6:
        return (
          <Card title="Non-Conformity Photographs">
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileRef.current?.click()}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) e.preventDefault();
              }}
              onDrop={(e) => {
                if (!e.dataTransfer.files.length) return;
                e.preventDefault();
                void addPhotos([...e.dataTransfer.files]);
              }}
              className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-input bg-muted/50 p-6 text-center hover:border-primary hover:bg-accent"
            >
              {uploading ? <Loader2 className="size-6 animate-spin text-primary" /> : <ImagePlus className="size-6 text-primary" />}
              <div className="text-sm font-medium">Drag and drop photos here, or click to upload</div>
              <div className="text-xs text-muted-foreground">
                All photos stay inside the two photograph boxes on the last page — no extra photo page is added.
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                aria-label="Upload photographs"
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])];
                  e.target.value = "";
                  void addPhotos(files);
                }}
              />
            </div>
            {pdf.warnings.map((w) => (
              <p key={w} role="alert" className="flex items-start gap-2 rounded-md bg-warning/15 p-2 text-sm text-warning">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {w}
              </p>
            ))}
            {rec.photos.length > 0 && (
              <p className="text-sm text-muted-foreground" data-testid="photo-summary">
                {rec.photos.length} photograph{rec.photos.length === 1 ? "" : "s"}: {leftCount} in the left box, {rec.photos.length - leftCount} in the right box.
              </p>
            )}
            <Sortable
              items={rec.photos}
              itemLabel="photo"
              onReorder={(photos) => update({ photos })}
              render={(ph, i) => {
                const set = (patch: Partial<typeof ph>) => update({ photos: rec.photos.map((x) => (x.id === ph.id ? { ...x, ...patch } : x)) });
                return (
                  <div className="flex flex-wrap items-start gap-3 sm:flex-nowrap">
                    <img src={ph.dataUrl} alt={`Photograph ${i + 1}`} className={`h-20 w-24 shrink-0 rounded border border-border bg-muted ${ph.mode === "crop" ? "object-cover" : "object-contain"}`} />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded bg-secondary px-1.5 py-0.5 font-semibold text-secondary-foreground">
                          {i < leftCount ? "Left box" : "Right box"} · photo {i < leftCount ? i + 1 : i - leftCount + 1}
                        </span>
                        <div role="group" aria-label={`Photograph ${i + 1} placement`} className="inline-flex overflow-hidden rounded-md border border-input">
                          {(["fit", "crop"] as const).map((m) => (
                            <button key={m} type="button" aria-pressed={ph.mode === m} onClick={() => set({ mode: m })} className={`px-2 py-0.5 font-medium capitalize ${ph.mode === m ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}>
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>
                      <Textarea rows={2} aria-label={`Caption for photograph ${i + 1}`} placeholder="Caption / description for this photograph" value={ph.caption} onChange={(e) => set({ caption: e.target.value })} />
                    </div>
                    <Button variant="ghost" size="icon" aria-label={`Remove photograph ${i + 1}`} className="shrink-0 text-destructive hover:text-destructive" onClick={() => update({ photos: rec.photos.filter((x) => x.id !== ph.id) })}>
                      <Trash2 />
                    </Button>
                  </div>
                );
              }}
            />
          </Card>
        );
      default:
        return (
          <>
            <Card title="Final check">
              {errors.length === 0 && warnings.length === 0 && pdf.warnings.length === 0 && (
                <p className="flex items-center gap-2 text-sm font-medium text-success">
                  <CheckCircle2 className="size-4" /> Everything is filled in. The NCR is ready to export.
                </p>
              )}
              <ul className="space-y-1.5">
                {[...errors, ...warnings].map((i) => (
                  <li key={i.message} className="flex items-start gap-2 text-sm">
                    {i.level === "error" ? <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />}
                    <span className="min-w-0 flex-1">{i.message}</span>
                    <button type="button" className="shrink-0 text-xs font-medium text-primary hover:underline" onClick={() => setStep(i.step)}>
                      Fix in “{STEPS[i.step]}”
                    </button>
                  </li>
                ))}
                {pdf.warnings.map((w) => (
                  <li key={w} className="flex items-start gap-2 text-sm">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                    <span className="min-w-0 flex-1">{w}</span>
                    <button type="button" className="shrink-0 text-xs font-medium text-primary hover:underline" onClick={() => setStep(6)}>
                      Fix in “Photographs”
                    </button>
                  </li>
                ))}
              </ul>
              {errors.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  Items marked in red must be completed before the PDF can be generated.
                </p>
              )}
            </Card>
            <Card title="Export">
              <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                <div>Document Number: <span className="font-mono font-semibold">{docNumber(rec)}</span></div>
                <div>NC No: <span className="font-mono font-semibold">{rec.ncNo || "—"}</span></div>
                <div>Pages: <span className="font-semibold">{pdf.pages || "—"}</span></div>
                <div>Photographs: <span className="font-semibold">{rec.photos.length}</span></div>
              </div>
              <Button size="lg" className="w-full text-base" disabled={!pdfReady || errors.length > 0} onClick={download}>
                {pdf.busy ? <Loader2 className="animate-spin" /> : <Download />} Generate PDF
              </Button>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Button variant="outline" disabled={!pdfReady} onClick={() => pdf.bytes && openBlob(pdfBlob(pdf.bytes))}>
                  <ExternalLink /> Preview PDF
                </Button>
                <Button variant="outline" disabled={!pdfReady || errors.length > 0} onClick={() => pdf.bytes && printBlob(pdfBlob(pdf.bytes))}>
                  <Printer /> Print PDF
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void commit({ status: errors.length ? "draft" : "completed" }, errors.length ? "Saved as draft" : "Saved").then(() => toast.success(errors.length ? "Saved as draft" : "NCR saved"))}
                >
                  <Save /> Save NCR
                </Button>
                <Button variant="outline" onClick={() => setStep(0)}>
                  <RotateCcw /> Edit
                </Button>
              </div>
            </Card>
          </>
        );
    }
  };

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate font-mono text-xl font-bold tracking-tight">{docNumber(rec)}</h1>
            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase text-secondary-foreground">
              {rec.status === "completed" ? "Completed" : "Draft"}
            </span>
            <span className="text-xs text-muted-foreground" data-testid="save-state">
              {saveState === "saving" ? "Saving…" : "All changes saved"}
            </span>
          </div>
          <p className="truncate text-sm text-muted-foreground">
            {rec.projectName} — {rec.projectLocation}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {prev ? (
            <Button asChild variant="outline" size="sm">
              <Link to="/ncr/$id" params={{ id: prev.id }} aria-label={`Previous NCR ${docNumber(prev)}`}>
                <ChevronLeft /> {prev.docSeq}
              </Link>
            </Button>
          ) : null}
          {next ? (
            <Button asChild variant="outline" size="sm">
              <Link to="/ncr/$id" params={{ id: next.id }} aria-label={`Next NCR ${docNumber(next)}`}>
                {next.docSeq} <ChevronRight />
              </Link>
            </Button>
          ) : null}
          <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setShowPreview((v) => !v)}>
            {showPreview ? "Show form" : "Show preview"}
          </Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] xl:grid-cols-[minmax(0,1fr)_minmax(0,540px)]">
        <div className={`min-w-0 space-y-4 ${showPreview ? "hidden lg:block" : ""}`}>
          <nav aria-label="Form steps" className="rounded-lg border border-border bg-card p-3 shadow-panel">
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Step {step + 1} of {STEPS.length}
              </span>
              <span className="font-medium text-foreground">{STEPS[step]}</span>
            </div>
            <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
            </div>
            <ol className="flex gap-1 overflow-x-auto pb-1">
              {STEPS.map((s, i) => {
                const bad = issues.some((x) => x.step === i && x.level === "error");
                return (
                  <li key={s} className="shrink-0">
                    <button
                      type="button"
                      aria-current={i === step ? "step" : undefined}
                      onClick={() => setStep(i)}
                      className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium ${i === step ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"}`}
                    >
                      <span className={`flex size-4 items-center justify-center rounded-full text-[10px] ${i === step ? "bg-primary-foreground text-primary" : bad ? "bg-destructive text-destructive-foreground" : "bg-secondary text-secondary-foreground"}`}>
                        {i + 1}
                      </span>
                      {s}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          {stepBody()}

          <div className="flex justify-between gap-2">
            <Button variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>
              <ArrowLeft /> Back
            </Button>
            {step < STEPS.length - 1 ? (
              <Button onClick={() => setStep(step + 1)}>
                Next <ArrowRight />
              </Button>
            ) : (
              <Button asChild variant="secondary">
                <Link to="/">Back to dashboard</Link>
              </Button>
            )}
          </div>
        </div>

        <aside className={`min-w-0 ${showPreview ? "" : "hidden lg:block"}`}>
          <div className="lg:sticky lg:top-20">
            <PdfPreview pdf={pdf} />
          </div>
        </aside>
      </div>

      <ProjectDialog open={projectOpen} onOpenChange={setProjectOpen} onAdded={(n, l) => update({ projectName: n, projectLocation: l })} />
      <ReuseDialog
        open={reuseOpen}
        onOpenChange={setReuseOpen}
        target={rec}
        onApply={(nextRec) => {
          dirty.current = true;
          setRec(nextRec);
        }}
      />
    </div>
  );
}
