import { test } from "node:test";
import assert from "node:assert/strict";
import { lineGroup } from "../src/lib/line";

test("LINE group summary retries after failure and a refresh fetches the new picture", async (t) => {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  process.env.LINE_CHANNEL_ACCESS_TOKEN = "test";
  t.after(() => {
    if (token === undefined) delete process.env.LINE_CHANNEL_ACCESS_TOKEN;
    else process.env.LINE_CHANNEL_ACCESS_TOKEN = token;
  });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    if (calls === 1) return new Response(null, { status: 503 });
    return Response.json({ groupName: "Sales", pictureUrl: "photo-" + calls });
  });
  assert.equal(await lineGroup("C-refresh"), null);
  assert.deepEqual(await lineGroup("C-refresh"), { name: "Sales", picture: "photo-2" });
  assert.equal((await lineGroup("C-refresh"))?.picture, "photo-2");
  assert.equal((await lineGroup("C-refresh", true))?.picture, "photo-3");
  assert.equal(calls, 3);
});
