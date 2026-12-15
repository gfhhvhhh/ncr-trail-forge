import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SECTIONS,
  affectedText,
  copySections,
  docNumber,
  findDuplicates,
  nextSeq,
  type SectionKey,
} from "@/lib/ncr/logic";
import { addProject, saveRecord, useNcrStore } from "@/lib/ncr/store";
import { DISPOSITIONS, RISKS, newRecord, type NcrRecord } from "@/lib/ncr/types";

export function ProjectDialog(p: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onAdded?: (name: string, location: string) => void;
}) {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const { meta } = useNcrStore();
  useEffect(() => {
    if (p.open) {
      setName("");
      setLocation("");
    }
  }, [p.open]);
  return (
    <Dialog open={p.open} onOpenChange={p.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add New Project</DialogTitle>
          <DialogDescription>
            Saved projects appear in the project dropdowns when you create an NCR.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            void addProject(name, location).then(() => {
              toast.success("Project saved");
              p.onAdded?.(name.trim(), location.trim());
              p.onOpenChange(false);
            });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="np-name">Project Name</Label>
            <Input id="np-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="np-loc">Location</Label>
            <Input id="np-loc" value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
            <div className="mb-1 font-medium text-foreground">Saved projects</div>
            <ul className="space-y-0.5">
              {meta.projects.map((pr) => (
                <li key={pr.id}>
                  {pr.name} {pr.location && <>— {pr.location}</>}
                </li>
              ))}
            </ul>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => p.onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              Save Project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SectionChecks(p: { value: SectionKey[]; onChange: (v: SectionKey[]) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {SECTIONS.map((s) => (
        <label key={s.key} className="flex items-start gap-2 text-sm">
          <Checkbox
            className="mt-0.5"
            checked={p.value.includes(s.key)}
            onCheckedChange={(c) =>
              p.onChange(c ? [...p.value, s.key] : p.value.filter((k) => k !== s.key))
            }
          />
          <span>{s.label}</span>
        </label>
      ))}
    </div>
  );
}

/** Duplicate an NCR into a new document number, copying only the chosen parts. */
export function DuplicateDialog(p: { source: NcrRecord | null; onClose: () => void }) {
  const { records, meta } = useNcrStore();
  const navigate = useNavigate();
  const [seq, setSeq] = useState("");
  const [sections, setSections] = useState<SectionKey[]>([]);
  const src = p.source;
  useEffect(() => {
    if (!src) return;
    setSeq(nextSeq(records, src.docPrefix, src.docSeq));
    setSections(SECTIONS.map((s) => s.key).filter((k) => k !== "photos"));
    // only when a new source is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src?.id]);
  const number = src ? `${src.docPrefix}${seq.trim()}` : "";
  const clash = src ? findDuplicates(records, number).length > 0 : false;
  return (
    <Dialog open={src !== null} onOpenChange={(o) => !o && p.onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Duplicate {src ? docNumber(src) : ""}</DialogTitle>
          <DialogDescription>
            Choose what to reuse in the new NCR. Its NC No and NC Date start empty.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="dup-seq">New document number</Label>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm text-muted-foreground">{src?.docPrefix}</span>
              <Input
                id="dup-seq"
                className="w-28 font-mono"
                value={seq}
                onChange={(e) => setSeq(e.target.value)}
              />
            </div>
            {clash && (
              <p className="text-sm text-destructive">{number} already exists. Choose another number.</p>
            )}
          </div>
          <div>
            <div className="mb-2 text-sm font-medium">Copy into the new NCR</div>
            <SectionChecks value={sections} onChange={setSections} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={p.onClose}>
            Cancel
          </Button>
          <Button
            disabled={!seq.trim() || clash}
            onClick={() => {
              if (!src) return;
              const fresh = newRecord(meta, {
                docPrefix: src.docPrefix,
                docSeq: seq.trim(),
                issue: src.issue,
                rev: src.rev,
                docDate: src.docDate,
                problems: [],
              });
              const rec = copySections(src, fresh, sections);
              rec.history = [
                { at: rec.createdAt, action: `Created as a copy of ${docNumber(src)}` },
              ];
              void saveRecord(rec).then(() => {
                p.onClose();
                toast.success(`${docNumber(rec)} created`);
                void navigate({ to: "/ncr/$id", params: { id: rec.id } });
              });
            }}
          >
            Create duplicate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Pull chosen parts of an earlier NCR into the one being edited. */
export function ReuseDialog(p: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  target: NcrRecord;
  onApply: (next: NcrRecord) => void;
}) {
  const { records } = useNcrStore();
  const [q, setQ] = useState("");
  const [srcId, setSrcId] = useState<string | null>(null);
  const [sections, setSections] = useState<SectionKey[]>(["details"]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return records
      .filter((r) => r.id !== p.target.id)
      .filter(
        (r) =>
          !s ||
          [docNumber(r), r.ncNo, r.projectName, r.workActivity, r.drawingNo, r.location]
            .join(" ")
            .toLowerCase()
            .includes(s),
      )
      .sort((a, b) => docNumber(a).localeCompare(docNumber(b)));
  }, [records, q, p.target.id]);
  const src = records.find((r) => r.id === srcId) ?? null;
  return (
    <Dialog open={p.open} onOpenChange={p.onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Reuse information from an earlier NCR</DialogTitle>
          <DialogDescription>
            Only the parts you tick are copied. Problems and photographs are never copied unless you
            tick them.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Input
            placeholder="Search by document number, drawing number, location…"
            aria-label="Search earlier NCRs"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <ul className="max-h-48 space-y-1 overflow-auto rounded-md border border-border p-1">
            {list.length === 0 && (
              <li className="p-3 text-sm text-muted-foreground">No other NCR records found.</li>
            )}
            {list.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setSrcId(r.id)}
                  className={`w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent ${srcId === r.id ? "bg-accent font-medium" : ""}`}
                >
                  <span className="font-mono">{docNumber(r)}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {r.drawingNo || "no drawing"} · {r.location || "no location"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <SectionChecks value={sections} onChange={setSections} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => p.onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!src || sections.length === 0}
            onClick={() => {
              if (!src) return;
              p.onApply(copySections(src, p.target, sections));
              toast.success(`Copied from ${docNumber(src)}`);
              p.onOpenChange(false);
            }}
          >
            Copy selected
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Row(p: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-2 border-b border-border py-1.5 text-sm last:border-0">
      <dt className="text-muted-foreground">{p.label}</dt>
      <dd className="min-w-0 break-words font-medium">{p.value || "—"}</dd>
    </div>
  );
}

export function ViewDialog(p: {
  record: NcrRecord | null;
  onClose: () => void;
  onDuplicate: (r: NcrRecord) => void;
  onExport: (r: NcrRecord) => void;
}) {
  const navigate = useNavigate();
  const r = p.record;
  return (
    <Dialog open={r !== null} onOpenChange={(o) => !o && p.onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-auto">
        {r && (
          <>
            <DialogHeader>
              <DialogTitle className="font-mono">{docNumber(r)}</DialogTitle>
              <DialogDescription>
                {r.status === "completed" ? "Completed NCR" : "Draft NCR"} · last saved{" "}
                {new Date(r.updatedAt).toLocaleString()}
              </DialogDescription>
            </DialogHeader>
            <dl>
              <Row label="Project" value={`${r.projectName} — ${r.projectLocation}`} />
              <Row label="NC No / NC Date" value={`${r.ncNo || "—"} / ${r.ncDate || "—"}`} />
              <Row label="Work Activity" value={r.workActivity} />
              <Row label="Contractor / Vendor" value={r.contractor} />
              <Row label="Risk Level" value={RISKS.find((k) => k.key === r.risk)?.label ?? ""} />
              <Row label="DRAW No" value={r.drawingNo} />
              <Row label="Location" value={r.location} />
              <Row label="Affected Locations" value={affectedText(r)} />
              <Row
                label="Problems"
                value={r.problems
                  .filter((x) => x.text.trim())
                  .map((x, i) => `${i + 1}. ${x.text.trim()}`)
                  .join("  ")}
              />
              <Row
                label="Disposition"
                value={DISPOSITIONS.filter((d) => r.dispositions.includes(d.key))
                  .map((d) => (d.key === "others" && r.othersText ? `Others: ${r.othersText}` : d.label))
                  .join(", ")}
              />
              <Row label="Raised by" value={`${r.raisedBy} (${r.department}) · ${r.ncrStatus}`} />
              <Row label="Photographs" value={String(r.photos.length)} />
            </dl>
            <div>
              <div className="mb-1 text-sm font-semibold">Record history</div>
              <ul className="max-h-32 space-y-0.5 overflow-auto rounded-md bg-muted p-2 text-xs">
                {[...r.history].reverse().map((h, i) => (
                  <li key={`${h.at}-${i}`}>
                    <span className="text-muted-foreground">{new Date(h.at).toLocaleString()}</span>{" "}
                    — {h.action}
                  </li>
                ))}
              </ul>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => p.onDuplicate(r)}>
                Duplicate / reuse
              </Button>
              <Button variant="outline" onClick={() => p.onExport(r)}>
                Export PDF
              </Button>
              <Button
                onClick={() => {
                  p.onClose();
                  void navigate({ to: "/ncr/$id", params: { id: r.id } });
                }}
              >
                Edit
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
