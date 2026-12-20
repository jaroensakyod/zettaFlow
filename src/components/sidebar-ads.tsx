"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { FeedAd, MyAd } from "@/lib/ads";
import type { Context } from "@/lib/types";
import { AdCard } from "./ad-card";
import { api } from "./shared";

// Paid placements are selected independently. Own campaigns share the same slot without recording self-views or clicks.
export function SidebarAds({ ctx, phone, open, fallback }: {
  ctx: Context; phone: boolean; open: boolean; fallback?: FeedAd;
}) {
  const [paid, setPaid] = useState<FeedAd>();
  const [mine, setMine] = useState<MyAd[]>([]);
  const [index, setIndex] = useState(0);
  const [interacted, setInteracted] = useState(false);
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
    setIndex(0);
    setInteracted(false);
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
  const other = paid || fallback;
  const count = mine.length + Number(!!other);
  useEffect(() => {
    if (!open || !phone || count < 2 || interacted || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setIndex(i => (i + 1) % count), 9000);
    return () => clearInterval(timer);
  }, [open, phone, count, interacted]);
  if (!phone) return other && (open || wide) ? <AdCard ad={other} compact track={!!paid} /> : null;
  if (!open || !count) return null;
  const current = index % count;
  const own = mine[current];
  const ad = own ? { ...own, company: ctx.company.name, company_id: ctx.company.id,
    has_logo: !!ctx.company.profile.logo, industry: String(ctx.company.profile.industry || "") } : other;
  if (!ad) return null;
  return (
    <div className="ad-strip" onPointerDown={() => setInteracted(true)} onFocus={() => setInteracted(true)}>
      <AdCard key={ad.id} compact ad={ad} track={!own && !!paid} />
      {count > 1 && <div className="ad-strip-nav">
        <button type="button" aria-label="โฆษณาก่อนหน้า" onClick={() => setIndex((current + count - 1) % count)}><ChevronLeft size={18}/></button>
        <span>{current + 1} / {count}</span>
        <button type="button" aria-label="โฆษณาถัดไป" onClick={() => setIndex((current + 1) % count)}><ChevronRight size={18}/></button>
      </div>}
    </div>
  );
}
