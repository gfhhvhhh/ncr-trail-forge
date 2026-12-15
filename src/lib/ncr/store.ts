// In-memory copy of the saved data, kept in sync with storage.ts.
import { useSyncExternalStore } from "react";

import { loadAll, putMeta, putRecord, removeRecord } from "./storage";
import { emptyMeta, uid, type ListKey, type Meta, type NcrRecord, type Project } from "./types";

interface State {
  ready: boolean;
  records: NcrRecord[];
  meta: Meta;
}

const SERVER_STATE: State = { ready: false, records: [], meta: emptyMeta() };
let state: State = SERVER_STATE;
let started = false;
const listeners = new Set<() => void>();

function emit(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

export function initStore() {
  if (started) return;
  started = true;
  loadAll()
    .then(({ records, meta }) => emit({ ready: true, records, meta }))
    .catch((e: unknown) => {
      console.error("Could not load saved NCR data", e);
      emit({ ready: true, records: [], meta: emptyMeta() });
    });
}

export function useNcrStore(): State {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => SERVER_STATE,
  );
}

export function getState(): State {
  return state;
}

export async function saveRecord(r: NcrRecord, historyAction?: string): Promise<NcrRecord> {
  const now = new Date().toISOString();
  const rec: NcrRecord = {
    ...r,
    updatedAt: now,
    history: historyAction
      ? [...r.history, { at: now, action: historyAction }].slice(-60)
      : r.history,
  };
  const exists = state.records.some((x) => x.id === rec.id);
  emit({
    ...state,
    records: exists ? state.records.map((x) => (x.id === rec.id ? rec : x)) : [...state.records, rec],
  });
  await putRecord(rec);
  return rec;
}

export async function deleteRecord(id: string): Promise<void> {
  emit({ ...state, records: state.records.filter((x) => x.id !== id) });
  await removeRecord(id);
}

export async function saveMeta(meta: Meta): Promise<void> {
  emit({ ...state, meta });
  await putMeta(meta);
}

export async function addProject(name: string, location: string): Promise<Project | null> {
  const n = name.trim();
  if (!n) return null;
  const l = location.trim();
  const found = state.meta.projects.find(
    (p) => p.name.toLowerCase() === n.toLowerCase() && p.location.toLowerCase() === l.toLowerCase(),
  );
  if (found) return found;
  const p: Project = { id: uid(), name: n, location: l };
  await saveMeta({ ...state.meta, projects: [...state.meta.projects, p] });
  return p;
}

export async function addToList(key: ListKey, value: string): Promise<void> {
  const v = value.trim();
  if (!v) return;
  const cur = state.meta.lists[key];
  if (cur.some((x) => x.toLowerCase() === v.toLowerCase())) return;
  await saveMeta({ ...state.meta, lists: { ...state.meta.lists, [key]: [...cur, v] } });
}

export interface Backup {
  app: "mrpl-grpl-ncr";
  version: 1;
  exportedAt: string;
  records: NcrRecord[];
  meta: Meta;
}

export function makeBackup(): Backup {
  return {
    app: "mrpl-grpl-ncr",
    version: 1,
    exportedAt: new Date().toISOString(),
    records: state.records,
    meta: state.meta,
  };
}

/** Restores a backup: records with the same id are replaced, the rest are kept. */
export async function restoreBackup(raw: unknown): Promise<number> {
  const b = raw as Partial<Backup> | null;
  if (!b || b.app !== "mrpl-grpl-ncr" || !Array.isArray(b.records)) {
    throw new Error("This file is not an NCR backup.");
  }
  const incoming = b.records.filter((r) => r && typeof r.id === "string");
  const ids = new Set(incoming.map((r) => r.id));
  const records = [...state.records.filter((r) => !ids.has(r.id)), ...incoming];
  const base = emptyMeta();
  const meta: Meta = b.meta
    ? {
        projects: b.meta.projects?.length ? b.meta.projects : state.meta.projects,
        lists: { ...base.lists, ...state.meta.lists, ...(b.meta.lists ?? {}) },
        defaults: { ...state.meta.defaults, ...(b.meta.defaults ?? {}) },
      }
    : state.meta;
  emit({ ...state, records, meta });
  await Promise.all([...incoming.map((r) => putRecord(r)), putMeta(meta)]);
  return incoming.length;
}
