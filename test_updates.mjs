import assert from "node:assert/strict";
import { download, selectUpdate, checkUpdates } from "./src/updates.ts";
const release = (tag) => ({
  tag_name: tag,
  draft: false,
  prerelease: tag.includes("-beta"),
  assets: [{ name: "DeckTune.zip", state: "uploaded", browser_download_url: download(tag) }],
});
const list = ["v0.4.10-beta", "v0.4.9", "v0.4.2-beta"].map(release);
assert.equal(selectUpdate("v0.4.2-beta", list), "v0.4.10-beta");
assert.equal(selectUpdate("v0.4.2", list), "v0.4.9");
assert.equal(selectUpdate("v0.4.10-beta", list), "");
assert.equal(selectUpdate("v0.4.9-beta", [release("v0.4.9")]), "v0.4.9");
assert.equal(selectUpdate("v0.4.9", [release("v0.4.9-beta")]), "");
assert.throws(() => selectUpdate("v0.4.2-beta", [{ ...list[0], draft: true }]));
assert.throws(() => selectUpdate("v0.4.2-beta", [{ ...list[0], assets: [] }]));
assert.throws(() => selectUpdate("v0.4.2-beta", [{ ...list[0], assets: list[1].assets }]));
assert.throws(() => selectUpdate("v0.4.2-beta", [release("v1.0.0/else")]));
assert.equal(
  await checkUpdates(
    "v0.4.2-beta",
    async (url, options) => {
      assert.equal(url, "https://api.github.com/repos/pchelekx/DeckTune/releases?per_page=30");
      assert(options.excludedHeaders.includes("Cookie"));
      return new Response(JSON.stringify(list));
    },
    new AbortController(),
  ),
  "v0.4.10-beta",
);
await assert.rejects(
  checkUpdates("v0.4.2-beta", async () => new Response("", { status: 403 }), new AbortController()),
);
console.log("Release ordering, channels, URL validation and HTTP errors OK");
