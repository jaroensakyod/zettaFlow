"use client";

import { useCallback, useEffect, useRef, useState, type RefObject, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, Star, ChevronLeft, ChevronRight, ImagePlus, Send, Pause, Play, Plus, Trash2, Volume2, VolumeX } from "lucide-react";
import { api, Modal } from "./shared";
import { prepareAttachment, type Attachment } from "./ad-media";
import { durationError, maxStorySeconds, storyChunk } from "@/lib/ad-media";
import type { Story } from "@/lib/stories";
import type { Context } from "@/lib/types";

const path = "/feed/stories";
function shareError(e: unknown) {
  if (e instanceof TypeError) return "ส่งไฟล์ไม่ได้ ลองเชื่อมต่อใหม่อีกครั้ง";
  const message = (e as Error).message;
  return message === durationError(maxStorySeconds) ? "คลิปยาวเกินไป ลองตัดให้สั้นลง" : message;
}
const media = (s: Story) => "/api" + path + "/" + s.id;

async function share(file: File, progress: (n: number) => void): Promise<string> {
  const send = async (url: string, init: RequestInit) => {
    const res = await fetch("/api" + url, init);
    const result = await res.json().catch(() => null);
    if (!res.ok || !result) throw Error(result?.error || "แชร์ไม่สำเร็จ ลองอีกครั้ง");
    return result;
  };
  if (file.size <= storyChunk) {
    const form = new FormData();
    form.append("media", file);
    return (await send(path, { method: "POST", body: form })).id;
  }
  const { id } = await api(path, { method: "POST", body: { size: file.size, mime: file.type } });
  for (let offset = 0; offset < file.size; offset += storyChunk) {
    const part = file.slice(offset, offset + storyChunk);
    await send(path + "/" + id, { method: "PUT", body: part, headers: { "X-Story-Part": String(offset / storyChunk) } });
    progress(Math.floor((offset + part.size) * 99 / file.size));
  }
  return (await send(path + "/" + id, { method: "POST" })).id;
}

const coverUrl = (id: string) => "/api" + path + "/" + id + "?cover=1";

function frame(node: HTMLVideoElement | null): Blob | null {
  if (!node || node.readyState < 2 || !node.videoWidth || !node.videoHeight) return null;
  const canvas = document.createElement("canvas");
  const ratio = Math.min(1, 540 / Math.max(node.videoWidth, node.videoHeight));
  canvas.width = Math.max(1, Math.round(node.videoWidth * ratio));
  canvas.height = Math.max(1, Math.round(node.videoHeight * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  try {
    ctx.drawImage(node, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    if (!pixels.some((value, i) => i % 4 !== 3 && value > 18)) return null;
    const raw = atob(canvas.toDataURL("image/jpeg", .84).split(",")[1]);
    return new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))], { type: "image/jpeg" });
  } catch { return null; }
}

async function saveCover(id: string, image: Blob) {
  const result = await fetch(coverUrl(id), { method: "PUT", body: image, keepalive: image.size <= 60000 });
  if (!result.ok) throw Error("บันทึกภาพปกไม่ได้");
}

function ClipCover({ story, local, onCover }: {
  story: Story; local?: string; onCover: (story: Story, image: Blob) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [broken, setBroken] = useState(false);
  const src = local || (story.cover && !broken ? coverUrl(story.id) : "");
  useEffect(() => {
    const node = ref.current;
    if (src || !node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      node.muted = true;
      node.src = media(story);
      node.load();
      void node.play().catch(() => {});
    });
    observer.observe(node);
    return () => { observer.disconnect(); node.pause(); node.removeAttribute("src"); node.load(); };
  }, [story.id, src]);
  function capture() {
    const node = ref.current;
    if (!node || node.seeking) return;
    const image = frame(node);
    if (image || node.currentTime >= 2) node.pause();
    if (image) onCover(story, image);
  }
  return <>
    {src ? <img src={src} alt="" loading="lazy" onError={() => setBroken(true)}/> :
      <video ref={ref} muted playsInline preload="auto"
        onLoadedMetadata={e => { e.currentTarget.currentTime = Math.min(.4, e.currentTarget.duration / 2); }}
        onSeeked={capture} onLoadedData={capture} onTimeUpdate={capture}/>}
    <Play className="story-play" size={14} fill="white" />
  </>;
}

export function StoryRail({ ctx, notify, profileId, logo, showHighlights }: {
  ctx: Context; notify: (message: string) => void;
  profileId?: string; logo?: RefObject<HTMLSpanElement | null>; showHighlights?: boolean;
}) {
  const [collection, setCollection] = useState("");
  const [editing, setEditing] = useState<Story | null | undefined>();
  const [now, setNow] = useState(Date.now);
  const preview = useRef<HTMLVideoElement>(null);
  const localCovers = useRef(new Map<string, string>());
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [items, setItems] = useState<Story[]>([]);
  const [offline, setOffline] = useState(false);
  const [current, setCurrent] = useState("");
  const [draft, setDraft] = useState<Attachment>();
  const [composing, setComposing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const writer = ctx.member.role !== "viewer" && !ctx.support;
  const canEdit = (s: Story) => writer && s.companyId === ctx.company.id && (s.mine || ctx.member.role === "owner");
  const live = items.filter(s => s.expires > now);
  const playlist = collection ? items.filter(s => s.highlight === collection) : live;
  const index = playlist.findIndex(s => s.id === current);
  const active = playlist[index];
  const names = [...new Set(items.filter(s => s.companyId === ctx.company.id && s.highlight).map(s => s.highlight))];
  const groups = new Map<string, Story>();
  if (profileId) for (const s of items) {
    if (s.highlight && !groups.has(s.highlight)) groups.set(s.highlight, s);
  }
  function remember(story: Story, image: Blob) {
    if (localCovers.current.has(story.id)) return;
    const url = URL.createObjectURL(image);
    localCovers.current.set(story.id, url);
    setCovers(old => ({ ...old, [story.id]: url }));
    if (story.mine && !story.cover && writer) {
      void saveCover(story.id, image).catch(() => {
        // A local cover remains usable offline. Retry once when a transient failure clears.
        setTimeout(() => {
          if (localCovers.current.has(story.id)) void saveCover(story.id, image).catch(() => {});
        }, 3000);
      });
    }
  }
  useEffect(() => {
    const urls = localCovers.current;
    return () => { urls.forEach(url => URL.revokeObjectURL(url)); urls.clear(); };
  }, []);
  useEffect(() => {
    let removed = false;
    for (const [id, url] of localCovers.current) {
      if (!items.some(item => item.id === id)) {
        URL.revokeObjectURL(url);
        localCovers.current.delete(id);
        removed = true;
      }
    }
    if (removed) setCovers(Object.fromEntries(localCovers.current));
  }, [items]);
  const load = useCallback(async () => {
    const seq = ++request.current;
    try {
      const list: Story[] = await api(profileId ? path + "?company=" + encodeURIComponent(profileId) : path);
      if (request.current === seq) { setNow(Date.now()); setItems(list); setOffline(false); }
    } catch {
      if (request.current === seq) setOffline(true);
    }
  }, [profileId]);
  useEffect(() => {
    void load();
    const refresh = () => { if (!document.hidden) void load(); };
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [load]);
  useEffect(() => {
    const next = items.filter(s => s.expires > now).at(-1);
    if (!next) return;
    const expiry = setTimeout(() => {
      const time = Date.now();
      setNow(time);
      setItems(old => old.filter(s => s.expires > time || (profileId && s.highlight)));
    }, Math.max(1, next.expires - Date.now()));
    return () => clearTimeout(expiry);
  }, [items, now, profileId]);
  useEffect(() => () => { if (draft) URL.revokeObjectURL(draft.url); }, [draft]);

  async function select(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    setDraft(undefined);
    try { setDraft(await prepareAttachment(file, maxStorySeconds)); }
    catch (e) { setError(shareError(e)); }
    finally { setBusy(false); }
  }
  async function publish() {
    if (!draft || busy) return;
    setBusy(true);
    setError("");
    try {
      setProgress(0);
      const image = frame(preview.current);
      const id = await share(draft.file, setProgress);
      request.current++;
      const posted: Story = {
        id, highlight: "", cover: false, mine: true, companyId: ctx.company.id, company: ctx.company.name, logo: !!ctx.company.profile.logo,
        author: ctx.user.name && ctx.user.name !== ctx.user.email ? ctx.user.name : ctx.company.name,
        video: draft.video, expires: Date.now() + 86400000,
      };
      if (image) remember(posted, image);
      setItems(old => [posted, ...old.filter(s => s.id !== id)]);
      setOffline(false);
      setComposing(false);
      setDraft(undefined);
      rail.current?.scrollTo({ left: 0 });
      if (profileId) setEditing(posted);
      notify("แชร์สตอรี่แล้ว");
    } catch (e) { setError(shareError(e)); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!active || !confirm("ลบสตอรี่นี้ออกจากเครือข่ายธุรกิจ?")) return;
    try {
      await api(path + "/" + active.id, { method: "DELETE" });
      request.current++;
      setItems(old => old.filter(s => s.id !== active.id));
      setCurrent("");
      notify("ลบสตอรี่แล้ว");
    } catch (e) { notify((e as Error).message); }
  }
  async function highlight(ids: string[], name: string) {
    await api(path, { method: "PATCH", body: { ids, name } });
    request.current++;
    setItems(old => old.map(s => ids.includes(s.id) ? { ...s, highlight: name } : s)
      .filter(s => s.expires > Date.now() || (profileId && s.highlight)));
    setEditing(undefined);
    notify(name ? "บันทึกไฮไลท์แล้ว" : "นำออกจากไฮไลท์แล้ว");
  }
  const thumbnail = (s: Story) => s.video
    ? <ClipCover story={s} local={covers[s.id]} onCover={remember}/>
    : <img src={media(s)} loading="lazy" alt=""/>;
  const createStory = () => { setEditing(undefined); setComposing(true); input.current?.click(); };
  const ownPage = profileId === ctx.company.id && writer;
  if (!writer && !items.length && !offline) return null;
  const picker = <input hidden type="file" ref={input} accept="image/jpeg,image/png,image/webp,image/heic,image/heif,video/mp4,video/quicktime"
    onChange={e => { void select(e.target.files?.[0]); e.target.value = ""; }} />;
  return <>
    {profileId ? <>
      {ownPage && picker}
      {logo?.current && live.length > 0 && createPortal(
        <button className="cp-story-ring" aria-label="ดูสตอรี่บริษัท" onClick={() => {
          setCollection(""); setCurrent(live[0].id);
        }} />, logo.current)}
      {showHighlights && (ownPage || groups.size > 0) && <section className="cp-highlights">
        <h3>ไฮไลท์</h3>
        <div className="story-rail" aria-label="ไฮไลท์บริษัท">
          {ownPage && <button className="highlight-create" onClick={() => setEditing(null)}>
            <span><Plus size={23}/></span>สร้างไฮไลท์
          </button>}
          {Array.from(groups, ([name, first]) =>
            <button className="story-tile" key={name} onClick={() => { setCollection(name); setCurrent(first.id); }}>
              {thumbnail(first)}<b>{name}</b>
            </button>)}
        </div>
      </section>}
    </> : <div ref={rail} className="story-rail" aria-label="สตอรี่เครือข่ายธุรกิจ">
      {writer && <>
        {picker}
        <button className="story-create" disabled={busy} onClick={createStory}>
          <span><Plus size={24}/></span>สร้างสตอรี่
        </button>
      </>}
      {live.map(s => <button className="story-tile" key={s.id} onClick={() => setCurrent(s.id)}
        aria-label={`ดูสตอรี่ ${s.author} · ${s.company}`}>
        {thumbnail(s)}
        <i>{s.logo ? <img src={"/api/feed/logo/" + s.companyId} alt=""/> : s.author.slice(0, 1)}</i>
        <b>{s.mine ? "ของคุณ" : s.author}</b>
      </button>)}
    </div>}
    {editing !== undefined && createPortal(<HighlightEditor story={editing} names={names} save={highlight}
      options={live.filter(s => canEdit(s) && !s.highlight)} thumbnail={thumbnail}
      close={() => setEditing(undefined)} create={createStory}/>, document.body)}
    {offline && <button className="story-retry" onClick={load}>โหลดสตอรี่ไม่ได้ · แตะเพื่อลองอีกครั้ง</button>}
    {composing && createPortal(<Modal className="story-compose" title="สร้างสตอรี่" onClose={() => {
      if (!busy) { setComposing(false); setDraft(undefined); setError(""); }
    }}>
      <div className="story-preview">
        {draft ? draft.video
          ? <video ref={preview} playsInline autoPlay muted loop controls src={draft.url + "#t=0.001"}/>
          : <><img className="story-blur" src={draft.url} alt=""/><img src={draft.url} alt="ตัวอย่างสตอรี่"/></>
          : busy ? <span>กำลังเตรียม…</span> : <button onClick={() => input.current?.click()}><ImagePlus/> เลือกรูปหรือวิดีโอ</button>}
      </div>
      {error && <p className="story-error" role="alert">{error}</p>}
      <div className="story-actions">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} aria-label="เปลี่ยนรูปหรือวิดีโอ"><ImagePlus size={22}/></button>
        <button className="primary" disabled={busy || !draft} onClick={publish}>
          {busy && draft ? progress ? `กำลังแชร์ ${progress}%` : "กำลังแชร์…" : <>แชร์สตอรี่ <Send size={17}/></>}
        </button>
      </div>
    </Modal>, document.body)}
    {active && createPortal(<StoryPlayer key={active.id} story={active} first={index === 0}
      poster={covers[active.id] || (active.cover ? coverUrl(active.id) : undefined)}
      onCover={image => remember(active, image)}
      edit={canEdit(active) ? () => { setCurrent(""); setEditing(active); } : undefined}
      move={delta => setCurrent(playlist[index + delta]?.id || "")} close={() => setCurrent("")}
      remove={active.mine && !ctx.support ? remove : undefined} />, document.body)}
  </>;
}

function StoryPlayer({ story, first, move, close, remove, poster, onCover, edit }: {
  edit?: () => void;
  poster?: string; onCover: (image: Blob) => void;
  story: Story; first: boolean; move: (delta: number) => void; close: () => void; remove?: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const start = useRef(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const player = video.current;
    if (player) void player.play().catch(() => setPaused(true));
  }, []);
  function toggle() {
    if (video.current) {
      if (video.current.paused) void video.current.play().catch(() => setFailed(true));
      else video.current.pause();
    } else setPaused(!paused);
  }
  return <Modal title={story.author} className="story-player" onClose={close}>
    <div className="story-line"><span className={!story.video && loaded ? "timed" : ""}
      style={{ width: progress + "%", animationPlayState: paused ? "paused" : "running" }} onAnimationEnd={() => move(1)}/></div>
    <div className="story-stage" onTouchStart={e => { start.current = e.touches[0].clientX; }}
      onTouchEnd={e => {
        const dx = e.changedTouches[0].clientX - start.current;
        if (Math.abs(dx) > 45 && (dx < 0 || !first)) { e.preventDefault(); move(dx < 0 ? 1 : -1); }
      }}>
      {failed ? <p>เปิดสตอรี่นี้ไม่ได้</p> : story.video
        ? <video ref={video} poster={poster} playsInline autoPlay muted={muted} src={media(story)} onEnded={() => move(1)}
            onPlay={() => setPaused(false)} onPause={() => setPaused(true)} onError={() => setFailed(true)}
            onTimeUpdate={e => {
              const node = e.currentTarget;
              setProgress(100 * node.currentTime / node.duration || 0);
              if (!poster && node.currentTime > 0 && node.currentTime < 4) {
                const image = frame(node);
                if (image) onCover(image);
              }
            }} />
        : <img alt={story.author} src={media(story)} onLoad={() => setLoaded(true)} onError={() => setFailed(true)}/>}
      {!first && <button aria-label="สตอรี่ก่อนหน้า" onClick={() => move(-1)}><ChevronLeft/></button>}
      <button aria-label="สตอรี่ถัดไป" onClick={() => move(1)}><ChevronRight/></button>
    </div>
    <div className="story-tools">
      <strong>{story.company}</strong>
      {!failed && <button aria-label={paused ? "เล่นต่อ" : "หยุดชั่วคราว"} onClick={toggle}>{paused ? <Play/> : <Pause/>}</button>}
      {story.video && <button aria-label={muted ? "เปิดเสียง" : "ปิดเสียง"} onClick={() => setMuted(!muted)}>{muted ? <VolumeX/> : <Volume2/>}</button>}
      {edit && <button className="highlight-toggle" aria-label={story.highlight ? "จัดการไฮไลท์" : "เพิ่มลงไฮไลท์"} onClick={edit}>
        <Star fill={story.highlight ? "#ffcd48" : "none"} color={story.highlight ? "#ffcd48" : "currentColor"} />ไฮไลท์
      </button>}
      {remove && <button aria-label="ลบสตอรี่" onClick={() => { video.current?.pause(); setPaused(true); remove(); }}><Trash2/></button>}
    </div>
  </Modal>;
}

function HighlightEditor({ story, options, names, thumbnail, save, close, create }: {
  story: Story | null; options: Story[]; names: string[]; thumbnail: (s: Story) => ReactNode;
  save: (ids: string[], name: string) => Promise<void>; close: () => void; create: () => void;
}) {
  const [ids, select] = useState<string[]>(story ? [story.id] : []);
  // The network rail only contains live stories. Include names from older saved collections too.
  const [savedNames, setSavedNames] = useState<string[]>([]);
  useEffect(() => {
    if (!story) return;
    api(path + "?company=" + encodeURIComponent(story.companyId))
      .then((rows: Story[]) => setSavedNames(rows.map(s => s.highlight).filter(Boolean)))
      .catch(() => {});
  }, [story]);
  const collections = [...new Set([...names, ...savedNames])];
  const [name, setName] = useState(story?.highlight || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit(value: string) {
    if (saving || !ids.length) return;
    if (!value && !confirm("นำสตอรี่นี้ออกจากไฮไลท์? หากครบ 24 ชั่วโมงแล้วจะไม่สามารถดูได้อีก")) return;
    setSaving(true);
    try { await save(ids, value); }
    catch (e) { setError((e as Error).message); setSaving(false); }
  }
  return <Modal className="highlight-editor" title={story?.highlight ? "จัดการไฮไลท์" : story ? "เพิ่มลงไฮไลท์" : "สร้างไฮไลท์"} onClose={close}>
    {story || options.length ? <>
      <label>ชื่อไฮไลท์
        <input maxLength={32} value={name} placeholder="เช่น ผลงานของเรา" onChange={e => setName(e.target.value)}/>
      </label>
      {!!collections.length && <div className="highlight-names">
        {collections.map(n => <button key={n} aria-pressed={name === n} onClick={() => setName(n)}>{n}</button>)}
      </div>}
      {story ? <div className="story-tile selected-highlight">{thumbnail(story)}</div> : <>
        <p>เลือกสตอรี่ · {ids.length}/30</p>
        <div className="highlight-grid">
          {options.map((s, i) => <button key={s.id} className="story-tile" aria-label={"สตอรี่ " + (i + 1)}
            aria-pressed={ids.includes(s.id)} disabled={ids.length >= 30 && !ids.includes(s.id)}
            onClick={() => select(old => old.includes(s.id) ? old.filter(id => id !== s.id) : [...old, s.id])}>
            {thumbnail(s)}{ids.includes(s.id) && <i><Check size={15}/></i>}
          </button>)}
        </div>
      </>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="primary" disabled={saving || !name.trim() || !ids.length} onClick={() => submit(name.trim())}>
        {saving ? "กำลังบันทึก…" : "บันทึกไฮไลท์"}
      </button>
      {story?.highlight && <button disabled={saving} className="highlight-remove" onClick={() => submit("")}>นำออกจากไฮไลท์</button>}
    </> : <>
      <p>ยังไม่มีสตอรี่ให้เลือก แชร์สตอรี่แล้วเก็บไว้ในไฮไลท์ได้เลย</p>
      <button className="primary" onClick={create}><Plus size={18}/> สร้างสตอรี่</button>
    </>}
  </Modal>;
}
