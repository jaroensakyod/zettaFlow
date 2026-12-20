import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { storyChunk } from "../src/lib/ad-media";
import { movie, box } from "./story-movie";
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

  // A large file with metadata spanning two chunks, served back as one byte stream.
  const bytes = Buffer.concat([box("free", Buffer.alloc(storyChunk - 25)), Buffer.from(await movie(60000).arrayBuffer())]);
  const init = () => new Request(url, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ size: bytes.length, mime: "video/mp4" }) });
  const token = (await (await stories(a, init())).json()).id;
  const put = (i: number) => new Request(url, { method: "PUT", headers: { "x-story-part": String(i) },
    body: bytes.subarray(i * storyChunk, (i + 1) * storyChunk) });
  const finish = () => new Request(url, { method: "POST" });
  await assert.rejects(stories(b, put(0), token));
  await stories(a, put(0), token);
  await assert.rejects(stories(a, put(0), token));
  await assert.rejects(stories(a, finish(), token));
  await purgeStories();
  assert.deepEqual(await (await stories(b, new Request(url))).json(), []);
  await assert.rejects(stories(b, new Request(url), token), /หมดอายุ/);
  await stories(a, put(1), token);
  assert.equal((await stories(a, finish(), token)).status, 201);
  await assert.rejects(stories(a, put(1), token));
  const playback = await stories(b, new Request(url, { headers: { Range: `bytes=${storyChunk-5}-${storyChunk+8}` } }), token);
  assert.equal(playback.status, 206);
  assert.deepEqual(Buffer.from(await playback.arrayBuffer()), bytes.subarray(storyChunk-5,storyChunk+9));
  const coverUrl = url + "/" + token + "?cover=1";
  const jpeg = Buffer.from("ffd8" + "00".repeat(25) + "ffd9", "hex");
  const sendCover = (body = jpeg) => new Request(coverUrl, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body });
  await assert.rejects(stories(b, sendCover(), token), /สิทธิ์/);
  await assert.rejects(stories(a, sendCover(Buffer.alloc(30)), token), /รูป/);
  await assert.rejects(stories(b, new Request(coverUrl), token), /หมดอายุ/);
  assert.equal((await stories(a, sendCover(), token)).status, 200);
  assert.equal((await (await stories(b, new Request(url))).json())[0].cover, true);
  const cover = await stories(b, new Request(coverUrl), token);
  assert.equal(cover.headers.get("Content-Type"), "image/jpeg");
  assert.deepEqual(Buffer.from(await cover.arrayBuffer()), jpeg);
  const highlight = (ids: string[], name = "Company news") => new Request(url, {
    method: "PATCH", body: JSON.stringify({ ids, name }),
  });
  const photo = (await (await stories(a, upload())).json()).id;
  await assert.rejects(stories(b, highlight([token])), /สิทธิ์/);
  await assert.rejects(stories(ctx("a","viewer"), highlight([token])), /สิทธิ์/);
  await assert.rejects(stories(a, highlight([token, crypto.randomUUID()])), /สิทธิ์/);
  assert.equal((await (await stories(b, new Request(url))).json()).find((s: {id: string}) => s.id === token).highlight, "");
  await stories(a, highlight([token, photo]));
  await db.run("UPDATE feed_stories SET expires_at=1");
  await purgeStories();
  assert.deepEqual(await (await stories(b, new Request(url))).json(), []);
  const profile = await (await stories(b, new Request(url + "?company=a"))).json();
  assert.deepEqual(profile.map((s: {highlight: string}) => s.highlight), ["Company news", "Company news"]);
  assert.deepEqual(await (await stories(b, new Request(url + "?company=b"))).json(), []);
  assert.equal((await stories(b, new Request(coverUrl), token)).status, 200);
  assert.equal((await stories(b, new Request(url), photo)).status, 200);
  await stories(a, highlight([photo], ""));
  await assert.rejects(stories(b, new Request(url), photo), /หมดอายุ/);
  await stories(a, del, token);
  await assert.rejects(stories(b, new Request(coverUrl), token), /หมดอายุ/);
  assert.deepEqual(await (await d1Blobs()).list("stories/"), []);
});
