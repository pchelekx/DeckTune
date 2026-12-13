import assert from "node:assert/strict";
import { lookupOnline, parse } from "./src/network.ts";
const messages = [],
  calls = [];
globalThis.SteamClient = { Settings: { GetCurrentLanguage: async () => "russian" } };
let tick;
globalThis.setInterval = (fn) => {
  tick = fn;
};
globalThis.SP_REACT = {};
globalThis.SP_JSX = { jsx: () => null, jsxs: () => null };
globalThis.DFL = { Router: {} };
async function network(url) {
  calls.push(url);
  if (url.endsWith("3") || !url.startsWith("https://r.jina.ai/"))
    return new Response("blocked", { status: 403 });
  if (url.includes("api.github.com")) return new Response('{"items":[]}');
  return new Response(
    "Title: test\nMarkdown Content:\n" +
      (url.endsWith("1") && url.includes("sharedeck.games")
        ? '[{"app_id":1,"id":2,"device":"steamdeck_oled","power_draw":10}]'
        : "[]"),
  );
}
globalThis.window = {
  __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit: {
    connect: () => ({
      _version: 3,
      callable: () => async () => "OLED",
      fetchNoCors: network,
      toaster: { toast: (msg) => messages.push(msg.body) },
    }),
  },
};
globalThis.localStorage = {
  getItem: (k) => ({ "decktune.search": "launch", "decktune.relayConsent": "yes", "decktune.mode": "0" })[k],
};
const plugin = (await import("./dist/index.js")).default();
for (const appid of [1, 1, 2, 3]) {
  DFL.Router.MainRunningApp = { appid };
  tick();
  await new Promise((resolve) => setImmediate(resolve));
}
assert.equal(messages.length, 3);
assert.equal(calls.length, 18);
assert.match(messages[0], /Есть настройки/);
assert.match(messages[1], /Пока нет профилей/);
assert.match(messages[2], /Ошибка/);
plugin.onDismount();
calls.length = 0;
const direct = await lookupOnline("1", 2, network, () => {});
assert.equal(direct.errors.length, 3);
assert.equal(calls.length, 3);
const relay = await lookupOnline("1", 1, network, () => {});
assert.equal(relay.rows[0].minutes, 300);
assert.equal(calls.length, 6);
assert.throws(() => parse('[{"app_id":9}]', "ShareDeck", "1"));
assert.throws(() => parse("<html>error</html>", "SteamDeckHQ", "1"));
const partial = await lookupOnline(
  "1",
  0,
  (url) => (url.includes("sharedeck.games") ? network(url) : Promise.reject(Error())),
  () => {},
);
assert.equal(partial.errors.length, 2);
assert.equal(partial.rows.length, 1);
console.log("Notifications, modes, partial failures and response validation OK");
import { verified, reportForm } from "./src/verified.ts";
const item = {
  number: 1,
  repository_url: "https://api.github.com/repos/DeckSettings/game-reports-steamos",
  state: "open",
  body: "### Device\nValve Steam Deck OLED\n### App ID\n1222140\n### TDP Limit\n10\n### Average Battery Power Draw\n15\n### Target Framerate\n<30 FPS",
};
const data = JSON.stringify({
  items: [item, { ...item, body: item.body.replace("Valve Steam Deck OLED", "Lenovo Legion Go S") }],
});
const rows = verified(data, "1222140");
assert.equal(rows.length, 1);
assert.equal(rows[0].minutes, 200);
assert.equal(rows[0].tdp, "10");
assert.equal(rows[0].fpsLabel, "<30 FPS");
assert.equal(verified(data, "1").length, 0);
const url = new URL(reportForm("1", "A & B", "OLED"));
assert.equal(url.searchParams.get("game_name"), "A & B");
assert.equal(url.searchParams.get("app_id"), "1");
assert.equal(url.host, "github.com");
console.log("Deck Verified Games filters, power, TDP and report URL OK");
