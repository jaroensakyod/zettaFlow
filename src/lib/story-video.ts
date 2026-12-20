import { z } from "zod";
import { assert } from "./domain";
import { maxStoryBytes, maxStorySeconds, storyChunk } from "./ad-media";
import { checkMovieMetadata } from "./ad-upload";
import { d1Blobs, d1Sql } from "./d1/runtime";

type Parts = { size: number; keys: string[] };
const invalid = "อ่านคลิปไม่ได้ ลองเลือกวิดีโออื่น";
const retry = "อัปโหลดไม่สำเร็จ กรุณาลองอีกครั้ง";
const incomplete = -1; // Never listed or served; abandoned uploads expire after one hour.
export const uploadLifetime = 3600000;

async function read(parts: Parts, offset: number, length: number) {
  const result = new Uint8Array(length);
  const blobs = await d1Blobs();
  for (let n = 0; n < length;) {
    const pos = offset + n;
    const start = pos % storyChunk;
    const bytes = Math.min(length - n, storyChunk - start);
    const hit = await blobs.get(parts.keys[Math.floor(pos / storyChunk)], { offset: start, length: bytes });
    assert(hit?.bytes.length === bytes, invalid);
    result.set(hit.bytes, n);
    n += bytes;
  }
  return new DataView(result.buffer);
}

// Skip the encoded frames; validate the movie and sample timelines even when moov is at the end.
async function validate(parts: Parts) {
  let video = false, metadata = false;
  for (let pos = 0, boxes = 0; pos < parts.size; boxes++) {
    assert(boxes < 48 && pos + 8 <= parts.size, invalid);
    const box = await read(parts, pos, Math.min(16, parts.size - pos));
    const type = box.getUint32(4);
    const size = box.getUint32(0);
    const header = size === 1 ? 16 : 8;
    assert(box.byteLength >= header, invalid);
    const length = size === 1 ? Number(box.getBigUint64(8)) : size || parts.size - pos;
    assert(length >= header && length <= parts.size - pos && type !== 0x6d6f6f66, invalid); // moof
    if (type === 0x6d646174 && length > header) video = true; // mdat
    if (type === 0x6d6f6f76) { // moov
      assert(!metadata && length <= storyChunk, invalid);
      checkMovieMetadata(await read(parts, pos + header, length - header), maxStorySeconds);
      metadata = true;
    }
    pos += length;
  }
  assert(metadata && video, invalid);
}

export async function uploadVideo(req: Request, company: string, user: string, author: string, id?: string) {
  const db = await d1Sql();
  const now = Date.now();
  if (!id) {
    const { size, mime } = z.object({
      size: z.number().int().positive().max(maxStoryBytes), mime: z.enum(["video/mp4", "video/quicktime"]),
    }).parse(await req.json());
    const token = crypto.randomUUID();
    const key = `stories/${company}/${token}.${mime === "video/mp4" ? "mp4" : "mov"}`;
    await db.run("INSERT INTO feed_stories(id,company_id,author_id,author_name,media_key,created_at,expires_at,parts) VALUES(?,?,?,?,?,?,?,?)",
      [token, company, user, author, key, now, incomplete, JSON.stringify({ size, keys: [] })]);
    return Response.json({ id: token });
  }

  const [row] = await db.all<{ media_key: string; parts: string }>(
    "SELECT media_key,parts FROM feed_stories WHERE id=? AND company_id=? AND author_id=? AND expires_at=? AND created_at>?",
    [z.uuid().parse(id), company, user, incomplete, now - uploadLifetime]);
  assert(row, retry, 404);
  const parts: Parts = JSON.parse(row.parts);
  const remaining = parts.size - parts.keys.length * storyChunk;
  if (req.method === "PUT") {
    const length = Math.min(remaining, storyChunk);
    assert(length > 0 && Number(req.headers.get("x-story-part")) === parts.keys.length, retry);
    const data = new Uint8Array(await req.arrayBuffer());
    assert(data.length === length, retry);
    const blobs = await d1Blobs();
    const key = row.media_key + "/" + crypto.randomUUID();
    await blobs.put(key, data, "application/octet-stream");
    parts.keys.push(key);
    try {
      // A concurrent request must never replace a part already validated or published.
      const updated = await db.run("UPDATE feed_stories SET parts=? WHERE id=? AND parts=? AND expires_at=?",
        [JSON.stringify(parts), id, row.parts, incomplete]);
      assert(updated.changes, retry, 409);
    } catch (error) {
      await blobs.delete([key]);
      throw error;
    }
    return Response.json({ ok: true });
  }
  assert(remaining <= 0, retry);
  await validate(parts);
  const published = await db.run("UPDATE feed_stories SET created_at=?, expires_at=? WHERE id=? AND expires_at=? AND parts=?",
    [now, now + 86400000, id, incomplete, row.parts]);
  assert(published.changes, retry, 409);
  return Response.json({ id }, { status: 201 });
}

export async function streamVideo(key: string, parts: Parts, range: string | null) {
  const { size } = parts;
  const match = range?.match(/^bytes=(\d*)-(\d*)$/);
  let offset = match?.[1] ? Number(match[1]) : match?.[2] ? Math.max(0, size - Number(match[2])) : 0;
  const end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (offset > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const headers = new Headers({
    "Content-Type": key.endsWith(".mov") ? "video/quicktime" : "video/mp4",
    "Accept-Ranges": "bytes", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    "Content-Length": String(end - offset + 1),
  });
  if (match) headers.set("Content-Range", `bytes ${offset}-${end}/${size}`);
  // Safari probes with bytes=0-1. A fixed buffer preserves Content-Length on Workers.
  const sizeRequested = end - offset + 1;
  if (sizeRequested <= storyChunk) {
    const data = await read(parts, offset, sizeRequested);
    return new Response(data.buffer as ArrayBuffer, { status: match ? 206 : 200, headers });
  }
  const body = new ReadableStream({
    async pull(controller) {
      const length = Math.min(end - offset + 1, storyChunk - offset % storyChunk);
      const data = await read(parts, offset, length);
      controller.enqueue(new Uint8Array(data.buffer));
      offset += length;
      if (offset > end) controller.close();
    },
  });
  return new Response(body, { status: match ? 206 : 200, headers });
}
