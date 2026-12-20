"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Eye, Megaphone, MousePointerClick, Pause, Play, Sparkles, UsersRound } from "lucide-react";
import type { MyAd } from "@/lib/ads";
import type { Context } from "@/lib/types";
import { AdCard } from "./ad-card";
import { AdVisual } from "./ad-media";
import { industryLabel } from "./industry-picker";
import { Modal } from "./shared";

const statuses = { all: "ทั้งหมด", active: "กำลังแสดง", paused: "หยุดชั่วคราว", ended: "หมดเวลา" };
type Filter = keyof typeof statuses;
const dates = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" });

export function MyMobileAds({ ads, ctx, onToggle, onCompose }: {
  ads: MyAd[];
  ctx: Context;
  onToggle: (ad: MyAd) => Promise<void>;
  onCompose: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [preview, setPreview] = useState<MyAd>();
  const [pending, setPending] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const status = (a: MyAd) => Date.parse(a.ends_at) <= now ? "ended" : a.status === "active" ? "active" : "paused";
  const visible = ads.filter(a => filter === "all" || status(a) === filter);
  const canManage = ctx.member.role === "owner" || ctx.member.role === "manager";
  async function change(ad: MyAd) {
    setPending(ad.id);
    try {
      await onToggle(ad);
      setFilter("all");
    } finally {
      setPending("");
    }
  }
  return (
    <section aria-label="โฆษณาของฉัน" className="ads-mine">
      <header>
        <h3>โฆษณาของฉัน</h3>
        <button type="button" onClick={onCompose}>กลับไปสร้างโฆษณา</button>
      </header>
      <div className="ad-location">
        <strong><Sparkles size={17}/> แสดงที่หน้าเครือข่ายธุรกิจ</strong>
        <p>โฆษณาหมุนเวียนในฟีดของบริษัทอื่นและแถบด้านขวา บนมือถือแตะ ✨ เพื่อเปิด “โอกาสและบริษัทแนะนำ”</p>
        <p>ฟีดของคุณจะไม่แสดงโฆษณาตัวเอง แตะ “ดูตัวอย่าง” ในรายการเพื่อดูภาพที่ลูกค้าเห็น</p>
      </div>
      {!ads.length ? <p>ยังไม่มีโฆษณา เมื่อสร้างแล้วจะเห็นรูปและสถานะที่นี่</p> : <>
        <div className="ad-filters" role="group" aria-label="กรองตามสถานะ">
          {(Object.keys(statuses) as Filter[]).map(k =>
            <button type="button" key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {statuses[k]} {k === "all" ? ads.length : ads.filter(a => status(a) === k).length}
            </button>)}
        </div>
        {!visible.length && <p role="status">ไม่มีโฆษณาในหมวดนี้</p>}
        <ul>
          {visible.map(a => {
            const state = status(a);
            return (
              <li key={a.id}>
                <div className="ad-record-heading">
                  <h4>{a.title}</h4>
                  <span className={"ad-state " + state}>{statuses[state]}</span>
                </div>
                {a.media ? <AdVisual media={a.media} title={a.title}/> :
                  <div className="ad-text-only"><Megaphone size={18}/> โฆษณาแบบข้อความ</div>}
                {a.body && <p className="ad-excerpt">{a.body}</p>}
                <div className="ad-facts">
                  <span><CalendarDays size={15}/>{dates.format(new Date(a.starts_at))} – {dates.format(new Date(a.ends_at))}</span>
                  <span><UsersRound size={15}/>{a.target_industry ? "เห็นก่อน · " : ""}{industryLabel(a.target_industry)}</span>
                  <span><Megaphone size={15}/>ฟีดเครือข่ายธุรกิจ · แถบด้านขวา</span>
                </div>
                <div className="ad-results">
                  <span><Eye size={15}/> {a.views} ดู</span>
                  <span><MousePointerClick size={15}/> {a.clicks} คลิก</span>
                  <b>{a.package} · {a.coins} เหรียญ</b>
                </div>
                <div className="ad-actions">
                  <button type="button" onClick={() => setPreview(a)}><Eye size={16}/>ดูตัวอย่าง</button>
                  {state !== "ended" && canManage &&
                    <button type="button" disabled={!!pending} onClick={() => change(a)}>
                      {pending === a.id ? "กำลังบันทึก…" : state === "active" ? <><Pause size={15}/>หยุดชั่วคราว</> : <><Play size={15}/>แสดงต่อ</>}
                    </button>}
                </div>
              </li>
            );
          })}
        </ul>
        <small>ยอดดูและคลิกนับอย่างละ 1 ครั้งต่อบริษัทต่อวัน การดูตัวอย่างไม่นับรวม</small>
      </>}
      {preview && <Modal className="ad-live-preview" title="ตัวอย่างในเครือข่ายธุรกิจ" onClose={() => setPreview(undefined)}>
        <AdCard preview ad={{ ...preview, company: ctx.company.name, company_id: ctx.company.id,
          has_logo: !!ctx.company.profile.logo, industry: String(ctx.company.profile.industry || "") }} />
        <p>บริษัทในกลุ่มที่เลือกจะมีโอกาสเห็นก่อน ระบบหมุนเวียนโฆษณา จึงอาจไม่แสดงทุกครั้งที่เปิดฟีด</p>
      </Modal>}
    </section>
  );
}
