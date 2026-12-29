import type { Report } from "./network";
export type Battery = { percent: number; wh: number | null };

export function remainingMinutes(r: Report, b: Battery | undefined, model: string) {
  if (!b || !Number.isInteger(b.percent) || b.percent < 0 || b.percent > 100) return;
  const watts = reportedWatts(r);
  const nominal = capacity(model);
  const wh = b.wh && b.wh > 0 && b.wh <= 55 ? b.wh : (nominal * b.percent) / 100;
  if (b.percent === 0) return 0;
  const estimate = Math.round((60 * wh) / watts);
  if (wh > 0 && Number.isSafeInteger(estimate)) return estimate;
  const minutes = durationMinutes(r.battery);
  return minutes ? Math.round((minutes * b.percent) / 100) : undefined;
}

export function reportedWatts(r: Report) {
  const d = r.details;
  return powerDraw(d["Расход, Вт"] ?? d["Средний расход, Вт"] ?? d["Расход"]);
}

function capacity(model: string) {
  return model === "OLED" ? 50 : model === "LCD" ? 40 : 0;
}
function powerDraw(value: unknown) {
  const raw = String(value ?? "").trim();
  const watts = Number(/^(\d+(?:[.,]\d+)?)\s*(?:W|Вт)?$/i.exec(raw)?.[1]?.replace(",", "."));
  return Number.isFinite(watts) && watts > 0 ? watts : 0;
}
export function clockDuration(minutes: number) {
  return Math.floor(minutes / 60) + ":" + String(minutes % 60).padStart(2, "0");
}

export function durationLabel(minutes: number) {
  return "≈ " + Math.floor(minutes / 60) + " ч " + String(minutes % 60).padStart(2, "0") + " мин";
}
export function fullBattery(model: string, draw: unknown) {
  const watts = powerDraw(draw);
  const minutes = watts ? Math.round((60 * capacity(model)) / watts) : 0;
  if (!Number.isSafeInteger(minutes) || minutes <= 0) return { minutes: 0, battery: "" };
  return { minutes, battery: durationLabel(minutes) };
}
// Avoid guessing a single value from a range or from text with no unit.
export function durationMinutes(text: string) {
  const full =
    /^≈?\s*(\d+(?:[.,]\d+)?)\s*(h(?:ours?)?|hrs?|ч|min(?:utes?)?|мин)(?:\s+(\d{1,2})\s*(?:min(?:utes?)?|мин))?$/i.exec(
      text.trim(),
    );
  if (!full) return 0;
  const hours = !/^(min|мин)/i.test(full[2]);
  if (full[3] && (!hours || Number(full[3]) >= 60)) return 0;
  const minutes = Number(full[1].replace(",", ".")) * (hours ? 60 : 1) + Number(full[3] || 0);
  return Number.isFinite(minutes) ? Math.round(minutes) : 0;
}

// Keep both endpoints. A range must never be ranked as a single measurement.
export function durationRange(text: string, percent = 100) {
  if (!Number.isInteger(percent) || percent <= 0 || percent > 100) return;
  const match = /^≈?\s*(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)\s*(hours?|hrs?|h|ч|min(?:utes?)?|мин)$/i.exec(text.trim());
  if (!match) return;
  const low = durationMinutes(match[1] + match[3]);
  const high = durationMinutes(match[2] + match[3]);
  if (!low || low >= high || !Number.isSafeInteger(high)) return;
  return [low, high].map(n => Math.round(n * percent / 100));
}

// Snap the whole strip to the physical pixel grid, including at fractional Steam UI scales.
export function chargeCells(width: number, percent: number) {
  const count = 20;
  const gap = 2;
  const size = Math.floor((width - gap * (count - 1)) / count);
  if (size < 1) return [];
  const start = Math.floor((width - count * size - gap * (count - 1)) / 2);
  return Array.from({ length: count }, (_, i) => ({
    x: start + i * (size + gap),
    size,
    fill: Math.round(size * Math.max(0, Math.min(1, (percent - i * 5) / 5))),
  }));
}
