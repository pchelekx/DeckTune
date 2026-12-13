import { readLimited, type Fetcher } from "./network.ts";

const api = "https://api.github.com/repos/pchelekx/DeckTune/releases?per_page=30";
export const releases = "https://github.com/pchelekx/DeckTune/releases";
export const download = (tag: string) => releases + "/download/" + tag + "/DeckTune.zip";

function version(tag: unknown) {
  if (typeof tag !== "string") return;
  const m = /^v(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})(?:-beta(?:\.(0|[1-9]\d{0,6}))?)?$/.exec(
    tag,
  );
  if (!m) return;
  return [+m[1], +m[2], +m[3], tag.includes("-beta") ? 0 : 1, m[4] === undefined ? -1 : +m[4]];
}
function newer(a: number[], b: number[]) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
export function selectUpdate(current: string, data: unknown): string {
  const installed = version(current);
  if (!installed || !Array.isArray(data) || data.length > 30) throw Error("Invalid release list");
  let best = installed,
    tag = "",
    valid = false;
  for (const r of data) {
    const v = version(r?.tag_name);
    if (!v || r.draft !== false || r.prerelease !== (v[3] === 0) || !Array.isArray(r.assets)) continue;
    if (
      !r.assets.some(
        (a: { name: string; state: string; browser_download_url: string }) =>
          a?.name === "DeckTune.zip" &&
          a.state === "uploaded" &&
          a.browser_download_url === download(r.tag_name),
      )
    )
      continue;
    valid = true;
    if (installed[3] === 1 && r.prerelease) continue;
    if (newer(v, best)) {
      best = v;
      tag = r.tag_name;
    }
  }
  if (!valid) throw Error("No usable releases");
  return tag;
}
export async function checkUpdates(current: string, fetcher: Fetcher, ctl: AbortController) {
  const timeout = setTimeout(() => ctl.abort(), 10000);
  try {
    const response = await fetcher(api, {
      signal: ctl.signal,
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      excludedHeaders: ["Cookie", "Authorization", "Referer", "Origin"],
    });
    if (!response.ok) throw Error("HTTP " + response.status);
    return selectUpdate(current, JSON.parse(await readLimited(response)));
  } finally {
    clearTimeout(timeout);
  }
}
