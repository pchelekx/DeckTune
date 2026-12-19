import type { Report } from "./network";
export function reportKey(r: Report) {
  // Editorial reviews can contain several presets under the same article URL.
  return r.source === "SteamDeckHQ"
    ? JSON.stringify([r.url, r.model, r.title, r.tdp, r.details["Лимит FPS"]])
    : r.url;
}
function metric(key: string, v: unknown) {
  const s = String(v ?? "").trim();
  if (key === "Обновлено" || key === "Дата обзора") {
    if (!/^\d{4}-\d\d-\d\d$/.test(s)) return;
    const n = Date.parse(s);
    if (Number.isFinite(n) && new Date(n).toISOString().slice(0, 10) === s) return -n;
    return;
  }
  if (key === "Разрешение") {
    const m = /^(\d{2,5})\s*[xх×]\s*(\d{2,5})$/i.exec(s);
    if (m && +m[1] && +m[2]) return +m[1] * +m[2];
    return;
  }
  if (!["fps", "TDP", "watts", "Экран, Гц", "Лимит FPS"].includes(key)) return;
  const match = /^(\d+(?:[.,]\d+)?)\s*(?:W|Вт|FPS|Hz|Гц)?$/i.exec(s);
  if (!match) return;
  const n = Number(match[1].replace(",", "."));
  if (n > 0 && Number.isFinite(n)) return key === "watts" || key === "TDP" ? -n : n;
  return;
}
export function rankSetting(key: string, left: unknown, right: unknown) {
  const a = metric(key, left),
    b = metric(key, right);
  return a == null || b == null ? 0 : Math.sign(a - b);
}

export function sortedReports(items: Report[], active: string, score: (r: Report) => number) {
  const sorted = [...items].sort((a,b) => score(b) - score(a));
  if (active) {
    const index = sorted.findIndex(r => reportKey(r) === active);
    if (index > 0) sorted.unshift(...sorted.splice(index, 1));
  }
  return sorted;
}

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
      const { report, keys } = entry ?? {};
      return (
        validReport(report) && Array.isArray(keys) && keys.length &&
        keys.every((key: unknown) => typeof key === "string")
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
    if (goal !== "balance") return pool.reduce((a, b) => b[goal] > a[goal] ? b : a);
    const maxFps = Math.max(...pool.map(r => r.fps));
    const maxTime = Math.max(...pool.map(r => r.minutes));
    // Harmonic mean of relative FPS and runtime penalizes one-sided results.
    const score = (r: Report) => 2 / (maxFps / r.fps + maxTime / r.minutes);
    return pool.reduce((a,b) => score(b) > score(a) ? b : a);
  }
  return [best("fps"), best("balance"), best("minutes")];
}
