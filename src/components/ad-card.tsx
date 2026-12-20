"use client";
// One sponsored card (ผู้สนับสนุน) — used in the feed, the ad studio's live preview and the public feed mockup.
import { useRef, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { api, Modal } from "./shared";
import { AdVisual } from "./ad-media";
import { ArrowRight, Info, Megaphone } from "lucide-react";
import type { FeedAd } from "@/lib/ads";

const initials = (name: string) =>
  name
    .replace(/^(บริษัท|หจก\.?|ห้างหุ้นส่วน)\s*/, "")
    .trim()
    .slice(0, 2)
    .toUpperCase() || "AD";

const isPhone = () => window.matchMedia("(max-width: 640px)").matches;
function subscribePhone(sync: () => void) {
  const query = window.matchMedia("(max-width: 640px)");
  query.addEventListener("change", sync);
  return () => query.removeEventListener("change", sync);
}

export function AdCard({ ad, compact, onClick, preview, track }: { track?: boolean; ad: FeedAd; compact?: boolean; onClick?: () => void; preview?: boolean }) {
  const phone = useSyncExternalStore(subscribePhone, isPhone, () => false);
  const [expanded, setExpanded] = useState(false);
  const card = useRef<HTMLElement>(null);
  const paidId = track && !preview && ad.company_id ? ad.id : null;
  useEffect(() => {
    if (!paidId || !card.current) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      api(`/ads/${paidId}/track`, { method: "POST", body: { kind: "view" } }).catch(() => {});
    });
    observer.observe(card.current);
    return () => observer.disconnect();
  }, [paidId, phone]);
  const external = ad.cta_url.startsWith("http");
  const profile = phone && !preview && ad.company_id ? "/workspace/profile?id=" + encodeURIComponent(ad.company_id) : null;
  const recordClick = onClick ?? (paidId ? () => {
    api(`/ads/${paidId}/track`, { method: "POST", body: { kind: "click" } }).catch(() => {});
  } : undefined);
  function showDetails() {
    card.current?.querySelector("video")?.pause();
    setExpanded(true);
  }
  const company = ad.company && (
        <span className="li-ad-who">
          {ad.has_logo && ad.company_id ? (
            <img src={"/api/feed/logo/" + ad.company_id} alt="" width={28} height={28} />
          ) : (
            <i>{initials(ad.company)}</i>
          )}
          <span>
            <b>{ad.company}</b>
            {ad.industry && <small>{ad.industry}</small>}
          </span>
        </span>
      );
  const cta = ad.cta_label &&
        (preview || !ad.cta_url ? (
          <span className="li-ad-cta">
            <span>{ad.cta_label}</span> <ArrowRight size={14} />
          </span>
        ) : (
          <a className="li-ad-cta" href={ad.cta_url} target={external ? "_blank" : undefined} rel="noreferrer sponsored" onClick={recordClick}>
            <span>{ad.cta_label}</span> <ArrowRight size={14} />
          </a>
        ));
  const title = ad.title || "หัวข้อโฆษณา";
  const caption = <>
    <strong>{ad.media ? title : ad.body || ad.company || title}</strong>
    <span>{ad.media && ad.body ? ad.body : profile ? "ดูโปรไฟล์บริษัท" : "อ่านรายละเอียด"}</span>
  </>;
  if (phone) return (
    <section ref={card} className={`card li-ad ad-banner ${ad.tone}${compact ? " compact" : ""}`} aria-label="ผู้สนับสนุน">
      <div className="ad-banner-head">
        {company || <b>EliteFlow</b>}
        {profile ? (
          <button type="button" className="li-ad-tag ad-info" onClick={showDetails} aria-label={`อ่านรายละเอียด ${title}`}>
            ผู้สนับสนุน <Info size={15}/>
          </button>
        ) : <span className="li-ad-tag"><Megaphone size={13}/> ผู้สนับสนุน</span>}
      </div>
      <div className="ad-banner-art">
        {ad.media ? <AdVisual media={ad.media} title={title}/> : <strong>{title}</strong>}
      </div>
      <div className="ad-banner-foot">
        {profile ? (
          <Link className="ad-banner-text ad-profile" href={profile} prefetch={false} onClick={recordClick}
            aria-label={`ดูโปรไฟล์ ${ad.company} · ${title}`}>{caption}</Link>
        ) : (
          <button type="button" className="ad-banner-text" aria-label={`อ่านรายละเอียด ${title}`} onClick={showDetails}>{caption}</button>
        )}
        {cta || <ArrowRight className="ad-banner-arrow" size={17} aria-hidden />}
      </div>
      {expanded && createPortal(<Modal title="รายละเอียดโฆษณา" className="ad-full" onClose={() => setExpanded(false)}>
        {profile ? <Link href={profile} prefetch={false} onClick={recordClick} aria-label={`ดูโปรไฟล์ ${ad.company}`}>{company}</Link> : company}
        {ad.media && <AdVisual media={ad.media} title={title}/>}
        <strong>{title}</strong>
        {ad.body && <p>{ad.body}</p>}
        {cta}
      </Modal>, document.body)}
    </section>
  );
  return (
    <section ref={card} className={"card li-ad " + ad.tone + (compact ? " compact" : "")} aria-label="ผู้สนับสนุน">
      <span className="li-ad-tag">
        <Megaphone size={13} /> ผู้สนับสนุน{ad.company ? "" : " · EliteFlow"}
      </span>
      {company}
      {ad.media && <AdVisual media={ad.media} title={ad.title || "สื่อโฆษณา"} />}
      <strong>{ad.title || "หัวข้อโฆษณา"}</strong>
      {ad.body && <p>{ad.body}</p>}
      {cta}
    </section>
  );
}
