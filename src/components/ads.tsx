"use client";
// ลงโฆษณา: write a sponsored card, see it live as other companies will, pick how long, pay with coins,
// then follow views and clicks of every ad the company bought.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  Newspaper,
  PanelRight,
  ArrowLeft,
  ArrowRight,
  Check,
  Link2,
  PencilLine,
  UsersRound,
  CalendarDays,
  Coins,
  Eye,
  Megaphone,
  Plus,
} from "lucide-react";
import { api, Loading, Modal } from "./shared";
import { AdPicker, AdSize, prepareAttachment, type Attachment } from "./ad-media";
import { adSlots, slotNames, slotSummary, type AdSlot } from "@/lib/ad-placements";
import { MyMobileAds } from "./my-mobile-ads";
import { AdCard } from "./ad-card";
import { IndustryPicker, industryLabel } from "./industry-picker";
import type { AdPackage, AdTone, FeedAd, MyAd } from "@/lib/ads";
import type { Context } from "@/lib/types";

type Studio = { packages: AdPackage[]; ads: MyAd[]; balance: number; posts: { id: string; title: string }[] };
const tones: [AdTone, string][] = [
  ["violet", "ม่วง"],
  ["pink", "ชมพู"],
  ["blue", "ฟ้า"],
  ["green", "เขียว"],
];
const steps = ["สร้างโฆษณา", "ตั้งค่า", "ตรวจสอบ"];

export function AdStudio({ ctx, notify, navigate }: { ctx: Context; notify: (s: string) => void; navigate: (v: string) => void }) {
  const [studio, setStudio] = useState<Studio | null>(null),
    [draft, setDraft] = useState({
      title: "",
      body: "",
      cta_label: "ดูรายละเอียด",
      cta_url: "",
      tone: "violet" as AdTone,
      target_industry: "",
      post_id: "",
    }),
    [pkg, setPkg] = useState("d7"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const submitting = useRef(false);
  const [step, setStep] = useState(0);
  const [withLink, setWithLink] = useState(false);
  const [placements, setPlacements] = useState<AdSlot[]>(["dashboard"]);
  const [sampleSlot, setSampleSlot] = useState<AdSlot>("dashboard");
  const shownSlot = placements.includes(sampleSlot) ? sampleSlot : placements[0];
  const [peek, setPeek] = useState(false);
  const [media, setMedia] = useState<Attachment>();
  const [preparing, setPreparing] = useState(false);
  const [mediaError, setMediaError] = useState("");
  useEffect(() => () => { if (media) URL.revokeObjectURL(media.url); }, [media]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  async function selectMedia(file?: File) {
    setMediaError("");
    if (!file) return setMedia(undefined);
    setPreparing(true);
    try {
      const next = await prepareAttachment(file);
      if (mounted.current) setMedia(next);
      else URL.revokeObjectURL(next.url);
    } catch (err) {
      setMediaError((err as Error).message);
    } finally {
      setPreparing(false);
    }
  }
  const mineRef = useRef<HTMLDivElement>(null);
  const [mineVisit, setMineVisit] = useState(0);
  function showMine() {
    setMineVisit(v => v + 1);
    requestAnimationFrame(() => mineRef.current?.scrollIntoView({ block: "start" }));
  }
  const studioRef = useRef<HTMLDivElement>(null);

  function go(next: number) {
    setStep(next);
    setError("");
    setPeek(false);
    requestAnimationFrame(() => studioRef.current?.scrollIntoView({ block: "start" }));
  }
  const owner = ctx.member.role === "owner";
  const load = useCallback(
    () =>
      api("/ads")
        .then(setStudio)
        .catch((e) => setError((e as Error).message)),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);
  const set = <K extends keyof typeof draft>(k: K, v: (typeof draft)[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const chosen = studio?.packages.find((p) => p.id === pkg);
  const count = placements.length;
  const total = (chosen?.coins ?? 0) * count;
  const enough = !!chosen && count > 0 && (studio?.balance ?? 0) >= total;
  const content = !withLink ? { ...draft, cta_label: "", cta_url: "" } : draft;
  const preview: FeedAd = {
    id: "preview",
    ...content,
    media,
    company: ctx.company.name,
    company_id: ctx.company.id,
    has_logo: !!ctx.company.profile.logo,
    industry: String(ctx.company.profile.industry || ""),
  };

  function buy(e: React.FormEvent) {
    e.preventDefault();
    if (busy || preparing) return;
    if (step === 0) {
      if (!draft.title.trim()) return setError("กรุณาใส่หัวข้อโฆษณา");
      if (withLink && !draft.cta_label.trim()) return setError("กรุณาใส่ข้อความปุ่ม หรือปิดการเพิ่มปุ่ม");
      if (withLink && !/^(https:\/\/[^/\s]+|\/(?!\/))/.test(draft.cta_url.trim())) {
        return setError("กรุณาใส่ลิงก์ https:// หรือปิดการเพิ่มปุ่ม");
      }
      go(1);
      return;
    }
    if (!chosen) return;
    if (step === 1) {
      if (!placements.length) return setError("เลือกพื้นที่อย่างน้อย 1 จุด");
      go(2);
      return;
    }
    if (!owner || !enough) return;
    setError("");
    setConfirming(true);
  }

  async function submitAd() {
    if (!count || submitting.current || preparing || !owner || !chosen || !enough || !draft.title.trim()) return;
    submitting.current = true;
    setConfirming(false);
    setBusy(true);
    setError("");
    try {
      if (media) {
        const form = new FormData();
        for (const [name, value] of Object.entries(content)) form.append(name, value);
        placements.forEach(slot => form.append("placements", slot));
        form.append("quotedCoins", String(total));
        form.append("package", pkg);
        form.append("media", media.file);
        const result = await fetch("/api/ads", { method: "POST", body: form });
        if (!result.ok) throw Error((await result.json().catch(() => null))?.error || "อัปโหลดไม่สำเร็จ กรุณาลองอีกครั้ง");
        setMedia(undefined);
      } else {
        await api("/ads", { method: "POST", body: { ...content, placements, quotedCoins: total, post_id: draft.post_id || null, package: pkg } });
      }
      if (placements.includes("dashboard")) {
        try { localStorage.removeItem("ef_hello_ad_snooze"); } catch {}
      }
      setMediaError("");
      notify("ลงโฆษณาแล้ว ระบบจะหมุนเวียนให้บริษัทอื่นเห็นในพื้นที่ที่เลือก");
      setDraft((d) => ({ ...d, title: "", body: "" }));
      setStep(0);
      setPeek(false);
      await load();
      showMine();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  async function toggle(a: MyAd) {
    try {
      await api("/ads/" + a.id, { method: "PATCH", body: { status: a.status === "active" ? "paused" : "active" } });
      notify(a.status === "active" ? "หยุดแสดงโฆษณาชั่วคราวแล้ว" : "แสดงโฆษณาต่อแล้ว");
      await load();
    } catch (err) {
      notify((err as Error).message);
    }
  }

  if (!studio) return error ? <p className="form-error">{error}</p> : <Loading />;
  const linkFields = (
    <div className="form-grid">
      <label>
        ข้อความปุ่ม
        <input value={draft.cta_label} onChange={(e) => set("cta_label", e.target.value)} maxLength={40} placeholder="ทักเลย / ดูผลงาน" />
      </label>
      <label>
        ลิงก์ของปุ่ม (https://)
        <input
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          value={draft.cta_url}
          onChange={(e) => set("cta_url", e.target.value)}
          maxLength={300}
          placeholder="https://line.me/… หรือเว็บไซต์"
        />
      </label>
    </div>
  );
  const sample = (
    <section className="ad-sample" aria-label="ตัวอย่างโฆษณา">
      <div className="ad-placements">
        {placements.map(slot => (
          <button key={slot} type="button" aria-pressed={slot === shownSlot} onClick={() => setSampleSlot(slot)}>
            {slot === "sidebar" ? "แถบขวา" : slot === "feed" ? "ฟีด" : "ภาพรวม"}
          </button>
        ))}
      </div>
      <AdCard ad={preview} preview compact={shownSlot === "sidebar"} />
    </section>
  );
  return (
    <div className="ads" ref={studioRef}>
      <>
        <section className="ad-wallet">
          <div>
            <small>
              <Coins size={16} /> เหรียญคงเหลือ
            </small>
            <strong>{studio.balance.toLocaleString("th-TH")}</strong>
          </div>
          <button onClick={() => navigate("store")}>
            <Plus size={16} /> เติมเหรียญ
          </button>
        </section>
        {studio.ads.length > 0 && (
          <button type="button" className="ad-mine-jump" onClick={showMine}>
            <Megaphone size={17}/> โฆษณาของฉัน ({studio.ads.length}) <ArrowRight size={16}/>
          </button>
        )}
        <nav className="ad-steps" aria-label="ขั้นตอนสร้างโฆษณา">
          {steps.map((name, i) => (
            <button key={name} aria-current={step === i ? "step" : undefined} disabled={i >= step || busy} onClick={() => go(i)}>
              <span>{i < step ? <Check size={15} /> : i + 1}</span>
              {name}
            </button>
          ))}
        </nav>
      </>

      <div className="ads-grid">
        <form className="card ads-form" onSubmit={buy}>
          {(step === 0) && (
            <>
              <div className="ad-section">
                <h3>
                  <PencilLine size={19} /> ข้อความโฆษณา
                </h3>
                <button type="button" aria-expanded={peek} onClick={() => setPeek(!peek)}>
                  <Eye size={16} />
                  {peek ? "ซ่อน" : "ดูตัวอย่าง"}
                </button>
              </div>
              {peek && sample}
              <label>
                <span>
                  หัวข้อโฆษณา *<small>{draft.title.length}/120</small>
                </span>
                <input
                  value={draft.title}
                  onChange={(e) => set("title", e.target.value)}
                  maxLength={120}
                  required
                  placeholder="เช่น รับออกแบบบูธงานแฟร์"
                />
              </label>
              <label>
                <span>
                  รายละเอียด<small>{draft.body.length}/500</small>
                </span>
                <textarea
                  value={draft.body}
                  onChange={(e) => set("body", e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="จุดเด่น ราคา หรือโปรโมชันสั้น ๆ"
                />
              </label>
              <AdPicker media={media} pending={preparing} error={mediaError} onSelect={selectMedia} />

              <strong className="ad-tone-label">สีการ์ดโฆษณา</strong>
              <div className="ads-tones" role="radiogroup" aria-label="สีการ์ด">
                {tones.map(([t, l]) => (
                  <label key={t} className={"ads-tone " + t + (draft.tone === t ? " on" : "")}>
                    <input type="radio" name="tone" checked={draft.tone === t} onChange={() => set("tone", t)} />
                    {draft.tone === t && <Check size={15} />} {l}
                  </label>
                ))}
              </div>
              <button
                type="button"
                className="ad-link-toggle"
                role="switch"
                aria-checked={withLink}
                onClick={() => {
                  setWithLink(!withLink);
                  setError("");
                }}
              >
                <Link2 size={18} /> เพิ่มปุ่มพร้อมลิงก์ <span />
              </button>
              <small className="ad-link-hint">แตะโฆษณาเพื่อเปิดโปรไฟล์บริษัท เพิ่มปุ่มเพื่อพาลูกค้าไปยังเว็บไซต์หรือ LINE ได้อีกทาง</small>
              {withLink && linkFields}
              {studio.posts.length > 0 && (
                <label>
                  เชื่อมกับโพสต์ของบริษัท (ไม่บังคับ)
                  <select value={draft.post_id} onChange={(e) => set("post_id", e.target.value)}>
                    <option value="">— ไม่เชื่อม —</option>
                    {studio.posts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )}
          {(step === 1) && (
            <>
              <fieldset className="ad-slot-picker">
                <legend>พื้นที่แสดงโฆษณา</legend>
                <p>คิดราคาแยกตามพื้นที่ เลือกแล้ว {count} พื้นที่</p>
                {adSlots.map(slot => {
                  const Icon = { dashboard: LayoutDashboard, feed: Newspaper, sidebar: PanelRight }[slot];
                  const selected = placements.includes(slot);
                  return <button key={slot} type="button" aria-pressed={selected} onClick={() => {
                    setPlacements(adSlots.filter(s => s === slot ? !selected : placements.includes(s)));
                    setError("");
                  }}>
                    <Icon size={20}/>
                    <span>{slotNames[slot]}<small>{{dashboard:"การ์ดข้างนาฬิกาในหน้าภาพรวม",feed:"แทรกระหว่างโพสต์ของบริษัท",sidebar:"เมนู ✨ โอกาสและบริษัทแนะนำ"}[slot]}</small></span>
                    <i>{selected && <Check size={15}/>}</i>
                  </button>;
                })}
                {!placements.length && <small role="alert">เลือกอย่างน้อย 1 จุดเพื่อไปต่อ</small>}
              </fieldset>
              <h3>
                <UsersRound size={20} /> กลุ่มเป้าหมาย
              </h3>
              <div className="ip-field-wrap">
                <span className="ip-field-label">ให้บริษัทประเภทนี้เห็นก่อน (ไม่บังคับ)</span>
                <IndustryPicker
                  field
                  placeholder="ทุกประเภทธุรกิจ"
                  value={draft.target_industry}
                  onChange={(v) => set("target_industry", v)}
                />
              </div>

              <h3>
                <CalendarDays size={19} /> ระยะเวลาโฆษณา
              </h3>
              <div className="ads-packages" role="radiogroup" aria-label="แพ็กเกจโฆษณา">
                {studio.packages.map((p) => (
                  <label key={p.id} className={"ads-package" + (pkg === p.id ? " on" : "")}>
                    <input type="radio" name="package" checked={pkg === p.id} onChange={() => setPkg(p.id)} />
                    <b>{p.name}</b>
                    <span>
                      <Coins size={14} /> {p.coins * count} เหรียญ
                    </span>
                    <small>{`${p.coins} เหรียญ × ${count} พื้นที่`}</small>
                  </label>
                ))}
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <h3>
                <Eye size={19} /> ตรวจสอบก่อนลงโฆษณา
              </h3>
              {sample}
              {media && <AdSize media={media} />}
              <dl className="ad-summary">
                <div><dt>พื้นที่แสดง</dt><dd>{slotSummary(placements)}</dd></div>
                {content.cta_label && (
                  <div>
                    <dt>ลิงก์ปุ่ม</dt>
                    <dd>{content.cta_url}</dd>
                  </div>
                )}
                {draft.post_id && (
                  <div>
                    <dt>โพสต์ที่เชื่อม</dt>
                    <dd>{studio.posts.find((p) => p.id === draft.post_id)?.title}</dd>
                  </div>
                )}
                <div>
                  <dt>เห็นโฆษณาก่อน</dt>
                  <dd>{industryLabel(draft.target_industry)}</dd>
                </div>
                <div>
                  <dt>ระยะเวลา</dt>
                  <dd>{chosen?.name}</dd>
                </div>
                <div>
                  <dt>ค่าโฆษณา ({chosen?.coins} × {count} พื้นที่)</dt>
                  <dd>{total.toLocaleString("th-TH")} เหรียญ</dd>
                </div>
                {chosen && (
                  <div>
                    <dt>{enough ? "คงเหลือหลังซื้อ" : "ขาดอีก"}</dt>
                    <dd>{Math.abs(studio.balance - total).toLocaleString("th-TH")} เหรียญ</dd>
                  </div>
                )}
              </dl>
            </>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="ad-controls">
            {step > 0 && (
              <button type="button" className="ad-back" disabled={busy} onClick={() => go(step - 1)}>
                <ArrowLeft size={17} /> ย้อนกลับ
              </button>
            )}
            {step < 2 ? (
              <button key="next" type="submit" disabled={preparing || (step === 1 && (!chosen || !placements.length))} className="primary">
                {step === 0 ? "ถัดไป" : "ตรวจสอบโฆษณา"} <ArrowRight size={17} />
              </button>
            ) : !owner ? (
              <p className="note">เฉพาะเจ้าของบริษัทซื้อโฆษณาได้</p>
            ) : !enough ? (
              <button type="button" className="primary full" onClick={() => navigate("store")}>
                <Coins size={15} /> {"เติมเหรียญ"}
              </button>
            ) : (
              <button type="submit" className="primary full" disabled={busy || preparing || !draft.title.trim()} aria-live="polite">
                {busy ? (media ? "กำลังอัปโหลด…" : "กำลังลงโฆษณา…") : <><Plus size={15} /> {"ลงโฆษณา"} · {total} เหรียญ</>}
              </button>
            )}
          </div>
        </form>

      </div>

      {confirming && chosen && (
        <Modal title="ยืนยันการลงโฆษณา" className="ad-purchase" onClose={() => setConfirming(false)}>
          <strong>{draft.title}</strong>
          <p>แสดง {chosen.name} · {slotSummary(placements)}</p>
          <div className="ad-charge">
            <Coins size={20} /> ใช้ {total} เหรียญ
            <small>หลังยืนยันจะเหลือ {(studio.balance - total).toLocaleString("th-TH")} เหรียญ</small>
          </div>
          <button type="button" className="primary full" disabled={busy} onClick={submitAd}>
            ยืนยันและใช้ {total} เหรียญ
          </button>
          <button type="button" className="ad-cancel" onClick={() => setConfirming(false)}>ยกเลิก</button>
        </Modal>
      )}

      <div ref={mineRef} className="ad-library">
        <MyMobileAds key={mineVisit} ads={studio.ads} ctx={ctx} onToggle={toggle} onCompose={() => studioRef.current?.scrollIntoView({ block: "start" })}/>
      </div>
    </div>
  );
}
