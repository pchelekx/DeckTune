import assert from "node:assert/strict";
import { rankSetting } from "./src/profiles.ts";
assert.equal(rankSetting("Обновлено", "2024-01-03", "2025-01-01"), 1);
assert.equal(rankSetting("Дата обзора", "2024-02-31", "2024-01-01"), 0);
assert.equal(rankSetting("Разрешение", "1280 × 800", "1280x720"), 1);
assert.equal(rankSetting("TDP", "7 W", "10 Вт"), 1);
assert.equal(rankSetting("TDP", "Off", "10 Вт"), 0);
assert.equal(rankSetting("Лимит FPS", "40-60", "45"), 0);
assert.equal(rankSetting("Экран, Гц", "90 Hz", "60"), 1);
const calls = [],
  toasts = [];
let tick, launch;
const nativeTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) =>
  ms === 3500 ? ((launch = fn), 0) : nativeTimeout(fn, ms, ...args);
globalThis.setInterval = (fn) => ((tick = fn), 1);
globalThis.SP_REACT = {};
globalThis.SP_JSX = { jsx: () => null, jsxs: () => null };
globalThis.DFL = { Router: {} };
globalThis.SteamClient = { Settings: { GetCurrentLanguage: async () => "russian" } };
const tag = "v9.0.0-beta.1";
globalThis.window = {
  __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit: {
    connect: () => ({
      _version: 3,
      callable: () => async () => "OLED",
      toaster: { toast: (x) => toasts.push(x) },
      fetchNoCors: async (url) => {
        calls.push(url);
        return Response.json([
          {
            tag_name: tag,
            draft: false,
            prerelease: true,
            assets: [
              {
                name: "DeckTune.zip",
                state: "uploaded",
                browser_download_url:
                  "https://github.com/pchelekx/DeckTune/releases/download/" + tag + "/DeckTune.zip",
              },
            ],
          },
        ]);
      },
    }),
  },
};
globalThis.localStorage = { getItem: () => null };
const plugin = (await import("./dist/index.js?alerts")).default();
DFL.Router.MainRunningApp = { appid: 123456 };
tick();
await launch();
tick();
assert.equal(toasts.length, 1);
assert(toasts[0].body.includes(tag));
DFL.Router.MainRunningApp = { appid: 456789 };
tick();
await launch();
assert.equal(toasts.length, 2);
assert.equal(calls.length, 1);
assert(!calls[0].includes("123456"));
DFL.Router.MainRunningApp = { appid: 32 };
tick();
plugin.onDismount();
await launch();
assert.equal(toasts.length, 2);
console.log("Comparison, update alerts, cache and dismount OK");
