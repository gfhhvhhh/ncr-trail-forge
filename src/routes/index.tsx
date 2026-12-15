import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Copy,
  DatabaseBackup,
  Eye,
  FileDown,
  FilePlus2,
  FolderPlus,
  Pencil,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { confirmAction } from "@/components/ncr/confirm";
import { DuplicateDialog, ProjectDialog, ViewDialog } from "@/components/ncr/dialogs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { downloadBlob, pdfBlob, renderRecord, zipRecords } from "@/lib/ncr/export";
import { docNumber, fileName } from "@/lib/ncr/logic";
import { deleteRecord, makeBackup, restoreBackup, saveRecord, useNcrStore } from "@/lib/ncr/store";
import { RISKS, type NcrRecord } from "@/lib/ncr/types";

type SortKey = "doc" | "nc" | "project" | "activity" | "ncDate" | "risk" | "created";
const SORT_KEYS: SortKey[] = ["doc", "nc", "project", "activity", "ncDate", "risk", "created"];

interface DashSearch {
  q?: string;
  risk?: string;
  status?: string;
  project?: string;
  sort?: SortKey;
  dir?: "asc" | "desc";
}

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): DashSearch => {
    const out: DashSearch = {};
    const str = (k: string) => (typeof s[k] === "string" && s[k] !== "" ? (s[k] as string) : null);
    const q = str("q");
    if (q) out.q = q;
    const risk = str("risk");
    if (risk) out.risk = risk;
    const status = str("status");
    if (status) out.status = status;
    const project = str("project");
    if (project) out.project = project;
    const sort = str("sort");
    if (sort && (SORT_KEYS as string[]).includes(sort)) out.sort = sort as SortKey;
    if (s["dir"] === "asc" || s["dir"] === "desc") out.dir = s["dir"];
    return out;
  },
  head: () => ({
    meta: [
      { title: "Dashboard — MRPL-GRPL NCR PDF Builder" },
      {
        name: "description",
        content: "All NCR records: search, edit, duplicate and export Non-Conformance Reports as PDF.",
      },
      { property: "og:title", content: "Dashboard — MRPL-GRPL NCR PDF Builder" },
      {
        property: "og:description",
        content: "All NCR records: search, edit, duplicate and export Non-Conformance Reports as PDF.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

const RISK_ORDER: Record<string, number> = { "": 0, LOW: 1, MEDIUM: 2, HIGH: 3 };

function sortValue(r: NcrRecord, k: SortKey): string | number {
  switch (k) {
    case "doc":
      return docNumber(r).toLowerCase();
    case "nc":
      return r.ncNo.toLowerCase();
    case "project":
      return r.projectName.toLowerCase();
    case "activity":
      return r.workActivity.toLowerCase();
    case "ncDate": {
      const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(r.ncDate.trim());
      return m ? `${m[3]}${(m[2] ?? "").padStart(2, "0")}${(m[1] ?? "").padStart(2, "0")}` : r.ncDate;
    }
    case "risk":
      return RISK_ORDER[r.risk] ?? 0;
    case "created":
      return r.createdAt;
  }
}

function RiskBadge({ risk }: { risk: NcrRecord["risk"] }) {
  if (!risk) return <span className="text-muted-foreground">—</span>;
  const cls =
    risk === "HIGH"
      ? "bg-destructive/10 text-destructive"
      : risk === "MEDIUM"
        ? "bg-warning/15 text-warning"
        : "bg-success/15 text-success";
  return (
    <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${cls}`}>
      {RISKS.find((k) => k.key === risk)?.label}
    </span>
  );
}

const selectCls =
  "h-9 rounded-md border border-input bg-card px-2 text-sm shadow-xs outline-hidden focus-visible:ring-2 focus-visible:ring-ring/40";

function Dashboard() {
  const { ready, records, meta } = useNcrStore();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [selected, setSelected] = useState<string[]>([]);
  const [projectOpen, setProjectOpen] = useState(false);
  const [dup, setDup] = useState<NcrRecord | null>(null);
  const [view, setView] = useState<NcrRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const setSearch = (patch: DashSearch) =>
    void navigate({
      to: ".",
      search: (prev) => {
        const next: Record<string, unknown> = { ...prev, ...patch };
        for (const k of Object.keys(next)) if (!next[k]) delete next[k];
        return next as DashSearch;
      },
      replace: true,
    });

  const sort = search.sort ?? "created";
  const dir = search.dir ?? (search.sort ? "asc" : "desc");
  const projects = useMemo(
    () => [...new Set(records.map((r) => r.projectName).filter(Boolean))].sort(),
    [records],
  );

  const rows = useMemo(() => {
    const q = (search.q ?? "").trim().toLowerCase();
    const list = records.filter((r) => {
      if (search.risk && r.risk !== search.risk) return false;
      if (search.status && r.status !== search.status) return false;
      if (search.project && r.projectName !== search.project) return false;
      if (!q) return true;
      return [
        docNumber(r),
        r.ncNo,
        r.projectName,
        r.projectLocation,
        r.workActivity,
        r.contractor,
        r.drawingNo,
        r.location,
        r.rowNos.join(" "),
        r.tableNo,
        r.columnPostNo,
        r.raisedBy,
        r.ncDate,
        r.problems.map((p) => p.text).join(" "),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    const m = dir === "asc" ? 1 : -1;
    return list.sort((a, b) => {
      const va = sortValue(a, sort);
      const vb = sortValue(b, sort);
      return (va < vb ? -1 : va > vb ? 1 : 0) * m;
    });
  }, [records, search.q, search.risk, search.status, search.project, sort, dir]);

  const exportPdf = async (r: NcrRecord) => {
    setBusy(true);
    try {
      const { bytes, warnings } = await renderRecord(r);
      downloadBlob(pdfBlob(bytes), fileName(r));
      await saveRecord(r, "PDF exported");
      if (warnings.length) toast.warning(warnings[0] ?? "");
      else toast.success(`${fileName(r)} downloaded`);
    } catch {
      toast.error("The PDF could not be generated.");
    } finally {
      setBusy(false);
    }
  };

  const exportZip = async () => {
    const list = rows.filter((r) => selected.includes(r.id));
    if (!list.length) return;
    setBusy(true);
    try {
      downloadBlob(await zipRecords(list), "MRPL-GRPL-NCR-PDFs.zip");
      toast.success(`${list.length} PDFs downloaded as ZIP`);
    } catch {
      toast.error("The ZIP file could not be created.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: NcrRecord) => {
    const ok = await confirmAction({
      title: `Delete ${docNumber(r)}?`,
      description: "This NCR record and its photographs will be permanently removed from this browser.",
      confirmLabel: "Delete record",
      destructive: true,
    });
    if (!ok) return;
    await deleteRecord(r.id);
    setSelected((s) => s.filter((id) => id !== r.id));
    toast.success(`${docNumber(r)} deleted`);
  };

  const backup = () => {
    const blob = new Blob([JSON.stringify(makeBackup())], { type: "application/json" });
    downloadBlob(blob, `ncr-backup-${new Date().toISOString().slice(0, 10)}.json`);
  };

  const restore = async (file: File) => {
    try {
      const data: unknown = JSON.parse(await file.text());
      const ok = await confirmAction({
        title: "Restore backup?",
        description:
          "Records in the backup replace records with the same identity. Other records stay as they are.",
        confirmLabel: "Restore",
      });
      if (!ok) return;
      const n = await restoreBackup(data);
      toast.success(`${n} NCR records restored`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The backup could not be read.");
    }
  };

  const Th = ({ k, children }: { k: SortKey; children: string }) => (
    <th className="px-3 py-2 text-left font-semibold" aria-sort={sort === k ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        className="inline-flex items-center gap-1 whitespace-nowrap hover:text-primary"
        onClick={() => setSearch({ sort: k, dir: sort === k && dir === "asc" ? "desc" : "asc" })}
      >
        {children}
        {sort === k ? (
          dir === "asc" ? (
            <ArrowUp className="size-3.5" />
          ) : (
            <ArrowDown className="size-3.5" />
          )
        ) : (
          <ArrowUpDown className="size-3.5 opacity-40" />
        )}
      </button>
    </th>
  );

  const stats = [
    { label: "All NCR Records", value: records.length },
    { label: "Drafts", value: records.filter((r) => r.status === "draft").length },
    { label: "Completed", value: records.filter((r) => r.status === "completed").length },
    { label: "High risk", value: records.filter((r) => r.risk === "HIGH").length },
  ];
  const allSelected = rows.length > 0 && rows.every((r) => selected.includes(r.id));

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">NCR Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Create, search, edit and export Non-Conformance Reports in the MRPL-GRPL format.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/ncr/new">
              <FilePlus2 /> Create New NCR
            </Link>
          </Button>
          <Button variant="outline" onClick={() => setProjectOpen(true)}>
            <FolderPlus /> Add New Project
          </Button>
          <Button variant="outline" onClick={backup}>
            <DatabaseBackup /> Backup
          </Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload /> Restore
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Restore backup file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void restore(f);
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border border-border bg-card p-4 shadow-panel">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {s.label}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{ready ? s.value : "–"}</div>
          </div>
        ))}
      </div>

      <section className="rounded-lg border border-border bg-card shadow-panel">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Search NCR: document no, NC no, drawing no, location, activity…"
              aria-label="Search NCR"
              value={search.q ?? ""}
              onChange={(e) => setSearch({ q: e.target.value })}
            />
          </div>
          <select
            aria-label="Filter by risk level"
            className={selectCls}
            value={search.risk ?? ""}
            onChange={(e) => setSearch({ risk: e.target.value })}
          >
            <option value="">All risk levels</option>
            {RISKS.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            className={selectCls}
            value={search.status ?? ""}
            onChange={(e) => setSearch({ status: e.target.value })}
          >
            <option value="">Drafts & completed</option>
            <option value="draft">Drafts</option>
            <option value="completed">Completed</option>
          </select>
          <select
            aria-label="Filter by project"
            className={`${selectCls} max-w-56`}
            value={search.project ?? ""}
            onChange={(e) => setSearch({ project: e.target.value })}
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <Button
            variant="secondary"
            disabled={busy || !rows.some((r) => selected.includes(r.id))}
            onClick={() => void exportZip()}
          >
            <FileDown /> Download selected as ZIP
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-muted text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-2">
                  <Checkbox
                    aria-label="Select all records"
                    checked={allSelected}
                    onCheckedChange={(c) => setSelected(c ? rows.map((r) => r.id) : [])}
                  />
                </th>
                <Th k="doc">Document Number</Th>
                <Th k="nc">NC Number</Th>
                <Th k="project">Project Name</Th>
                <Th k="activity">Work Activity</Th>
                <Th k="ncDate">NC Date</Th>
                <Th k="risk">Risk Level</Th>
                <Th k="created">Created Date</Th>
                <th className="px-3 py-2 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!ready && (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-muted-foreground">
                    Loading saved records…
                  </td>
                </tr>
              )}
              {ready && rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-10 text-center">
                    <p className="font-medium">
                      {records.length === 0 ? "No NCR records yet" : "No records match your search"}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      {records.length === 0
                        ? "Create your first NCR to see it here."
                        : "Change the search text or filters."}
                    </p>
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border hover:bg-muted/50">
                  <td className="px-3 py-2">
                    <Checkbox
                      aria-label={`Select ${docNumber(r)}`}
                      checked={selected.includes(r.id)}
                      onCheckedChange={(c) =>
                        setSelected((s) => (c ? [...s, r.id] : s.filter((id) => id !== r.id)))
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      to="/ncr/$id"
                      params={{ id: r.id }}
                      className="whitespace-nowrap font-mono font-medium text-primary hover:underline"
                    >
                      {docNumber(r)}
                    </Link>
                    {r.status === "draft" && (
                      <span className="ml-2 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase text-secondary-foreground">
                        Draft
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono">{r.ncNo || "—"}</td>
                  <td className="max-w-56 truncate px-3 py-2" title={r.projectName}>
                    {r.projectName}
                  </td>
                  <td className="max-w-56 truncate px-3 py-2" title={r.workActivity}>
                    {r.workActivity || "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">{r.ncDate || "—"}</td>
                  <td className="px-3 py-2">
                    <RiskBadge risk={r.risk} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                    {new Date(r.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-0.5">
                      <Button variant="ghost" size="icon" className="size-8" aria-label={`View ${docNumber(r)}`} title="View" onClick={() => setView(r)}>
                        <Eye />
                      </Button>
                      <Button asChild variant="ghost" size="icon" className="size-8" title="Edit">
                        <Link to="/ncr/$id" params={{ id: r.id }} aria-label={`Edit ${docNumber(r)}`}>
                          <Pencil />
                        </Link>
                      </Button>
                      <Button variant="ghost" size="icon" className="size-8" aria-label={`Duplicate ${docNumber(r)}`} title="Duplicate" onClick={() => setDup(r)}>
                        <Copy />
                      </Button>
                      <Button variant="ghost" size="icon" className="size-8" aria-label={`Export PDF ${docNumber(r)}`} title="Export PDF" disabled={busy} onClick={() => void exportPdf(r)}>
                        <FileDown />
                      </Button>
                      <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" aria-label={`Delete ${docNumber(r)}`} title="Delete" onClick={() => void remove(r)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
          {rows.length} of {records.length} records · {meta.projects.length} saved projects · data is
          saved in this browser
        </div>
      </section>

      <ProjectDialog open={projectOpen} onOpenChange={setProjectOpen} />
      <DuplicateDialog source={dup} onClose={() => setDup(null)} />
      <ViewDialog
        record={view}
        onClose={() => setView(null)}
        onDuplicate={(r) => {
          setView(null);
          setDup(r);
        }}
        onExport={(r) => void exportPdf(r)}
      />
    </div>
  );
}
