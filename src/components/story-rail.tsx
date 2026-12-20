"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, ImagePlus, Send, Pause, Play, Plus, Trash2, Volume2, VolumeX } from "lucide-react";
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

function ClipCover({ story }: { story: Story }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const node = ref.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      node.src = media(story) + "#t=0.001";
      observer.disconnect();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [story.id]);
  return <><video ref={ref} muted playsInline preload="metadata" /><Play className="story-play" size={14} fill="white" /></>;
}

export function StoryRail({ ctx, notify }: { ctx: Context; notify: (message: string) => void }) {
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
  const index = items.findIndex(s => s.id === current);
  const active = items[index];
  const load = useCallback(async () => {
    const seq = ++request.current;
    try {
      const list: Story[] = await api(path);
      if (request.current === seq) { setItems(list); setOffline(false); }
    } catch {
      if (request.current === seq) setOffline(true);
    }
  }, []);
  useEffect(() => {
    void load();
    const refresh = () => { if (!document.hidden) void load(); };
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [load]);
  useEffect(() => {
    if (!items.length) return;
    const expiry = setTimeout(() => setItems(old => old.filter(s => s.expires > Date.now())), Math.max(0, items[items.length - 1].expires - Date.now()));
    return () => clearTimeout(expiry);
  }, [items]);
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
      const id = await share(draft.file, setProgress);
      request.current++;
      const posted: Story = {
        id, mine: true, companyId: ctx.company.id, company: ctx.company.name, logo: !!ctx.company.profile.logo,
        author: ctx.user.name && ctx.user.name !== ctx.user.email ? ctx.user.name : ctx.company.name,
        video: draft.video, expires: Date.now() + 86400000,
      };
      setItems(old => [posted, ...old.filter(s => s.id !== id)]);
      setOffline(false);
      setComposing(false);
      setDraft(undefined);
      rail.current?.scrollTo({ left: 0 });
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
  if (!writer && !items.length && !offline) return null;
  const picker = <input hidden type="file" ref={input} accept="image/jpeg,image/png,image/webp,image/heic,image/heif,video/mp4,video/quicktime"
    onChange={e => { void select(e.target.files?.[0]); e.target.value = ""; }} />;
  return <>
    <div ref={rail} className="story-rail" aria-label="สตอรี่เครือข่ายธุรกิจ">
      {writer && <>
        {picker}
        <button className="story-create" disabled={busy} onClick={() => { setComposing(true); input.current?.click(); }}>
          <span><Plus size={24}/></span>สร้างสตอรี่
        </button>
      </>}
      {items.map(s => <button className="story-tile" key={s.id} onClick={() => setCurrent(s.id)}
        aria-label={`ดูสตอรี่ ${s.author} · ${s.company}`}>
        {s.video ? <ClipCover story={s}/> : <img src={media(s)} loading="lazy" alt=""/>}
        <i>{s.logo ? <img src={"/api/feed/logo/" + s.companyId} alt=""/> : s.author.slice(0, 1)}</i>
        <b>{s.mine ? "ของคุณ" : s.author}</b>
      </button>)}
    </div>
    {offline && <button className="story-retry" onClick={load}>โหลดสตอรี่ไม่ได้ · แตะเพื่อลองอีกครั้ง</button>}
    {composing && createPortal(<Modal className="story-compose" title="สร้างสตอรี่" onClose={() => {
      if (!busy) { setComposing(false); setDraft(undefined); setError(""); }
    }}>
      <div className="story-preview">
        {draft ? draft.video
          ? <video playsInline autoPlay muted loop controls src={draft.url + "#t=0.001"}/>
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
      move={delta => setCurrent(items[index + delta]?.id || "")} close={() => setCurrent("")}
      remove={active.mine && !ctx.support ? remove : undefined} />, document.body)}
  </>;
}

function StoryPlayer({ story, first, move, close, remove }: {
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
        ? <video ref={video} playsInline autoPlay muted={muted} src={media(story)} onEnded={() => move(1)}
            onPlay={() => setPaused(false)} onPause={() => setPaused(true)} onError={() => setFailed(true)}
            onTimeUpdate={e => setProgress(100 * e.currentTarget.currentTime / e.currentTarget.duration || 0)} />
        : <img alt={story.author} src={media(story)} onLoad={() => setLoaded(true)} onError={() => setFailed(true)}/>}
      {!first && <button aria-label="สตอรี่ก่อนหน้า" onClick={() => move(-1)}><ChevronLeft/></button>}
      <button aria-label="สตอรี่ถัดไป" onClick={() => move(1)}><ChevronRight/></button>
    </div>
    <div className="story-tools">
      <strong>{story.company}</strong>
      {!failed && <button aria-label={paused ? "เล่นต่อ" : "หยุดชั่วคราว"} onClick={toggle}>{paused ? <Play/> : <Pause/>}</button>}
      {story.video && <button aria-label={muted ? "เปิดเสียง" : "ปิดเสียง"} onClick={() => setMuted(!muted)}>{muted ? <VolumeX/> : <Volume2/>}</button>}
      {remove && <button aria-label="ลบสตอรี่" onClick={() => { video.current?.pause(); setPaused(true); remove(); }}><Trash2/></button>}
    </div>
  </Modal>;
}
