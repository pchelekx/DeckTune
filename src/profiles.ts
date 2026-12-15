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
