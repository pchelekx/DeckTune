import {
  targets,
  fpsChoice,
  options,
  inspectJobs,
  applySelected,
  type Job,
  type DisplayState,
} from "./performance";
import { useEffect, useState } from "react";
import { pixelLabel, PixelSwitch } from "./Cozy";
import { ToggleField, ButtonItem, findModuleChild, PanelSectionRow, Router } from "@decky/ui";
import { catalog } from "./locales";
import { translate, type Lang } from "./language";
import type { Report } from "./network";

type Service = {
  GetStateHandler?: { name: string };
  GetState: (arg: object) => Promise<{
    BSuccess(): boolean;
    Body(): { toObject(): { state?: DisplayState } };
  }>;
};
// Cache service handles, never the active display or hardware limits.
const services = new Map<string, Service>();
async function serviceState(name: string) {
  const service =
    services.get(name) ??
    (findModuleChild((mod: unknown) => {
      if (!mod || typeof mod !== "object") return undefined;
      try {
        return [mod, ...Object.values(mod)].find(
          (v: Service) => v?.GetStateHandler?.name === name && typeof v.GetState === "function",
        );
      } catch {
        return undefined;
      }
    }) as Service | undefined);
  if (!service) return;
  services.set(name, service);
  let timer: number | undefined;
  try {
    const timeout = new Promise<undefined>((resolve) => {
      timer = window.setTimeout(resolve, 1500);
    });
    const reply = await Promise.race([service.GetState({}), timeout]);
    if (reply?.BSuccess()) return reply.Body().toObject().state;
    services.delete(name);
  } catch {
    services.delete(name);
  } finally {
    clearTimeout(timer);
  }
  return undefined;
}
async function gamescopeDisplay() {
  const [display, hardware] = await Promise.all(
    ["Gamescope.GetState#1", "SteamOSManager.GetState#1"].map((name) =>
      serviceState(name).catch(() => undefined),
    ),
  );
  return { ...display, ...hardware };
}
export function ApplyProfile({
  cozy,
  selected,
  select,
  compareControl,
  open,
  expand,
  report,
  profileKey,
  onApplied,
  undoControl,
  presetKeys,
  presetControl,
  id,
  model,
  language,
}: {
  cozy: boolean;
  selected: Record<string, boolean>;
  select: (next: Record<string, boolean>) => void;
  compareControl: (pending: boolean) => React.ReactNode;
  open: boolean;
  expand: (value: boolean) => void;
  report: Report;
  profileKey: string;
  onApplied: () => void;
  presetKeys?: string[];
  presetControl: (keys: string[]) => React.ReactNode;
  undoControl: React.ReactNode;
  id: string;
  model: string;
  language: Lang;
}) {
  const t = (key: string) => translate(language, key);
  const l = catalog[language],
    ru = language === "ru",
    option = fpsChoice(report, model);
  const { tdp } = targets(report),
    { extras, manual } = options(report);
  const [stage, setStage] = useState("");
  const [results, setResults] = useState<Record<string, { status: string; detail: string }>>({});
  const Switch = cozy ? PixelSwitch : ToggleField;
  const pending = stage === "pending";
  const jobs: (Job & { key: string; initial: boolean })[] = [];
  if (tdp)
    jobs.push({ key: "tdp", label: l.tdp + " · " + tdp + " " + t("Вт"), target: { tdp }, initial: true });
  if (option) {
    const hint =
      option.source === "LCD"
        ? "LCD · 60 Hz"
        : option.source === "rate"
          ? l.rate
          : option.source === "target"
            ? l.target
            : "";
    jobs.push({
      key: "fps",
      label: l.cap + " · " + option.fps + (hint ? " (" + hint + ")" : ""),
      target: { fps: option.fps },
      initial: option.source === "cap",
    });
  }
  for (const extra of extras) {
    const title = extra.kind === "tdpOff" ? l.tdp : extra.kind === "sharp" && ru ? "Резкость" : t(extra.key);
    const label =
      typeof extra.value === "boolean"
        ? extra.kind === "gpu"
          ? l.automatic
          : extra.value
            ? l.on
            : l.off
        : extra.text;
    jobs.push({ key: extra.kind, label: title + " · " + label, target: { extra }, initial: false });
  }
  const [availability, setAvailability] = useState<{ index: number; reason: string }[]>([]);

  useEffect(() => {
    if (!open || pending) return;
    let live = true;
    const refresh = async () => {
      const list = await inspectJobs(id, jobs, () => Router.MainRunningApp?.appid, {
        model,
        query: gamescopeDisplay,
      });
      if (!live) return;
      setAvailability((prev) =>
        prev.length === list.length &&
        list.every(({ index, reason }, i) => prev[i].index === index && prev[i].reason === reason)
          ? prev
          : list.map(({ index, reason }) => ({ index, reason })),
      );
    };
    void refresh();
    const interval = setInterval(() => void refresh(), 10000);
    return () => {
      live = false;
      clearInterval(interval);
    };
  }, [open, pending, id, report, model]);
  const sorted = availability
    .map((a) => {
      const key = jobs[a.index]?.key;
      if (key === "sharp" && (selected.filter ?? presetKeys?.includes('filter')) && extras.find((x) => x.kind === "filter")?.value !== 3)
        return { ...a, reason: "sharp" };
      return a;
    })
    .sort((a, b) => Number(!!a.reason) - Number(!!b.reason));
  const available = new Set(sorted.filter((a) => !a.reason).map((a) => jobs[a.index]?.key));
  const enabled = (j: (typeof jobs)[number]) => available.has(j.key) && (selected[j.key] ?? presetKeys?.includes(j.key) ?? j.initial);
  const chosen = jobs.filter(enabled);
  const toggle = (j: (typeof jobs)[number]) => {
    const next = { ...selected, [j.key]: !enabled(j) };
    if (next[j.key]) {
      if (j.key === "fps") {
        next.uncap = false;
        next.rate = false;
      }
      if (j.key === "uncap" || j.key === "rate") next.fps = false;
      if (j.key === "filter" && j.target.extra?.value !== 3) next.sharp = false;
    }
    select(next);
    setStage("");
    setResults({});
  };
  const submit = async () => {
    if (pending || !chosen.length) return;
    setStage("pending");
    setResults({});
    const status = await applySelected(
      id,
      chosen,
      () => Router.MainRunningApp?.appid,
      { model, query: gamescopeDisplay },
      (i, status, detail) => setResults((prev) => ({ ...prev, [chosen[i].key]: { status, detail } })),
      undefined,
      profileKey,
    );
    setStage(status);
    onApplied();
  };
  const errors: Record<string, string> = {
    unified: "Нужен единый ограничитель FPS.",
    fields: "Steam не показывает этот параметр.",
    api: "Интерфейс Steam недоступен.",
    profile: "Steam не подтвердил профиль игры.",
    limits: "Значение вне диапазона.",
    external: "Внешний экран не поддерживается.",
    restricted: "Steam ограничил смену частоты.",
    fps: "Недоступный лимит FPS.",
    verify: "Steam не подтвердил значение.",
    game: "Игра не активна.",
    changed: "Игра или профиль изменились.",
    linked: "Частотой управляет лимит FPS.",
    rate: "Частота недоступна на этом экране.",
    unsupported: "Устройство или Steam не поддерживает параметр.",
    sharp: "Проверьте фильтр Sharp и диапазон резкости.",
    busy: "Идёт другое применение.",
  };
  const status = (code: string) =>
    code === "pending"
      ? l.checking
      : code === "ok"
        ? ru
          ? "✓ Применено"
          : "✓ OK"
        : code === "same"
          ? ru
            ? "✓ Уже установлено"
            : "✓ OK"
          : ((ru && errors[code]) || l.error) + " (" + code + ")";
  const manualInfo = manual.length ? (
    <PanelSectionRow>
      <p style={{ fontSize: 14, color: "var(--dt-secondary)" }}>
        {l.manual} · {manual.map((k) => t(k)).join(", ")}
      </p>
    </PanelSectionRow>
  ) : null;
  if (!jobs.length)
    return (
      <>
        {undoControl}
        {manualInfo}
        {compareControl(pending)}
      </>
    );
  if (!open)
    return (
      <>
        {action(cozy ? pixelLabel("apply", l.apply + "…") : l.apply + "…", () => {
          setAvailability([]);
          expand(true);
        })}
        {undoControl}
        {compareControl(pending)}
      </>
    );
  return (
    <>
      <PanelSectionRow>
        <p style={{ fontSize: 14 }}>
          {l.enableProfile} · {id}?
        </p>
      </PanelSectionRow>
      {compareControl(pending)}
      {!availability.length && <PanelSectionRow>{l.checking}</PanelSectionRow>}
      {sorted.map(({ index, reason }) => {
        const j = jobs[index];
        if (!j) return null;
        const r = results[j.key];
        if (reason)
          return (
            <PanelSectionRow key={j.key}>
              <div className="dt-unavailable" aria-disabled="true" style={{ fontSize: 14, color: "var(--dt-muted)", padding: "8px 0" }}>
                <div>{j.label}</div>
                <small>{(ru && errors[reason]) || l.error + " (" + reason + ")"}</small>
              </div>
            </PanelSectionRow>
          );
        return (
          <div key={j.key}>
            <PanelSectionRow>
              <Switch label={j.label} checked={enabled(j)} disabled={pending}
                onChange={() => { if (!pending) toggle(j); }} />
            </PanelSectionRow>
            {r && (
              <PanelSectionRow>
                <div
                  role="status"
                  style={{
                    fontSize: 14,
                    color: ["same", "ok"].includes(r.status)
                      ? "var(--dt-good)"
                      : r.status === "pending"
                        ? "inherit"
                        : "var(--dt-warn)",
                  }}
                >
                  {status(r.status)}
                  {r.detail && <div dir="ltr">{r.detail}</div>}
                </div>
              </PanelSectionRow>
            )}
          </div>
        );
      })}
      {stage === "pending" && <PanelSectionRow>{l.checking}</PanelSectionRow>}
      {stage && stage !== "pending" && stage !== "done" && <PanelSectionRow>{status(stage)}</PanelSectionRow>}
      {!pending && chosen.length > 0 && action(cozy ? pixelLabel("apply", l.apply + " · " + chosen.length) : l.apply + " · " + chosen.length, () => void submit())}
      {!pending && chosen.length > 0 && presetControl(chosen.map(j => j.key).sort())}
      {!pending && undoControl}
      {!pending && action("‹ " + l.back, () => expand(false))}
      {manualInfo}
    </>
  );
}
export function action(label: React.ReactNode, fn: () => void, key?: string) {
  return (
    <PanelSectionRow key={key}>
      <ButtonItem layout="below" onClick={fn} bottomSeparator="none">
        {label}
      </ButtonItem>
    </PanelSectionRow>
  );
}
