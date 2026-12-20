import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { Context } from "../src/lib/types";

test("story visibility, ownership, playback ranges and expiry", async t => {
  const dir = mkdtempSync(join(tmpdir(), "stories-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  Object.assign(process.env, { DATA_BACKEND: "d1", D1_FILE: ":memory:", D1_BLOBS_DIR: dir });
  const { stories, purgeStories } = await import("../src/lib/stories");
  const { d1Sql, d1Blobs } = await import("../src/lib/d1/runtime");
  const db = await d1Sql();
  const ctx = (company: string, role = "owner") => ({
    company: { id: company, name: company }, member: { role }, user: { id: crypto.randomUUID(), name: "Test" }
  } as Context);
  const a = ctx("a"), b = ctx("b");
  await db.run("INSERT INTO companies(id,name) VALUES ('a','A'),('b','B')");
  const url = "http://local/api/feed/stories";
  const upload = () => {
    const body = new FormData();
    body.set("media", new File([Buffer.from("ffd8" + "00".repeat(25) + "ffd9", "hex")], "test.jpg", { type: "image/jpeg" }));
    return new Request(url, { method: "POST", body });
  };
  await assert.rejects(stories(ctx("a","viewer"), upload()), /สิทธิ์/);
  const { id } = await (await stories(a, upload())).json();
  const [entry] = await (await stories(b, new Request(url))).json();
  assert.equal(entry.mine, false);
  assert.equal(entry.company, "A");
  assert.equal(entry.media_key, undefined);
  assert.equal((await (await stories(a, new Request(url))).json())[0].mine, true);
  const part = await stories(b, new Request(url, { headers: { Range: "bytes=0-1" } }), id);
  assert.equal(part.status, 206);
  assert.equal((await part.arrayBuffer()).byteLength, 2);
  const del = new Request(url, { method: "DELETE" });
  await assert.rejects(stories(b, del, id), /ลบได้เฉพาะ/);
  await assert.rejects(stories(ctx("a"), del, id), /ลบได้เฉพาะ/);
  await stories(a, del, id);
  assert.deepEqual(await (await stories(b, new Request(url))).json(), []);
  const again = await (await stories(b, upload())).json();
  const [row] = await db.all<{ lifetime: number }>("SELECT expires_at-created_at AS lifetime FROM feed_stories");
  assert.equal(row.lifetime, 86400000);
  await db.run("UPDATE feed_stories SET expires_at=1");
  await assert.rejects(stories(a, new Request(url), again.id), /หมดอายุ/);
  await purgeStories();
  assert.deepEqual(await (await d1Blobs()).list("stories/"), []);
});
