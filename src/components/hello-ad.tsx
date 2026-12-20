"use client";
// Sponsored card over the greeting on ภาพรวม: campaigns that include dashboard placement (company ads bought
// with coins, then EliteFlow's feed promotions). The user can close it; it comes back 15 minutes later.
import { useEffect, useState } from "react";
import { ArrowRight, Megaphone, X } from "lucide-react";
import type { Context } from "@/lib/types";
import type { FeedAd, MyAd } from "@/lib/ads";
import type { Promo } from "@/lib/engage";
import { AdCard } from "./ad-card";
import { api } from "./shared";
import { sampleAds } from "./feed-samples";

const SNOOZE_KEY = "ef_hello_ad_snooze",
  SNOOZE_MS = 15 * 60 * 1000,
  /** The greeting shows first; the ad slides in after this. */
  FIRST_DELAY_MS = 2500,
  /** Several ads take turns while the card is open. */
  ROTATE_MS = 9000;
const snoozedUntil = () => {
  try {
    return Number(localStorage.getItem(SNOOZE_KEY)) || 0;
  } catch {
    return 0;
  }
};
/** EliteFlow's own ads, shown when no company has bought an ad and the team has set no feed promotion. */
const houseAds: FeedAd[] = [
  { id: "house-ads", title: "ลงโฆษณาบริษัทคุณตรงนี้", body: "ให้ทุกบริษัทในเครือข่าย EliteFlow เห็นสินค้าและบริการของคุณ เริ่มได้ด้วยเหรียญ", cta_label: "สร้างโฆษณา", cta_url: "/workspace/ads", tone: "violet" },
  { id: "house-plans", title: "อัปเกรดแพ็กเกจ ปลดล็อกทุกแผนก", body: "การตลาด · เซลล์ · จัดซื้อ · คลัง · HR ทำงานร่วมกับบัญชีได้ทันที จ่ายรายปีฟรี 2 เดือน", cta_label: "ดูแพ็กเกจ", cta_url: "/workspace/pricing", tone: "pink" },
  { id: "house-line", title: "ส่งเอกสารในกลุ่ม LINE ให้ AI บันทึกให้", body: "เชื่อมกลุ่ม LINE ของแต่ละแผนก ส่งรูปใบเสร็จหรือสลิป ระบบอ่านและบันทึกเข้าระบบอัตโนมัติ", cta_label: "เชื่อม LINE", cta_url: "/workspace/integrations", tone: "green" },
];
const initials = (name: string) => name.replace(/^(บริษัท|หจก\.?|ห้างหุ้นส่วน)\s*/, "").trim().slice(0, 2).toUpperCase() || "AD";

/** Phones and tablets: the dashboard opens already in its final shape (ad in place, no greeting first). */
const CACHE_KEY = "ef_dashboard_promos";
const compact = () => typeof window !== "undefined" && window.matchMedia("(max-width: 1024px)").matches;

export function HelloAd({ ctx }: { ctx: Context }) {
  const demo = !!ctx.demo;
  const { id, name, profile } = ctx.company;
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const sync = () => setPhone(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const [ads, setAds] = useState<FeedAd[]>([]),
    [open, setOpen] = useState(false),
    // Holds the ad's place (phones and tablets only, see .hd-hello-ads-wait) until the ad is ready.
    [wait, setWait] = useState(true),
    [i, setI] = useState(0);
  useEffect(() => {
    let live = true;
    if (snoozedUntil() > Date.now()) setWait(false);
    if (demo) {
      setAds(sampleAds);
      return;
    }
    // Last ads seen, so phones show the ad at once while the fresh list loads.
    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || localStorage.getItem(CACHE_KEY) || "[]") as FeedAd[];
      if (Array.isArray(cached) && cached.length && compact()) setAds(cached);
    } catch {}
    Promise.all([
      phone ? api("/ads").then(({ ads }: { ads: MyAd[] }) => {
        const now = Date.now();
        return ads.filter(a => a.status === "active" && Date.parse(a.starts_at) <= now &&
          Date.parse(a.ends_at) > now && (!a.placements || a.placements.includes("dashboard")))
          .map(a => ({ ...a, company_id: id, company: name, has_logo: !!profile.logo, industry: String(profile.industry || "") }));
      }).catch(() => []) : [],
      api("/ads/live?placement=dashboard").catch(() => [] as FeedAd[]),
      fetch("/api/public-content", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { promos: [] }))
        .then((d: { promos?: Promo[] }) => (d.promos || []).filter((x) => x.placement === "feed" || x.placement === "both"))
        .catch(() => [] as Promo[]),
    ]).then(([own, bought, promos]: [FeedAd[], FeedAd[], Promo[]]) => {
      if (!live) return;
      const all = [...bought, ...promos.map((x) => ({ id: x.id, title: x.title, body: x.body, cta_label: x.cta_label, cta_url: x.cta_url, tone: x.tone }))];
      const next = phone && (own.length || bought.length) ? [...own, ...bought] : all.length ? all : houseAds;
      setI(0);
      setAds(next);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(next.filter(a => !("company_id" in a))));
      } catch {}
    }).catch(() => live && setWait(false));
    return () => {
      live = false;
    };
  }, [demo, phone, id, name, profile.logo, profile.industry]);
  // Pop up after a moment, or once the 15-minute snooze is over.
  useEffect(() => {
    if (!ads.length || open) return;
    const left = snoozedUntil() - Date.now();
    // Phones and tablets: straight in, no greeting first. Desktop keeps the 2.5 s greeting.
    if (left <= 0 && compact()) {
      setOpen(true);
      return;
    }
    const t = setTimeout(() => setOpen(true), Math.max(FIRST_DELAY_MS, left));
    return () => clearTimeout(t);
  }, [ads.length, open]);
  useEffect(() => {
    if (!open || ads.length < 2) return;
    const t = setInterval(() => {
      if (!document.querySelector("dialog.ad-full[open]")) setI((n) => (n + 1) % ads.length);
    }, ROTATE_MS);
    return () => clearInterval(t);
  }, [open, ads.length]);
  const ad = ads[i % Math.max(ads.length, 1)];
  // One view per company ad each time it is shown.
  useEffect(() => {
    if (open && ad?.company_id && !demo && !phone) api(`/ads/${ad.id}/track`, { method: "POST", body: { kind: "view" } }).catch(() => {});
  }, [open, ad?.id, ad?.company_id, demo, phone]);
  if (!open || !ad) return wait && !open ? <div className="hd-hello-ads hd-hello-ads-wait" aria-hidden /> : null;
  const close = () => {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
    } catch {}
    setOpen(false);
    setWait(false);
    setI((n) => (n + 1) % ads.length); // next time, the next ad
  };
  const click = (x: FeedAd) => () => {
    if (x.company_id && !demo) api(`/ads/${x.id}/track`, { method: "POST", body: { kind: "click" } }).catch(() => {});
  };
  if (phone && ad.company_id && !demo) return (
    <div className="hd-hello-ads phone-paid-ad">
      <AdCard ad={ad} key={ad.id} track={ad.company_id !== id} />
      <button className="hd-hello-ad-x" onClick={close} aria-label="ปิดโฆษณา 15 นาที"><X size={16}/></button>
    </div>
  );
  const cur = i % ads.length;
  // Every ad is its own layer; changing ads fades one out while the next fades in (colour included).
  return (
    <div className="hd-hello-ads" role="complementary" aria-label="ผู้สนับสนุน">
      {ads.map((x, n) => {
        const on = n === cur,
          external = x.cta_url.startsWith("http");
        return (
          <div key={x.id} className={"hd-hello-ad " + x.tone + (on ? "" : " off")} aria-hidden={!on}>
            <i className="hd-hello-ad-glow" aria-hidden />
            <div className="hd-hello-ad-head">
              {x.company && (
                <span className="hd-hello-ad-who">
                  {x.has_logo && x.company_id ? <img src={"/api/feed/logo/" + x.company_id} alt="" width={30} height={30} /> : <i>{initials(x.company)}</i>}
                  <span>
                    <b>{x.company}</b>
                    {x.industry && <small>{x.industry}</small>}
                  </span>
                </span>
              )}
              <span className="hd-hello-ad-tag">
                <Megaphone size={12} /> ผู้สนับสนุน{x.company ? "" : " · EliteFlow"}
              </span>
            </div>
            <strong>{x.title}</strong>
            {x.body && <p>{x.body}</p>}
            <div className="hd-hello-ad-foot">
              {x.cta_label &&
                (x.cta_url ? (
                  <a className="hd-hello-ad-cta" href={x.cta_url} target={external ? "_blank" : undefined} rel="noreferrer sponsored" onClick={click(x)} tabIndex={on ? 0 : -1}>
                    {x.cta_label} <ArrowRight size={14} />
                  </a>
                ) : (
                  <span className="hd-hello-ad-cta">
                    {x.cta_label} <ArrowRight size={14} />
                  </span>
                ))}
            </div>
          </div>
        );
      })}
      <button className="hd-hello-ad-x" onClick={close} aria-label="ปิดโฆษณา (แสดงอีกครั้งใน 15 นาที)" title="ปิด · แสดงอีกครั้งใน 15 นาที">
        <X size={16} />
      </button>
      {ads.length > 1 && (
        <span className="hd-hello-ad-dots" aria-hidden>
          {ads.map((x, n) => (
            <i key={x.id} className={n === cur ? "on" : ""} />
          ))}
        </span>
      )}
    </div>
  );
}
