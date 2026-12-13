import { lookupOnline } from "./src/network.ts";
import assert from "node:assert/strict";
for (const id of ["1145360", "1091500", "1245620"]) {
  const r = await lookupOnline(
    id,
    0,
    (url, opts) => {
      if (!url.startsWith("https://r.jina.ai/")) return Promise.resolve(new Response("", { status: 403 }));
      return fetch(url, opts);
    },
    () => {},
  );
  console.log(id, r.status, r.errors);
  assert.equal(r.errors.length, 0);
  assert(r.rows.some((r) => r.source === "SteamDeckHQ"));
  assert(r.rows.some((r) => r.source === "ShareDeck"));
}
