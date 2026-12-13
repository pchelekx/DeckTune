import assert from "node:assert/strict";
import { targets, fpsChoice, applyGame } from "./src/performance.ts";
assert.deepEqual(targets({ fps: 60, details: { "Расход, Вт": 9, "Средний FPS": 60 } }), {});
assert.deepEqual(targets({ tdp: "8 W", details: { "Лимит FPS": "45 FPS" } }), { tdp: 8, fps: 45 });
assert.deepEqual(targets({ tdp: "16", details: { "Лимит FPS": "40–60" } }), {});
const original = {
  steamos_tdp_limit_enabled: false,
  steamos_tdp_limit: 15,
  gamescope_enable_app_target_framerate: true,
  gamescope_app_target_framerate: 60,
  gamescope_disable_framelimit: true,
};
const menu = { clientSettings: original };
const store = {
  nCurrentGameID: "123",
  nActiveProfileGameID: "0",
  msgLimits: { fps_limit_options: [0, 30, 60] },
  msgSettingsPerApp: { tdp_limit: 8, fps_limit: 45, is_tdp_limit_enabled: true, is_fps_limit_enabled: true },
  SetGameSpecificProfileEnabled(v) {
    assert.equal(v, true);
    this.nActiveProfileGameID = "123";
    menu.clientSettings = { ...original };
  },
};
const keys = {
  22001: "steamos_tdp_limit_enabled",
  22002: "steamos_tdp_limit",
  21004: "gamescope_disable_framelimit",
  21002: "gamescope_app_target_framerate",
};
let writes = 0,
  mode = "",
  detail = "";
const host = {
  SystemPerfStore: store,
  settingsStore: menu,
  SteamClient: {
    Settings: {
      SetSetting(data) {
        assert.equal(store.nActiveProfileGameID, "123");
        writes++;
        const [a, b, c, v] = Buffer.from(data, "base64");
        const k = keys[((a & 127) | ((b & 127) << 7) | (c << 14)) >> 3];
        assert.ok(k);
        if (mode === "ignore") return;
        const prev = menu.clientSettings[k];
        menu.clientSettings[k] = typeof prev === "boolean" ? !!v : v;
        if (mode === "revert") setTimeout(() => (menu.clientSettings[k] = prev), 100);
        if (mode === "switch") store.nCurrentGameID = "456";
      },
    },
  },
};
const run = (t) =>
  applyGame(
    "123",
    t,
    () => 123,
    host,
    (d) => (detail = d),
  );
assert.equal(await run({ fps: 90 }), "fps");
const screenRun = (fps, info) =>
  applyGame("123", { fps }, () => 123, host, undefined, {
    model: "OLED",
    query: async () => ({ active_display_info: info }),
  });
assert.equal(await screenRun(40, { supported_frame_rates: [30, 45, 60] }), "fps");
assert.equal(await screenRun(45, { is_external: true }), "external");
assert.equal(writes, 0);
assert.equal(await run({ tdp: 0 }), "limits");
const first = applyGame(
  "123",
  { tdp: 8, fps: 45 },
  () => 123,
  host,
  (d) => (detail = d),
  { model: "OLED", query: async () => ({ active_display_info: { supported_frame_rates: [30, 45, 90] } }) },
);
assert.equal(await run({ tdp: 7 }), "busy");
assert.equal(await first, "ok");
assert.equal(detail, "TDP OFF · FPS OFF → TDP 8 · FPS 45");
assert.equal(original.steamos_tdp_limit, 15);
assert.equal(writes, 4);
assert.equal(await run({ tdp: 8 }), "same");
assert.equal(writes, 4);
assert.equal(await run({ tdp: 7 }), "ok");
assert.equal(await screenRun(90, { supported_frame_rates: [30, 45, 90] }), "ok");
assert.equal(menu.clientSettings.gamescope_app_target_framerate, 90);
assert.equal(menu.clientSettings.steamos_tdp_limit, 7);
assert.equal(await run({ fps: 40 }), "ok");
mode = "ignore";
assert.equal(await run({ tdp: 8 }), "verify");
mode = "revert";
assert.equal(await run({ tdp: 8 }), "verify");
mode = "switch";
const count = writes;
assert.equal(await run({ tdp: 8, fps: 30 }), "verify");
assert.equal(writes, count + 1);
store.nCurrentGameID = "123";
store.nActiveProfileGameID = "0";
store.SetGameSpecificProfileEnabled = () => {};
assert.equal(await run({ tdp: 7 }), "profile");
assert.equal(writes, count + 1);
console.log("Steam menu readback, rollback, profile isolation, ignored writes and switching OK");

const lcd = { model: "LCD", fps: 56, details: { "Лимит FPS": "Нет", "Средний FPS": 56 } };
assert.deepEqual(fpsChoice(lcd, "OLED"), { fps: 60, source: "LCD" });
assert.equal(fpsChoice(lcd, "LCD"), undefined);
assert.equal(fpsChoice({ ...lcd, model: "OLED" }, "OLED"), undefined);
for (const [field, v, fps, source] of [
  ["Лимит FPS", "40 FPS", 40, "cap"],
  ["Экран, Гц", "50 Hz", 50, "rate"],
  ["Цель", "45 FPS", 45, "target"],
]) {
  assert.deepEqual(fpsChoice({ ...lcd, details: { ...lcd.details, [field]: v } }, "OLED"), { fps, source });
}
