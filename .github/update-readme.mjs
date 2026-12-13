import { readFileSync, writeFileSync } from "node:fs";
import { download, selectUpdate } from "../src/updates.ts";

// Use the same version ordering, asset checks and beta channel as the plugin.
const response = await fetch("https://api.github.com/repos/pchelekx/DeckTune/releases?per_page=30", {
  signal: AbortSignal.timeout(15000),
  headers: process.env.GH_TOKEN ? { Authorization: "Bearer " + process.env.GH_TOKEN } : {},
});
if (!response.ok) throw Error("GitHub returned " + response.status);
const releases = await response.json();
const tag = selectUpdate("v0.0.0-beta", releases);
if (!tag) throw Error("No downloadable release");
if (process.env.RELEASE_TAG) {
  const published = releases.find(r => r.tag_name === process.env.RELEASE_TAG);
  if (!published || !selectUpdate("v0.0.0-beta", [published]))
    throw Error("Published archive not visible yet");
}

const block = /<!-- download:start -->[\s\S]*?<!-- download:end -->/g;
for (const [file, label] of [["README.md", "Download ZIP"], ["README.ru.md", "Скачать ZIP"]]) {
  const text = readFileSync(file, "utf8");
  const matches = text.match(block);
  if (matches?.length !== 1) throw Error("Expected one download block in " + file);
  const badge = "https://img.shields.io/badge/" + encodeURIComponent(label.replace(" ", "_")) +
    "-" + tag.replace("-", "--") + "-57BDF9?style=for-the-badge&amp;labelColor=101D2D";
  const updated = text.replace(block, [
    "<!-- download:start -->",
    '<p align="center">',
    '  <a href="' + download(tag) + '"><img src="' + badge + '" alt="' + label + ' · DeckTune ' + tag + '"></a>',
    "</p>",
    "<!-- download:end -->",
  ].join("\n"));
  if (updated !== text) writeFileSync(file, updated);
  console.log(file, tag);
}
