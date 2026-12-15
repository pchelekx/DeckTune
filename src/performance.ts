import type { Report } from "./network";
type Target = { extra?: Extra; tdp?: number; fps?: number };
export function targets(r: Report): Target {
  const tdp = Number(/^([1-9]\d?)(?:\s*(?:W|Вт))?$/i.exec(String(r.tdp).trim())?.[1]);
  const fps = Number(/^([1-9]\d?)(?:\s*FPS)?$/i.exec(String(r.details["Лимит FPS"]).trim())?.[1]);
  return { ...(tdp >= 3 && tdp <= 15 ? { tdp } : {}), ...(fps >= 10 && fps <= 90 ? { fps } : {}) };
}
// A display ceiling or target is only an opt-in suggestion, never a measured FPS cap.
export function fpsChoice(r: Report, model: string) {
  const explicit = targets(r).fps;
  if (explicit) return { fps: explicit, source: "cap" } as const;
  const max = model === "OLED" ? 90 : model === "LCD" ? 60 : 0;
  const target = Number(/^([1-9]\d?)(?:\s*FPS)?$/i.exec(String(r.details["Цель"]).trim())?.[1]);
  const hz = Number(/^([1-9]\d?)(?:\s*(?:Hz|Гц))?$/i.exec(String(r.details["Экран, Гц"]).trim())?.[1]);
  if (target >= 10 && target < max) return { fps: target, source: "target" } as const;
  if (hz >= 10 && hz < max && !(r.model === "LCD" && hz > 60)) return { fps: hz, source: "rate" } as const;
  if (r.model === "LCD" && max > 60) return { fps: 60, source: "LCD" } as const;
  return undefined;
}
export type Extra = {
  kind: "gpu" | "rate" | "filter" | "scaler" | "sharp" | "tearing" | "vrr" | "uncap" | "tdpOff";
  key: string;
  value: number | boolean;
  text: string;
};
const filters = new Map([
  ["linear", 1],
  ["nearest", 2],
  ["pixel", 2],
  ["sharp", 3],
]);
const modes = new Map([
  ["auto", 1],
  ["integer", 2],
  ["fit", 3],
  ["fill", 4],
  ["stretch", 5],
]);
export function options(r: Report) {
  const extras: Extra[] = [],
    manual: string[] = [];
  const d = r.details;
  const present = (v: unknown) => v != null && !/^(?:|—|n\/a|unknown|не указано)$/i.test(String(v).trim());
  function add(
    kind: Extra["kind"],
    key: string,
    parse: (s: string) => Extra["value"] | undefined,
    raw: unknown = d[key],
  ) {
    if (!present(raw)) return;
    const text = String(raw).trim(),
      value = parse(text.toLowerCase());
    if (value === undefined || (typeof value === "number" && !Number.isFinite(value))) manual.push(key);
    else extras.push({ kind, key, value, text });
  }
  const bool = (s: string) =>
    /^(on|true|yes|1|вкл)$/.test(s) ? true : /^(off|false|no|0|выкл)$/.test(s) ? false : undefined;
  if (/^(disabled|off|no|unlimited|выкл)$/i.test(String(r.tdp))) add("tdpOff", "TDP", () => false, r.tdp);
  else if (present(r.tdp) && !targets(r).tdp) manual.push("TDP");
  if (/^(disabled|off|unlimited|выкл|без лимита)$/i.test(String(d["Лимит FPS"])))
    add("uncap", "Лимит FPS", () => false);
  add("gpu", "GPU, МГц", (s) =>
    /^(auto|off|disabled|авто)$/.test(s)
      ? false
      : Number(/^((?:[2-9]|1[0-6])00)(?:\s*(?:mhz|мгц))?$/.exec(s)?.[1]),
  );
  add("scaler", "Масштаб", (s) => modes.get(s));
  add("filter", "Фильтр", (s) => filters.get(s));
  add("sharp", "Sharpness", (s) => (/^[0-5]$/.test(s) ? Number(s) : undefined));
  add("tearing", "Allow Tearing", bool);
  add("vrr", "VRR", bool);
  add("rate", "Экран, Гц", (s) => Number(/^([4-8]\d|90)(?:\s*(?:hz|гц))?$/.exec(s)?.[1]));
  for (const k of [
    "CPU, МГц",
    "Half Rate Shading",
    "Разрешение",
    "Графика",
    "Экран",
    "Proton",
    "Совместимость",
    "Параметры запуска",
    "Лаунчер",
  ])
    if (present(d[k])) manual.push(k);
  return { extras, manual };
}

// Steam client settings protobuf fields used by the performance menu.
const fields = {
  steamos_manual_gpu_clock_enabled: 22008,
  steamos_manual_gpu_clock_hz: 22009,
  gamescope_allow_tearing: 21009,
  gamescope_display_refresh_rate: 21005,
  steamos_tdp_limit_enabled: 22001,
  steamos_tdp_limit: 22002,
  gamescope_disable_framelimit: 21004,
  gamescope_app_target_framerate: 21002,
} as const;
type Key = keyof typeof fields;
type Settings = Partial<Record<Key, boolean | number>> & { gamescope_enable_app_target_framerate?: boolean };
type Host = {
  SystemPerfStore?: {
    nCurrentGameID: string;
    nActiveProfileGameID: string;
    msgLimits?: {
      tdp_limit_min?: number;
      tdp_limit_max?: number;
      is_vrr_supported?: boolean;
      split_scaling_filters_available?: number[];
      split_scaling_scalers_available?: number[];
      fsr_sharpness_min?: number;
      fsr_sharpness_max?: number;
    };
    SetVRREnabled?(v: boolean): unknown;
    SetSplitScalingFilter?(v: number): unknown;
    SetSplitScalingScaler?(v: number): unknown;
    SetFSRSharpness?(v: number): unknown;
    msgSettingsPerApp?: {
      split_scaling_filter?: number;
      split_scaling_scaler?: number;
      fsr_sharpness?: number;
      is_vrr_enabled?: boolean;
    };
    SetGameSpecificProfileEnabled(enabled: boolean): void;
  };
  settingsStore?: { clientSettings: Settings; settings?: { bDisplayIsExternal?: boolean } };
  SteamClient?: { Settings?: { SetSetting(data: string): unknown } };
};
function encode(key: Key, value: number | boolean) {
  let tag = fields[key] * 8;
  const bytes: number[] = [];
  while (tag >= 128) {
    bytes.push((tag & 127) | 128);
    tag >>>= 7;
  }
  bytes.push(tag);
  let n = Number(value);
  while (n >= 128) {
    bytes.push((n & 127) | 128);
    n >>>= 7;
  }
  return btoa(String.fromCharCode(...bytes, n));
}
export type DisplayState = {
  is_manual_gpu_clock_available?: boolean;
  manual_gpu_clock_min?: number;
  manual_gpu_clock_max?: number;
  is_tdp_limit_available?: boolean;
  tdp_limit_min?: number;
  tdp_limit_max?: number;
  is_refresh_rate_switching_supported?: boolean;
  active_display_info?: {
    supported_refresh_rates?: number[];
    supported_frame_rates?: number[];
    is_external?: boolean;
  };
  is_refresh_rate_switching_restricted?: boolean;
  is_app_refresh_rate_supported?: boolean;
};
type ScreenCheck = { model: string; query?: () => Promise<DisplayState | undefined> };
let running = false;
export async function applyGame(
  id: string,
  target: Target,
  active: () => unknown,
  host: Host = window as unknown as Host,
  diagnose?: (detail: string) => void,
  screen: ScreenCheck = { model: "" },
) {
  if (running) return "busy";
  running = true;
  try {
    return await applyOne(id, target, active, host, {
      model: screen.model,
      display: await readDisplay(screen),
      diagnose,
    });
  } finally {
    running = false;
  }
}

export type Job = { label: string; target: Target };
async function readDisplay(screen: ScreenCheck) {
  try {
    return await screen.query?.();
  } catch {
    return undefined;
  }
}

export async function inspectJobs(
  id: string,
  jobs: Job[],
  active: () => unknown,
  screen: ScreenCheck,
  host: Host = window as unknown as Host,
) {
  const display = await readDisplay(screen);
  const reasons = await Promise.all(
    jobs.map((j) => applyOne(id, j.target, active, host, { model: screen.model, display, inspect: true })),
  );
  return jobs
    .map((job, index) => ({ job, index, reason: reasons[index] === "ready" ? "" : reasons[index] }))
    .sort((a, b) => Number(!!a.reason) - Number(!!b.reason));
}

type UndoStep = { read: () => unknown; before: unknown; after: unknown; restore: () => unknown };
type NativeKey = keyof NonNullable<NonNullable<Host["SystemPerfStore"]>["msgSettingsPerApp"]>;
type MatchField = [keyof Settings | NativeKey, number | boolean];
export type Marker = { key: string; values: MatchField[] };

export function confirmedMarker(id: string): Marker | undefined {
  const key = activeKey(id);
  return key && history?.values.length ? { key, values: history.values } : undefined;
}

export function matchMarker(id: string, marker?: Marker, host: Host = window as unknown as Host) {
  try {
    const store = host.SystemPerfStore;
    if (!id || !store || String(store.nCurrentGameID) !== id || String(store.nActiveProfileGameID) !== id ||
        !marker || typeof marker.key !== "string" || !Array.isArray(marker.values) ||
        !marker.values.length || marker.values.length > 32) return "";
    const client = host.settingsStore?.clientSettings;
    const nativeSettings = store.msgSettingsPerApp;
    const matches = marker.values.every(([name, value]) => {
      if (typeof value !== "boolean" && !Number.isFinite(value)) return false;
      if (Object.prototype.hasOwnProperty.call(fields, name) || name === "gamescope_enable_app_target_framerate")
        return client?.[name as keyof Settings] === value;
      return ["split_scaling_filter", "split_scaling_scaler", "fsr_sharpness", "is_vrr_enabled"].includes(name)
        && nativeSettings?.[name as NativeKey] === value;
    });
    return matches ? marker.key : "";
  } catch {
    return "";
  }
}
type History = Marker & { id: string; steps: UndoStep[]; checks: (() => boolean)[]; complete: boolean };
let history: History | undefined;
export function clearHistory() {
  history = undefined;
}
export function canUndo(id: string) {
  return history?.id === id && history.steps.length > 0;
}
export function activeKey(id: string) {
  try {
    return history?.id === id &&
      history.complete &&
      history.checks.length &&
      history.checks.every((check) => check())
      ? history.key
      : "";
  } catch {
    return "";
  }
}
export async function undoGame(id: string, active: () => unknown, host: Host = window as unknown as Host) {
  if (running || !canUndo(id)) return false;
  const record = history!;
  const current = () =>
    history === record &&
    String(active()) === id &&
    String(host.SystemPerfStore?.nCurrentGameID) === id &&
    String(host.SystemPerfStore?.nActiveProfileGameID) === id;
  running = true;
  try {
    if (!current()) return false;
    if (record.steps.some((step) => step.read() !== step.before && step.read() !== step.after)) return false;
    record.complete = false;
    while (record.steps.length) {
      const step = record.steps[record.steps.length - 1];
      if (!current()) return false;
      if (step.read() !== step.before) {
        if (step.read() !== step.after) return false;
        await step.restore();
        for (let i = 0; i < 40 && step.read() !== step.before && String(active()) === id; i++)
          await pause(75);
        if (step.read() !== step.before) return false;
      }
      record.steps.pop();
    }
    history = undefined;
    return true;
  } catch {
    return false;
  } finally {
    running = false;
  }
}

export async function applySelected(
  id: string,
  jobs: Job[],
  active: () => unknown,
  screen: ScreenCheck,
  report: (i: number, status: string, detail: string) => void,
  host: Host = window as unknown as Host,
  key = "",
) {
  if (running) return "busy";
  running = true;
  try {
    // One hardware snapshot per submission. The active profile and live settings
    // are read again before each write, even if the panel was opened earlier.
    const display = await readDisplay(screen);
    const context = { model: screen.model, display };
    const record: History = { id, key, values: [], steps: [], checks: [], complete: false };
    const remember = (step: UndoStep) => {
      record.steps.push(step);
      history = record;
    };
    let started = false;
    const checks: { i: number; test: () => boolean }[] = [];
    for (const [i, job] of jobs.entries()) {
      if (String(active()) !== id || (started && String(host.SystemPerfStore?.nActiveProfileGameID) !== id))
        return "changed";
      const available = await applyOne(id, job.target, active, host, { ...context, inspect: true });
      if (available !== "ready") {
        report(i, available, "");
        continue;
      }
      let detail = "";
      report(i, "pending", "");
      const status = await applyOne(id, job.target, active, host, {
        ...context,
        diagnose: (d) => {
          detail = d;
        },
        remember,
        register: (test, values) => {
          checks.push({ i, test });
          record.values.push(...values);
        },
      });
      report(i, status, detail);
      if (["game", "profile", "changed", "api"].includes(status)) return status;
      started = started || String(host.SystemPerfStore?.nActiveProfileGameID) === id;
    }
    if (checks.length) await pause(1200);
    for (const { i, test } of checks) if (!test()) report(i, "verify", "");
    record.checks = checks.map((c) => c.test);
    record.complete = checks.length === jobs.length && checks.every((c) => c.test());
    if (record.complete && !record.steps.length) {
      if (history?.id === id) {
        history.key = key;
        history.values = record.values;
        history.checks = record.checks;
        history.complete = true;
      } else history = record;
    }
    return "done";
  } catch {
    return "api";
  } finally {
    running = false;
  }
}

type ApplyContext = {
  remember?: (step: UndoStep) => void;
  model: string;
  display?: DisplayState;
  inspect?: boolean;
  diagnose?: (detail: string) => void;
  register?: (test: () => boolean, values: MatchField[]) => void;
};
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function validateTarget({ tdp, fps, extra }: Target, host: Host, { model, display, diagnose }: ApplyContext) {
  const store = host.SystemPerfStore;
  if (!store || !host.settingsStore?.clientSettings) return "api";
  const lim = store.msgLimits;
  if ((tdp !== undefined || extra?.kind === "tdpOff") && display?.is_tdp_limit_available === false)
    return "unsupported";
  if (extra?.kind === "gpu") {
    if (display?.is_manual_gpu_clock_available === false) return "unsupported";
    if (
      typeof extra.value === "number" &&
      (extra.value < (display?.manual_gpu_clock_min ?? 200) ||
        extra.value > (display?.manual_gpu_clock_max ?? 1600))
    )
      return "gpu";
  }
  if (!extra && tdp === undefined && fps === undefined) return "limits";
  if (
    tdp !== undefined &&
    (!Number.isInteger(tdp) ||
      tdp < Math.max(3, lim?.tdp_limit_min ?? 3, display?.tdp_limit_min ?? 3) ||
      tdp > Math.min(15, lim?.tdp_limit_max ?? 15, display?.tdp_limit_max ?? 15))
  )
    return "limits";
  if (fps === undefined) return "";
  const info = display?.active_display_info;
  if (info?.is_external ?? host.settingsStore?.settings?.bDisplayIsExternal) return "external";
  if (display?.is_refresh_rate_switching_restricted) return "restricted";
  if (display?.is_app_refresh_rate_supported === false) return "unified";
  // The unified slider uses Gamescope, not SystemPerfStore's legacy FPS options.
  const rates = info?.supported_frame_rates?.filter((n) => Number.isInteger(n) && n >= 10 && n <= 90) ?? [];
  const vrr = lim?.is_vrr_supported && store.msgSettingsPerApp?.is_vrr_enabled;
  const max = model === "OLED" ? 90 : 60;
  const allowed = rates.length
    ? vrr
      ? fps >= Math.min(...rates) && fps <= Math.max(...rates)
      : rates.includes(fps)
    : fps <= max;
  if (!Number.isInteger(fps) || fps < 10 || fps > 90 || !allowed) {
    const nearest = [...rates].sort((a, b) => Math.abs(a - fps) - Math.abs(b - fps)).slice(0, 3);
    diagnose?.(fps + " FPS · " + (nearest.length ? "≈ " + nearest.join(" / ") : "10–" + max + " FPS"));
    return "fps";
  }
  return "";
}

// Construct a write plan without calling Steam. Inspection and application share this mapping.
function planExtra(
  extra: Extra,
  store: NonNullable<Host["SystemPerfStore"]>,
  display: DisplayState | undefined,
  before: Settings,
  external: boolean | undefined,
  changes: [Key, number | boolean][],
) {
  const { kind, value } = extra;
  const lim = store.msgLimits,
    info = display?.active_display_info;
  const p = () => store.msgSettingsPerApp;
  const client = (key: Key, v: number | boolean) => changes.push([key, v]);
  const number = typeof value === "number" && Number.isInteger(value);
  let native: ((next: unknown) => unknown) | undefined;
  let nativeKey: NativeKey | undefined;
  switch (kind) {
    case "gpu":
      if (value !== false && (!number || value < 200 || value > 1600 || value % 100)) return "limits";
      client("steamos_manual_gpu_clock_enabled", value !== false);
      if (value !== false) client("steamos_manual_gpu_clock_hz", value);
      break;
    case "tdpOff":
      client("steamos_tdp_limit_enabled", false);
      break;
    case "uncap":
      if (
        display?.is_app_refresh_rate_supported === false ||
        before.gamescope_enable_app_target_framerate !== true
      )
        return "unified";
      client("gamescope_disable_framelimit", true);
      break;
    case "tearing":
      if (typeof value !== "boolean") return "limits";
      client("gamescope_allow_tearing", value);
      break;
    case "rate":
      if (info?.is_external ?? external) return "external";
      if (
        display?.is_refresh_rate_switching_restricted ||
        display?.is_refresh_rate_switching_supported === false
      )
        return "restricted";
      if (!number || !info?.supported_refresh_rates?.includes(value)) return "rate";
      if (before.gamescope_enable_app_target_framerate && before.gamescope_disable_framelimit !== true)
        return "linked";
      client("gamescope_display_refresh_rate", value);
      break;
    case "vrr":
      if (typeof value !== "boolean" || !lim?.is_vrr_supported || typeof store.SetVRREnabled !== "function")
        return "unsupported";
      native = (next) => store.SetVRREnabled!(next as boolean);
      nativeKey = "is_vrr_enabled";
      break;
    case "filter":
      if (
        !number ||
        value < 1 ||
        value > 3 ||
        typeof store.SetSplitScalingFilter !== "function" ||
        (lim?.split_scaling_filters_available?.length && !lim.split_scaling_filters_available.includes(value))
      )
        return "unsupported";
      native = (next) => store.SetSplitScalingFilter!(next as number);
      nativeKey = "split_scaling_filter";
      break;
    case "scaler":
      if (
        !number ||
        value < 1 ||
        value > 5 ||
        typeof store.SetSplitScalingScaler !== "function" ||
        (lim?.split_scaling_scalers_available?.length && !lim.split_scaling_scalers_available.includes(value))
      )
        return "unsupported";
      native = (next) => store.SetSplitScalingScaler!(next as number);
      nativeKey = "split_scaling_scaler";
      break;
    case "sharp":
      if (
        !number ||
        typeof store.SetFSRSharpness !== "function" ||
        p()?.split_scaling_filter !== 3 ||
        value < (lim?.fsr_sharpness_min ?? 0) ||
        value > (lim?.fsr_sharpness_max ?? 5)
      )
        return "sharp";
      native = (next) => store.SetFSRSharpness!(next as number);
      nativeKey = "fsr_sharpness";
      break;
    default:
      return "unsupported";
  }
  return { native, nativeKey };
}

async function applyOne(
  id: string,
  target: Target,
  active: () => unknown,
  host: Host,
  context: ApplyContext,
) {
  const { tdp, fps, extra } = target;
  const { display, inspect, diagnose, register, remember } = context;
  try {
    const store = host.SystemPerfStore,
      api = host.SteamClient?.Settings;
    if (!store || typeof api?.SetSetting !== "function" || !host.settingsStore?.clientSettings) return "api";
    const current = () =>
      id !== "769" &&
      /^[1-9]\d{0,9}$/.test(id) &&
      Number(id) < 2147483648 &&
      String(active()) === id &&
      host.SystemPerfStore === store &&
      String(store.nCurrentGameID) === id;
    const profile = () => current() && String(store.nActiveProfileGameID) === id;
    const read = () => host.settingsStore?.clientSettings;
    const check = () => validateTarget(target, host, context);
    const supported = () => !check();
    const wait = async (test: () => boolean) => {
      for (let i = 0; i < 40 && current(); i++) {
        if (test()) return true;
        await pause(75);
      }
      return false;
    };
    if (!current()) return "game";
    const issue = check();
    if (issue) return issue;
    if (!profile() && typeof store.SetGameSpecificProfileEnabled !== "function") return "api";
    if (!inspect && !profile()) {
      const original = String(store.nActiveProfileGameID);
      await store.SetGameSpecificProfileEnabled(true);
      if (!(await wait(profile))) {
        diagnose?.("Game ID " + id + " · Profile ID " + store.nActiveProfileGameID);
        return current() ? "profile" : "game";
      }
      remember?.({
        read: () => String(store.nActiveProfileGameID),
        before: original,
        after: id,
        restore: () => store.SetGameSpecificProfileEnabled(false),
      });
      // Wait only on a real profile transition, not once per control.
      await pause(350);
      if (!profile() || !supported()) return "changed";
    }
    const before = read()!;

    const changes: [Key, number | boolean][] = [];
    if (tdp !== undefined) changes.push(["steamos_tdp_limit_enabled", true], ["steamos_tdp_limit", tdp]);
    if (fps !== undefined)
      changes.push(["gamescope_disable_framelimit", false], ["gamescope_app_target_framerate", fps]);
    if (extra) {
      const plan = planExtra(
        extra,
        store,
        display,
        before,
        host.settingsStore.settings?.bDisplayIsExternal,
        changes,
      );
      if (typeof plan === "string") return plan;
      const { native, nativeKey } = plan;
      const value = extra.value;
      if (native && nativeKey) {
        const actual = () => store.msgSettingsPerApp?.[nativeKey];
        if (typeof actual() !== typeof value) return "fields";
        if (inspect) return "ready";
        if (!profile()) return "changed";
        register?.(() => profile() && actual() === value, [[nativeKey, value]]);
        if (actual() === value) return "same";
        const old = actual();
        remember?.({ read: actual, before: old, after: value, restore: () => native(old) });
        await native(value);
        return (await wait(() => profile() && actual() === value)) ? "ok" : "verify";
      }
    }

    const describe = (s: Settings) =>
      [
        tdp !== undefined &&
          "TDP " + (s.steamos_tdp_limit_enabled === false ? "OFF" : (s.steamos_tdp_limit ?? "?")),
        fps !== undefined &&
          "FPS " + (s.gamescope_disable_framelimit ? "OFF" : (s.gamescope_app_target_framerate ?? "?")),
      ]
        .filter(Boolean)
        .join(" · ");
    const previous = extra || inspect ? "" : describe(before);
    const result = (code: string) => {
      if (!extra)
        diagnose?.(
          previous +
            " → " +
            (profile() ? describe(read() ?? {}) : "Profile ID " + store.nActiveProfileGameID),
        );
      return code;
    };
    if (fps !== undefined && before.gamescope_enable_app_target_framerate !== true) return result("unified");
    if (changes.some(([k, v]) => typeof before[k] !== typeof v)) return result("fields");
    if (inspect) return "ready";
    const valid = () =>
      profile() &&
      supported() &&
      (fps === undefined || read()?.gamescope_enable_app_target_framerate === true);
    const matches = () => valid() && changes.every(([k, v]) => read()?.[k] === v);
    const already = matches();
    for (const [key, value] of changes) {
      // Settings.SetSetting targets the current context. Recheck before each write.
      if (!valid()) return result("changed");
      const old = read()?.[key];
      if (old === value) continue;
      if (
        old === undefined ||
        typeof old !== typeof value ||
        (typeof old === "number" && (!Number.isSafeInteger(old) || old < 0 || old > 65535))
      )
        return result("fields");
      remember?.({
        read: () => read()?.[key],
        before: old,
        after: value,
        restore: () => api.SetSetting(encode(key, old)),
      });
      if ((await api.SetSetting(encode(key, value))) === false) return result("verify");
      if (!(await wait(() => valid() && read()?.[key] === value))) return result("verify");
    }
    if (register) {
      const values: MatchField[] = [...changes];
      if (fps !== undefined) values.push(["gamescope_enable_app_target_framerate", true]);
      register(matches, values);
    }
    else await pause(1200);
    return result(matches() ? (already ? "same" : "ok") : "verify");
  } catch {
    return "api";
  }
}
