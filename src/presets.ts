import type { Report } from "./network";

export type Preset = { report: Report; keys: string[] };

export function validReport(r: Report) {
  return r && [r.source, r.title, r.model, r.battery, r.url].every(v => typeof v === "string") &&
      /^https:\/\/(sharedeck\.games|(?:www\.)?steamdeckhq\.com|github\.com|verified\.games)\//i.test(r.url) &&
      (r.fpsLabel == null || typeof r.fpsLabel === "string") &&
      (r.tdp == null || ["number","string"].includes(typeof r.tdp)) &&
      Number.isFinite(r.minutes) && Number.isFinite(r.fps) &&
      r.details && typeof r.details === "object" && !Array.isArray(r.details) &&
      Object.values(r.details).every(v => v == null || ["string","number","boolean"].includes(typeof v));
}

export function readPresets(raw: string | null): Preset[] {
  try {
    const data = JSON.parse(raw || "[]");
    if (!Array.isArray(data)) return [];
    return data.filter(entry => {
      const {report: r, keys} = entry ?? {};
      return (
      validReport(r) &&
      Array.isArray(keys) && keys.length && keys.every((k: unknown) => typeof k === "string")
      );
    });
  } catch {
    return [];
  }
}

// Prefer the same hardware among reports with usable measurements.
export function recommend(rows: Report[], model: string) {
  function best(goal: "fps" | "minutes" | "balance") {
    const valid = rows.filter(r => goal === "balance" ? r.fps > 0 && r.minutes > 0 : r[goal] > 0);
    const same = valid.filter(r => model && r.model === model);
    const pool = same.length ? same : valid;
    if (!pool.length) return;
    const maxFps = Math.max(...pool.map(r => r.fps));
    const maxTime = Math.max(...pool.map(r => r.minutes));
    // Harmonic mean of relative FPS and runtime penalizes one-sided results.
    const score = (r: Report) => goal === "balance" ? 2 / (maxFps / r.fps + maxTime / r.minutes) : r[goal];
    return pool.reduce((a,b) => score(b) > score(a) ? b : a);
  }
  return [best("fps"), best("balance"), best("minutes")];
}
