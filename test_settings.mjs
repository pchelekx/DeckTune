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
    let css = "";
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node?.props) return;
      if (typeof node.type === "function") return visit(node.type(node.props));
      if (node.props.onCancelButton) buttons.cancel = node.props.onCancelButton;
      if (node.props.className === "decktune-ui") buttons.ink = node.props.style?.["--dt-ink"];
      if (node.props.className === "dt-preview") buttons.preview = true;
      if (node.props.className === "dt-game") buttons.illustrated = node.props["data-illustrated"];
      if (node.type === "style") css += node.props.children;
      if (node.props.onClick || node.props.onChange) buttons.push(node.props);
      visit(node.props.children);
    }
    visit(plugin.content);
    buttons.css = css;
    return buttons;
  }
  render()[0].onClick();
  return { render, stop: plugin.onDismount };
}
const a = await boot("russian");
assert.match(a.render()[1].rgOptions[0].label, /Как в Steam.*RU/);
assert.equal(a.render()[1].rgOptions.length, 32);
assert.equal(a.render()[2].label, "Стиль интерфейса");
assert.equal(a.render()[2].selectedOption, "classic");
assert.doesNotMatch(a.render().css, /DeckTuneTiny5/);
a.render()[2].onChange({ data: "cozy" });
assert.equal(a.render()[2].selectedOption, "cozy");
assert.match(a.render().css, /\.decktune-title,.*\.decktune-ui.*\* \{\s*font-family:DeckTuneTiny5/);
assert.equal(a.render()[3].label, "Акцентный цвет");
assert.equal(a.render()[3].rgOptions.length, 5);
assert.equal(a.render().preview, true);
assert.equal(a.render().illustrated, true);
for (const [data, color] of ["#b6baff", "#88e0bf", "#ffba94", "#8fd5ff", "#ffaacb"].entries()) {
  a.render()[3].onChange({ data });
  assert.equal(a.render().ink, color);
}
assert.equal(a.render()[4].role, "switch");
assert.equal(a.render()[4]["aria-checked"], true);
a.render()[4].onClick();
assert.equal(a.render()[4]["aria-checked"], false);
assert.equal(a.render().illustrated, false);
a.render()[1].onChange({ data: "en" });
assert.equal(a.render()[1].label, "Language");
assert.equal(a.render()[5]["aria-checked"], false);
a.render()[5].onClick();
assert.equal(store.get("decktune.search"), "launch");
a.render()[6].onChange({ data: 1 });
const source = plugin => plugin.render().find(item => item["aria-label"] === "SteamDeckHQ");
assert.equal(source(a)["aria-checked"], true);
source(a).onClick();
assert.equal(source(a)["aria-checked"], false);
a.stop();
const b = await boot("russian");
assert.equal(b.render()[1].selectedOption, "en");
assert.equal(b.render()[3].label, "Accent color");
assert.equal(b.render()[3].selectedOption, 4);
assert.equal(b.render().illustrated, false);
assert.equal(b.render().ink, "#ffaacb");
assert.equal(source(b)["aria-checked"], false);
source(b).onClick();
assert.equal(source(b)["aria-checked"], true);
assert.equal(b.render()[5]["aria-checked"], true);
b.render()[5].onClick();
assert.equal(store.get("decktune.search"), "manual");
assert.equal(b.render()[6].selectedOption, 1);
b.render()[1].onChange({ data: "auto" });
assert.match(b.render()[1].rgOptions[0].label, /Как в Steam/);
assert.equal(b.render()[2].selectedOption, "cozy");
b.render()[2].onChange({ data: "classic" });
assert.equal(b.render().preview, undefined);
assert.equal(b.render().ink, undefined);
b.render()[2].onChange({ data: "cozy" });
assert.equal(b.render().ink, "#ffaacb");
assert.equal(b.render().illustrated, false);
b.render()[2].onChange({ data: "classic" });
b.stop();
const c = await boot("english");
assert.match(c.render()[1].rgOptions[0].label, /Match Steam.*EN/);
assert.equal(c.render()[2].selectedOption, "classic");
assert.doesNotMatch(c.render().css, /DeckTuneTiny5/);
assert.equal(c.render().ink, undefined);
assert(!c.render().some(item => item.role === "switch"));
assert.equal(c.render().preview, undefined);
assert.match(c.render().css, /\.decktune-ui \.dt-report\s*\{[^}]*margin:8px 0!important/);
assert.doesNotMatch(c.render().css, /data-theme=cozy\] \.dt-report\s*\{[^}]*margin:/);
const alerts = () => c.render().filter(item => typeof item.checked === "boolean").at(-1);
assert.equal(alerts().checked, true);
alerts().onChange(false);
assert.equal(alerts().checked, false);
assert.equal(store.get("decktune.updateAlerts"), "off");
let stopped = false, prevented = false;
c.render().cancel({
  stopPropagation() { stopped = true; },
  preventDefault() { prevented = true; },
});
assert.ok(stopped && prevented);
assert.equal(c.render().cancel, undefined);
c.stop();
console.log("Steam language, manual selection, restart, notifications and default sort OK");
