import { tiny5 } from "./tiny5";
import { accents, PixelDeck, PixelSwitch, pixelLabel } from "./Cozy";
import { cacheBytes, clearCache, expires, fresh, loadCache, mergeRows, storeEntry } from "./cache";
import { fpsChoice, confirmedMarker, matchMarker, type Marker, canUndo, clearHistory, undoGame } from "./performance";
import { rankSetting, readPresets, recommend, reportKey, sortedReports, type Preset } from "./profiles";
import { ApplyProfile, action } from "./ApplyProfile";
import { chargeCells, clockDuration, durationMinutes, durationRange, remainingMinutes, durationLabel, type Battery } from "./battery";
import pkg from "../package.json";
import { checkUpdates, releases } from "./updates";
import { catalog } from "./locales";
import {
  languages,
  type Lang,
  readChoice,
  fallback,
  steamLanguage,
  translate,
  type Choice,
} from "./language";
import { reportForm } from "./verified";
import {
  ButtonItem,
  DialogButton,
  ToggleField,
  DropdownItem,
  Focusable,
  PanelSection,
  PanelSectionRow,
  Navigation,
  Router,
} from "@decky/ui";
import { callable, definePlugin, toaster, fetchNoCors } from "@decky/api";
import { useEffect, useState } from "react";

import { lookupOnline, sourceNames, modes, type Results, type Report } from "./network";
const installedTag = "v" + pkg.version;
let updateRequest: AbortController | undefined;
type Search = "manual" | "panel" | "launch";
const searchNames = { manual: "Вручную", panel: "При открытии", launch: "При запуске игры" };
const nextSearch = { manual: "panel", panel: "launch", launch: "manual" } as const;
function readIndex(key: string, max: number, fallback: number) {
  const raw = readSetting(key);
  if (raw === null) return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= max && String(n) === raw ? n : fallback;
}
function readSearch(): Search {
  const v = readSetting("search");
  return v === "launch" || v === "panel" ? v : "manual";
}
type State = Results & {
  charge?: Battery;
  favorites: string[];
  active: string;
  alerts: boolean;
  downloading?: boolean;
  file?: string;
  downloadError?: string;
  release?: string;
  search: Search;
  enabled: typeof sourceNames;
  relay: boolean;
  checked: boolean;
  cachedAt?: number;
  cachedOnly?: boolean;
  cacheFailed?: boolean;
  retryAfter?: number;
  id: string;
  game: string;
  busy: boolean;
  mode: number;
  model: string;
  theme: "classic" | "cozy";
  accent: number;
  illustration: boolean;
  choice: Choice;
  detected: Lang;
  notify: boolean;
  initialSort: number;
  saveFailed: boolean;
};

const device = callable<[], string>("device");
const batteryState = callable<[], Battery | null>("battery_state");
const sample = callable<[], string>("sample");
function readSetting(key: string) {
  try {
    return localStorage.getItem("decktune." + key);
  } catch {
    return null;
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem("decktune." + key, value);
    update({ saveFailed: false });
  } catch {
    update({ saveFailed: true });
  }
}
const relayAllowed = readSetting("relayConsent") === "yes";
let state: State = {
  favorites: [],
  active: "",
  alerts: readSetting("updateAlerts") !== "off",
  search: readSearch(),
  relay: relayAllowed,
  checked: false,
  enabled: sourceNames.filter((name) => readSetting(name) !== "off"),
  accent: readIndex("accent", accents.length - 1, 0),
  illustration: readSetting("illustration") !== "off",
  theme: readSetting("theme") === "cozy" ? "cozy" : "classic",
  choice: readChoice(),
  detected: fallback(),
  notify: readSetting("notify") !== "off",
  initialSort: readIndex("sort", 4, 0),
  saveFailed: false,
  id: "",
  game: "",
  busy: false,
  status: [],
  mode: relayAllowed ? readIndex("mode", 2, 2) : 2,
  model: "",
  rows: [],
  errors: [],
};
const listeners = new Set<(s: State) => void>();
function lang() {
  return state.choice === "auto" ? state.detected : state.choice;
}
function L() {
  return catalog[lang()];
}
function t(text: string) {
  return translate(lang(), text);
}
function diagnostic(text: string) {
  return text
    .split(/( · | → )/)
    .map(t)
    .join("");
}
let sequence = 0;
let active: AbortController | undefined;
function resetSearch() {
  sequence++;
  active?.abort();
  update({ busy: false, checked: false, rows: [], status: [], errors: [], cachedAt: undefined, cachedOnly: false, retryAfter: 0 });
}
function panelLookup() {
  if (!state.id || state.busy || !state.enabled.length) return;
  if (state.search === "manual") {
    if (!state.checked) void lookup(state.id, state.game);
  } else if (!state.checked || (state.retryAfter && Date.now() >= state.retryAfter)) {
    void lookup(state.id, state.game, "panel");
  }
}
function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn(state));
}

async function lookup(id: string, game: string, refresh: boolean | "panel" = false) {
  active?.abort();
  active = new AbortController();
  const request = ++sequence;
  const sources = state.enabled;
  const snapshot = loadCache(id, sources);
  const rows = () => sources.flatMap(source => snapshot[source]?.rows ?? []);
  const stamp = () => {
    const entries = Object.values(snapshot);
    const populated = entries.filter(e => e.rows.length);
    return entries.length ? Math.min(...(populated.length ? populated : entries).map(e => e.time)) : undefined;
  };
  const search = !!id && sources.length > 0 && (!!refresh || state.search === "launch");
  const pending = sources.filter(source => refresh === true || !fresh(snapshot[source]));
  const retryAfter = () => {
    const now = Date.now();
    return Math.min(...sources.map(source => {
      const entry = snapshot[source];
      return entry && fresh(entry, now) ? expires(entry) : now + 300000;
    }));
  };
  const cached = rows();
  update({
    id, game,
    busy: search && pending.length > 0,
    checked: search || (state.search === "manual" && cached.length > 0),
    status: [], errors: [], rows: cached,
    cachedAt: stamp(), cachedOnly: true, cacheFailed: false,
    retryAfter: search && !pending.length ? retryAfter() : 0,
  });
  if (!search) return;
  let announced = false;
  function announce(body: string) {
    if (announced || refresh || !state.notify || sequence !== request) return;
    announced = true;
    toaster.toast({ title: "DeckTune · " + game, body, duration: 5500, playSound: false, showToast: true });
  }
  if (cached.length) announce(L().found);
  if (!pending.length) {
    if (!cached.length) announce(L().empty + " · " + L().report);
    return;
  }
  let failed = false;
  let data: Results;
  try {
    data = await lookupOnline(
      id,
      state.relay ? state.mode : 2,
      fetchNoCors,
      partial => {
        if (request !== sequence) return;
        update({ ...partial, rows: rows(), cachedAt: stamp(), cachedOnly: false });
        if (partial.rows.length) announce(L().found);
      },
      pending,
      active.signal,
      snapshot,
      (source, entry) => {
        if (request !== sequence) return;
        const old = snapshot[source];
        if (old?.rows !== entry.rows) entry.rows = mergeRows(old?.rows ?? [], entry.rows);
        snapshot[source] = entry;
        if (!storeEntry(id, source, entry)) failed = true;
      },
    );
  } catch {
    data = { rows: [], errors: ["Ошибка DeckTune"], status: [] };
  }
  if (request !== sequence) return;
  data.rows = rows();
  update({ ...data, busy: false, cachedAt: stamp(), cacheFailed: failed,
    cachedOnly: !data.status.length, retryAfter: retryAfter() });
  announce(
    data.rows.length
      ? L().found
      : data.errors.length
        ? L().network + " · " + L().error
        : L().empty + " · " + L().report,
  );
}

let marker: Marker | undefined;
function loadMarker(id: string) {
  try {
    marker = id ? JSON.parse(readSetting("active." + id) || "null") : undefined;
  } catch {
    marker = undefined;
  }
}
function rememberActive(id: string, next?: Marker) {
  if (state.id !== id) return;
  marker = next;
  save("active." + id, JSON.stringify(next ?? null));
  update({ active: matchMarker(id, marker) });
}
function removeLegacyHistory() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && /^decktune\.history\.\d+$/.test(key)) localStorage.removeItem(key);
    }
  } catch { update({ saveFailed: true }); }
}

let batteryDue = 0,
  readingBattery = false;
async function refreshBattery() {
  if (readingBattery) return;
  readingBattery = true;
  try {
    const data = await batteryState().catch(() => null);
    const charge =
      data && Number.isInteger(data.percent) && data.percent >= 0 && data.percent <= 100 ? data : undefined;
    if (state.charge?.percent !== charge?.percent || state.charge?.wh !== charge?.wh) update({ charge });
  } finally {
    batteryDue = Date.now() + 30000;
    readingBattery = false;
  }
}
function readFavorites(id: string): string[] {
  try {
    const keys = JSON.parse(readSetting("favorites." + id) || "[]");
    return Array.isArray(keys) ? keys.filter((k) => typeof k === "string") : [];
  } catch {
    return [];
  }
}
function toggleFavorite(id: string, key: string) {
  if (id !== state.id) return;
  const favorites = state.favorites.includes(key)
    ? state.favorites.filter((v) => v !== key)
    : [...state.favorites, key];
  save("favorites." + id, JSON.stringify(favorites));
  if (!state.saveFailed) update({ favorites });
}
let launchTimer: ReturnType<typeof setTimeout> | undefined;
let launchGeneration = 0;
let releaseCache: { until: number; tag: string } | undefined;
function scheduleRelease(id: string) {
  clearTimeout(launchTimer);
  const generation = ++launchGeneration;
  if (!id || !state.alerts) return;
  launchTimer = setTimeout(async () => {
    if (!releaseCache || releaseCache.until <= Date.now()) await checkRelease(true);
    if (generation !== launchGeneration || !state.alerts || String(Router.MainRunningApp?.appid) !== id)
      return;
    const tag = releaseCache?.tag;
    if (tag && releaseCache!.until > Date.now())
      toaster.toast({
        title: "DeckTune",
        body: L().available + " " + tag + " · " + L().settings + " → " + L().updates,
        duration: 6000,
        playSound: false,
        showToast: true,
      });
  }, 3500);
}
function poll() {
  if (listeners.size && state.id && Date.now() >= batteryDue) void refreshBattery();
  const app = Router.MainRunningApp;
  const n = Number(app?.appid);
  const id =
    n > 0 && n < 2147483648 && ![228980, 1070560, 1391110, 1493710, 1887720].includes(n) ? String(n) : "";
  if (state.id !== id) {
    clearHistory();
    scheduleRelease(id);
    loadMarker(id);
    update({ favorites: readFavorites(id), active: matchMarker(id, marker) });
    void lookup(id, app?.display_name || id);
  } else if (listeners.size && id) {
    const active = matchMarker(id, marker);
    if (active !== state.active) update({ active });
  }
}

const saveZip = callable<[string], { file?: string; error?: string }>("download_update");
async function downloadZip(tag: string) {
  if (state.downloading || tag !== state.release) return;
  update({ downloading: true, file: undefined, downloadError: undefined });
  try {
    const result = await saveZip(tag);
    if (result.file !== "Downloads/DeckTune-" + tag + ".zip")
      update({ downloadError: result.error || "ZIP" });
    else update({ file: result.file });
  } catch {
    update({ downloadError: "Decky" });
  } finally {
    update({ downloading: false });
  }
}
async function checkRelease(automatic = false) {
  if (updateRequest || state.downloading) return;
  const ctl = new AbortController();
  updateRequest = ctl;
  if (!automatic) update({ release: "pending", file: undefined, downloadError: undefined });
  try {
    const tag = await checkUpdates(installedTag, fetchNoCors, ctl);
    if (updateRequest === ctl) {
      releaseCache = { tag, until: Date.now() + 3600000 };
      update({
        release: tag || "current",
        ...(tag !== state.release ? { file: undefined, downloadError: undefined } : {}),
      });
    }
  } catch {
    if (!automatic && updateRequest === ctl) update({ release: "failed" });
  } finally {
    if (updateRequest === ctl) updateRequest = undefined;
  }
}
function updatePanel(s: State) {
  const tag = s.release?.startsWith("v") ? s.release : "";
  const l = L();
  const Switch = s.theme === "cozy" ? PixelSwitch : ToggleField;
  const alertLabel = l.notifications + " · " + l.launch;
  const toggleAlerts = () => {
    save("updateAlerts", s.alerts ? "off" : "on");
    update({ alerts: !s.alerts });
    scheduleRelease(s.id);
  };
  return (
    <PanelSection>
      {sectionLabel("refresh", l.updates)}
      <PanelSectionRow><small>{installedTag}</small></PanelSectionRow>
      <PanelSectionRow>
        <div style={{ fontSize: 14, lineHeight: 1.5 }}>
          {l.github}
          {s.release && (
            <p>
              {tag
                ? l.available + " " + tag
                : s.release === "pending"
                  ? l.checking
                  : s.release === "current"
                    ? l.current
                    : l.error}
            </p>
          )}
        </div>
      </PanelSectionRow>
      <PanelSectionRow>
        <Switch label={alertLabel} checked={s.alerts} onChange={toggleAlerts} />
      </PanelSectionRow>
      {!s.downloading && s.release !== "pending" && action(l.check, () => void checkRelease())}
      {tag && !s.downloading && !s.file && action(l.zip + " ↓", () => void downloadZip(tag))}
      {s.downloading && <PanelSectionRow>{l.loading}</PanelSectionRow>}
      {s.downloadError && (
        <PanelSectionRow>
          <p style={{ color: "var(--dt-warn)" }}>
            {l.error} ·{" "}
            {s.downloadError === "network"
              ? l.network
              : s.downloadError === "exists"
                ? l.conflict
                : s.downloadError}
          </p>
        </PanelSectionRow>
      )}
      {s.file && (
        <PanelSectionRow>
          <div style={{ overflowWrap: "anywhere", lineHeight: 1.55 }}>
            <p dir="ltr" style={{ color: "var(--dt-good)" }}>
              ✓ {s.file}
            </p>
            {l.install}
            <p dir="ltr">Decky → Developer → Install Plugin from ZIP File</p>
          </div>
        </PanelSectionRow>
      )}
      {(tag || s.release === "failed") &&
        action(l.releases + " ↗", () => open(tag ? releases + "/tag/" + tag : releases))}
    </PanelSection>
  );
}
function sortMenu(label: string, selected: number, choose: (index: number) => void, compact = false) {
  return (
    <PanelSectionRow>
      <DropdownItem
        layout="below"
        label={compact ? undefined : label}
        renderButtonValue={compact ? () => pixelLabel("sort", t(sorts[selected])) : undefined}
        menuLabel={label}
        selectedOption={selected}
        rgOptions={sorts.map((key, data) => ({ data, label: t(key) }))}
        onChange={(v) => choose(v.data)}
      />
    </PanelSectionRow>
  );
}
function sectionLabel(icon: Parameters<typeof pixelLabel>[0], text: string) {
  return (
    <PanelSectionRow>
      <div className="dt-section">{state.theme === "cozy" ? pixelLabel(icon, text) : text}</div>
    </PanelSectionRow>
  );
}

function recipientsList(s: State) {
  return s.enabled.length && s.relay && s.mode !== 2 ? [...s.enabled, "Jina"] : s.enabled;
}
function recipients(s: State) {
  const names = recipientsList(s);
  return (
    <PanelSectionRow>
      <div className="dt-notice">
        {names.length ? L().recipients : L().enable}
        {names.map(name => <div key={name}>{name}</div>)}
      </div>
    </PanelSectionRow>
  );
}

function gameHeading(s: State) {
  const l = L();
  const illustrated = s.theme === "cozy" && s.illustration;
  return (
    <div className="dt-game" data-illustrated={illustrated}>
      {illustrated && <PixelDeck />}
      <strong dir="auto">{s.game || l.start}</strong>
      <span>{l.deck} {badge(s.model)}</span>
    </div>
  );
}

function cozySettings(s: State) {
  const l = L();
  return (
    <>
      <PanelSectionRow>
        <DropdownItem
          label={l.accent}
          menuLabel={l.accent}
          layout="below"
          selectedOption={s.accent}
          rgOptions={accents.map(([key, color], data) => ({
            data,
            label: <span><span aria-hidden="true" style={{ color }}>■ </span>{l[key]}</span>,
          }))}
          onChange={({ data }) => {
            save("accent", String(data));
            update({ accent: data });
          }}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <PixelSwitch label={l.illustration} checked={s.illustration} onChange={illustration => {
          save("illustration", illustration ? "on" : "off");
          update({ illustration });
        }} />
      </PanelSectionRow>
      <PanelSectionRow>
        <div className="dt-preview">
          <div className="dt-section">{l.preview}</div>
          {gameHeading(s)}
          {s.charge && (
            <>
              <div className="dt-charge-line"><span>{l.battery}</span><bdi>{s.charge.percent}%</bdi></div>
              <CozyCharge percent={s.charge.percent} color={chargeColor(s.charge.percent, s.accent)} />
            </>
          )}
        </div>
      </PanelSectionRow>
    </>
  );
}

function settingsPanel(s: State, back: () => void) {
  const Switch = s.theme === "cozy" ? PixelSwitch : ToggleField;
  const l = L();
  return (
    <>
      <PanelSection>
        {action("‹ " + l.back, back)}
        {sectionLabel("settings", l.appearanceSection)}
        <PanelSectionRow>
          <DropdownItem
            label={l.language}
            menuLabel={l.language}
            layout="below"
            selectedOption={s.choice}
            rgOptions={[
              { data: "auto", label: l.match + " (" + s.detected.toUpperCase() + ")" },
              ...languages.map((data) => ({ data, label: catalog[data].name })),
            ]}
            onChange={({ data }) => {
              save("language", data);
              update({ choice: data });
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <DropdownItem
            label={l.appearance}
            menuLabel={l.appearance}
            layout="below"
            selectedOption={s.theme}
            rgOptions={[
              { data: "classic", label: l.classic },
              { data: "cozy", label: "Cozy" },
            ]}
            onChange={({ data }) => {
              save("theme", data);
              update({ theme: data });
            }}
          />
        </PanelSectionRow>
        {s.theme === "cozy" && cozySettings(s)}
        {sectionLabel("search", l.reportSearch)}
        {recipients(s)}
        {s.enabled.length > 0 && (
          <PanelSectionRow>
            <Switch
              label={l.notifications + " · " + l.launch}
              checked={s.search === "launch" && s.notify}
              onChange={() => {
                if (s.search === "launch" && s.notify) {
                  save("notify", "off");
                  update({ notify: false });
                  const previous = readSetting("beforeAlerts");
                  if (previous === "panel" || previous === "manual") {
                    resetSearch();
                    save("search", previous);
                    update({ search: previous });
                    save("beforeAlerts", "");
                  }
                  return;
                }
                if (s.search !== "launch") {
                  save("beforeAlerts", s.search);
                  save("search", "launch");
                }
                save("notify", "on");
                update({ notify: true, search: "launch" });
                if (s.id) void lookup(s.id, s.game);
              }}
            />
          </PanelSectionRow>
        )}
        {sortMenu(l.defaultSort, s.initialSort, (initialSort) => {
          save("sort", String(initialSort));
          update({ initialSort });
        })}
        {action(l.search + " · " + t(searchNames[s.search]), () => {
          const search = nextSearch[s.search];
          save("beforeAlerts", "");
          resetSearch();
          save("search", search);
          update({ search });
          if (search === "launch" && s.id) void lookup(s.id, s.game);
        })}
        {s.saveFailed && <PanelSectionRow>{l.save}</PanelSectionRow>}
      </PanelSection>
      {networkPanel(s)}
      <PanelSection>
        {sectionLabel("sources", l.cache)}
        <PanelSectionRow><small>≈ {Math.ceil(cacheBytes()/1024)} KiB</small></PanelSectionRow>
        {action(l.clearCache, () => {
          resetSearch();
          const ok = clearCache();
          update({cacheFailed: !ok, checked: ok && !!state.id && !!state.enabled.length && state.search !== "manual"});
        })}
        {s.cacheFailed && <PanelSectionRow>{l.error}</PanelSectionRow>}
      </PanelSection>
      {updatePanel(s)}
    </>
  );
}
function networkPanel(s: State) {
  const Switch = s.theme === "cozy" ? PixelSwitch : ToggleField;
  const l = L();
  return (
    <PanelSection>
      {sectionLabel("sources", l.sources)}
      {sourceNames.map((name) => (
        <PanelSectionRow key={name}>
          <Switch label={name} checked={s.enabled.includes(name)} onChange={() => {
            const wasEnabled = s.enabled.includes(name);
            resetSearch();
            save(name, wasEnabled ? "off" : "on");
            update({ enabled: wasEnabled ? s.enabled.filter((n) => n !== name) : [...s.enabled, name] });
          }} />
        </PanelSectionRow>
      ))}
      {sectionLabel("privacy", l.privacy)}
      <PanelSectionRow>
        <div className="dt-notice">
          {s.id && <div>App ID <bdi>{s.id}</bdi></div>}
          Jina · IP + App ID
        </div>
      </PanelSectionRow>
      <PanelSectionRow>
        <Switch label={l.allow} checked={s.relay} onChange={() => {
          resetSearch();
          save("relayConsent", s.relay ? "no" : "yes");
          const mode = s.relay ? 2 : 0;
          save("mode", String(mode));
          update({ relay: !s.relay, mode });
        }} />
      </PanelSectionRow>
      {s.relay &&
        action(l.connection + " · " + t(modes[s.mode]), () => {
          const mode = (s.mode + 1) % modes.length;
          save("mode", String(mode));
          update({ mode });
          resetSearch();
        })}
      <PanelSectionRow>
        <div style={{ fontSize: 14, lineHeight: 1.55, overflowWrap: "anywhere" }}>
          {s.mode === 0 ? l.direct + " → " + l.error + " → Jina" : t(modes[s.mode])}
          {s.status.map((v) => (
            <div key={v} style={{ color: "var(--dt-good)" }}>
              {diagnostic(v)}
            </div>
          ))}
          {s.errors.map((v) => (
            <div key={v} style={{ color: "var(--dt-warn)" }}>
              {diagnostic(v)}
            </div>
          ))}
        </div>
      </PanelSectionRow>
    </PanelSection>
  );
}
const sorts = ["Моя модель", "Больше времени", "Выше FPS", "OLED первыми", "LCD первыми"];
function badge(kind: string) {
  return <bdi className="dt-model" data-model={kind || ""}>{kind || L().unknown}</bdi>;
}
function Mark() {
  return (
    <svg width="26" height="26" viewBox="0 0 128 128" aria-hidden="true">
      <rect width="128" height="128" rx="29" fill="#101D2D" />
      <path
        d="M29 27H62a37 37 0 0 1 0 74H29"
        fill="none"
        stroke="#F3F8FC"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path d="M28 52H74M28 76H74" stroke="#57bdf9" strokeWidth="9" strokeLinecap="round" />
      <circle cx="59" cy="52" r="9" fill="#57bdf9" />
      <circle cx="41" cy="76" r="9" fill="#57bdf9" />
    </svg>
  );
}
function chargeColor(percent: number, accent?: number) {
  if (percent <= 10) return "var(--dt-low)";
  if (percent <= 25) return "var(--dt-warn)";
  return accent === undefined ? "var(--dt-ink)" : accents[accent][1];
}

function CozyCharge({ percent, color }: { percent: number; color: string }) {
  const [ref] = useState<{ current: HTMLCanvasElement | null }>({ current: null });
  useEffect(() => {
    const canvas = ref.current;
    const win = canvas?.ownerDocument.defaultView;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !win || !ctx) return;
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.round(rect.width * win.devicePixelRatio);
      const height = Math.round(rect.height * win.devicePixelRatio);
      const cells = chargeCells(width, percent);
      if (!cells.length || !height) return;
      canvas.width = width;
      canvas.height = height;
      const style = win.getComputedStyle(canvas);
      if (style.direction === "rtl") {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }
      const inset = cells[0].x;
      const last = cells[cells.length - 1];
      ctx.beginPath();
      ctx.roundRect(inset, 0, last.x + last.size - inset, height, 4);
      ctx.clip();
      for (const { x, size, fill } of cells) {
        ctx.fillStyle = "#ffffff24";
        ctx.fillRect(x, 0, size, height);
        ctx.fillStyle = style.color;
        ctx.fillRect(x, 0, fill, height);
      }
    };
    const observer = new win.ResizeObserver(draw);
    observer.observe(canvas);
    draw();
    return () => observer.disconnect();
  }, [percent, color]);
  return <canvas aria-hidden="true" ref={ref} className="dt-cells" style={{ color }} />;
}

function metric(label: string, value: string, compact = value) {
  return (
    <div className="dt-metric">
      <span>{label}</span>
      <bdi data-long={compact.length > 8} aria-label={compact !== value ? value : undefined}>{compact}</bdi>
    </div>
  );
}

function clockLabel(minutes: number[]) {
  return minutes.map(clockDuration).join("–") + " " + L().hoursShort;
}
function reportTime(r: Report) {
  if (state.theme === "cozy") {
    const minutes = r.minutes || durationMinutes(r.battery);
    if (minutes > 0) return clockLabel([minutes]);
  }
  const range = durationRange(r.battery);
  return range ? clockLabel(range) : t(r.battery);
}
function remaining(r: Report) {
  const cozy = state.theme === "cozy";
  const n = remainingMinutes(r, state.charge, state.model);
  if (n != null) return cozy ? clockLabel([n]) : t(durationLabel(n));
  const range = state.charge && durationRange(r.battery, state.charge.percent);
  return range ? (cozy ? "" : "≈ ") + clockLabel(range) : "";
}
function shortAuthor(r: Report, author: string) {
  return r.source === "Deck Verified Games" ? author.split(" · ")[0] : author;
}
function card(r: Report, full = false) {
  const key = reportKey(r);
  const isActive = state.active === key;
  const time = remaining(r);
  const fps = r.fpsLabel?.replace(/ *fps$/i, "") || String(r.fps || "—");
  const battery = (reportTime(r) || "—").replace(/ (00 мин|00 min)$/, "");
  const percent = state.charge?.percent;
  const author = r.title === "Рекомендации редакции" ? "SteamDeckHQ" : r.title;
  const tdp = power(r.tdp);
  const byline = full ? author : shortAuthor(r, author);
  const favorite = state.favorites.includes(key);
  return (
    <div className="dt-card" data-active={isActive} data-full={full}>
      <div className="dt-byline">
        {badge(r.model)}
        <bdi className="dt-author">{byline || r.source}</bdi>
        {favorite && <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-label={L().favorites}>
          <path d="m12 2 3 6.4 7 1-5 5 .9 7-5.9-3.3-6.1 3.3 1.1-7-5-5 7-1Z"/>
        </svg>}
        {author && author !== r.source && <bdi className="dt-site">{r.source}</bdi>}
      </div>
      {isActive && <div className="dt-active">{L().active}</div>}
      <div className="dt-values">
        {metric("FPS", fps)}
        {metric("TDP", tdp, !full && tdp === L().unlimited ? "∞" : tdp)}
        {metric(L().inReport, battery)}
      </div>
      {percent !== undefined && time && (
        <div className="dt-charge">
          <div className="dt-charge-line">
            <span>{L().battery} <bdi dir="ltr">{percent}%</bdi></span>
            <bdi title={L().estimate}>{time}</bdi>
          </div>
          {state.theme === "cozy" ? <CozyCharge percent={percent} color={chargeColor(percent, state.accent)} /> : (
            <div className="dt-track" aria-hidden="true">
              <div className="dt-fill" style={{ width: percent + "%", backgroundColor: chargeColor(percent) }} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
function power(v: Report["tdp"]) {
  if (v === "No" || v === "Disabled") return t("Без лимита");
  return Number(v) > 0 ? v + " " + t("Вт") : t(String(v || "—"));
}
function open(url: string) {
  Navigation.NavigateToExternalWeb(url);
}
function DeckTitle() {
  return (
    <span className="decktune-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <Mark />
      DeckTune
    </span>
  );
}
// Scoped to DeckTune so other Decky panels keep their own controls.
// Decky mounts the plugin title outside the panel. Load these rules only in Cozy.
const cozyFont = tiny5 + `
  .decktune-title, .decktune-ui[data-theme=cozy], .decktune-ui[data-theme=cozy] * {
    font-family:DeckTuneTiny5,"Motiva Sans",sans-serif !important;
    font-weight:400 !important;
    font-synthesis:none;
  }
`;
const panelCss = `
  .decktune-ui {
    --dt-text:#f2f5f7; --dt-secondary:#c7cfd5; --dt-muted:#adb8c1; --dt-line:#ffffff17;
    --dt-surface:#262b30; --dt-raised:#30373d; --dt-ink:#82d2ff;
    --dt-low:#ffa69d; --dt-warn:#ffbb74; --dt-good:#98dfbb;
    overflow-anchor:none; isolation:isolate; min-width:0; color:var(--dt-text);
    padding-top:var(--dt-gap,56px); box-sizing:border-box; font-variant-numeric:tabular-nums;
    line-height:1.4; font-size:14px; letter-spacing:0;
  }
  .decktune-ui[data-theme=cozy] {
    --dt-text:#fff3df; --dt-secondary:#ded6cc; --dt-muted:#c6bfb8;
    --dt-surface:#232225; --dt-raised:#302e32; --dt-ink:#b6baff;
    --dt-good:#a4deb9; --dt-line:#fff3df20; background:#171618;
  }
  .decktune-ui .dt-notice {font-size:14px;line-height:1.45;color:var(--dt-secondary);overflow-wrap:anywhere}
  .decktune-ui .dt-notice>div {color:var(--dt-text)}
  .decktune-ui .dt-section {font-size:16px;line-height:1.25;margin:12px 0 4px;overflow-wrap:anywhere}
  .decktune-ui[data-theme=cozy] .dt-notice {font-size:16px}
  .decktune-ui[data-theme=cozy] .dt-author {font-size:16px}
  .decktune-ui[data-theme=cozy] .dt-site {color:var(--dt-muted);font-size:13px}
  .decktune-ui[data-theme=cozy] .dt-charge {margin-top:8px}
  .decktune-ui[data-theme=cozy] .dt-charge-line>bdi {font-size:18px}
  .decktune-ui[data-theme=cozy] .dt-values {margin-top:8px}
  .decktune-ui[data-theme=cozy] .dt-card[data-full=true] .dt-byline {flex-wrap:wrap}
  .decktune-ui[data-theme=cozy] .dt-card[data-full=true] .dt-site {flex-basis:100%;max-width:none}
  .decktune-ui[data-theme=cozy] .dt-setting strong {color:var(--dt-text);font-size:16px}
  .decktune-ui[data-theme=cozy] .dt-setting:focus-within {background:var(--dt-surface)}
  .decktune-ui[data-theme=cozy] .dt-unavailable {border-inline-start:2px solid var(--dt-line);padding-inline-start:8px}
  .decktune-ui[data-theme=cozy] .dt-unavailable small {display:block;line-height:1.35}
  .decktune-ui[data-theme=cozy] [data-result] {box-shadow:inset 0 0 0 1px var(--dt-line)}

  .decktune-ui[data-theme=cozy] :is(.dt-game>span,.dt-byline,.dt-model,.dt-active,.dt-metric span,.dt-charge-line,small) {font-size:14px}
  .decktune-ui[data-theme=cozy] .dt-section {font-size:20px;color:var(--dt-ink)}
  .decktune-ui[data-theme=cozy] .dt-game strong {font-size:22px}
  .decktune-ui[data-theme=cozy] .dt-metric bdi[data-long=false] {font-size:20px}
  .decktune-ui[data-theme=cozy] .dt-game {
    display:grid;grid-template-columns:72px minmax(0,1fr);align-items:center;gap:4px 12px;padding:4px 0;
  }
  .decktune-ui[data-theme=cozy] .dt-game[data-illustrated=false] {grid-template-columns:minmax(0,1fr)}
  .decktune-ui .dt-preview {width:100%;padding:12px;box-sizing:border-box;background:var(--dt-surface);border-radius:8px}
  .decktune-ui .dt-preview .dt-section {margin:0 0 4px}
  .decktune-ui[data-theme=cozy] .dt-preview .dt-game[data-illustrated=true] {grid-template-columns:42% minmax(0,1fr)}
  .decktune-ui .dt-preview .dt-game>svg {width:100%;height:auto}
  .decktune-ui[data-theme=cozy] .dt-game>svg {grid-row:1 / 3}
  .decktune-ui .dt-pixel-label {display:inline-flex;align-items:center;gap:8px;max-width:100%;vertical-align:middle}
  .decktune-ui .dt-pixel-label svg {flex:none}
  .decktune-ui .dt-pixel-label span {white-space:normal;overflow-wrap:anywhere;line-height:1.3}
  .decktune-ui[data-theme=cozy] .dt-card {border-radius:8px}
  .decktune-ui[data-theme=cozy] .dt-metric:last-child bdi[data-long=true] {font-size:15px}
  .decktune-ui[data-theme=cozy] .dt-metric + .dt-metric {
    border-inline-start:1px solid var(--dt-line); padding-inline-start:8px;
  }
  .decktune-ui[data-theme=cozy] .dt-active {color:var(--dt-text)}
  .decktune-ui[data-theme=cozy] .dt-active:before {
    width:12px; height:10px; border-radius:0; background:#ff6268;
    clip-path:polygon(0 20%,16% 20%,16% 0,40% 0,40% 20%,60% 20%,60% 0,84% 0,84% 20%,100% 20%,100% 50%,84% 50%,84% 70%,67% 70%,67% 85%,58% 85%,58% 100%,42% 100%,42% 85%,33% 85%,33% 70%,16% 70%,16% 50%,0 50%);
  }
  .decktune-ui .dt-cells {display:block;width:100%;height:8px;margin-top:4px;image-rendering:pixelated}
  .decktune-ui[data-theme=cozy] .dt-model:is([data-model=LCD],[data-model=OLED]) {
    padding:2px 6px; border-radius:4px; background:#ffa34720; color:#ffb369;
  }
  .decktune-ui[data-theme=cozy] .dt-model[data-model=LCD] {color:#90bdff;background:#589fff25}
  .decktune-ui[data-theme=cozy] button:not(.dt-report,.dt-switch) {border-radius:8px}
  .decktune-ui[data-theme=cozy] button:not(.dt-report,.dt-switch):is(.gpfocus,:focus-visible) {
    background:var(--dt-text); color:#201e22; outline-color:var(--dt-text);
  }
  .decktune-ui[data-theme=cozy] .dt-report:is(:focus,:focus-visible,.gpfocus,:focus-within) .dt-card {
    box-shadow:inset 0 0 0 2px var(--dt-text);
  }
  .decktune-ui:lang(ar) {line-height:1.65}
  .decktune-ui:lang(ja),.decktune-ui:lang(zh) {line-break:strict}
  .decktune-ui:lang(ko) {word-break:keep-all}
  .decktune-ui :is(b,strong) {font-weight:600}
  .decktune-ui button {white-space:normal;overflow-wrap:anywhere;height:auto;border-radius:8px}
  .decktune-ui button:not(.dt-report,.dt-switch) {min-height:36px;font-weight:500;line-height:1.4}
  .decktune-ui p {margin-block:4px 8px;line-height:1.45}
  .decktune-ui button:not(.dt-report,.dt-switch):is(.gpfocus,:focus-visible) {
    outline:2px solid var(--dt-ink);outline-offset:2px;
  }
  .decktune-ui .dt-game:lang(ar) strong {line-height:1.65}
  .decktune-ui :is(button,[tabindex]) {scroll-margin-top:64px}
  .decktune-ui .dt-switch {
    display:block!important;width:100%!important;min-width:0!important;height:auto!important;
    padding:0!important;margin:0!important;border:none!important;border-radius:0!important;
    background:transparent!important;box-shadow:none!important;text-shadow:none!important;
    color:var(--dt-text)!important;font-size:16px;line-height:1.3;
  }
  .decktune-ui .dt-switch-row {
    display:flex;align-items:center;justify-content:space-between;gap:12px;box-sizing:border-box;
    min-height:40px;padding:8px;text-align:start;white-space:normal;overflow-wrap:anywhere;
  }
  .decktune-ui .dt-switch:is(.gpfocus,:focus) {outline:none!important}
  .decktune-ui .dt-switch:is(.gpfocus,:focus-visible,:focus) .dt-switch-row {
    background:var(--dt-raised);box-shadow:inset 0 0 0 2px var(--dt-text);
    clip-path:polygon(4px 0,calc(100% - 4px) 0,calc(100% - 4px) 2px,100% 2px,100% calc(100% - 2px),calc(100% - 4px) calc(100% - 2px),calc(100% - 4px) 100%,4px 100%,4px calc(100% - 2px),0 calc(100% - 2px),0 2px,4px 2px);
  }
  .decktune-ui .dt-switch:disabled {opacity:.55}
  .decktune-ui .dt-slider {
    display:block;flex:0 0 44px;height:20px;background:#595861;
    clip-path:polygon(4px 0,40px 0,40px 2px,42px 2px,42px 4px,44px 4px,44px 16px,42px 16px,42px 18px,40px 18px,40px 20px,4px 20px,4px 18px,2px 18px,2px 16px,0 16px,0 4px,2px 4px,2px 2px,4px 2px);
  }
  .decktune-ui .dt-slider::before {
    content:"";display:block;width:14px;height:14px;margin:3px;background:var(--dt-text);
    clip-path:polygon(2px 0,12px 0,12px 2px,14px 2px,14px 12px,12px 12px,12px 14px,2px 14px,2px 12px,0 12px,0 2px,2px 2px);
  }
  .decktune-ui .dt-slider[data-on=true] {background:var(--dt-ink)}
  .decktune-ui .dt-slider[data-on=true]::before {background:#171618;transform:translateX(24px)}
  .decktune-ui[dir=rtl] .dt-slider[data-on=true]::before {transform:translateX(-24px)}
  @media (prefers-reduced-motion:no-preference) {
    .decktune-ui .dt-slider::before {transition:transform 100ms ease-out}
  }
  .decktune-ui .dt-report {
    display:block!important;box-sizing:border-box;width:100%!important;
    height:auto!important;min-height:0!important;min-width:0!important;
    padding:0!important;margin:8px 0!important;border:0!important;
    border-radius:12px!important;background:transparent!important;
    box-shadow:none!important;text-shadow:none!important;
  }
  .decktune-ui .dt-card {
    box-sizing:border-box; width:100%; min-width:0; padding:12px; border-radius:12px;
    background:var(--dt-surface); color:var(--dt-text); box-shadow:inset 0 0 0 1px var(--dt-line);
    text-align:start; white-space:normal; overflow-wrap:anywhere; line-height:1.35;
    font-size:14px; font-weight:400; letter-spacing:0; font-variant-numeric:tabular-nums;
  }
  .decktune-ui:lang(ar) .dt-card {line-height:1.65}
  .decktune-ui .dt-card[data-active=true] {background:var(--dt-raised)}
  .decktune-ui .dt-byline,.decktune-ui .dt-charge-line,.decktune-ui .dt-game {display:flex;align-items:center;gap:8px}
  .decktune-ui .dt-byline {font-size:12px;color:var(--dt-secondary)}
  .decktune-ui .dt-model {display:inline-block;font-size:12px;font-weight:600;line-height:1.4;color:var(--dt-muted)}
  .decktune-ui .dt-model[data-model=OLED] {color:var(--dt-warn)}
  .decktune-ui .dt-model[data-model=LCD] {color:var(--dt-ink)}
  .decktune-ui .dt-model[data-model=""] {max-width:48%}
  .decktune-ui .dt-author {flex:1;min-width:0;font-size:14px;color:var(--dt-text);font-weight:500}
  .decktune-ui .dt-site {max-width:56%;color:var(--dt-muted)}
  .decktune-ui .dt-card[data-full=false] .dt-author {display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
  .decktune-ui .dt-active {margin-top:4px;font-size:12px;color:var(--dt-good);font-weight:500}
  .decktune-ui .dt-active:before {content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:currentColor;margin-inline-end:6px;vertical-align:2px}
  .decktune-ui .dt-values {display:grid;grid-template-columns:minmax(0,0.7fr) minmax(0,0.95fr) minmax(0,1.35fr);gap:8px;margin-top:12px}
  .decktune-ui .dt-metric {display:flex;flex-direction:column;min-width:0;gap:2px}
  .decktune-ui .dt-metric span {font-size:12px;color:var(--dt-muted);flex:1}
  .decktune-ui .dt-metric bdi {font-size:18px;font-weight:600;line-height:1.25}
  .decktune-ui .dt-metric bdi:lang(ar) {line-height:1.6}
  .decktune-ui .dt-metric bdi[data-long=true] {font-size:14px}
  .decktune-ui .dt-metric:last-child {text-align:end}
  .decktune-ui .dt-charge {margin-top:12px}
  .decktune-ui .dt-charge-line {justify-content:space-between;font-size:12px;color:var(--dt-secondary);flex-wrap:wrap;row-gap:4px}
  .decktune-ui .dt-charge-line>bdi {font-size:14px;color:var(--dt-text);font-weight:500}
  .decktune-ui .dt-track {height:4px;background:#ffffff24;border-radius:4px;overflow:hidden;margin-top:4px}
  .decktune-ui .dt-fill {height:100%;border-radius:4px}
  .decktune-ui .dt-report:hover .dt-card {background:var(--dt-raised)}
  .decktune-ui .dt-report:is(:focus,:focus-visible,.gpfocus,:focus-within) .dt-card {
    box-shadow:inset 0 0 0 2px var(--dt-ink);background:var(--dt-raised);
  }
  @media(prefers-reduced-motion:no-preference) {
    .decktune-ui .dt-card {transition:background-color 120ms ease-out,box-shadow 120ms ease-out}
  }
  .decktune-ui .dt-game {width:100%;align-items:baseline;flex-wrap:wrap;padding:4px 0 8px;overflow-wrap:anywhere}
  .decktune-ui .dt-game strong {font-size:20px;flex:1 1 124px;line-height:1.3}
  .decktune-ui .dt-game>span {font-size:12px;color:var(--dt-muted)}
`;
// Decky can restore its previous scroll offset after mounting the panel.
function positionPanel(root: HTMLDivElement | null) {
  const win = root?.ownerDocument.defaultView;
  if (!root || !win) return;
  const doc = root.ownerDocument;
  let viewport: HTMLElement | null = null;
  for (let el = root.parentElement; el && el !== doc.body; el = el.parentElement) {
    if (/auto|scroll/.test(win.getComputedStyle(el).overflowY)) {
      viewport = el;
      break;
    }
  }
  let frame = 0,
    openingUntil = 0;
  const measure = () => {
    frame = 0;
    if (!root.isConnected || doc.hidden) return;
    const title = doc.querySelector(".decktune-title")?.parentElement;
    if (!title) return;
    const rect = title.getBoundingClientRect();
    if (!rect.height) return;
    if (viewport && viewport.scrollTop > 0 && win.performance.now() < openingUntil) {
      viewport.scrollTop = 0;
    }
    const overlap = rect.bottom - root.getBoundingClientRect().top;
    // Measure the resting position even when Steam has already scrolled down.
    const gap = Math.min(rect.height + 8, Math.max(8, overlap - (viewport?.scrollTop ?? 0) + 8));
    root.style.setProperty("--dt-gap", gap + "px");
    // Decky fades the bottom of the sticky title beyond its text box.
    root.style.clipPath = "inset(" + Math.max(0, Math.ceil(overlap + 8)) + "px 0 0)";
  };
  const schedule = () => {
    if (!frame) frame = win.requestAnimationFrame(measure);
  };
  const opened = () => {
    openingUntil = win.performance.now() + 450;
    schedule();
  };
  const interaction = () => {
    openingUntil = 0;
  };
  // Moving past the header is normal navigation. Never pull the user back while reading.
  const focus = (event: FocusEvent) => {
    const first = root.querySelector('button,[tabindex="0"]');
    if (event.target === first) opened();
    else if (event.target instanceof win.HTMLElement) {
      const header = doc.querySelector(".decktune-title")?.parentElement;
      const bottom =
        event.target.getBoundingClientRect().bottom -
        (viewport?.getBoundingClientRect().top ?? 0) +
        (viewport?.scrollTop ?? 0);
      if (!viewport || bottom > viewport.clientHeight - (header?.clientHeight ?? 0)) interaction();
    }
  };
  const observer = new win.ResizeObserver(schedule);
  observer.observe(root);
  if (viewport) observer.observe(viewport);
  const header = doc.querySelector(".decktune-title")?.parentElement;
  if (header) observer.observe(header);
  viewport?.addEventListener("scroll", schedule, { passive: true });
  viewport?.addEventListener("wheel", interaction, { passive: true });
  viewport?.addEventListener("touchstart", interaction, { passive: true });
  root.addEventListener("focusin", focus);
  doc.addEventListener("visibilitychange", opened);
  openingUntil = win.performance.now() + 450;
  measure();
  schedule();
  return () => {
    win.cancelAnimationFrame(frame);
    observer.disconnect();
    viewport?.removeEventListener("scroll", schedule);
    viewport?.removeEventListener("wheel", interaction);
    viewport?.removeEventListener("touchstart", interaction);
    root.removeEventListener("focusin", focus);
    doc.removeEventListener("visibilitychange", opened);
  };
}
function Content() {
  const [panel] = useState<{ current: HTMLDivElement | null }>({ current: null });
  const [s, set] = useState(state);
  useEffect(() => {
    listeners.add(set);
    set(state);
    if (state.id) {
      const active = matchMarker(state.id, marker);
      if (state.active !== active) update({ active });
      void refreshBattery();
    }
    return () => {
      listeners.delete(set);
    };
  }, []);
  return (
    <div dir={lang() === "ar" ? "rtl" : "ltr"} lang={lang()} className="decktune-ui" data-theme={s.theme} ref={panel}
      style={s.theme === "cozy" ? { "--dt-ink": accents[s.accent][1] } as React.CSSProperties : undefined}>
      <style>{s.theme === "cozy" ? cozyFont + panelCss : panelCss}</style>
      <Game key={s.id} s={s} panel={panel} />
    </div>
  );
}
function formatSetting(key: string, v: Report["details"][string]) {
  const l = L();
  if (v == null || v === "") return "—";
  if (v === true || v === "On" || v === "Вкл") return l.on;
  if (v === false || v === "Off" || v === "Выкл" || v === "Нет") return l.off;
  if (key === "Графика" && String(v).toLowerCase() === "default") return l.preset;
  return String(v).trim();
}
function compareReports(a: Report, b: Report, only: boolean, toggle: () => void, back: () => void) {
  const l = L();
  const cozy = state.theme === "cozy";
  const Switch = cozy ? PixelSwitch : ToggleField;
  // Actual frame rates, frame caps and target ranges describe different things.
  const metrics = (r: Report): Report["details"] => {
    const rest = { ...r.details };
    const fps = rest["Средний FPS"];
    if (!rest["Обновлено"] && rest["Дата обзора"]) {
      rest["Обновлено"] = rest["Дата обзора"];
      delete rest["Дата обзора"];
    }
    const watts = rest["Расход, Вт"] ?? rest["Средний расход, Вт"] ?? rest["Расход"];
    for (const k of ["Расход, Вт", "Средний расход, Вт", "Расход", "Средний FPS"]) delete rest[k];
    const raw = String(watts ?? "").trim();
    return {
      fps,
      battery: reportTime(r),
      remaining: remaining(r),
      watts: raw.replace(/(\d)\s*(W|Вт)$/i, "$1"),
      TDP: power(r.tdp),
      ...rest,
    };
  };
  const left = metrics(a),
    right = metrics(b);
  const names: Record<string, string> = {
    fps: l.average,
    TDP: l.tdp,
    battery: l.battery,
    remaining: l.battery + " · " + state.charge?.percent + "%",
    watts: t("Расход, Вт"),
  };
  function preference(key: string) {
    if (key === "remaining") {
      const x = remainingMinutes(a, state.charge, state.model),
        y = remainingMinutes(b, state.charge, state.model);
      return x == null || y == null ? 0 : Math.sign(x - y);
    }
    if (key === "battery") return a.minutes && b.minutes ? Math.sign(a.minutes - b.minutes) : 0;
    return rankSetting(key, key === "TDP" ? a.tdp : left[key], key === "TDP" ? b.tdp : right[key]);
  }
  const fields = Array.from(new Set([...Object.keys(left), ...Object.keys(right)]))
    .map((key) => {
      const x = formatSetting(key, left[key]),
        y = formatSetting(key, right[key]);
      return { key, x, y, changed: x !== y, rank: x === y ? 0 : preference(key) };
    })
    .filter((f) => (f.x !== "—" || f.y !== "—") && (!only || f.changed));
  const grid = {
    display: "grid",
    gridTemplateColumns: "repeat(2,minmax(0,1fr))",
    gap: 8,
    overflowWrap: "anywhere" as const,
  };
  return (
    <PanelSection title={cozy ? undefined : l.compare}>
      {cozy && sectionLabel("compare", l.compare)}
      {action("‹ " + l.back, back)}
      <PanelSectionRow>
        <div style={{ ...grid, fontSize: cozy ? 15 : 12 }}>
          {[a, b].map((r, i) => (
            <div key={i} style={{ padding: 8, borderRadius: 8, background: "var(--dt-surface)" }}>
              <b>{i ? "B" : "A"} </b>
              {badge(r.model)}
              <div dir="auto" style={{ marginTop: 4 }}>
                {cozy ? shortAuthor(r, t(r.title)) : t(r.title)}
              </div>
              <div style={{ color: "var(--dt-muted)" }}>{r.source}</div>
            </div>
          ))}
        </div>
      </PanelSectionRow>
      <PanelSectionRow>
        <Switch label={l.diffOnly} checked={only} onChange={toggle} />
      </PanelSectionRow>
      {fields.some((f) => f.rank !== 0) && (
        <PanelSectionRow>
          <div
            style={{
              display: "flex",
              gap: 16,
              flexWrap: "wrap",
              fontSize: 14,
              fontWeight: 600,
              padding: "4px 0",
            }}
          >
            <span style={{ color: "var(--dt-good)" }}>+ {l.better}</span>
            <span style={{ color: "var(--dt-low)" }}>− {l.worse}</span>
          </div>
        </PanelSectionRow>
      )}
      {!fields.length && <PanelSectionRow>{l.identical}</PanelSectionRow>}
      {fields.map(({ key, x, y, changed, rank }) => (
        <PanelSectionRow key={key}>
          <Focusable
            tabIndex={0}
            style={{ padding: "8px 0", borderBottom: "1px solid var(--dt-line)", lineHeight: 1.4 }}
          >
            <div style={{ fontSize: cozy ? 15 : 12, color: "var(--dt-secondary)" }}>
              {changed && !rank ? "≠ " : ""}
              {names[key] || t(key)}
            </div>
            <div style={{ ...grid, marginTop: 4, fontSize: cozy ? 16 : 14, whiteSpace: "pre-wrap" }}>
              {[x, y].map((value, i) => {
                const score = i ? -rank : rank;
                const good = score > 0;
                const color = score ? (good ? "var(--dt-good)" : "var(--dt-low)") : "var(--dt-text)";
                return (
                  <div
                    key={i}
                    data-result={score ? (good ? "better" : "worse") : "neutral"}
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: 8,
                      minWidth: 0,
                      padding: "8px",
                      borderRadius: 8,
                      color,
                      background: score ? (good ? "#253a32" : "#402d2f") : "#ffffff08",
                    }}
                  >
                    <b style={{ fontSize: 12, opacity: 0.8 }}>{i ? "B" : "A"}</b>
                    <span
                      dir="auto"
                      style={{
                        minWidth: 0,
                        fontWeight: score ? 600 : 400,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {value}
                    </span>
                    {!!score && (
                      <b aria-label={good ? l.better : l.worse} style={{ marginInlineStart: "auto" }}>
                        {good ? "+" : "−"}
                      </b>
                    )}
                  </div>
                );
              })}
            </div>
          </Focusable>
        </PanelSectionRow>
      ))}
      {action("‹ " + l.back, back)}
    </PanelSection>
  );
}
function Game({ s, panel }: { s: State; panel: { current: HTMLDivElement | null } }) {
  const storageKey = "presets." + s.id;
  const [presets, setPresets] = useState(() => readPresets(readSetting(storageKey)));
  const [expanded, expand] = useState("");
  const storePresets = (next: Preset[]) => {
    save(storageKey, JSON.stringify(next));
    if (!state.saveFailed) setPresets(next);
  };
  const [sort, change] = useState(s.initialSort);
  useEffect(() => change(s.initialSort), [s.initialSort]);
  const [settings, configure] = useState(false);
  const [selected, select] = useState<Report>();
  const [picking, pick] = useState(false);
  const [second, setSecond] = useState<Report>();
  const [only, setOnly] = useState(false);
  const [posting, post] = useState(false);
  const [reading, show] = useState("");
  const [limit, more] = useState(10);
  const [favoritesOnly, filterFavorites] = useState(false);
  const [undo, setUndo] = useState("");
  const [applying, setApplying] = useState(false);
  // Keep the draft while the comparison picker replaces the report screen.
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const screen = settings
    ? "settings"
    : !s.id
      ? "idle"
      : posting
        ? "post"
        : second
          ? "compare"
          : picking
            ? "picker"
            : selected
              ? applying
                ? "apply"
                : "report"
              : s.checked || s.busy
                ? "list"
                : "search";
  // A single Decky scroll container survives all internal screen transitions.
  useEffect(() => positionPanel(panel.current), [panel, screen, selected, second]);

  const restore = async () => {
    if (undo === "pending") return;
    setUndo("pending");
    const restored = await undoGame(s.id, () => Router.MainRunningApp?.appid);
    setUndo(restored ? "ok" : "failed");
    if (restored) rememberActive(s.id);
  };
  const target = sort === 3 ? "OLED" : sort === 4 ? "LCD" : s.model;
  const score = (r: Report) =>
    sort === 1 ? r.minutes : sort === 2 ? r.fps : target && r.model === target ? 2 : r.model ? 1 : 0;
  const showList = !settings && !posting && !second && (!selected || picking);
  const items = showList && favoritesOnly && !picking
    ? s.rows.filter((r) => s.favorites.includes(reportKey(r)))
    : s.rows;
  const rows = showList ? sortedReports(items, s.active, score) : s.rows;
  const l = L();
  const list = (items: Report[], onPick: (r: Report) => void) => (
    <>
      {items.slice(0, limit).map((r, i) => (
        <PanelSectionRow key={reportKey(r) + String(i)}>
          <DialogButton
            className="dt-report"
            style={{ padding: 0, width: "100%", minWidth: 0, height: "auto" }}
            onClick={() => onPick(r)}
          >
            {card(r)}
          </DialogButton>
        </PanelSectionRow>
      ))}
      {items.length > limit && action(l.more, () => more(limit + 10))}
    </>
  );
  const goBack = () => {
    if (settings) {
      configure(false);
      panelLookup();
    } else if (second) setSecond(undefined);
    else if (picking) pick(false);
    else if (applying) setApplying(false);
    else if (selected) {
      select(undefined);
      setDraft({});
      setUndo("");
    } else if (posting) post(false);
  };
  const measure = () =>
    sample()
      .then((v) => show(v || l.unplug))
      .catch(() => show(l.error));
  const cozy = s.theme === "cozy";
  const Switch = cozy ? PixelSwitch : ToggleField;
  const gameRows = (
    <>
      <PanelSectionRow>
        {gameHeading(s)}
      </PanelSectionRow>
      {s.saveFailed && <PanelSectionRow>{l.save}</PanelSectionRow>}
    </>
  );
  const head = <PanelSection>{gameRows}</PanelSection>;
  useEffect(() => {
    if (!settings) panelLookup();
  }, [s.id, settings]);
  // Decky 4 renders its back arrow as the sibling immediately before titleView.
  // Handle only this plugin's arrow, and only while a child screen is open.
  const nested = !!(settings || selected || posting);
  const cancel = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
    goBack();
  };
  useEffect(() => {
    if (!nested || !panel.current) return;
    const title = panel.current.ownerDocument.querySelector(".decktune-title");
    const arrow = title?.previousElementSibling;
    if (!arrow?.matches("button, [role=button]")) return;
    arrow.addEventListener("click", cancel, true);
    return () => arrow.removeEventListener("click", cancel, true);
  }, [screen, nested, panel]);
  if (settings) return <Focusable onCancelButton={cancel}>{settingsPanel(s, goBack)}</Focusable>;
  const footer = <PanelSection>{action(cozy ? pixelLabel("settings", l.settings) : l.settings, () => configure(true))}</PanelSection>;
  if (!s.id)
    return (
      <>
        {head}
        <PanelSection>
          <PanelSectionRow>
            <p style={{ fontSize: 14, color: "var(--dt-secondary)" }}>
              {l.search} · {t(searchNames[s.search])}
            </p>
          </PanelSectionRow>
        </PanelSection>
        {footer}
      </>
    );
  if (posting)
    return (
      <Focusable onCancelButton={cancel}>
        {head}
        <PanelSection title={l.report}>
          {action("‹ " + l.profiles, goBack)}
          <PanelSectionRow>
            <div style={{ fontSize: 14, lineHeight: 1.5 }}>
              {l.unplug}
              <p style={{ color: "var(--dt-good)" }}>
                {l.power} · {t(reading) || "—"}
              </p>
            </div>
          </PanelSectionRow>
          {action(l.measure, measure)}
          <PanelSectionRow>
            <p style={{ fontSize: 14 }}>
              {l.public}
              <br />
              App ID {s.id} · {s.model}
            </p>
          </PanelSectionRow>
          {action("Deck Verified Games · GitHub ↗", () => open(reportForm(s.id, s.game, s.model)))}
          {action(l.login + " · ShareDeck ↗", () => open("https://sharedeck.games/"))}
          {action(l.report + " · ShareDeck ↗", () =>
            open("https://sharedeck.games/apps/" + s.id + "/reports/new"),
          )}
        </PanelSection>
      </Focusable>
    );
  if (selected && second)
    return (
      <Focusable onCancelButton={cancel}>
        {head}
        {compareReports(selected, second, only, () => setOnly(!only), goBack)}
      </Focusable>
    );
  if (selected && picking) {
    const choices = rows.filter((r) => reportKey(r) !== reportKey(selected));
    return (
      <Focusable onCancelButton={cancel}>
        {head}
        <PanelSection title={l.chooseSecond}>
          {action("‹ " + l.back, goBack)}
          {list(choices, (r) => {
            setOnly(false);
            setSecond(r);
          })}
        </PanelSection>
      </Focusable>
    );
  }
  if (selected) {
    const graphics = [
      "Экран",
      "Графика",
      "Разрешение",
      "Фильтр",
      "Масштаб",
      "Half Rate Shading",
      "Allow Tearing",
      "Заметки",
    ];
    const entries = Object.entries({ ...selected.details, TDP: power(selected.tdp) }).filter(
      ([, v]) => v != null && v !== "",
    );
    return (
      <Focusable onCancelButton={cancel}>
        {head}
        <PanelSection>
          {action("‹ " + (applying ? l.back : l.profiles), goBack)}
          <PanelSectionRow>{card(selected, true)}</PanelSectionRow>
          {!applying && action((s.favorites.includes(reportKey(selected)) ? "★ " : "☆ ") + l.favorites, () =>
            toggleFavorite(s.id, reportKey(selected)),
          )}
          {s.saveFailed && <PanelSectionRow>{l.save}</PanelSectionRow>}
          {presets.map((p,i) => p.report === selected && !applying &&
            action("− " + l.presets + " #" + (i+1), () => {
              storePresets(presets.filter(v => v !== p));
              if (!state.saveFailed) goBack();
            }, String(i)))}
          <ApplyProfile
            cozy={cozy}
            selected={draft}
            select={setDraft}
            compareControl={pending => s.rows.some(r => reportKey(r) !== reportKey(selected)) && (
              <PanelSectionRow>
                <ButtonItem layout="below" bottomSeparator="none" disabled={pending} onClick={() => pick(true)}>
                  {cozy ? pixelLabel("compare", l.compare) : l.compare}
                </ButtonItem>
              </PanelSectionRow>
            )}
            presetKeys={presets.find(p => p.report === selected)?.keys}
            presetControl={keys => {
              const saved = presets.find(p => reportKey(p.report) === reportKey(selected)
                && JSON.stringify(p.keys) === JSON.stringify(keys)
                && JSON.stringify(p.report) === JSON.stringify(selected));
              return saved ? <PanelSectionRow>✓ {l.presets} #{presets.indexOf(saved)+1}</PanelSectionRow>
                : action("+ " + l.presets, () => storePresets([...presets, {report: {...selected}, keys}]));
            }}
            open={applying}
            expand={setApplying}
            undoControl={
              <>
                {canUndo(s.id) && action("↶ " + l.undo, () => void restore())}
                {undo && (
                  <PanelSectionRow>
                    {undo === "pending"
                      ? l.checking
                      : undo === "ok"
                        ? "✓ " + l.undo
                        : l.error + " · " + l.undo}
                  </PanelSectionRow>
                )}
              </>
            }
            onApplied={() => {
              if (state.id !== s.id) return;
              setUndo("");
              const next = confirmedMarker(s.id);
              if (next && next.key === reportKey(selected)) rememberActive(s.id, next);
              else update({active: matchMarker(s.id, marker)});
            }}
            profileKey={reportKey(selected)}
            key={reportKey(selected)}
            report={selected}
            id={s.id}
            model={s.model}
            language={lang()}
          />
          {(selected.battery.startsWith("≈") || (cozy && remaining(selected))) && (
            <PanelSectionRow>
              <small>{cozy ? l.estimate : "≈ " + l.estimate}</small>
            </PanelSectionRow>
          )}
        </PanelSection>
        {[false, true].map((g) => {
          const group = entries.filter(([k]) => graphics.includes(k) === g);
          return group.length ? (
            <PanelSection key={String(g)} title={cozy ? undefined : g ? l.graphics : "SteamOS"}>
              {cozy && sectionLabel(g ? "screen" : "settings", g ? l.graphics : "SteamOS")}
              {group.map(([k, v]) => (
                <PanelSectionRow key={k}>
                  <Focusable
                    className="dt-setting"
                    tabIndex={0}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 8,
                      flexWrap: "wrap",
                      padding: "8px 0",
                      fontSize: 14,
                      lineHeight: 1.45,
                      borderBottom: "1px solid var(--dt-line)",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {k !== "Графика" && (
                      <span style={{ color: "var(--dt-secondary)" }}>{k === "TDP" ? l.tdp : t(k)}</span>
                    )}
                    <strong
                      dir="auto"
                      style={{
                        whiteSpace: "pre-wrap",
                        minWidth: 0,
                        fontWeight: String(v).length > 24 ? 400 : 600,
                      }}
                    >
                      {formatSetting(k, v)}
                    </strong>
                  </Focusable>
                </PanelSectionRow>
              ))}
            </PanelSection>
          ) : null;
        })}
        <PanelSection>
          {action(cozy ? pixelLabel("external", l.source) : l.source + " ↗", () => open(selected.url))}
          {action("‹ " + (applying ? l.back : l.profiles), goBack)}
        </PanelSection>
      </Focusable>
    );
  }
  const toggleSection = (name: string) => expand(expanded === name ? "" : name);
  const local = presets.length > 0 && (
    <PanelSection>
      {!!presets.length && action((expanded === "local" ? "▾ " : "▸ ") + l.presets + " · " + presets.length, () => toggleSection("local"))}
      {expanded === "local" && presets.map((entry, i) => {
        const {report, keys} = entry;
        const fps = keys.includes("fps") && fpsChoice(report, s.model)?.fps;
        const summary = [
          "#" + (i + 1),
          fps && fps + " FPS",
          keys.includes("tdp") && "TDP " + power(report.tdp),
          l.settings + " × " + keys.length,
        ].filter(Boolean).join(" · ");
        return action(summary, () => select(report), expanded + i);
      })}
    </PanelSection>
  );
  if (!s.checked && !s.busy)
    return (
      <>
        {head}
        {local}
        <PanelSection title={l.search}>
          <PanelSectionRow>
            <p style={{ fontSize: 14 }}>
              {s.enabled.length
                ? l.recipients + " · " + recipientsList(s).join(", ")
                : l.enable}
            </p>
          </PanelSectionRow>
          {!!s.enabled.length && action(l.find, () => void lookup(s.id, s.game, true))}
          {action(cozy ? pixelLabel("add", l.report) : "+ " + l.report, () => post(true))}
        </PanelSection>
        {footer}
      </>
    );
  const groupHeader = cozy && !local && s.rows.length > 0;
  return (
    <>
      {!groupHeader && head}
      {local}
      {!!s.rows.length && (
        <PanelSection>
          {groupHeader && gameRows}
          {!!items.length && action(
            cozy ? pixelLabel(expanded === "tips" ? "collapse" : "expand", l.recommendations)
              : (expanded === "tips" ? "▾ " : "▸ ") + l.recommendations,
            () => toggleSection("tips"),
          )}
          {expanded === "tips" && recommend(items, s.model).map((r,i) => r &&
            action(<div style={{ whiteSpace: "normal", lineHeight: 1.4 }}>
                <strong>{[l.highest, l.balanced, l.longest][i]}</strong>
                <div style={{ fontSize: 14 }}>
                  {[r.model, r.fps > 0 && (r.fpsLabel || r.fps + " FPS"), cozy ? reportTime(r) : r.minutes > 0 && t(r.battery)].filter(Boolean).join(" · ")}
                </div>
              </div>,
              () => select(r), String(i)))}
          {(s.favorites.length > 0 || favoritesOnly) && (
            <PanelSectionRow>
              <Switch label={l.favorites} checked={favoritesOnly} onChange={filterFavorites} />
            </PanelSectionRow>
          )}
          {sortMenu(l.sort, sort, (index) => {
            change(index);
            more(10);
          }, cozy)}
        </PanelSection>
      )}
      <PanelSection title={cozy ? undefined : s.busy ? l.loading : l.profiles + " · " + rows.length}>
        {cozy && sectionLabel("sources", s.busy ? l.loading : l.profiles + " · " + rows.length)}
        {!!s.cachedAt && (
          <PanelSectionRow>
            <small>{[s.cachedOnly && s.errors.length ? l.offline : s.cachedOnly ? l.cache : l.updated,
              new Date(s.cachedAt).toLocaleString(lang(), {dateStyle:"short", timeStyle:"short"})].join(" · ")}</small>
          </PanelSectionRow>
        )}
        {s.cacheFailed && <PanelSectionRow>{l.cache + " · " + l.save}</PanelSectionRow>}
        {!!s.errors.length && (
          <PanelSectionRow>{l.error + " · " + l.settings + " → " + l.sources}</PanelSectionRow>
        )}
        {!s.busy && !rows.length && !s.errors.length && !!s.cachedAt && <PanelSectionRow>{l.empty}</PanelSectionRow>}
        {!s.busy && action(cozy ? pixelLabel("add", l.report) : "+ " + l.report, () => post(true))}
        {list(rows, select)}
        {!s.busy && action(cozy ? pixelLabel("refresh", l.refresh) : l.refresh, () => void lookup(s.id, s.game, true))}
      </PanelSection>
      {footer}
    </>
  );
}
export default definePlugin(() => {
  removeLegacyHistory();
  void steamLanguage().then((detected) => update({ detected }));
  void device()
    .then((model) => update({ model }))
    .catch(() => {});
  const timer = setInterval(poll, 1500);
  return {
    name: "DeckTune",
    titleView: <DeckTitle />,
    icon: <Mark />,
    content: <Content />,
    onDismount() {
      clearInterval(timer);
      scheduleRelease("");
      clearHistory();
      updateRequest?.abort();
      updateRequest = undefined;
      active?.abort();
      sequence++;
      listeners.clear();
    },
  };
});
