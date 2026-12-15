import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, FolderPlus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { confirmAction } from "@/components/ncr/confirm";
import { ProjectDialog } from "@/components/ncr/dialogs";
import { SuggestInput } from "@/components/ncr/SuggestInput";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  collectSuggestions,
  docNumber,
  findDuplicates,
  lastUsedSeq,
  nextSeq,
  seqRange,
} from "@/lib/ncr/logic";
import { saveRecord, useNcrStore } from "@/lib/ncr/store";
import {
  DEFAULT_LOCATION,
  DEFAULT_PREFIX,
  DEFAULT_PROJECT,
  DEFAULT_SEQ,
  newRecord,
} from "@/lib/ncr/types";

export const Route = createFileRoute("/ncr/new")({
  head: () => ({
    meta: [
      { title: "Create New NCR — MRPL-GRPL NCR PDF Builder" },
      { name: "description", content: "Set the document number and project to start one or several NCRs." },
      { property: "og:title", content: "Create New NCR — MRPL-GRPL NCR PDF Builder" },
      { property: "og:description", content: "Set the document number and project to start one or several NCRs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewNcr,
});

function NewNcr() {
  const { ready, records, meta } = useNcrStore();
  const navigate = useNavigate();
  const [prefix, setPrefix] = useState(DEFAULT_PREFIX);
  const [seq, setSeq] = useState(DEFAULT_SEQ);
  const [multi, setMulti] = useState(false);
  const [endSeq, setEndSeq] = useState("010");
  const [project, setProject] = useState(DEFAULT_PROJECT);
  const [location, setLocation] = useState(DEFAULT_LOCATION);
  const [copyProject, setCopyProject] = useState(true);
  const [projectOpen, setProjectOpen] = useState(false);
  const [seeded, setSeeded] = useState(false);

  // Suggest the next free number once saved records are loaded; the user can still change it.
  useEffect(() => {
    if (!ready || seeded) return;
    setSeeded(true);
    setSeq(nextSeq(records, DEFAULT_PREFIX, DEFAULT_SEQ));
  }, [ready, seeded, records]);

  const sug = useMemo(() => collectSuggestions(records, meta), [records, meta]);
  const last = lastUsedSeq(records, prefix);
  const usedSeqs = useMemo(
    () =>
      records
        .filter((r) => r.docPrefix === prefix)
        .map((r) => r.docSeq)
        .sort(),
    [records, prefix],
  );
  const range = multi ? seqRange(seq, endSeq) : [seq.trim()];
  const valid = prefix.trim() !== "" && seq.trim() !== "" && range.length > 0 && project.trim() !== "";

  const create = async () => {
    let seqs = range;
    const clashes = seqs.filter((s) => findDuplicates(records, `${prefix}${s}`).length > 0);
    if (clashes.length && !multi) {
      const existing = findDuplicates(records, `${prefix}${seqs[0] ?? ""}`)[0];
      const open = await confirmAction({
        title: `${prefix}${seqs[0] ?? ""} already exists`,
        description:
          "An NCR with this document number is already saved. It will not be overwritten. Open the existing NCR to edit it, or go back and choose another number.",
        confirmLabel: "Open existing NCR",
        cancelLabel: "Choose another number",
      });
      if (open && existing) void navigate({ to: "/ncr/$id", params: { id: existing.id } });
      return;
    }
    if (clashes.length) {
      const ok = await confirmAction({
        title: "Some document numbers already exist",
        description: `Already saved: ${clashes.map((s) => prefix + s).join(", ")}.\nThese will be skipped and the existing records kept unchanged. The other ${seqs.length - clashes.length} NCR documents will be created.`,
        confirmLabel: "Skip existing and create the rest",
      });
      if (!ok) return;
      seqs = seqs.filter((s) => !clashes.includes(s));
      if (!seqs.length) {
        toast.info("Every number in this range already exists.");
        return;
      }
    }
    const created = [];
    for (const [i, s] of seqs.entries()) {
      const shared = i === 0 || copyProject;
      const rec = newRecord(meta, {
        docPrefix: prefix,
        docSeq: s,
        projectName: shared ? project.trim() : "",
        projectLocation: shared ? location.trim() : "",
      });
      created.push(await saveRecord(rec));
    }
    const first = created[0];
    if (!first) return;
    toast.success(
      created.length === 1
        ? `${docNumber(first)} created`
        : `${created.length} NCR documents created (${docNumber(first)} to ${docNumber(created[created.length - 1] ?? first)})`,
    );
    void navigate({ to: "/ncr/$id", params: { id: first.id } });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Create New NCR</h1>
        <p className="text-sm text-muted-foreground">
          Step 1 — set the document number and project. The NC number is entered separately later.
        </p>
      </div>

      <section className="space-y-4 rounded-lg border border-border bg-card p-5 shadow-panel">
        <h2 className="text-base font-semibold">Document Information</h2>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
          <div className="space-y-1.5">
            <Label htmlFor="doc-prefix">Document number prefix</Label>
            <Input id="doc-prefix" className="font-mono" value={prefix} onChange={(e) => setPrefix(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-seq">{multi ? "Starting number" : "Number"}</Label>
            <Input id="doc-seq" className="font-mono" value={seq} onChange={(e) => setSeq(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="text-muted-foreground">
            Last used number:{" "}
            <span className="font-mono font-medium text-foreground">{last ? `${prefix}${last}` : "none yet"}</span>
          </span>
          {last && (
            <Button variant="outline" size="sm" onClick={() => setSeq(nextSeq(records, prefix, DEFAULT_SEQ))}>
              Use next number
            </Button>
          )}
          {usedSeqs.length > 0 && (
            <label className="flex items-center gap-2">
              <span className="text-muted-foreground">Pick a used number:</span>
              <select
                aria-label="Select a previously used number"
                className="h-8 rounded-md border border-input bg-card px-2 font-mono text-sm"
                value=""
                onChange={(e) => e.target.value && setSeq(e.target.value)}
              >
                <option value="">Select…</option>
                {usedSeqs.map((s, i) => (
                  <option key={`${s}-${i}`} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {[
            { v: false, t: "Single NCR", d: "Create one NCR document." },
            { v: true, t: "Generate Multiple", d: "Create a run of sequential NCR documents." },
          ].map((o) => (
            <button
              key={o.t}
              type="button"
              aria-pressed={multi === o.v}
              onClick={() => setMulti(o.v)}
              className={`rounded-md border p-3 text-left ${multi === o.v ? "border-primary bg-accent ring-1 ring-primary" : "border-border hover:bg-muted"}`}
            >
              <div className="text-sm font-semibold">{o.t}</div>
              <div className="text-xs text-muted-foreground">{o.d}</div>
            </button>
          ))}
        </div>

        {multi && (
          <div className="space-y-3 rounded-md bg-muted p-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="doc-end">Ending number</Label>
                <Input id="doc-end" className="w-28 bg-card font-mono" value={endSeq} onChange={(e) => setEndSeq(e.target.value)} />
              </div>
              <p className="pb-2 text-sm" data-testid="range-summary">
                {range.length > 0 ? (
                  <>
                    Start {seq}, End {endSeq} = <strong>{range.length} NCR documents</strong>
                  </>
                ) : (
                  <span className="text-destructive">The ending number must not be lower than the starting number.</span>
                )}
              </p>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <Checkbox className="mt-0.5" checked={copyProject} onCheckedChange={(c) => setCopyProject(c === true)} />
              <span>
                Copy the project name and location into all documents
                <span className="block text-xs text-muted-foreground">
                  Problems, photographs, NC numbers, dates and risk levels are never copied — each
                  NCR is filled in on its own.
                </span>
              </span>
            </label>
          </div>
        )}

        <p className="rounded-md border border-dashed border-border p-3 text-sm">
          Will create:{" "}
          <span className="font-mono font-medium">
            {range.length === 0
              ? "—"
              : range.length <= 4
                ? range.map((s) => prefix + s).join(", ")
                : `${prefix}${range[0] ?? ""} … ${prefix}${range[range.length - 1] ?? ""}`}
          </span>
        </p>
      </section>

      <section className="space-y-4 rounded-lg border border-border bg-card p-5 shadow-panel">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Project Information</h2>
          <Button variant="outline" size="sm" onClick={() => setProjectOpen(true)}>
            <FolderPlus /> Add New
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="proj-name">Project Name</Label>
            <SuggestInput
              id="proj-name"
              label="Project Name"
              value={project}
              onChange={setProject}
              options={sug.projectName}
              onPick={(v) => {
                const p = meta.projects.find((x) => x.name === v);
                if (p?.location && !location.trim()) setLocation(p.location);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="proj-loc">Location</Label>
            <SuggestInput id="proj-loc" label="Project Location" value={location} onChange={setLocation} options={sug.projectLocation} />
          </div>
        </div>
      </section>

      <div className="flex justify-between gap-2">
        <Button asChild variant="outline">
          <Link to="/">Cancel</Link>
        </Button>
        <Button size="lg" disabled={!valid || !ready} onClick={() => void create()}>
          {multi ? `Create ${range.length} NCR documents` : "Continue"} <ArrowRight />
        </Button>
      </div>

      <ProjectDialog
        open={projectOpen}
        onOpenChange={setProjectOpen}
        onAdded={(n, l) => {
          setProject(n);
          setLocation(l);
        }}
      />
    </div>
  );
}
