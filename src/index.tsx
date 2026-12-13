import { ApplyProfile, action } from "./ApplyProfile";
import { remainingMinutes, durationLabel, type Battery } from "./battery";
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
  DialogButton,
  DropdownItem,
  Focusable,
  PanelSection,
  PanelSectionRow,
  Navigation,
  Router,
} from "@decky/ui";
import { callable, definePlugin, toaster, fetchNoCors } from "@decky/api";
import { useEffect, useState } from "react";
import { FaSlidersH } from "react-icons/fa";

import { lookupOnline, sourceNames, modes, type Results, type Report } from "./network";
const installedTag = "v" + pkg.version + (pkg.releaseChannel ? "-" + pkg.releaseChannel : "");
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
  downloading?: boolean;
  file?: string;
  downloadError?: string;
  release?: string;
  search: Search;
  enabled: typeof sourceNames;
  relay: boolean;
  checked: boolean;
  id: string;
  game: string;
  busy: boolean;
  mode: number;
  model: string;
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
  search: readSearch(),
  relay: relayAllowed,
  checked: false,
  enabled: sourceNames.filter((name) => readSetting(name) !== "off"),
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
  update({ busy: false, checked: false, rows: [], status: [], errors: [] });
}
function panelLookup() {
  if (state.search === "panel" && state.id && !state.busy && !state.checked && state.enabled.length)
    void lookup(state.id, state.game, true);
}
function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn(state));
}

async function lookup(id: string, game: string, refresh = false) {
  active?.abort();
  active = new AbortController();
  const request = ++sequence;
  const search = !!id && state.enabled.length > 0 && (refresh || state.search === "launch");
  update({ id, game, busy: search, checked: search, status: [], errors: [], rows: [] });
  if (!search) return;
  let announced = false;
  function announce(body: string) {
    if (announced || refresh || !state.notify || sequence !== request) return;
    announced = true;
    toaster.toast({ title: "DeckTune · " + game, body, duration: 5500, playSound: false, showToast: true });
  }
  let data: Results;
  try {
    data = await lookupOnline(
      id,
      state.relay ? state.mode : 2,
      fetchNoCors,
      (partial) => {
        if (request === sequence && partial.status.length < state.enabled.length) update(partial);
        if (partial.rows.length) announce(L().found);
      },
      state.enabled,
      active.signal,
    );
  } catch {
    data = { rows: [], errors: ["Ошибка DeckTune"], status: [] };
  }
  if (request !== sequence) return;
  update({ ...data, busy: false });
  announce(
    data.rows.length
      ? L().found
      : data.errors.length
        ? L().network + " · " + L().error
        : L().empty + " · " + L().report,
  );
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
function poll() {
  if (listeners.size && state.id && Date.now() >= batteryDue) void refreshBattery();
  const app = Router.MainRunningApp;
  const n = Number(app?.appid);
  const id =
    n > 0 && n < 2147483648 && ![228980, 1070560, 1391110, 1493710, 1887720].includes(n) ? String(n) : "";
  if (state.id !== id) void lookup(id, app?.display_name || id);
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
async function checkRelease() {
  if (updateRequest || state.downloading) return;
  const ctl = new AbortController();
  updateRequest = ctl;
  update({ release: "pending", file: undefined, downloadError: undefined });
  try {
    const tag = await checkUpdates(installedTag, fetchNoCors, ctl);
    if (updateRequest === ctl) update({ release: tag || "current" });
  } catch {
    if (updateRequest === ctl) update({ release: "failed" });
  } finally {
    if (updateRequest === ctl) updateRequest = undefined;
  }
}
function updatePanel(s: State) {
  const tag = s.release?.startsWith("v") ? s.release : "";
  const l = L();
  return (
    <PanelSection title={l.updates + " · " + installedTag}>
      <PanelSectionRow>
        <div style={{ fontSize: 13, lineHeight: 1.5 }}>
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
      {!s.downloading && s.release !== "pending" && action(l.check, () => void checkRelease())}
      {tag && !s.downloading && !s.file && action(l.zip + " ↓", () => void downloadZip(tag))}
      {s.downloading && <PanelSectionRow>{l.loading}</PanelSectionRow>}
      {s.downloadError && (
        <PanelSectionRow>
          <p style={{ color: "#ffba91" }}>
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
            <p dir="ltr" style={{ color: "#84e1c2" }}>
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
function sortMenu(label: string, selected: number, choose: (index: number) => void) {
  return (
    <PanelSectionRow>
      <DropdownItem
        layout="below"
        label={label}
        menuLabel={label}
        selectedOption={selected}
        rgOptions={sorts.map((key, data) => ({ data, label: t(key) }))}
        onChange={(v) => choose(v.data)}
      />
    </PanelSectionRow>
  );
}
function settingsPanel(s: State, back: () => void) {
  const l = L();
  return (
    <>
      <PanelSection title={l.settings}>
        {action("‹ " + l.back, back)}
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
          <div style={{ fontSize: 13, lineHeight: 1.45 }}>
            <strong>
              {l.launch} · {l.search} + {l.notifications}
            </strong>
            <p>
              {s.enabled.length
                ? l.recipients + " · " + s.enabled.join(", ") + (s.mode !== 2 ? " · Jina" : "")
                : l.enable}
            </p>
          </div>
        </PanelSectionRow>
        {s.enabled.length > 0 &&
          action(l.notifications + " · " + (s.search === "launch" && s.notify ? l.on : l.off), () => {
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
          })}
        {sortMenu(l.defaultSort, s.initialSort, (initialSort) => {
          save("sort", String(initialSort));
          update({ initialSort });
        })}
        {s.saveFailed && <PanelSectionRow>{l.save}</PanelSectionRow>}
      </PanelSection>
      {updatePanel(s)}
      {networkPanel(s)}
    </>
  );
}
function networkPanel(s: State) {
  const l = L();
  return (
    <PanelSection title={l.network + (s.id ? " · ID " + s.id : "")}>
      {action(l.search + " · " + t(searchNames[s.search]), () => {
        const search = nextSearch[s.search];
        save("beforeAlerts", "");
        resetSearch();
        save("search", search);
        update({ search });
        if (search === "launch" && s.id) void lookup(s.id, s.game);
      })}
      <PanelSectionRow>
        <p style={{ fontSize: 13 }}>
          {l.recipients} · {s.enabled.join(", ") || "—"}
          {s.mode !== 2 && s.enabled.length > 0 ? " · Jina" : ""}
        </p>
      </PanelSectionRow>
      {sourceNames.map((name) =>
        action(
          name + " · " + (s.enabled.includes(name) ? l.on : l.off),
          () => {
            const wasEnabled = s.enabled.includes(name);
            resetSearch();
            save(name, wasEnabled ? "off" : "on");
            update({ enabled: wasEnabled ? s.enabled.filter((n) => n !== name) : [...s.enabled, name] });
          },
          name,
        ),
      )}
      <PanelSectionRow>
        <p style={{ fontSize: 13 }}>Jina · IP + App ID</p>
      </PanelSectionRow>
      {action(s.relay ? l.disable : l.allow, () => {
        resetSearch();
        save("relayConsent", s.relay ? "no" : "yes");
        const mode = s.relay ? 2 : 0;
        save("mode", String(mode));
        update({ relay: !s.relay, mode });
      })}
      {s.relay &&
        action(l.connection + " · " + t(modes[s.mode]), () => {
          const mode = (s.mode + 1) % modes.length;
          save("mode", String(mode));
          update({ mode });
          resetSearch();
        })}
      <PanelSectionRow>
        <div style={{ fontSize: 13, lineHeight: 1.55, overflowWrap: "anywhere" }}>
          {s.mode === 0 ? l.direct + " → " + l.error + " → Jina" : t(modes[s.mode])}
          {s.status.map((v) => (
            <div key={v} style={{ color: "#78e7c7" }}>
              {diagnostic(v)}
            </div>
          ))}
          {s.errors.map((v) => (
            <div key={v} style={{ color: "#ffba91" }}>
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
  const oled = kind === "OLED";
  return (
    <strong
      style={{
        display: "inline-block",
        borderRadius: 4,
        padding: "3px 8px",
        fontSize: 12,
        lineHeight: 1.3,
        background: oled ? "#493327" : kind ? "#163f60" : "#263440",
        color: oled ? "#ff984d" : kind ? "#6ac9ff" : "#c2cdda",
      }}
    >
      {kind || L().unknown}
    </strong>
  );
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
function metric(icon: string, label: string, value: string, green = false) {
  return (
    <div style={{ minWidth: 0 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          fontSize: 12,
          color: "#c0d0de",
          flexWrap: "wrap",
        }}
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 21 21"
          fill="none"
          stroke={green ? "#84e1c2" : "#6ac9ff"}
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <path d={icon} />
        </svg>
        {label}
      </div>
      <div
        style={{
          fontSize: value.length > 8 ? 14 : 16,
          fontWeight: 700,
          marginTop: 4,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </div>
    </div>
  );
}
function remaining(r: Report) {
  const n = remainingMinutes(r, state.charge, state.model);
  return n == null ? "" : t(durationLabel(n));
}
function card(r: Report, full = false) {
  const time = remaining(r);
  const fps = r.fpsLabel?.replace(/ *fps$/i, "") || String(r.fps || "—");
  const battery = (t(r.battery) || "—").replace(/ (00 мин|00 min)$/, "");
  return (
    <div
      className="dt-card"
      style={{
        background: "#223242",
        borderRadius: 6,
        padding: "10px 11px",
        color: "#f4f8fc",
        textAlign: "start",
        whiteSpace: "normal",
        lineHeight: 1.35,
        overflowWrap: "anywhere",
        boxSizing: "border-box",
        width: "100%",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap", fontSize: 13 }}>
        {badge(r.model)}
        <b
          dir="auto"
          style={{
            flex: "1 1 44px",
            minWidth: 0,
            overflow: "hidden",
            whiteSpace: full ? "normal" : "nowrap",
            textOverflow: "ellipsis",
          }}
        >
          {(r.title === "Рекомендации редакции" ? "SteamDeckHQ" : r.title) || "—"}
        </b>
        <span style={{ color: "#b9c9d8", fontSize: 12 }}>{r.source}</span>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,0.74fr) minmax(0,0.85fr) minmax(0,1.41fr)",
          gap: 6,
          borderTop: "1px solid #ffffff24",
          marginTop: 8,
          paddingTop: 8,
        }}
      >
        {metric("M2 3H18V14H2ZM6 18H14M10 14V18", "FPS", fps)}
        {metric("M12 1L4 12H10L8 20L17 8H11Z", "TDP", power(r.tdp))}
        {metric("M1 5H17V16H1ZM20 9V12M5 8V13M9 8V13M13 8V13", L().battery, battery, true)}
      </div>
      {time && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 6,
            flexWrap: "wrap",
            fontSize: 13,
            color: "#99eac0",
            borderTop: "1px solid #ffffff24",
            marginTop: 8,
            paddingTop: 7,
          }}
        >
          <span>
            {L().battery} · {state.charge?.percent}%
          </span>
          <strong>{time}</strong>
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
// TitleView is a sibling of the content, so only share the current back action.
type BackAction = { run: () => void; label: string };
let backAction: BackAction | undefined;
const titleListeners = new Set<(action?: BackAction) => void>();
function setBack(action?: BackAction) {
  backAction = action;
  titleListeners.forEach((listener) => listener(action));
}
function DeckTitle() {
  const [back, set] = useState<BackAction | undefined>(backAction);
  useEffect(() => {
    titleListeners.add(set);
    set(backAction);
    return () => {
      titleListeners.delete(set);
    };
  }, []);
  return (
    <span className="decktune-title" style={{ display: "flex", alignItems: "center", gap: 9 }}>
      {back && (
        <DialogButton
          className="dt-page-back"
          style={{ height: 28, width: 40, minWidth: 0, padding: "0 12px" }}
          onOKActionDescription={back.label}
          onClick={back.run}
        >
          <svg
            aria-label={back.label}
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ display: "block" }}
          >
            <path d="M7 2L1 8L7 14M2 8H15" />
          </svg>
        </DialogButton>
      )}
      <Mark />
      DeckTune
    </span>
  );
}
// Scope the replacement to Decky's back button immediately before our title.

const panelCss = `
  :is(button,[role="button"]):has(+ .decktune-title > .dt-page-back) {display:none!important}
  :has(> .decktune-title) {
    background: #171d25 !important;
    z-index: 20;
    min-height: 48px;
    flex-shrink: 0;
    align-items: center;
    box-shadow: 0 1px 0 #ffffff17, 0 4px 8px #0002;
  }
  .decktune-ui {isolation:isolate; min-width:0}
  .decktune-ui button {white-space:normal;overflow-wrap:anywhere;height:auto}
  .decktune-ui :is(button,[tabindex]) {scroll-margin-top:64px}
  .decktune-ui .dt-report {
    display:block!important;box-sizing:border-box;width:100%!important;
    height:auto!important;min-height:0!important;min-width:0!important;
    padding:0!important;margin:4px 0!important;border:0!important;
    border-radius:6px!important;background:transparent!important;
    box-shadow:none!important;text-shadow:none!important;
  }
  .decktune-ui .dt-report:is(:focus,:focus-visible,.gpfocus,:hover) .dt-card,
  .decktune-ui .dt-report:focus-within .dt-card {
    box-shadow:inset 0 0 0 2px #6ac9ff;background:#263e53!important;
  }
`;
function keepFocusVisible(e: React.FocusEvent<HTMLDivElement>) {
  const root = e.currentTarget,
    target = e.target as HTMLElement;
  const title = root.ownerDocument.querySelector(".decktune-title")?.parentElement;
  if (!title) return;
  requestAnimationFrame(() => {
    if (!root.isConnected || !target.matches(":focus-within")) return;
    const edge = title.getBoundingClientRect().bottom + 8;
    const top = target.getBoundingClientRect().top;
    for (let parent = root.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      if (
        parent.scrollHeight <= parent.clientHeight ||
        !/auto|scroll/.test(getComputedStyle(parent).overflowY)
      )
        continue;
      if (root.querySelector("button") === target) parent.scrollTop = 0;
      else if (top < edge) parent.scrollTop -= edge - top;
      break;
    }
  });
}
function Content() {
  const [s, set] = useState(state);
  useEffect(() => {
    listeners.add(set);
    set(state);
    if (state.id) void refreshBattery();
    panelLookup();
    return () => {
      listeners.delete(set);
    };
  }, []);
  return (
    <div
      dir={lang() === "ar" ? "rtl" : "ltr"}
      lang={lang()}
      className="decktune-ui"
      onFocusCapture={keepFocusVisible}
    >
      <style>{panelCss}</style>
      <Game key={s.id} s={s} />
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
  // Actual frame rates, frame caps and target ranges describe different things.
  const metrics = (r: Report): Report["details"] => {
    const rest = { ...r.details };
    const fps = rest["Средний FPS"];
    const watts = rest["Расход, Вт"] ?? rest["Средний расход, Вт"] ?? rest["Расход"];
    for (const k of ["Расход, Вт", "Средний расход, Вт", "Расход", "Средний FPS"]) delete rest[k];
    const raw = String(watts ?? "").trim();
    return {
      fps,
      battery: t(r.battery),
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
  const numeric = (value: unknown) => {
    const text = String(value ?? "").trim();
    return /^\d+(?:[.,]\d+)?$/.test(text) ? Number(text.replace(",", ".")) : 0;
  };
  function preference(key: string) {
    if (key === "remaining") {
      const x = remainingMinutes(a, state.charge, state.model),
        y = remainingMinutes(b, state.charge, state.model);
      return x == null || y == null ? 0 : Math.sign(x - y);
    }
    if (key !== "fps" && key !== "battery" && key !== "watts") return 0;
    const duration = (r: Report) => (r.battery.startsWith("≈") ? r.minutes : 0);
    const x = key === "battery" ? duration(a) : numeric(left[key]);
    const y = key === "battery" ? duration(b) : numeric(right[key]);
    if (!x || !y || !Number.isFinite(x + y)) return 0;
    return Math.sign(x - y) * (key === "watts" ? -1 : 1);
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
    gap: 10,
    overflowWrap: "anywhere" as const,
  };
  return (
    <PanelSection title={l.compare}>
      {action("‹ " + l.back, back)}
      <PanelSectionRow>
        <div style={{ ...grid, fontSize: 12 }}>
          {[a, b].map((r, i) => (
            <div key={i} style={{ padding: 7, borderRadius: 6, background: "#223242" }}>
              <b>{i ? "B" : "A"} </b>
              {badge(r.model)}
              <div dir="auto" style={{ marginTop: 5 }}>
                {t(r.title)}
              </div>
              <div style={{ color: "#a7bacb" }}>{r.source}</div>
            </div>
          ))}
        </div>
      </PanelSectionRow>
      {action(l.diffOnly + " · " + (only ? l.on : l.off), toggle)}
      {fields.some((f) => f.rank !== 0) && (
        <PanelSectionRow>
          <div
            style={{
              display: "flex",
              gap: 16,
              flexWrap: "wrap",
              fontSize: 13,
              fontWeight: 600,
              padding: "5px 0",
            }}
          >
            <span style={{ color: "#86edbc" }}>+ {l.better}</span>
            <span style={{ color: "#ffa6a6" }}>− {l.worse}</span>
          </div>
        </PanelSectionRow>
      )}
      {!fields.length && <PanelSectionRow>{l.identical}</PanelSectionRow>}
      {fields.map(({ key, x, y, changed, rank }) => (
        <PanelSectionRow key={key}>
          <Focusable
            tabIndex={0}
            style={{ padding: "8px 0", borderBottom: "1px solid #ffffff20", lineHeight: 1.4 }}
          >
            <div style={{ fontSize: 12, color: "#b9c9d8" }}>
              {changed && !rank ? "≠ " : ""}
              {names[key] || t(key)}
            </div>
            <div style={{ ...grid, marginTop: 4, fontSize: 14, whiteSpace: "pre-wrap" }}>
              {[x, y].map((value, i) => {
                const score = i ? -rank : rank;
                const good = score > 0;
                const color = score ? (good ? "#86edbc" : "#ffa6a6") : "#eef4fa";
                return (
                  <div
                    key={i}
                    data-result={score ? (good ? "better" : "worse") : "neutral"}
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: 6,
                      minWidth: 0,
                      padding: "6px 7px",
                      borderRadius: 5,
                      color,
                      background: score ? (good ? "#153d35" : "#462933") : "#ffffff08",
                    }}
                  >
                    <b style={{ fontSize: 11, opacity: 0.8 }}>{i ? "B" : "A"}</b>
                    <span
                      dir="auto"
                      style={{
                        minWidth: 0,
                        fontWeight: score ? 700 : 400,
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
function Game({ s }: { s: State }) {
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
  const target = sort === 3 ? "OLED" : sort === 4 ? "LCD" : s.model;
  const score = (r: Report) =>
    sort === 1 ? r.minutes : sort === 2 ? r.fps : target && r.model === target ? 2 : r.model ? 1 : 0;
  const showList = !settings && !posting && !second && (!selected || picking);
  const rows = showList ? [...s.rows].sort((a, b) => score(b) - score(a)) : s.rows;
  const l = L();
  const list = (items: Report[], onPick: (r: Report) => void) => (
    <>
      {items.slice(0, limit).map((r, i) => (
        <PanelSectionRow key={r.url + String(i)}>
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
    else if (selected) select(undefined);
    else if (posting) post(false);
  };
  useEffect(() => {
    const action = settings || selected || posting ? { run: goBack, label: l.back } : undefined;
    setBack(action);
    return () => {
      if (backAction === action) setBack();
    };
  }, [settings, selected, posting, picking, second, l.back]);
  const measure = () =>
    sample()
      .then((v) => show(v || l.unplug))
      .catch(() => show(l.error));
  const head = (
    <PanelSection>
      <PanelSectionRow>
        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            alignItems: "center",
            padding: "6px 0 10px",
            overflowWrap: "anywhere",
          }}
        >
          <strong dir="auto" style={{ fontSize: 21, flex: "1 1 116px" }}>
            {s.game || l.start}
          </strong>
          <span style={{ fontSize: 12, color: "#bfcede" }}>
            {l.deck} {badge(s.model)}
          </span>
        </div>
      </PanelSectionRow>
      {!posting && !selected && action("⚙ " + l.settings, () => configure(true))}
    </PanelSection>
  );
  useEffect(() => {
    if (!settings) panelLookup();
  }, [s.id, settings]);
  if (settings) return settingsPanel(s, goBack);
  if (!s.id)
    return (
      <>
        {head}
        <PanelSection>
          <PanelSectionRow>
            <p style={{ fontSize: 14, color: "#b9c9d8" }}>
              {l.search} · {t(searchNames[s.search])}
            </p>
          </PanelSectionRow>
        </PanelSection>
      </>
    );
  if (posting)
    return (
      <>
        {head}
        <PanelSection title={l.report}>
          {action("‹ " + l.profiles, goBack)}
          <PanelSectionRow>
            <div style={{ fontSize: 14, lineHeight: 1.5 }}>
              {l.unplug}
              <p style={{ color: "#84e1c2" }}>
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
      </>
    );
  if (selected && second)
    return (
      <>
        {head}
        {compareReports(selected, second, only, () => setOnly(!only), goBack)}
      </>
    );
  if (selected && picking) {
    const choices = rows.filter((r) => r !== selected);
    return (
      <>
        {head}
        <PanelSection title={l.chooseSecond}>
          {action("‹ " + l.back, goBack)}
          {list(choices, (r) => {
            setOnly(false);
            setSecond(r);
          })}
        </PanelSection>
      </>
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
      <>
        {head}
        <PanelSection>
          {action("‹ " + l.profiles, goBack)}
          <PanelSectionRow>{card(selected, true)}</PanelSectionRow>
          <ApplyProfile key={selected.url} report={selected} id={s.id} model={s.model} language={lang()} />
          {rows.length > 1 && action(l.compare, () => pick(true))}
          {selected.battery.startsWith("≈") && (
            <PanelSectionRow>
              <small>≈ {l.estimate}</small>
            </PanelSectionRow>
          )}
        </PanelSection>
        {[false, true].map((g) => {
          const group = entries.filter(([k]) => graphics.includes(k) === g);
          return group.length ? (
            <PanelSection key={String(g)} title={g ? l.graphics : "SteamOS"}>
              {group.map(([k, v]) => (
                <PanelSectionRow key={k}>
                  <Focusable
                    tabIndex={0}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 6,
                      flexWrap: "wrap",
                      padding: "8px 0",
                      fontSize: 14,
                      lineHeight: 1.45,
                      borderBottom: "1px solid #ffffff22",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {k !== "Графика" && (
                      <span style={{ color: "#b9c9d8" }}>{k === "TDP" ? l.tdp : t(k)}</span>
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
          {action(l.source + " ↗", () => open(selected.url))}
          {action("‹ " + l.profiles, goBack)}
        </PanelSection>
      </>
    );
  }
  if (!s.checked && !s.busy)
    return (
      <>
        {head}
        <PanelSection title={l.search}>
          <PanelSectionRow>
            <p style={{ fontSize: 14 }}>
              {s.enabled.length
                ? l.recipients + " · " + s.enabled.join(", ") + (s.mode !== 2 ? " · Jina" : "")
                : l.enable}
            </p>
          </PanelSectionRow>
          {!!s.enabled.length && action(l.find, () => void lookup(s.id, s.game, true))}
          {action("+ " + l.report, () => post(true))}
        </PanelSection>
      </>
    );
  return (
    <>
      {head}
      {!!rows.length && (
        <PanelSection>
          {sortMenu(l.sort, sort, (index) => {
            change(index);
            more(10);
          })}
        </PanelSection>
      )}
      <PanelSection title={s.busy ? l.loading : l.profiles + " · " + rows.length}>
        {!!s.errors.length && (
          <PanelSectionRow>{l.error + " · " + l.settings + " → " + l.network}</PanelSectionRow>
        )}
        {!s.busy && !rows.length && !s.errors.length && <PanelSectionRow>{l.empty}</PanelSectionRow>}
        {!s.busy && action("+ " + l.report, () => post(true))}
        {list(rows, select)}
        {!s.busy && action(l.refresh, () => void lookup(s.id, s.game, true))}
      </PanelSection>
    </>
  );
}
export default definePlugin(() => {
  void steamLanguage().then((detected) => update({ detected }));
  void device()
    .then((model) => update({ model }))
    .catch(() => {});
  const timer = setInterval(poll, 1500);
  return {
    name: "DeckTune",
    titleView: <DeckTitle />,
    icon: <FaSlidersH />,
    content: <Content />,
    onDismount() {
      clearInterval(timer);
      updateRequest?.abort();
      updateRequest = undefined;
      active?.abort();
      sequence++;
      listeners.clear();
      titleListeners.clear();
      backAction = undefined;
    },
  };
});
