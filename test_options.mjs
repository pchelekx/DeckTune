import { confirmedMarker, matchMarker, clearHistory, activeKey, canUndo, undoGame, options, inspectJobs, applySelected } from "./src/performance.ts";
import assert from "node:assert/strict";
const { extras, manual } = options({
  tdp: 8,
  details: {
    "GPU, МГц": "1200 MHz",
    "Экран, Гц": "60 Hz",
    Масштаб: "Fill",
    Фильтр: "Sharp",
    Sharpness: "3",
    VRR: "On",
    "Allow Tearing": "Off",
    "Half Rate Shading": false,
    "CPU, МГц": "3200",
    "Параметры запуска": "ignored",
    "Лимит FPS": "Выкл",
  },
});
assert.deepEqual(manual, ["CPU, МГц", "Half Rate Shading", "Параметры запуска"]);
assert.equal(extras.length, 8);
const jobs = extras.map((extra) => ({ label: extra.kind, target: { extra } }));
const s = {
  steamos_manual_gpu_clock_enabled: false,
  steamos_manual_gpu_clock_hz: 700,
  gamescope_allow_tearing: true,
  gamescope_display_refresh_rate: 90,
  gamescope_disable_framelimit: false,
  gamescope_enable_app_target_framerate: true,
};
const p = { is_vrr_enabled: false, split_scaling_filter: 1, split_scaling_scaler: 1, fsr_sharpness: 1 };
const lim = {
  is_vrr_supported: false,
  split_scaling_filters_available: [1, 2, 3],
  split_scaling_scalers_available: [1, 2, 3, 4, 5],
};
const writes = [];
const store = {
  nCurrentGameID: "123",
  nActiveProfileGameID: "0",
  msgSettingsPerApp: p,
  msgLimits: lim,
  SetGameSpecificProfileEnabled(enabled) {
    writes.push("activate");
    this.nActiveProfileGameID = enabled ? "123" : "0";
  },
  SetSplitScalingFilter(v) {
    p.split_scaling_filter = v;
  },
  SetSplitScalingScaler(v) {
    p.split_scaling_scaler = v;
  },
  SetFSRSharpness(v) {
    p.fsr_sharpness = v;
  },
  SetVRREnabled(v) {
    p.is_vrr_enabled = v;
  },
};
const hw = {
  is_manual_gpu_clock_available: true,
  manual_gpu_clock_min: 200,
  manual_gpu_clock_max: 1600,
  active_display_info: { supported_refresh_rates: [60, 90] },
};
let reads = 0;
const screen = {
  model: "OLED",
  query: async () => {
    reads++;
    return hw;
  },
};
const fields = {
  22008: "steamos_manual_gpu_clock_enabled",
  22009: "steamos_manual_gpu_clock_hz",
  21009: "gamescope_allow_tearing",
  21005: "gamescope_display_refresh_rate",
  21004: "gamescope_disable_framelimit",
};
const host = {
  SystemPerfStore: store,
  settingsStore: { clientSettings: s },
  SteamClient: {
    Settings: {
      SetSetting(data) {
        assert.equal(store.nActiveProfileGameID, "123");
        const [a, b, c, x, y = 0] = Buffer.from(data, "base64"),
          value = (x & 127) + 128 * y;
        const key = fields[((a & 127) | ((b & 127) << 7) | (c << 14)) >> 3];
        assert(key);
        writes.push(key);
        s[key] = typeof s[key] === "boolean" ? !!value : value;
      },
    },
  },
};
const inspect = () => inspectJobs("123", jobs, () => 123, screen, host);
const list = await inspect();
assert.deepEqual(
  list.map((i) => i.job.label),
  ["uncap", "gpu", "scaler", "filter", "tearing", "sharp", "vrr", "rate"],
);
assert.deepEqual(
  list.map((i) => i.reason),
  ["", "", "", "", "", "sharp", "unsupported", "linked"],
);
assert.equal(writes.length, 0);
assert.equal(p.split_scaling_filter, 1);
hw.is_manual_gpu_clock_available = false;
assert.equal((await inspect()).find((i) => i.job.label === "gpu").reason, "unsupported");
hw.is_manual_gpu_clock_available = true;
async function apply(items) {
  const statuses = [];
  const start = reads;
  assert.equal(
    await applySelected(
      "123",
      items,
      () => 123,
      screen,
      (i, v) => (statuses[i] = v),
      host,
    ),
    "done",
  );
  assert.equal(reads - start, 1, "one hardware query per batch");
  assert(
    statuses.every((v) => v === "ok"),
    JSON.stringify(statuses),
  );
}
await apply(list.filter((i) => !i.reason).map((i) => i.job));
assert.equal(s.steamos_manual_gpu_clock_hz, 1200);
assert.equal(s.gamescope_allow_tearing, false);
assert.equal(p.split_scaling_scaler, 4);
assert.equal(p.split_scaling_filter, 3);
lim.is_vrr_supported = true;
const next = await inspect();
assert(next.every((i) => !i.reason));
await apply(next.filter((i) => ["sharp", "vrr", "rate"].includes(i.job.label)).map((i) => i.job));
assert.equal(p.fsr_sharpness, 3);
assert.equal(p.is_vrr_enabled, true);
assert.equal(s.gamescope_display_refresh_rate, 60);
assert.equal(writes.filter((k) => k === "activate").length, 1);
console.log("Availability order, read-only inspection, dependencies and Steam setting writes OK");

store.nActiveProfileGameID = "0";
const last = jobs.find((j) => j.label === "gpu");
s.steamos_manual_gpu_clock_enabled = false;
s.steamos_manual_gpu_clock_hz = 700;
assert.equal(
  await applySelected(
    "123",
    [last],
    () => 123,
    screen,
    () => {},
    host,
    "fav",
  ),
  "done",
);
assert.equal(activeKey("123"), "fav");
const saved = JSON.parse(JSON.stringify(confirmedMarker("123")));
assert.equal(matchMarker("123", saved, host),"fav");
assert.equal(matchMarker("456", saved, host),"");
assert.equal(matchMarker("123", {key:"x",values:[]}, host),"");
assert.equal(matchMarker("123", {key:"x",values:[["invalid",true]]}, host),"");
assert(canUndo("123"));
assert.equal(await undoGame("123", () => 456, host), false);
s.steamos_manual_gpu_clock_hz = 900;
assert.equal(matchMarker("123",saved,host),"");
assert.equal(activeKey("123"), "");
assert.equal(await undoGame("123", () => 123, host), false);
assert.equal(s.steamos_manual_gpu_clock_hz, 900);
s.steamos_manual_gpu_clock_hz = 1200;
assert(await undoGame("123", () => 123, host));
assert.equal(s.steamos_manual_gpu_clock_hz, 700);
assert.equal(s.steamos_manual_gpu_clock_enabled, false);
assert.equal(store.nActiveProfileGameID, "0");
assert(!canUndo("123"));

clearHistory();
assert.equal(matchMarker("123", saved, host),"");
s.steamos_manual_gpu_clock_enabled=true;
s.steamos_manual_gpu_clock_hz=1200;
assert.equal(matchMarker("123", saved, host),"");
store.nActiveProfileGameID="123";
const writesBefore = writes.length;
assert.equal(matchMarker("123", saved, host),"fav");
assert.equal(writes.length,writesBefore);
