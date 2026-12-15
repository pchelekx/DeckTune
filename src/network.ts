import type { Snapshot, Entry } from "./cache";
import { fullBattery, durationMinutes } from "./battery.ts";
import { verified } from "./verified.ts";
export type Report = {
  source: string;
  title: string;
  model: string;
  battery: string;
  minutes: number;
  fps: number;
  fpsLabel?: string;
  tdp: string | number | null;
  details: Record<string, string | number | boolean | null>;
  url: string;
};
export type Results = { rows: Report[]; errors: string[]; status: string[] };
export const modes = ["Авто", "Через Jina", "Напрямую"];
const sources = {
  "Deck Verified Games":
    "https://api.github.com/search/issues?q=repo:DeckSettings/game-reports-steamos+is:issue+is:open+",
  ShareDeck: "https://sharedeck.games/api/experimental/reports?app_id=",
  SteamDeckHQ: "https://steamdeckhq.com/wp-json/wp/v2/game-reviews/?meta_key=steam_app_id&meta_value=",
};
export type Source = keyof typeof sources;
export const sourceNames = Object.keys(sources) as Source[];
const MAX_BYTES = 4_000_000;
export async function readLimited(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw Error("Missing stream");
  let remaining = MAX_BYTES;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  try {
    if (Number(response.headers.get("content-length")) > MAX_BYTES) throw Error("Слишком большой ответ");
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      remaining -= value.byteLength;
      if (remaining < 0) throw Error("Слишком большой ответ");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export type Fetcher = (url: string, init: RequestInit & { excludedHeaders: string[] }) => Promise<Response>;
const num = (v: unknown) => {
  const n = typeof v === "string" || typeof v === "number" ? parseFloat(String(v)) : 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
};
function clean(v: unknown) {
  if (typeof v !== "string" && typeof v !== "number") return "";
  return String(v)
    .slice(0, 20000)
    .replace(/<(?:br\b[^>]*|\/p|\/li)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&#8217;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&#8211;/g, "–")
    .trim()
    .slice(0, 6000);
}
function commonSettings(r: Record<string, unknown>) {
  return {
    Фильтр: r.scaling_filter,
    Масштаб: r.scaling_mode,
    Sharpness: r.fsr_sharpness ?? r.sharpness,
    VRR: r.enable_vrr,
    "Allow Tearing": r.allow_tearing,
    "Half Rate Shading": r.halfrate_shading ?? r.half_rate_shading,
    Proton: r.proton_version,
  };
}
function details(obj: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, typeof v === "boolean" ? v : clean(v)]));
}
export function parse(text: string, source: Source, id: string): Report[] {
  if (!/^[1-9]\d{0,9}$/.test(id) || text.length > MAX_BYTES) throw Error("Invalid input");
  const body = text.trim().replace(/^Title:[\s\S]*?Markdown Content:\s*/, "");
  if (source === "Deck Verified Games" && body.startsWith("{")) return verified(body, id);
  if (!body.startsWith("[")) throw Error("вместо данных пришла страница");
  const data = JSON.parse(body);
  if (!Array.isArray(data) || data.length > 500) throw Error("Invalid results");
  const rows: Report[] = [];
  let matched = false;
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    if (source === "ShareDeck") {
      const r = item;
      if (String(r.app_id) !== id || !Number.isSafeInteger(r.id) || r.id < 1) continue;
      matched = true;
      const model = r.device === "steamdeck_oled" ? "OLED" : r.device === "steamdeck_lcd" ? "LCD" : "";
      rows.push({
        source,
        model,
        ...fullBattery(model, r.power_draw),
        title: clean(r.user?.personaname),
        fps: num(r.average_framerate) || num(r.framerate_limit),
        tdp: clean(r.tdp_limit) || "Не указано",
        url: "https://sharedeck.games/reports?app_id=" + id + "#report_" + num(r.id),
        details: details({
          "Средний FPS": r.average_framerate,
          "Лимит FPS": r.framerate_limit || "Нет",
          "Экран, Гц": r.screen_refresh_rate,
          "GPU, МГц": r.gpu_clock,
          "CPU, МГц": r.cpu_clock,
          "Расход, Вт": r.power_draw,
          Графика: r.graphics_preset,
          Разрешение: r.resolution_horizontal
            ? num(r.resolution_horizontal) + " × " + num(r.resolution_vertical)
            : "",
          ...commonSettings(r),
          SteamOS: r.steamos_version,
          Обновлено: clean(r.updated_at).slice(0, 10),
          Заметки: r.note,
        }),
      });
    } else {
      if (String(item?.acf?.steam_app_id) !== id) continue;
      matched = true;
      if (!Array.isArray(item.acf.steamos_settings)) continue;
      for (const entry of item.acf.steamos_settings.slice(0, 50)) {
        if (rows.length >= 500) break;
        const r = entry?.steamos_setting;
        if (!r || !/deck/i.test(r.device || "Steam Deck")) continue;
        const model =
          clean(r.device)
            .toUpperCase()
            .match(/LCD|OLED/)?.[0] || "";
        const perf = r.projected_battery_usage_and_temperature || {};
        const battery = clean(perf.gameplay_time);
        const minutes = durationMinutes(battery);
        const fps = num(r.fps_cap) || num(clean(r.game_settings).match(/maximum fps:\s*(\d+)/i)?.[1]);
        rows.push({
          source,
          model,
          minutes,
          battery,
          fps,
          tdp: clean(r.tdp_limit),
          title: clean(r.title) || "Рекомендации редакции",
          url:
            typeof item.link === "string" && /^https:\/\/steamdeckhq\.com\//.test(item.link)
              ? String(item.link)
              : "https://steamdeckhq.com/",
          details: details({
            "Лимит FPS": r.fps_cap,
            "Экран, Гц": r.fps_refresh_rate,
            "GPU, МГц": r.gpu_clock_frequency,
            "CPU, МГц": r.cpu_clock_frequency,
            Расход: perf.wattage,
            Температура: perf.temperatures,
            ...commonSettings(r),
            "Дата обзора": clean(item.date).slice(0, 10),
            Графика: r.game_settings,
          }),
        });
      }
    }
  }
  if (data.length && !matched) throw Error("не совпал App ID");
  return rows;
}

export async function lookupOnline(
  id: string,
  mode: number,
  fetcher: Fetcher,
  progress: (r: Results) => void,
  enabled: readonly Source[] = sourceNames,
  signal?: AbortSignal,
  previous: Snapshot = {},
  received?: (source: Source, entry: Entry) => void,
): Promise<Results> {
  if (!/^[1-9]\d{0,9}$/.test(id)) throw Error("App ID");
  const result: Results = { rows: [], errors: [], status: [] };
  if (![0, 1, 2].includes(mode)) throw Error("Mode");
  const routes = mode === 1 ? [true] : mode === 2 ? [false] : [false, true];
  await Promise.all(
    sourceNames
      .filter((s) => enabled.includes(s))
      .map(async (source) => {
        const log: string[] = [];
        for (const relay of routes) {
          if (signal?.aborted) return;
          const route = relay ? "Jina" : "напрямую";
          const ctl = new AbortController();
          const cancel = () => ctl.abort();
          signal?.addEventListener("abort", cancel, { once: true });
          const timer = setTimeout(() => ctl.abort(), relay ? 15000 : 6500);
          try {
            const old = relay ? undefined : previous[source];
            const headers: Record<string, string> = {};
            if (old?.etag) headers["If-None-Match"] = old.etag;
            else if (old?.modified) headers["If-Modified-Since"] = old.modified;
            const response = await fetcher(
              (relay ? "https://r.jina.ai/" : "") +
                sources[source] +
                id +
                (source === "Deck Verified Games" ? "&per_page=50" : ""),
              {
                ...(Object.keys(headers).length ? { headers } : {}),
                signal: ctl.signal,
                redirect: "error",
                referrerPolicy: "no-referrer",
                cache: "no-store",
                excludedHeaders: ["Cookie", "Authorization", "Referer", "Origin"],
              },
            );
            const unchanged = response.status === 304 && old && (old.etag || old.modified);
            if (!response.ok && !unchanged) throw Error("HTTP " + response.status);
            const rows = unchanged ? old.rows : parse(await readLimited(response), source, id);
            if (signal?.aborted) return;
            received?.(source, unchanged ? { ...old, time: Date.now() } : {
              time: Date.now(), rows,
              etag: relay ? undefined : response.headers.get("etag") || undefined,
              modified: relay ? undefined : response.headers.get("last-modified") || undefined,
            });
            result.rows.push(...rows);
            result.status.push(source + " · " + [...log, route + " · " + rows.length].join(" → "));
            progress({
              ...result,
              rows: [...result.rows],
              status: [...result.status],
              errors: [...result.errors],
            });
            return;
          } catch (e) {
            const msg = e instanceof Error ? e.message : "";
            log.push(
              route +
                " · " +
                (ctl.signal.aborted
                  ? "тайм-аут"
                  : e instanceof SyntaxError
                    ? "ошибка JSON"
                    : /^(HTTP \d+|вместо данных|не совпал|Слишком большой ответ|неполный ответ)/.test(msg)
                      ? msg
                      : "ошибка сети"),
            );
          } finally {
            clearTimeout(timer);
            signal?.removeEventListener("abort", cancel);
          }
        }
        if (!signal?.aborted) result.errors.push(source + " · " + log.join(" → "));
      }),
  );
  return result;
}
