// The only module that reads and writes saved data. It keeps everything in the
// browser (IndexedDB); swap these functions to move the data to a backend later.
import { del, entries, get, set } from "idb-keyval";

import {
  DEFAULT_CONTRACTOR,
  DEFAULT_WORK_ACTIVITY,
  emptyMeta,
  todayDate,
  type Meta,
  type NcrRecord,
} from "./types";

const REC = "ncr:rec:";
const META = "ncr:meta";
// Set once the drafts saved before these defaults existed have been filled in.
// Set once the drafts saved before the dates defaulted to today have been updated.
const DATES_FILLED = "ncr:flag:today-date-defaults";
const DEFAULTS_FILLED = "ncr:flag:activity-contractor-defaults";

export async function loadAll(): Promise<{ records: NcrRecord[]; meta: Meta }> {
  const all = await entries<string, unknown>();
  const records: NcrRecord[] = [];
  for (const [k, v] of all) {
    if (typeof k === "string" && k.startsWith(REC)) records.push(v as NcrRecord);
  }
  if (!(await get<boolean>(DEFAULTS_FILLED))) {
    for (const [i, r] of records.entries()) {
      if (r.status !== "draft" || (r.workActivity.trim() && r.contractor.trim())) continue;
      const filled: NcrRecord = {
        ...r,
        workActivity: r.workActivity.trim() ? r.workActivity : DEFAULT_WORK_ACTIVITY,
        contractor: r.contractor.trim() ? r.contractor : DEFAULT_CONTRACTOR,
      };
      records[i] = filled;
      await set(REC + r.id, filled);
    }
    await set(DEFAULTS_FILLED, true);
  }
  if (!(await get<boolean>(DATES_FILLED))) {
    for (const [i, r] of records.entries()) {
      const oldDocDate = r.docDate.trim() === "" || r.docDate.trim() === "05-09-2026";
      if (r.status !== "draft" || (!oldDocDate && r.ncDate.trim())) continue;
      const filled: NcrRecord = {
        ...r,
        docDate: oldDocDate ? todayDate("-") : r.docDate,
        ncDate: r.ncDate.trim() ? r.ncDate : todayDate("."),
      };
      records[i] = filled;
      await set(REC + r.id, filled);
    }
    await set(DATES_FILLED, true);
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
