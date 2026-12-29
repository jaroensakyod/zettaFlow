"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, ChartNoAxesCombined, FolderKanban, Maximize2, MessageCircle, Pause, Play, UsersRound, X } from "lucide-react";

const clips = [
  { file: "network", label: "เครือข่ายธุรกิจ", title: "หาพาร์ตเนอร์ เสนอตัว และนัดคุยงาน", icon: UsersRound },
  { file: "overview", label: "ภาพรวม", title: "ดูยอดขายและกำไรตามช่วงเวลา", icon: ChartNoAxesCombined },
  { file: "projects", label: "โปรเจกต์", title: "กรองงานและดูไทม์ไลน์โครงการ", icon: FolderKanban },
  { file: "line", label: "LINE", title: "เชื่อมกลุ่ม LINE กับแผนก", icon: MessageCircle },
  { file: "ai", label: "ผู้ช่วย AI", title: "เลือกผู้ช่วย AI ใน App Shop", icon: Bot },
];

export function HeroVideo() {
  const [index, setIndex] = useState(0);
  const [mobile, setMobile] = useState<boolean | null>(null);
  const [paused, setPaused] = useState(true);
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const large = useRef<HTMLVideoElement>(null);
  const clip = clips[index];
  const path = "/tour/" + clip.file + (mobile ? "-mobile" : "");
  const playing = !paused && visible && !expanded;

  useEffect(() => {
    const small = matchMedia("(max-width: 640px)");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const resize = () => setMobile(small.matches);
    const preference = () => setPaused(motion.matches);
    resize();
    preference();
    small.addEventListener("change", resize);
    motion.addEventListener("change", preference);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(stage.current!);
    return () => {
      observer.disconnect();
      small.removeEventListener("change", resize);
      motion.removeEventListener("change", preference);
    };
  }, []);

  useEffect(() => {
    const video = player.current;
    if (!video) return;
    if (!playing) video.pause();
    else video.play().catch(error => {
      if (error.name !== "AbortError" && player.current === video) setPaused(true);
    });
  }, [playing, path, mobile, failed]);

  function select(i: number) {
    setFailed(false);
    stage.current?.style.setProperty("--played", "0");
    if (i === index && player.current) player.current.currentTime = 0;
    setIndex(i);
    setPaused(false);
  }

  function enlarge() {
    const video = large.current!;
    dialog.current?.showModal();
    setExpanded(true);
    video.currentTime = player.current?.currentTime || 0;
    video.play().catch(() => { /* Native controls remain available. */ });
  }

  return <div className="tour-player" ref={stage}>
    <div className="tour-tabs" role="group" aria-label="เลือกคลิปการใช้งาน">
      {clips.map(({file, label, icon: Icon}, i) => <button type="button" key={file} aria-pressed={i === index}
        onClick={() => select(i)}><Icon size={17}/>{label}</button>)}
    </div>
    <div className="tour-glass">
      <div className="tour-bar">
        <span><i/>{clip.file === "network" ? "จำลองการใช้งาน" : "หน้าจอจริง · ข้อมูลสาธิต"}</span>
        <button type="button" onClick={() => failed ? select(index) : setPaused(!paused)} aria-label={paused ? "เล่นคลิป" : "หยุดคลิปชั่วคราว"}>
          {paused ? <Play size={17}/> : <Pause size={17}/>}
        </button>
        <button type="button" onClick={enlarge} aria-label="ขยายคลิป"><Maximize2 size={17}/></button>
      </div>
      <div className="tour-film">
        {mobile === null || failed ? <picture>
          <source media="(max-width:640px)" srcSet={"/tour/"+clip.file+"-mobile.webp"}/>
          <img src={path+".webp"} alt={clip.title}/>
        </picture> : <video key={path} ref={player} playsInline muted preload="metadata"
          aria-label={clip.title} poster={path+".webp"} src={path+".mp4"}
          onEnded={() => select((index+1)%clips.length)}
          onTimeUpdate={e => {
            const v = e.currentTarget;
            stage.current?.style.setProperty("--played",String(v.currentTime / v.duration || 0));
          }}
          onError={() => { setFailed(true); setPaused(true); }}/>}
      </div>
      <div className="tour-progress" aria-hidden="true"><i/></div>
    </div>
    <div className="tour-caption">
      <b>0{index+1} / 0{clips.length}</b> {clip.title}
      {failed && <button onClick={() => select(index)}>ลองอีกครั้ง</button>}
    </div>
    <dialog ref={dialog} className="tour-modal" aria-label={clip.title} onClose={() => {
      large.current?.pause();
      setExpanded(false);
    }}>
      <div><strong>{clip.title}</strong><button onClick={() => dialog.current?.close()} aria-label="ปิดคลิป"><X/></button></div>
      <video ref={large} controls muted playsInline preload="none" src={mobile === null ? undefined : path+".mp4"} aria-label={clip.title}/>
    </dialog>
  </div>;
}
