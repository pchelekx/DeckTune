import assert from "node:assert/strict";
import { catalog } from "./src/locales.ts";
import { languages, normalize, translate } from "./src/language.ts";
assert.equal(languages.length, 31);
for (const [input, lang] of Object.entries({
  "zh-Hant-HK": "zh-TW",
  zh_Hans: "zh-CN",
  "es-MX": "es-419",
  pt_BR: "pt-BR",
  "ko-KR": "ko",
  "nb-NO": "no",
  "en-US": "en",
  ru_RU: "ru",
}))
  assert.equal(normalize(input), lang);
for (const id of languages) {
  const l = catalog[id];
  assert.equal(normalize(l.steam), id);
  assert.equal(normalize(id), id);
  assert.deepEqual(Object.keys(l), Object.keys(catalog.en));
  for (const [k, v] of Object.entries(l)) {
    assert.equal(v, v.trim(), id + " " + k);
    assert(v.length > 0 && !/[\uFFFD\u0000-\u001f]|  |undefined|\{.+\}/.test(v), id + " " + k);
    assert.equal(v, v.normalize("NFC"));
  }
  assert(translate(id, "≈ 6 ч 15 мин").startsWith("≈ "));
}
const jsx = (type, props) => ({ type, props });
globalThis.SP_JSX = { jsx, jsxs: jsx };
let slots = [],
  n = 0,
  tick;
globalThis.setInterval = (fn) => {
  tick = fn;
};
globalThis.SP_REACT = {
  useState(value) {
    const i = n++;
    if (!(i in slots)) slots[i] = value;
    return [slots[i], (v) => (slots[i] = v)];
  },
  useEffect: (fn) => fn(),
};
globalThis.DFL = { Router: { MainRunningApp: { appid: 123, display_name: "Test game" } } };
const wait = () => new Promise((resolve) => setImmediate(resolve));
const samples = [
  {
    app_id: 123,
    id: 1,
    device: "steamdeck_oled",
    power_draw: 10,
    tdp_limit: 5,
    average_framerate: 45,
    user: { personaname: "LongName".repeat(12) },
  },
  { app_id: 123, id: 2, device: "steamdeck_lcd", power_draw: 10, tdp_limit: 7, average_framerate: 60 },
  { app_id: 123, id: 3 },
];
async function network(url) {
  const data = url.includes("sharedeck.games")
    ? samples
    : url.includes("api.github.com")
      ? { items: [] }
      : [];
  return Response.json(data);
}
globalThis.window = {
  __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit: {
    connect: () => ({ _version: 3, callable: () => async () => "OLED", fetchNoCors: network }),
  },
};
for (const id of languages) {
  const prefs = new Map();
  globalThis.localStorage = { getItem: (k) => prefs.get(k) ?? null, setItem: (k, v) => prefs.set(k, v) };
  slots = [];
  globalThis.SteamClient = { Settings: { GetCurrentLanguage: async () => catalog[id].steam } };
  const plugin = (await import("./dist/index.js?language=" + id)).default();
  await wait();
  tick();
  await wait();
  function render() {
    n = 0;
    const results = [],
      buttons = [],
      menus = [],
      cards = [],
      texts = [];
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (typeof node === "string") {
        texts.push(node);
        return;
      }
      if (!node?.props) return;
      if (typeof node.type === "function") return visit(node.type(node.props));
      const p = node.props;
      if (p["data-result"]) results.push([p["data-result"], p.children[1].props.children]);
      if (p.onClick) buttons.push(p);
      if (p.onChange) menus.push(p);
      if (p.className === "dt-card") cards.push(p);
      if (p.className === "decktune-ui") assert.equal(p.dir, id === "ar" ? "rtl" : "ltr");
      visit(p.children);
    }
    visit(plugin.content);
    return { buttons, menus, cards, texts, results };
  }
  const l = catalog[id];
  render()
    .buttons.find((btn) => btn.children === l.find)
    .onClick();
  await wait();
  const list = render();
  assert.equal(list.cards.length, 3);
  assert(list.texts.includes(l.battery));
  assert.equal(list.menus[0].rgOptions.length, 5);
  list.menus[0].onChange({ data: 2 });
  render()
    .buttons.find((btn) => btn.children?.props?.className === "dt-card")
    .onClick();
  const details = render();
  assert(details.texts.includes("LCD"));
  assert(details.texts.includes(l.tdp));
  assert(details.texts.includes("7 " + translate(id, "Вт")));
  assert(details.texts.includes(l.power + (id === "ru" ? " (Вт)" : " (W)")));
  details.buttons.find((b) => b.children === "☆ " + l.favorites).onClick();
  assert.equal(JSON.parse(prefs.get("decktune.favorites.123")).length, 1);
  assert(render().buttons.some((b) => b.children === "★ " + l.favorites));
  details.buttons.find((b) => b.children === l.compare).onClick();
  const picker = render();
  assert.equal(picker.cards.length, 2);
  assert(!picker.texts.includes("LCD"));
  picker.buttons.find((b) => b.children?.props?.className === "dt-card").onClick();
  const pair = render();
  assert(pair.texts.includes("60") && pair.texts.includes("45"));
  assert(pair.texts.includes("10"));
  assert.deepEqual(pair.results.slice(0, 2), [
    ["better", "60"],
    ["worse", "45"],
  ]);
  assert.deepEqual(
    pair.results.slice(2, 8).map(([v]) => v),
    ["worse", "better", "neutral", "neutral", "worse", "better"],
  );
  pair.buttons.find((b) => String(b.children).includes(l.diffOnly)).onClick();
  const diff = render();
  assert(!diff.texts.includes("10"));
  assert(diff.texts.includes("45"));
  diff.buttons[0].onClick();
  assert.equal(render().cards.length, 2);
  render().buttons[0].onClick();
  assert.equal(render().cards.length, 1);
  render().buttons[0].onClick();
  assert.equal(render().cards.length, 3);
  render()
    .buttons.find((b) => String(b.children).includes(l.favorites))
    .onClick();
  assert.equal(render().cards.length, 1);
  plugin.onDismount();
}
console.log("31 locales: labels, detection, text integrity, navigation, sorting and detail views OK");
