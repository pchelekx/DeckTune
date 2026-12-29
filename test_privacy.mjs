import assert from "node:assert/strict";
import { lookupOnline } from "./src/network.ts";
const calls = [],
  toasts = [];
const store = new Map([["decktune.mode", "0"]]);
globalThis.localStorage = { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) };
globalThis.SteamClient = { Settings: { GetCurrentLanguage: async () => "english" } };
globalThis.DFL = { Router: { MainRunningApp: { appid: 123, display_name: "Test" } } };
let tick;
globalThis.setInterval = (fn) => {
  tick = fn;
};
async function network(url, init) {
  calls.push({ url, init });
  return new Response("blocked", { status: 403 });
}
globalThis.window = {
  __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit: {
    connect: () => ({
      _version: 3,
      callable: () => async () => "OLED",
      fetchNoCors: network,
      toaster: { toast: (m) => toasts.push(m) },
    }),
  },
};
const jsx = (type, props) => ({ type, props });
globalThis.SP_JSX = { jsx, jsxs: jsx };
let slots = [],
  n = 0;
globalThis.SP_REACT = {
  useState(value) {
    const i = n++;
    if (!(i in slots)) slots[i] = typeof value === "function" ? value() : value;
    return [slots[i], (v) => (slots[i] = v)];
  },
  useEffect: (fn) => fn(),
};
const wait = () => new Promise((resolve) => setImmediate(resolve));
async function boot(run) {
  slots = [];
  const plugin = (await import("./dist/index.js?run=" + run)).default();
  await wait();
  tick();
  await wait();
  function click(label, expectedChecked) {
    n = 0;
    const buttons = [];
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node?.props) return;
      if (typeof node.type === "function") return visit(node.type(node.props));
      if (node.props.onClick || typeof node.props.checked === 'boolean') buttons.push(node.props);
      visit(node.props.children);
    }
    visit(plugin.content);
    const target = buttons.find((b) => String(b.label ?? b.children).includes(label));
    assert.ok(target, label);
    if (expectedChecked === undefined) target.onClick();
    else {
      assert.equal(target.checked, expectedChecked);
      target.onChange(!expectedChecked);
    }
  }
  return { click, stop: plugin.onDismount };
}
const a = await boot(1);
a.click("Settings");
a.click("ShareDeck", true);
a.click("Back");
assert.equal(calls.length, 0);
a.click("Find profiles");
await wait();
assert.equal(calls.length, 2);
assert(
  calls.every(
    (c) =>
      !c.url.includes("jina.ai") &&
      !c.url.includes("sharedeck.games") &&
      c.init.excludedHeaders.includes("Cookie"),
  ),
);
a.click("Settings");
a.click("Allow Jina", false);
a.click("Search · Manual");
a.click("Back");
await wait();
assert.equal(calls.length, 6);
assert.equal(calls.filter((c) => c.url.includes("jina.ai")).length, 2);
a.click("Settings");
a.click("Allow Jina", true);
a.stop();
calls.length = 0;
const b = await boot(2);
assert.equal(calls.length, 0);
b.click("Settings");
await wait();
assert.equal(calls.length, 2);
assert(!calls.some((c) => c.url.includes("jina.ai")));
b.stop();
let canceled = false;
const oversized = new ReadableStream({
  start(controller) {
    controller.enqueue(new Uint8Array(4000001));
  },
  cancel() {
    canceled = true;
  },
});
const r = await lookupOnline(
  "1",
  2,
  async () => new Response(oversized),
  () => {},
  ["ShareDeck"],
);
assert.equal(r.errors.length, 1);
assert(canceled);
const ctl = new AbortController();
let count = 0;
await lookupOnline(
  "1",
  0,
  async () => {
    count++;
    ctl.abort();
    throw Error();
  },
  () => {},
  ["ShareDeck"],
  ctl.signal,
);
assert.equal(count, 1);
console.log("Manual defaults, panel search, per-site controls, consent, revocation and stream limits OK");

store.clear();
calls.length = 0;
const c = await boot(3);
c.click("Settings");
c.click("Notifications", false);
await wait();
assert.equal(toasts.length, 1);
assert(toasts[0].showToast);
assert.equal(calls.length, 3);
assert(!calls.some((c) => c.url.includes("jina.ai")));
c.click("Allow Jina", false);
c.stop();
calls.length = 0;
const d = await boot(4);
assert.equal(calls.filter((c) => c.url.includes("jina.ai")).length, 3);
DFL.Router.MainRunningApp = { appid: 222, display_name: "Other" };
tick();
await wait();
tick();
await wait();
assert.equal(calls.filter((c) => c.url.includes("jina.ai")).length, 6);
assert.equal(toasts.length, 3);
d.stop();
console.log("Direct launch alerts and one-time relay consent across restart and game change OK");
