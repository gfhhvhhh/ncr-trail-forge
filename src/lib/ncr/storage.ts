// The only module that reads and writes saved data. It keeps everything in the
// browser (IndexedDB); swap these functions to move the data to a backend later.
import { del, entries, get, set } from "idb-keyval";

import { emptyMeta, type Meta, type NcrRecord } from "./types";

const REC = "ncr:rec:";
const META = "ncr:meta";

export async function loadAll(): Promise<{ records: NcrRecord[]; meta: Meta }> {
  const all = await entries<string, unknown>();
  const records: NcrRecord[] = [];
  for (const [k, v] of all) {
    if (typeof k === "string" && k.startsWith(REC)) records.push(v as NcrRecord);
  }
  const saved = await get<Partial<Meta>>(META);
  const base = emptyMeta();
  const meta: Meta = {
    projects: saved?.projects?.length ? saved.projects : base.projects,
    lists: { ...base.lists, ...(saved?.lists ?? {}) },
    defaults: { ...base.defaults, ...(saved?.defaults ?? {}) },
  };
  return { records, meta };
}

export function putRecord(r: NcrRecord): Promise<void> {
  return set(REC + r.id, r);
}

export function removeRecord(id: string): Promise<void> {
  return del(REC + id);
}

export function putMeta(m: Meta): Promise<void> {
  return set(META, m);
}
