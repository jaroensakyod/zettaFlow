"use client";

import { useEffect, useState } from "react";
import type { FeedAd, MyAd } from "@/lib/ads";
import type { Context } from "@/lib/types";
import { AdCard } from "./ad-card";
import { api } from "./shared";

// Paid placements are selected independently. The advertiser sees an untracked preview.
export function SidebarAds({ ctx, phone, open, fallback }: {
  ctx: Context; phone: boolean; open: boolean; fallback?: FeedAd;
}) {
  const [paid, setPaid] = useState<FeedAd>();
  const [mine, setMine] = useState<MyAd[]>([]);
  const [index, setIndex] = useState(0);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1241px)");
    const sync = () => setWide(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (!wide && !open) return;
    let live = true;
    if (!ctx.demo) {
      api("/ads/live?placement=sidebar").then((list: FeedAd[]) => {
        if (live) setPaid(list[0]);
      }).catch(() => {});
      if (phone) api("/ads").then(({ ads }: { ads: MyAd[] }) => {
        if (!live) return;
        const now = Date.now();
        setIndex(0);
        setMine(ads.filter(a => a.status === "active" && Date.parse(a.starts_at) <= now &&
          Date.parse(a.ends_at) > now && (!a.placements || a.placements.includes("sidebar"))));
      }).catch(() => {});
    }
    return () => { live = false; setPaid(undefined); setMine([]); };
  }, [ctx.demo, ctx.company.id, wide, open, phone]);
  const own = mine[index];
  const other = paid || fallback;
  return <>
    {phone && open && own && <section className="ad-own-sidebar">
      <div><b>ตัวอย่างของคุณ</b>
        {mine.length > 1 && <button onClick={() => setIndex((index + 1) % mine.length)}>ถัดไป · {index + 1}/{mine.length}</button>}
      </div>
      <AdCard compact preview ad={{ ...own, company: ctx.company.name, company_id: ctx.company.id,
        has_logo: !!ctx.company.profile.logo, industry: String(ctx.company.profile.industry || "") }}/>
      <small>เฉพาะบริษัทคุณ · ไม่นับยอดดูหรือคลิก</small>
    </section>}
    {other && (open || wide) && <AdCard ad={other} compact track={!!paid} />}
  </>;
}
