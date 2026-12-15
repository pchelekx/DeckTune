import assert from "node:assert/strict";
import { normalize, translate } from "./src/language.ts";
assert.equal(normalize("ru-RU"), "ru");
assert.equal(normalize("german"), "de");
assert.equal(translate("en", "≈ 2 ч 03 мин"), "≈ 2 h 03 min");
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) };
globalThis.DFL = { Router: {} };
globalThis.setInterval = () => 0;
globalThis.window = {
  __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit: {
    connect: () => ({ _version: 3, callable: () => async () => "OLED" }),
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
async function boot(language) {
  globalThis.SteamClient = { Settings: { GetCurrentLanguage: async () => language } };
  slots = [];
  const plugin = (await import("./dist/index.js?run=" + Math.random())).default();
  await new Promise((resolve) => setImmediate(resolve));
  function render() {
    n = 0;
    const buttons = [];
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node?.props) return;
      if (typeof node.type === "function") return visit(node.type(node.props));
      if (node.props.onClick || node.props.onChange) buttons.push(node.props);
      visit(node.props.children);
    }
    visit(plugin.content);
    return buttons;
  }
  render()[0].onClick();
  return { render, stop: plugin.onDismount };
}
const a = await boot("russian");
assert.match(a.render()[1].rgOptions[0].label, /Как в Steam.*RU/);
assert.equal(a.render()[1].rgOptions.length, 32);
a.render()[1].onChange({ data: "en" });
assert.equal(a.render()[1].label, "Language");
assert.match(a.render()[2].children, /Off/);
a.render()[2].onClick();
assert.equal(store.get("decktune.search"), "launch");
a.render()[3].onChange({ data: 1 });
a.stop();
const b = await boot("russian");
assert.equal(b.render()[1].selectedOption, "en");
assert.match(b.render()[2].children, /On/);
b.render()[2].onClick();
assert.equal(store.get("decktune.search"), "manual");
assert.equal(b.render()[3].selectedOption, 1);
b.render()[1].onChange({ data: "auto" });
assert.match(b.render()[1].rgOptions[0].label, /Как в Steam/);
b.stop();
const c = await boot("english");
assert.match(c.render()[1].rgOptions[0].label, /Match Steam.*EN/);
c.stop();
console.log("Steam language, manual selection, restart, notifications and default sort OK");
