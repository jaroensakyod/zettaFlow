import { streamVideo, uploadLifetime, uploadVideo } from "./story-video";
import { z } from "zod";
import { d1Blobs, d1Enabled, d1Sql } from "./d1/runtime";
import { assert } from "./domain";
import { validateAdFile } from "./ad-upload";
import { maxAdBytes, maxStorySeconds } from "./ad-media";
import { streamMedia } from "./ads";
import type { Context } from "./types";

export type Story = {
  id: string; company: string; companyId: string; author: string;
  mine: boolean; video: boolean; expires: number; logo: boolean;
};
const missing = "สตอรี่หมดอายุหรือถูกลบแล้ว";
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export async function stories(ctx: Context, req: Request, id?: string) {
  if (ctx.demo || !d1Enabled()) {
    if (req.method === "GET" && !id) return json([]);
    return json({ error: "ไม่สามารถใช้สตอรี่ในโหมดนี้ได้" }, 403);
  }
  const db = await d1Sql();
  const company = ctx.company.id;
  const user = ctx.user.id;
  if (req.method === "GET" && !id) {
    const rows = await db.all<Story>(`SELECT s.id, s.company_id AS companyId, c.name AS company,
      s.author_name AS author, s.expires_at AS expires, (s.author_id=? AND s.company_id=?) AS mine,
      (s.media_key LIKE '%.mp4' OR s.media_key LIKE '%.mov') AS video,
      (length(coalesce(json_extract(c.profile,'$.logo'),''))>0) AS logo
      FROM feed_stories s JOIN companies c ON s.company_id=c.id WHERE s.expires_at>?
      ORDER BY s.expires_at DESC LIMIT 100`, [user, company, Date.now()]);
    return json(rows.map(s => ({ ...s, mine: !!s.mine, logo: !!s.logo, video: !!s.video })));
  }
  const author = ctx.user.name && ctx.user.name !== ctx.user.email ? ctx.user.name : ctx.company.name;
  if ((req.method === "PUT" && id) || (req.method === "POST" && (id || req.headers.get("content-type")?.startsWith("application/json")))) {
    assert(!ctx.support && ctx.member.role !== "viewer", "ไม่มีสิทธิ์โพสต์", 403);
    return uploadVideo(req, company, user, author, id);
  }
  if (id) {
    const [row] = await db.all<{ media_key: string; company_id: string; author_id: string; parts: string | null }>(
      "SELECT media_key,company_id,author_id,parts FROM feed_stories WHERE id=? AND expires_at>?", [z.uuid().parse(id), Date.now()]);
    assert(row?.media_key.startsWith(`stories/${row.company_id}/${id}.`), missing, 404);
    if (req.method === "GET" && row.parts) return streamVideo(row.media_key, JSON.parse(row.parts), req.headers.get("range"));
    if (req.method === "GET") return streamMedia(row.media_key, req.headers.get("range"), "private, no-store");
    assert(req.method === "DELETE", missing, 405);
    assert(!ctx.support && row.company_id === company && row.author_id === user, "ลบได้เฉพาะสตอรี่ของคุณ", 403);
    await db.run("UPDATE feed_stories SET expires_at=0 WHERE id=?", [id]);
    await purgeStories().catch(() => {}); // Expired immediately, cleanup retries on the next sweep.
    return json({ ok: true });
  }
  assert(req.method === "POST", missing, 405);
  assert(!ctx.support && ctx.member.role !== "viewer", "ไม่มีสิทธิ์โพสต์", 403);
  assert(Number(req.headers.get("content-length") || 0) <= maxAdBytes + 100000, "ขนาดไฟล์ต้องไม่เกิน 20 MB", 413);
  const files = (await req.formData()).getAll("media");
  const file = files[0];
  assert(files.length === 1 && file instanceof File, "เลือกรูปหรือวิดีโอ 1 ไฟล์");
  const { bytes, mime, ext } = await validateAdFile(file, maxStorySeconds);
  const storyId = crypto.randomUUID();
  const key = `stories/${company}/${storyId}.${ext}`;
  const blobs = await d1Blobs();
  await blobs.put(key, bytes, mime);
  const now = Date.now();
  try {
    await db.run("INSERT INTO feed_stories(id,company_id,author_id,author_name,media_key,created_at,expires_at) VALUES(?,?,?,?,?,?,?)",
      [storyId, company, user, author, key, now, now + 86400000]);
  } catch (e) {
    await blobs.delete([key]);
    throw e;
  }
  return json({ id: storyId }, 201);
}

export async function purgeStories() {
  if (!d1Enabled()) return;
  const db = await d1Sql();
  const now = Date.now();
  const rows = await db.all<{ id: string; media_key: string; parts: string | null }>(
    "SELECT id,media_key,parts FROM feed_stories WHERE expires_at<=? AND (expires_at>=0 OR created_at<=?) ORDER BY expires_at LIMIT 12",
    [now, now - uploadLifetime]);
  if (!rows.length) return;
  await (await d1Blobs()).delete(rows.flatMap(r => r.parts ? JSON.parse(r.parts).keys : [r.media_key]));
  await db.run(`DELETE FROM feed_stories WHERE id IN (${rows.map(() => "?").join(",")})`, rows.map(r => r.id));
}
