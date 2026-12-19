import type { Report, Source } from "./network";
import { validReport } from "./profiles.ts";

const prefix = "decktune.cache.v1.";
const hour = 3600000;
const maxBytes = 3 * 1024 * 1024;
export type Entry = { time: number; rows: Report[]; etag?: string; modified?: string };
export type Snapshot = Partial<Record<Source, Entry>>;

export function expires(e: Entry) {
  return e.time + (e.rows.length ? 6 * hour : hour / 2);
}
export function fresh(e?: Entry, now = Date.now()) {
  return !!e && now >= e.time && now < expires(e);
}

export function mergeRows(old: Report[], incoming: Report[]) {
  // HQ can publish several named presets in one article, sometimes with identical names.
  const index = (rows: Report[]) => {
    const seen = new Map<string, number>();
    return rows.map(r => {
      let id = r.url;
      if (r.source === "SteamDeckHQ") {
        const base = JSON.stringify([r.url, r.model, r.title]);
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        id = base + n;
      }
      return [id, r] as const;
    });
  };
  const merged = new Map(index(incoming));
  for (const [id, row] of index(old)) if (!merged.has(id)) merged.set(id, row);
  return Array.from(merged.values());
}

export function loadCache(id: string, sources: Source[]): Snapshot {
  const snapshot: Snapshot = {};
  if (!id) return snapshot;
  for (const source of sources) {
    try {
      const raw = localStorage.getItem(prefix + id + "." + source);
      if (!raw) continue;
      const e = JSON.parse(raw);
      if (Number.isSafeInteger(e.time) && e.time > 0 && Array.isArray(e.rows)
          && e.rows.every((r: Report) => validReport(r) && r.source === source)
          && [e.etag, e.modified].every(v => v === undefined ||
            (typeof v === "string" && /^[ -~]{1,512}$/.test(v)))) snapshot[source] = e;
    } catch { /* An unreadable source must not hide other cached reports. */ }
  }
  return snapshot;
}

function files() {
  const list: {key:string; bytes:number; time:number}[] = [];
  for (let i=0; i<localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const value = localStorage.getItem(key) || "";
    const time = Number(/^\{"time":(\d+)/.exec(value)?.[1]) || 0;
    list.push({key, bytes: 2 * (key.length + value.length), time});
  }
  return list;
}
let measured: number | undefined;
export function cacheBytes() {
  try { return measured ??= files().reduce((n,f) => n + f.bytes, 0); } catch { return 0; }
}
export function clearCache() {
  try {
    measured = undefined;
    for (const f of files()) localStorage.removeItem(f.key);
    measured = 0;
    return true;
  } catch { return false; }
}

export function storeEntry(id: string, source: Source, entry: Entry) {
  try {
    const key = prefix + id + "." + source;
    const value = JSON.stringify(entry);
    const size = 2 * (key.length + value.length);
    if (size > maxBytes) return false;
    const previous = localStorage.getItem(key);
    const replaced = previous === null ? 0 : 2 * (key.length + previous.length);
    let total = cacheBytes() - replaced + size;
    // Do not evict other games if the new write fails.
    localStorage.setItem(key, value);
    if (total > maxBytes) {
      const oldest = files().filter(f => f.key !== key).sort((a, b) => a.time - b.time);
      for (const f of oldest) {
        localStorage.removeItem(f.key);
        total -= f.bytes;
        if (total <= maxBytes) break;
      }
    }
    measured = total;
    return true;
  } catch {
    measured = undefined;
    return false;
  }
}
