// Company feed: posts, job openings and partner requests shared across every company on the platform.
import { randomUUID } from "node:crypto";
import { defaultPublic } from "./company-visibility";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { supabaseServer } from "./supabase/server";
import { demoRead, demoMutate, type DemoState } from "./demo";
import { assert } from "./domain";
import { dbError } from "./data";
import type { Context, FeedAlert, FeedComment, FeedKind, FeedPost, FeedProposal, FeedSuggestion, NetworkCompany } from "./types";
import { FEED_MAX_IMAGES } from "./types";

const BUCKET = "eliteflow-posts";
const filters = ["all", "following", "post", "job", "partner", "mine", "offers", "saved"] as const;
const imageTypes: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
};
const metaSchema = z.object({
  title: z.string().trim().max(120).optional(),
  location: z.string().trim().max(120).optional(),
  budget: z.string().trim().max(120).optional(),
  employment: z.enum(["full", "part", "contract", "freelance"]).optional(),
});
const postSchema = z.object({
  kind: z.enum(["post", "job", "partner"]),
  body: z.string().trim().min(1, "เขียนข้อความโพสต์").max(5000),
  meta: metaSchema,
});
const canPost = (ctx: Context) => ctx.member.role !== "viewer";
const validImage = (bytes: Buffer, mime: string) =>
  mime === "image/png"
    ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : mime === "image/jpeg"
      ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      : bytes.subarray(0, 4).toString() === "RIFF" &&
        bytes.subarray(8, 12).toString() === "WEBP";

// ---------- Demo mode: the local company plus a few sample companies ----------
type DemoPost = Omit<
  FeedPost,
  "likes" | "liked" | "comment_count" | "comments" | "following" | "mine" | "can_delete" | "company" | "proposal_count" | "proposed" | "views" | "shares" | "saved"
> & { author_id: string; archived_at?: string | null };
type DemoCompany = { id: string; name: string; industry: string; province: string };
type DemoFeed = {
  feedCompanies?: DemoCompany[];
  feedPosts?: DemoPost[];
  feedLikes?: { post_id: string; user_id: string }[];
  feedComments?: (FeedComment & { post_id: string; author_id: string })[];
  feedFollows?: string[];
  feedProposals?: (Omit<FeedProposal, "company_name" | "company_industry" | "post_title" | "post_kind" | "post_company" | "incoming"> & { author_id: string })[];
};
const ago = (hours: number) => new Date(Date.now() - hours * 36e5).toISOString();
function seedFeed(s: DemoState & DemoFeed) {
  if (s.feedPosts) return;
  s.feedCompanies = [
    { id: "f0000000-0000-4000-8000-000000000001", name: "สยามคราฟต์ เฟอร์นิเจอร์", industry: "ผลิต", province: "กรุงเทพฯ" },
    { id: "f0000000-0000-4000-8000-000000000002", name: "ลมหนาว คอฟฟี่", industry: "ร้านอาหาร / คาเฟ่", province: "เชียงใหม่" },
    { id: "f0000000-0000-4000-8000-000000000003", name: "กรีนบิลด์ ดีไซน์", industry: "ก่อสร้าง / ตกแต่ง", province: "กรุงเทพฯ" },
  ];
  const [craft, coffee, build] = s.feedCompanies;
  s.feedPosts = [
    { id: "f1000000-0000-4000-8000-000000000001", company_id: craft.id, author_id: "sample", author_name: "ทีมการตลาด", kind: "post", body: "เปิดโชว์รูมใหม่ที่บางนาแล้ว มีคอลเลกชันโต๊ะทำงานไม้สักสำหรับออฟฟิศ รับออกแบบตามขนาดพื้นที่ บริษัทไหนกำลังตกแต่งออฟฟิศใหม่ทักมาคุยได้เลย", meta: { title: "เปิดโชว์รูมใหม่ที่บางนา พร้อมคอลเลกชันโต๊ะไม้สัก" }, images: [], created_at: ago(2) },
    { id: "f1000000-0000-4000-8000-000000000002", company_id: coffee.id, author_id: "sample", author_name: "เจ้าของร้าน", kind: "job", body: "รับสมัครบาริสต้าประจำร้านสาขานิมมาน มีประสบการณ์จะพิจารณาเป็นพิเศษ", meta: { title: "บาริสต้า (2 ตำแหน่ง)", location: "นิมมาน, เชียงใหม่", budget: "ตามประสบการณ์" }, images: [], created_at: ago(5) },
    { id: "f1000000-0000-4000-8000-000000000003", company_id: craft.id, author_id: "sample", author_name: "ฝ่ายขาย", kind: "partner", body: "ต้องการทีมออกแบบและติดตั้งบูธขนาด 6×9 เมตร โทนไม้ธรรมชาติ พร้อมโซนโชว์สินค้า ดูแลหน้างานตลอด 4 วันและรื้อถอนหลังจบงาน", meta: { title: "ตกแต่งบูธงานแฟร์ 4 วัน", location: "ไบเทค บางนา, กรุงเทพฯ", budget: "ตามใบเสนอราคา" }, images: [], created_at: ago(3) },
    { id: "f1000000-0000-4000-8000-000000000004", company_id: coffee.id, author_id: "sample", author_name: "เจ้าของร้าน", kind: "job", body: "ถ่ายภาพเมนูใหม่และภาพบรรยากาศร้านสำหรับโซเชียล 1 วัน", meta: { title: "ช่างภาพอาหาร (ฟรีแลนซ์)", location: "เชียงใหม่", budget: "เหมาจ่ายต่อวัน", employment: "freelance" }, images: [], created_at: ago(30) },
    { id: "f1000000-0000-4000-8000-000000000005", company_id: build.id, author_id: "sample", author_name: "ฝ่ายจัดซื้อ", kind: "partner", body: "กำลังหา Supplier ไม้อัดและวัสดุตกแต่ง สำหรับโปรเจกต์ร้านค้า 3 สาขา ส่งของได้ทั่วกรุงเทพฯ ภายในเดือนหน้า", meta: { title: "หา Supplier ไม้อัด 3 สาขา", location: "กรุงเทพฯ" }, images: [], created_at: ago(26) },
  ];
  s.feedLikes = [];
  s.feedComments = [];
  s.feedFollows = [];
  s.feedProposals = [];
}
function demoCompanies(s: DemoState & DemoFeed) {
  const own: DemoCompany = {
    id: s.company.id,
    name: s.company.name,
    industry: String(s.company.profile.industry || ""),
    province: String(s.company.profile.province || ""),
  };
  return new Map([own, ...(s.feedCompanies || [])].map((c) => [c.id, c]));
}
function demoView(ctx: Context, s: DemoState & DemoFeed, p: DemoPost): FeedPost {
  const company = demoCompanies(s).get(p.company_id)!,
    comments = (s.feedComments || []).filter((c) => c.post_id === p.id);
  return {
    ...p,
    company: {
      name: company.name,
      industry: company.industry,
      province: company.province,
      has_logo: p.company_id === s.company.id && !!s.company.profile.logo,
    },
    views: 0,
    shares: 0,
    saved: false,
    likes: (s.feedLikes || []).filter((l) => l.post_id === p.id).length,
    liked: (s.feedLikes || []).some((l) => l.post_id === p.id && l.user_id === ctx.user.id),
    comment_count: comments.length,
    comments: comments.slice(-3).map(({ id, author_name, company_name, body, created_at }) => ({ id, author_name, company_name, body, created_at })),
    following: (s.feedFollows || []).includes(p.company_id),
    mine: p.company_id === ctx.company.id,
    can_delete: p.author_id === ctx.user.id || (p.company_id === ctx.company.id && ctx.member.role === "owner"),
    proposal_count: p.company_id === ctx.company.id ? (s.feedProposals || []).filter((r) => r.post_id === p.id).length : 0,
    proposed: (s.feedProposals || []).some((r) => r.post_id === p.id && r.company_id === ctx.company.id),
  };
}
async function demoState() {
  const s = (await demoRead()) as DemoState & DemoFeed;
  if (s.feedPosts) return s;
  try {
    await demoMutate((m: DemoState & DemoFeed) => seedFeed(m));
    return (await demoRead()) as DemoState & DemoFeed;
  } catch {
    // The public showcase is read-only: keep the sample feed in memory.
    seedFeed(s);
    return s;
  }
}

// ---------- Reads ----------
export async function feedList(ctx: Context, filterInput: string | null, before: string | null) {
  // company:<uuid> = one company's updates (its profile page).
  const companyId = /^company:([0-9a-f-]{36})$/i.exec(filterInput || "")?.[1] || null;
  const filter = companyId ? "all" : z.enum(filters).catch("all").parse(filterInput || "all"),
    cursor = before ? z.iso.datetime({ offset: true }).parse(before) : null;
  if (ctx.demo) {
    const s = await demoState();
    return (s.feedPosts || [])
      .filter((p) => !p.archived_at && (!cursor || p.created_at < cursor))
      .filter((p) => (companyId ? p.company_id === companyId : true))
      .filter((p) =>
        filter === "following"
          ? p.company_id === ctx.company.id || (s.feedFollows || []).includes(p.company_id)
          : filter === "post" || filter === "job" || filter === "partner"
            ? p.kind === filter
            : filter === "mine"
              ? p.company_id === ctx.company.id
              : filter === "offers"
                ? p.kind !== "post"
                : filter !== "saved",
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, filter === "offers" ? 50 : 20)
      .map((p) => demoView(ctx, s, p));
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_list", {
    p_company: ctx.company.id,
    p_filter: companyId ? "company:" + companyId : filter,
    p_before: cursor,
    p_limit: filter === "offers" ? 50 : 20,
  });
  dbError(error);
  return (data || []) as FeedPost[];
}
export async function feedSuggest(ctx: Context): Promise<FeedSuggestion[]> {
  if (ctx.demo) {
    const s = await demoState();
    return (s.feedCompanies || [])
      .filter((c) => !(s.feedFollows || []).includes(c.id))
      .map((c) => ({ id: c.id, name: c.name, industry: c.industry, has_logo: false }));
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_suggest", { p_company: ctx.company.id });
  dbError(error);
  return (data || []) as FeedSuggestion[];
}

/** Every company on the network (public card only), searchable; newest and most active first. */
export async function feedCompanies(ctx: Context, search: string | null): Promise<NetworkCompany[]> {
  const q = z.string().trim().max(80).catch("").parse(search || "");
  if (ctx.demo) {
    const s = await demoState();
    return (s.feedCompanies || [])
      .filter((c) => !q || [c.name, c.industry, c.province].join(" ").toLowerCase().includes(q.toLowerCase()))
      .map((c) => ({
        id: c.id,
        name: c.name,
        industry: c.industry,
        province: c.province,
        has_logo: false,
        about: "",
        joined: new Date().toISOString(),
        posts: (s.feedPosts || []).filter((p) => p.company_id === c.id && !p.archived_at).length,
        following: (s.feedFollows || []).includes(c.id),
      }));
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_companies", { p_company: ctx.company.id, p_search: q || null, p_limit: 120 });
  dbError(error);
  return (data || []) as NetworkCompany[];
}

export type CompanyProfile = {
  id: string;
  name: string;
  /** Short public line under the name (profile.bio). */
  bio?: string;
  name_en: string;
  industry: string;
  province: string;
  has_logo: boolean;
  has_cover: boolean;
  about: string;
  website: string;
  facebook: string;
  line: string;
  joined: string;
  posts: number;
  followers: number;
  following_count: number;
  mine: boolean;
  following: boolean;
  follows_us: boolean;
  /** Own company only: the field keys other companies may see (see lib/company-visibility). */
  visibility?: string | null;
  /** Company facts the target lets us see (all of them on our own page). */
  details?: Partial<Record<"taxId" | "registration" | "legal" | "employees" | "founded" | "address" | "zip" | "shipAddress" | "phone" | "email", string>>;
  /** Active สินค้า & แพ็กเกจ, when the company shows them (always on our own page). */
  products?: CompanyProduct[];
};
export type CompanyProduct = { id: string; name: string; code: string; type: string; price: number; description: string };
export type FollowRow = { id: string; name: string; industry: string; province: string; has_logo: boolean; since: string; mine: boolean; following: boolean };

/** A company's profile page in the network: public card, counts and follow state (own company when id is empty). */
export async function feedProfile(ctx: Context, target: string | null): Promise<CompanyProfile> {
  const id = target ? z.uuid().parse(target) : ctx.company.id;
  if (ctx.demo) {
    const s = await demoState();
    const c = demoCompanies(s).get(id);
    assert(c, "ไม่พบบริษัท", 404);
    const follows = s.feedFollows || [];
    const own = id === ctx.company.id;
    return {
      id,
      name: c.name,
      bio: own ? String(s.company.profile.bio || "") : "",
      name_en: own ? String(s.company.profile.nameEn || "") : "",
      industry: c.industry,
      province: c.province,
      has_logo: own && !!s.company.profile.logo,
      has_cover: own && !!s.company.profile.cover,
      about: own ? String(s.company.profile.description || "") : "",
      website: own ? String(s.company.profile.website || "") : "",
      facebook: "",
      line: "",
      joined: new Date().toISOString(),
      posts: (s.feedPosts || []).filter((p) => p.company_id === id && !p.archived_at).length,
      followers: own ? 0 : follows.includes(id) ? 1 : 0,
      following_count: own ? follows.length : 0,
      mine: own,
      following: follows.includes(id),
      follows_us: false,
      visibility: own ? String(s.company.profile.visibility || defaultPublic) : null,
      details: own
        ? Object.fromEntries(
            (["taxId", "registration", "legal", "employees", "founded", "address", "zip", "shipAddress", "phone", "email"] as const)
              .map((k) => [k, String(s.company.profile[k] || "")])
              .filter(([, v]) => v),
          )
        : {},
      products: own
        ? s.entities
            .filter((e) => e.kind === "sales_packages" && !e.archived_at && (e.data.status || "active") === "active")
            .slice(0, 200)
            .map((e) => ({ id: e.id, name: String(e.data.name || ""), code: String(e.data.code || ""), type: String(e.data.type || ""), price: Number(e.data.price || 0), description: String(e.data.description || "") }))
        : [],
    };
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_company_profile", { p_company: ctx.company.id, p_target: id });
  dbError(error);
  assert(data, "ไม่พบบริษัท", 404);
  return data as CompanyProfile;
}
export async function feedFollowList(ctx: Context, target: string | null, dir: string | null): Promise<FollowRow[]> {
  const id = target ? z.uuid().parse(target) : ctx.company.id,
    d = z.enum(["followers", "following"]).parse(dir);
  if (ctx.demo) {
    const s = await demoState();
    const companies = demoCompanies(s);
    const ids = id === ctx.company.id ? (d === "following" ? s.feedFollows || [] : []) : d === "followers" && (s.feedFollows || []).includes(id) ? [ctx.company.id] : [];
    return ids.flatMap((x) => {
      const c = companies.get(x);
      return c ? [{ id: x, name: c.name, industry: c.industry, province: c.province, has_logo: false, since: new Date().toISOString(), mine: x === ctx.company.id, following: (s.feedFollows || []).includes(x) }] : [];
    });
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_follow_list", { p_company: ctx.company.id, p_target: id, p_dir: d });
  dbError(error);
  return (data || []) as FollowRow[];
}
export async function companyCover(ctx: Context, companyId: string) {
  const id = z.uuid().parse(companyId);
  let cover = "";
  if (ctx.demo) {
    const s = await demoRead();
    cover = id === s.company.id ? String(s.company.profile.cover || "") : "";
  } else {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("company_cover", { p_id: id });
    dbError(error);
    cover = String(data || "");
  }
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(cover);
  if (match) return { mime: match[1], bytes: Buffer.from(match[2], "base64") };
  if (/^https:\/\/\S+$/.test(cover)) return { redirect: cover };
  return null;
}

// ---------- Writes ----------
export async function feedPost(ctx: Context, form: FormData, editId?: string) {
  assert(canPost(ctx), "ผู้ชมโพสต์ไม่ได้", 403);
  const input = postSchema.parse({
    kind: form.get("kind") || "post",
    body: form.get("body"),
    meta: JSON.parse(String(form.get("meta") || "{}")),
  });
  if (input.kind !== "post") assert(input.meta.title, "ใส่หัวข้อประกาศ");
  const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  const paths = z.array(z.string().max(128)).max(FEED_MAX_IMAGES);
  const before = editId ? paths.parse(JSON.parse(String(form.get("before") || "null"))) : [];
  const keep = editId ? paths.parse(form.getAll("keep")) : [];
  assert(keep.every(path => before.includes(path)) && new Set(keep).size === keep.length, "รูปภาพไม่ถูกต้อง");
  assert(files.length + keep.length <= FEED_MAX_IMAGES, `แนบรูปได้สูงสุด ${FEED_MAX_IMAGES} รูป`);
  const id = editId ? z.uuid().parse(editId) : randomUUID(),
    images: { path: string; bytes: Buffer; mime: string }[] = [];
  for (const [n, file] of files.entries()) {
    const ext = imageTypes[file.type];
    assert(ext, "รองรับรูป PNG JPG และ WebP");
    assert(file.size <= 1500000, "รูปละไม่เกิน 1.5 MB");
    const bytes = Buffer.from(await file.arrayBuffer());
    assert(validImage(bytes, file.type), "ไฟล์รูปไม่ถูกต้อง");
    images.push({ path: `${ctx.company.id}/${id}/${n}${editId ? "-" + randomUUID() : ""}.${ext}`, bytes, mime: file.type });
  }
  const nextImages = [...keep, ...images.map(i => i.path)];
  const changes = { body: input.body, meta: input.meta, images: nextImages };
  if (ctx.demo) {
    const root = resolve(".data/demo-files/posts");
    await mkdir(root, { recursive: true });
    for (const img of images) await writeFile(resolve(root, img.path.replaceAll("/", "_")), img.bytes);
    return demoMutate((s: DemoState & DemoFeed) => {
      seedFeed(s);
      if (editId) {
        const current = s.feedPosts!.find(p => p.id === id && p.company_id === ctx.company.id && !p.archived_at);
        assert(current, "ไม่พบโพสต์", 404);
        assert(demoView(ctx, s, current).can_delete, "ไม่มีสิทธิ์แก้ไขโพสต์", 403);
        assert(current.kind === input.kind && JSON.stringify(current.images) === JSON.stringify(before), "โพสต์เปลี่ยนแล้ว กรุณาโหลดใหม่", 409);
        Object.assign(current, changes);
        return changes;
      }
      const post: DemoPost = { id, company_id: ctx.company.id, author_id: ctx.user.id, author_name: ctx.user.name, kind: input.kind as FeedKind, body: input.body, meta: input.meta, images: images.map((i) => i.path), created_at: new Date().toISOString() };
      s.feedPosts!.push(post);
      return demoView(ctx, s, post);
    });
  }
  const sb = await supabaseServer();
  for (const img of images) {
    const { error } = await sb.storage.from(BUCKET).upload(img.path, img.bytes, { contentType: img.mime, upsert: false });
    if (error) {
      await sb.storage.from(BUCKET).remove(images.map((i) => i.path));
      dbError(error);
    }
  }
  const args = {
    p_company: ctx.company.id,
    p_id: id,
    p_kind: input.kind,
    p_body: input.body,
    p_meta: input.meta,
    p_images: nextImages,
  };
  const { error } = editId
    ? await sb.rpc("feed_edit", { ...args, p_before: before })
    : await sb.rpc("feed_post", args);
  if (error) {
    if (images.length) await sb.storage.from(BUCKET).remove(images.map((i) => i.path));
    dbError(error);
  }
  if (editId) {
    const removed = before.filter(path => !keep.includes(path));
    if (removed.length) await sb.storage.from(BUCKET).remove(removed);
    return changes;
  }
  return { id };
}
export async function feedDelete(ctx: Context, postId: string) {
  const id = z.uuid().parse(postId);
  if (ctx.demo)
    return demoMutate((s: DemoState & DemoFeed) => {
      const p = (s.feedPosts || []).find((x) => x.id === id && !x.archived_at);
      assert(p, "ไม่พบโพสต์", 404);
      assert(demoView(ctx, s, p).can_delete, "ลบได้เฉพาะผู้โพสต์หรือเจ้าของบริษัท", 403);
      p.archived_at = new Date().toISOString();
    });
  const sb = await supabaseServer();
  const { error } = await sb.rpc("feed_delete", { p_post: id });
  dbError(error);
}
export async function feedLike(ctx: Context, postId: string): Promise<{ liked: boolean; likes: number }> {
  const id = z.uuid().parse(postId);
  if (ctx.demo)
    return demoMutate((s: DemoState & DemoFeed) => {
      seedFeed(s);
      assert(s.feedPosts!.some((p) => p.id === id && !p.archived_at), "ไม่พบโพสต์", 404);
      const had = s.feedLikes!.some((l) => l.post_id === id && l.user_id === ctx.user.id);
      s.feedLikes = s.feedLikes!.filter((l) => !(l.post_id === id && l.user_id === ctx.user.id));
      if (!had) s.feedLikes.push({ post_id: id, user_id: ctx.user.id });
      return { liked: !had, likes: s.feedLikes.filter((l) => l.post_id === id).length };
    });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_like", { p_post: id });
  dbError(error);
  return data;
}
export async function feedComment(ctx: Context, postId: string, input: unknown): Promise<FeedComment> {
  const id = z.uuid().parse(postId),
    { body } = z.object({ body: z.string().trim().min(1).max(2000) }).parse(input);
  assert(canPost(ctx), "ผู้ชมแสดงความคิดเห็นไม่ได้", 403);
  if (ctx.demo)
    return demoMutate((s: DemoState & DemoFeed) => {
      seedFeed(s);
      assert(s.feedPosts!.some((p) => p.id === id && !p.archived_at), "ไม่พบโพสต์", 404);
      const c = { id: randomUUID(), post_id: id, author_id: ctx.user.id, author_name: ctx.user.name, company_name: ctx.company.name, body, created_at: new Date().toISOString() };
      s.feedComments!.push(c);
      return c;
    });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_comment", { p_company: ctx.company.id, p_post: id, p_body: body });
  dbError(error);
  return { ...(data as FeedComment), company_name: ctx.company.name };
}
/**
 * Job / partner posts: an offer (เสนอตัว / สมัคร) is also a message in the B2B chat between the two companies, with the
 * post card, so the exchange stays in that chat for good. Comments under the post stay comments only.
 * Never fails the action itself; returns the conversation, or null.
 */
async function offerToChat(sb: Awaited<ReturnType<typeof supabaseServer>>, ctx: Context, post: string, body: string) {
  try {
    const card = await sb.rpc("b2b_post", { p_company: ctx.company.id, p_post: post });
    dbError(card.error);
    const target = (card.data as { company?: { id: string } } | null)?.company?.id;
    if (!target || target === ctx.company.id) return null;
    const open = await sb.rpc("b2b_open", { p_company: ctx.company.id, p_target: target, p_post: post });
    dbError(open.error);
    const thread = String(open.data);
    const sent = await sb.rpc("b2b_send", { p_company: ctx.company.id, p_thread: thread, p_body: body.slice(0, 4000), p_post: post });
    dbError(sent.error);
    return thread;
  } catch (e) {
    console.error("offerToChat", e);
    return null;
  }
}
export async function feedFollow(ctx: Context, target: string): Promise<boolean> {
  const id = z.uuid().parse(target);
  assert(canPost(ctx), "ไม่มีสิทธิ์", 403);
  if (ctx.demo)
    return demoMutate((s: DemoState & DemoFeed) => {
      seedFeed(s);
      assert(id !== s.company.id && demoCompanies(s).has(id), "ติดตามบริษัทนี้ไม่ได้");
      const on = s.feedFollows!.includes(id);
      s.feedFollows = on ? s.feedFollows!.filter((x) => x !== id) : [...s.feedFollows!, id];
      return !on;
    });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_follow", { p_company: ctx.company.id, p_target: id });
  dbError(error);
  return Boolean(data);
}

/** Posts that scrolled into sight: one view per person per post. */
export async function feedView(ctx: Context, input: unknown) {
  const { posts } = z.object({ posts: z.array(z.uuid()).max(50) }).parse(input);
  if (ctx.demo || !posts.length) return;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("feed_view", { p_posts: posts });
  dbError(error);
}
export async function feedShare(ctx: Context, postId: string): Promise<{ shares: number }> {
  const id = z.uuid().parse(postId);
  if (ctx.demo) return { shares: 1 };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_share", { p_post: id });
  dbError(error);
  return { shares: Number(data) };
}
export async function feedSave(ctx: Context, postId: string): Promise<{ saved: boolean }> {
  const id = z.uuid().parse(postId);
  if (ctx.demo) return { saved: true };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_save", { p_post: id });
  dbError(error);
  return { saved: Boolean(data) };
}
/** What happened around our company in the network, for the notification list in the feed. */
export async function feedAlerts(ctx: Context): Promise<FeedAlert[]> {
  if (ctx.demo) return [];
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_alerts", { p_company: ctx.company.id });
  dbError(error);
  return (data || []) as FeedAlert[];
}

// ---------- Media ----------
export async function feedImage(ctx: Context, path: string) {
  assert(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9](?:-[0-9a-f-]{36})?\.(webp|png|jpg)$/.test(path), "ไม่พบรูป", 404);
  const ext = path.split(".").pop()!,
    mime = Object.keys(imageTypes).find((k) => imageTypes[k] === ext)!;
  if (ctx.demo)
    return { mime, bytes: await readFile(resolve(".data/demo-files/posts", path.replaceAll("/", "_"))) };
  const sb = await supabaseServer();
  const { data, error } = await sb.storage.from(BUCKET).download(path);
  dbError(error);
  assert(data, "ไม่พบรูป", 404);
  return { mime, bytes: Buffer.from(await data.arrayBuffer()) };
}
/** A company's logo for feed cards: decoded data URL, or the https link it points to. */
export async function companyLogo(ctx: Context, companyId: string) {
  const id = z.uuid().parse(companyId);
  let logo = "";
  if (ctx.demo) {
    const s = await demoRead();
    logo = id === s.company.id ? String(s.company.profile.logo || "") : "";
  } else {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("company_card", { p_id: id });
    dbError(error);
    logo = String((data as { logo?: string } | null)?.logo || "");
  }
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(logo);
  if (match) return { mime: match[1], bytes: Buffer.from(match[2], "base64") };
  if (/^https:\/\/\S+$/.test(logo)) return { redirect: logo };
  return null;
}

// ---------- Proposals (job & partner matching) ----------
const proposalSchema = z.object({
  message: z.string().trim().min(1, "เขียนข้อเสนอ").max(3000),
  contact: z.string().trim().max(200).default(""),
});
export async function feedProposals(ctx: Context, postId: string | null): Promise<FeedProposal[]> {
  const post = postId ? z.uuid().parse(postId) : null;
  if (ctx.demo) {
    const s = await demoState(),
      companies = demoCompanies(s);
    return (s.feedProposals || [])
      .map((r) => ({ r, p: s.feedPosts!.find((x) => x.id === r.post_id)! }))
      .filter(({ r, p }) => p && (p.company_id === ctx.company.id || r.company_id === ctx.company.id) && (!post || r.post_id === post))
      .map(({ r, p }) => ({
        id: r.id,
        post_id: r.post_id,
        company_id: r.company_id,
        company_name: companies.get(r.company_id)?.name || "",
        company_industry: companies.get(r.company_id)?.industry || "",
        author_name: r.author_name,
        message: r.message,
        contact: r.contact,
        status: r.status,
        created_at: r.created_at,
        post_title: p.meta.title || p.body.slice(0, 90),
        post_kind: p.kind,
        post_company: companies.get(p.company_id)?.name || "",
        incoming: p.company_id === ctx.company.id,
      }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("feed_proposals", { p_company: ctx.company.id, p_post: post });
  dbError(error);
  return (data || []) as FeedProposal[];
}
export async function feedPropose(ctx: Context, postId: string, input: unknown) {
  const id = z.uuid().parse(postId),
    { message, contact } = proposalSchema.parse(input);
  assert(canPost(ctx), "ผู้ชมส่งข้อเสนอไม่ได้", 403);
  if (ctx.demo)
    return demoMutate((s: DemoState & DemoFeed) => {
      seedFeed(s);
      const p = s.feedPosts!.find((x) => x.id === id && !x.archived_at && x.kind !== "post");
      assert(p, "ไม่พบประกาศ", 404);
      assert(p.company_id !== ctx.company.id, "เสนอให้ประกาศของบริษัทตัวเองไม่ได้");
      s.feedProposals ??= [];
      assert(!s.feedProposals.some((r) => r.post_id === id && r.company_id === ctx.company.id), "บริษัทของคุณส่งข้อเสนอให้ประกาศนี้แล้ว");
      s.feedProposals.push({ id: randomUUID(), post_id: id, company_id: ctx.company.id, author_id: ctx.user.id, author_name: ctx.user.name, message, contact, status: "sent", created_at: new Date().toISOString() });
      return { ok: true };
    });
  const sb = await supabaseServer();
  const { error } = await sb.rpc("feed_propose", { p_company: ctx.company.id, p_post: id, p_message: message, p_contact: contact });
  dbError(error);
  // The offer also goes to the chat with the posting company (the poster's alert opens it); the proposal is saved either way.
  const thread = await offerToChat(sb, ctx, id, message + (contact ? "\n\nติดต่อ: " + contact : ""));
  return { ok: true, thread };
}
export async function feedProposalStatus(ctx: Context, proposalId: string, input: unknown) {
  const id = z.uuid().parse(proposalId),
    { status } = z.object({ status: z.enum(["sent", "shortlisted", "declined"]) }).parse(input);
  assert(ctx.member.role === "owner" || ctx.member.role === "manager", "เฉพาะ Owner หรือ Manager", 403);
  if (ctx.demo)
    return demoMutate((s: DemoState & DemoFeed) => {
      const r = (s.feedProposals || []).find((x) => x.id === id);
      const p = r && s.feedPosts!.find((x) => x.id === r.post_id);
      assert(r && p && p.company_id === ctx.company.id, "ไม่พบข้อเสนอ", 404);
      r.status = status;
    });
  const sb = await supabaseServer();
  const { error } = await sb.rpc("feed_proposal_status", { p_company: ctx.company.id, p_id: id, p_status: status });
  dbError(error);
}
