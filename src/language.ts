import { catalog } from "./locales.ts";
export type Lang = keyof typeof catalog;
export type Choice = Lang | "auto";
export const languages = Object.keys(catalog) as Lang[];
export function readChoice(): Choice {
  try {
    const v = localStorage.getItem("decktune.language");
    if (languages.includes(v as Lang)) return v as Lang;
  } catch {}
  return "auto";
}
export function normalize(value: string): Lang {
  const v = value.trim().toLowerCase().replace(/_/g, "-");
  const exact = languages.find((k) =>
    [k.toLowerCase(), catalog[k].steam, catalog[k].name.toLowerCase()].includes(v),
  );
  if (exact) return exact;
  if (/^zh/.test(v)) return /hant|tw|hk|mo/.test(v) ? "zh-TW" : "zh-CN";
  if (/^es-(?!es\b)/.test(v)) return "es-419";
  if (/^pt-br/.test(v)) return "pt-BR";
  if (/^nb|^nn/.test(v)) return "no";
  if (v === "korean") return "ko";
  return languages.find((k) => k === v.split("-")[0]) || "en";
}
export function fallback() {
  return normalize(globalThis.document?.documentElement?.lang || globalThis.navigator?.language || "en");
}
export async function steamLanguage() {
  try {
    const lang = await SteamClient.Settings.GetCurrentLanguage();
    if (lang) return normalize(lang);
  } catch {}
  return fallback();
}
type Key = keyof typeof catalog.en;
const labels: Record<string, Key> = {
  "Моя модель": "model",
  "Больше времени": "longest",
  "Выше FPS": "highest",
  Вручную: "manual",
  "При открытии": "panel",
  "При запуске игры": "launch",
  Авто: "automatic",
  Напрямую: "direct",
  напрямую: "direct",
  "Слишком большой ответ": "large",
  "тайм-аут": "timeout",
  "ошибка JSON": "invalid",
  "вместо данных пришла страница": "invalid",
  "не совпал App ID": "invalid",
  "неполный ответ": "invalid",
  "ошибка сети": "error",
  "Ошибка DeckTune": "error",
  "Модель не указана": "unknown",
  "Без лимита": "unlimited",
  Нет: "off",
  Вкл: "on",
  Выкл: "off",
  "Средний FPS": "average",
  "Лимит FPS": "cap",
  Графика: "graphics",
  Разрешение: "resolution",
  Фильтр: "filter",
  Обновлено: "updated",
  Заметки: "notes",
  Расход: "power",
  Температура: "temperature",
  "Дата обзора": "date",
  Устройство: "device",
  Цель: "target",
  Масштаб: "scaling",
  Система: "system",
  Совместимость: "compatibility",
  Версия: "version",
  Лаунчер: "launcher",
  "Параметры запуска": "options",
  Экран: "display",
  "Allow Tearing": "tearing",
  "Half Rate Shading": "shading",
};
const formats = new Map<string, Intl.NumberFormat>();
function formatUnit(lang: Lang, unit: string, value: string) {
  const key = lang + unit;
  let fmt = formats.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(lang, { style: "unit", unit, unitDisplay: "short" });
    formats.set(key, fmt);
  }
  return fmt.format(Number(value));
}
export function translate(lang: Lang, text: string) {
  const c = catalog[lang];
  if (Object.hasOwnProperty.call(labels, text)) return c[labels[text]];
  const ru = lang === "ru";
  switch (text) {
    case "Через Jina":
      return "Jina";
    case "Экран, Гц":
      return c.rate + (ru ? " (Гц)" : " (Hz)");
    case "CPU, МГц":
    case "GPU, МГц":
      return text.slice(0, 3) + (ru ? " (МГц)" : " (MHz)");
    case "Расход, Вт":
    case "Средний расход, Вт":
      return c.power + (ru ? " (Вт)" : " (W)");
    case "Вт":
      return ru ? "Вт" : "W";
    case "Не указано":
      return "—";
    case "OLED первыми":
      return "OLED ↑";
    case "LCD первыми":
      return "LCD ↑";
    case "Рекомендации редакции":
      return "SteamDeckHQ";
  }
  if (ru) return text;
  if (lang === "en")
    return text
      .replace(/(\d+) ч (\d+) мин/g, "$1 h $2 min")
      .replace(" Вт · от 100%", " W · 100%")
      .replace(/ Вт$/, " W");
  return text
    .replace(/(\d+) ч (\d+) мин/g, (_, h, m) => {
      return formatUnit(lang, "hour", h) + " " + formatUnit(lang, "minute", m);
    })
    .replace(" Вт · от 100%", " W · 100%")
    .replace(/ Вт$/, " W");
}
