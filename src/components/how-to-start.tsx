"use client";
// วิธีเริ่มใช้งาน (bottom of ภาพรวม): three steps — company details, connect LINE, then just type in the LINE chat
// and the AI files the data and shows it on the dashboard. Each step shows whether it is done.
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Bot,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  MessageCircle,
  MessageSquareText,
  MessagesSquare,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { Context } from "@/lib/types";
import { companyMissing, companyRequired } from "@/lib/company-required";
import { api } from "./shared";
import { FlowMascot } from "./mascot";

type LineGroup = { test?: boolean; total?: number };

export function HowToStart({ ctx, navigate }: { ctx: Context; navigate: (v: string) => void }) {
  const [groups, setGroups] = useState<LineGroup[] | null>(null);
  useEffect(() => {
    let live = true;
    api("/line-groups")
      .then((g: LineGroup[]) => live && setGroups(Array.isArray(g) ? g : []))
      .catch(() => live && setGroups([]));
    return () => {
      live = false;
    };
  }, []);
  const profile = { ...ctx.company.profile, name: ctx.company.profile.name || ctx.company.name } as Record<string, unknown>,
    real = (groups || []).filter((g) => !g.test),
    missing = companyMissing(profile).length,
    done = [missing === 0, real.length > 0, real.some((g) => (g.total || 0) > 0)],
    count = done.filter(Boolean).length;
  // Phones and tablets: the same checks, read as a status per step. "doing" = started but not finished:
  // some company fields filled, only a test LINE group, or LINE connected and waiting for the first message.
  type Status = "done" | "doing" | "todo" | "wait";
  const status: Status[] = [
    done[0] ? "done" : missing < companyRequired.length ? "doing" : "todo",
    groups === null ? "wait" : done[1] ? "done" : (groups || []).length > 0 ? "doing" : "todo",
    groups === null ? "wait" : done[2] ? "done" : real.length > 0 ? "doing" : "todo",
  ];
  const pill: Record<Status, string> = { done: "เรียบร้อย", doing: "กำลังดำเนินการ", todo: "ยังไม่เริ่ม", wait: "ตรวจสอบ…" };
  const [folded, setFolded] = useState(false);
  const [chat, setChat] = useState(false);
  useEffect(() => {
    try {
      setFolded(localStorage.getItem("hts-folded") === "1");
    } catch {}
  }, []);
  const fold = () =>
    setFolded((f) => {
      try {
        localStorage.setItem("hts-folded", f ? "0" : "1");
      } catch {}
      return !f;
    });
  const next = status.findIndex((x) => x !== "done");
  const mini: { title: string; text: string; icon: LucideIcon; color: string; go?: string }[] = [
    { title: "บันทึกข้อมูลบริษัท", text: "กรอกข้อมูลบริษัทและอัปโหลดโลโก้", icon: Building2, color: "#7c3aed", go: "company" },
    { title: "เชื่อมต่อ LINE", text: "เพิ่ม EliteFlow เข้ากลุ่ม LINE", icon: MessageCircle, color: "#06c755", go: "integrations" },
    { title: "พิมพ์ในแชท LINE ได้เลย", text: "AI บันทึกข้อมูลอัตโนมัติ", icon: MessageSquareText, color: "#0ea5e9" },
  ];
  const steps: { title: string; text: string; icon: LucideIcon; color: string; go: string; button: string }[] = [
    {
      title: "บันทึกข้อมูลบริษัท",
      text: "ชื่อ เลขผู้เสียภาษี ที่อยู่ เบอร์ติดต่อ และโลโก้ ใช้ออกเอกสารและแสดงในหน้าบริษัท",
      icon: Building2,
      color: "#7c3aed",
      go: "company",
      button: "ไปที่หน้าบริษัท",
    },
    {
      title: "เชื่อมต่อ LINE",
      text: "เพิ่มบอท EliteFlow เข้ากลุ่ม LINE ของทีม แล้วเลือกว่ากลุ่มไหนให้ AI ดึงข้อมูลอะไรมาโชว์",
      icon: MessagesSquare,
      color: "#06c755",
      go: "integrations",
      button: "เชื่อมต่อ LINE",
    },
    {
      title: "พิมพ์ในแชท LINE ได้เลย",
      text: "พิมพ์หรือส่งรูปใบเสร็จในกลุ่มตามปกติ AI จะอ่าน บันทึก และขึ้นบน Dashboard ให้เอง",
      icon: Bot,
      color: "#0ea5e9",
      go: "integrations",
      button: "ดูข้อความจาก LINE",
    },
  ];
  const all = groups !== null && count === 3;
  return (
    <section className={"hts" + (folded ? " folded" : "")} aria-labelledby="hts-title">
      {/* Phones and tablets only (hidden on desktop): compact cards, one row per step. */}
      <div className="hts-m">
        <div className="hts-mhead">
          <span className="hts-badge">
            <Sparkles size={12} /> วิธีเริ่มใช้งาน
          </span>
          <span className="hts-mcount">
            {groups === null ? "กำลังตรวจสอบ…" : `ทำแล้ว ${count}/3`}
            {all && <Check size={13} />}
          </span>
          <button className="hts-fold" onClick={fold} aria-expanded={!folded} aria-label={folded ? "แสดงขั้นตอน" : "ย่อขั้นตอน"}>
            <ChevronDown size={16} />
          </button>
        </div>
        <div className="hts-mtitle">
          <h3>
            เริ่มใช้งาน <b>EliteFlow</b> ใน 3 ขั้นตอน
          </h3>
          <i className="hts-mbar">
            <em style={{ width: (count / 3) * 100 + "%" }} />
          </i>
        </div>
        <p className="hts-msum">
          {all ? "ตั้งค่าครบทั้ง 3 ขั้นตอนแล้ว" : next >= 0 ? `ถัดไป: ${mini[next].title}` : "กำลังตรวจสอบ…"}
        </p>
        <div className="hts-mbody">
          <div>
            <ol className="hts-mlist">
              {mini.map((s, i) => (
                <li key={s.title} className={"hts-mstep " + status[i]} style={{ "--c": s.color } as React.CSSProperties}>
                  <button
                    className="hts-mcard"
                    onClick={() => (s.go ? navigate(s.go) : setChat((c) => !c))}
                    aria-expanded={s.go ? undefined : chat}
                  >
                    <span className="hts-mnum">{i + 1}</span>
                    <span className="hts-mic">
                      <s.icon size={18} />
                    </span>
                    <span className="hts-mtxt">
                      <strong>{s.title}</strong>
                      <small>{s.text}</small>
                    </span>
                    <span className={"hts-pill " + status[i]}>
                      {status[i] === "done" && <Check size={11} />}
                      {pill[status[i]]}
                    </span>
                    {s.go ? <ChevronRight className="hts-chev" size={16} /> : <ChevronDown className={"hts-chev" + (chat ? " up" : "")} size={16} />}
                  </button>
                  {!s.go && (
                    <div className={"hts-mmore" + (chat ? " open" : "")}>
                      <div>
                        <p>พิมพ์หรือส่งรูปใบเสร็จในกลุ่มตามปกติ AI จะอ่าน บันทึก และขึ้นบน Dashboard ให้เอง</p>
                        <div className="hts-chat" aria-hidden>
                          <span className="me">ซื้อกระดาษ A4 5 รีม 650 บาท</span>
                          <span className="bot">
                            <Bot size={12} /> บันทึกค่าใช้จ่าย ฿650 แล้ว
                          </span>
                          <span className="dash">
                            <LayoutDashboard size={12} /> ขึ้นบน Dashboard
                          </span>
                        </div>
                        <button className="hts-mlink" onClick={() => navigate("integrations")}>
                          ดูข้อความจาก LINE <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ol>
            {all && (
              <div className="hts-ready">
                <span className="hts-ready-ok">
                  <Check size={16} />
                </span>
                <span className="hts-ready-txt">
                  <strong>พร้อมใช้งานแล้ว!</strong>
                  <small>ตั้งค่าครบทั้ง 3 ขั้นตอน</small>
                </span>
                <Sparkles className="hts-ready-star" size={14} />
                <span className="hts-ready-char">
                  <FlowMascot size={46} />
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
      <header className="hts-head">
        <span className="hts-badge">
          <Sparkles size={14} /> วิธีเริ่มใช้งาน
        </span>
        <h2 id="hts-title">บันทึกข้อมูลง่าย ๆ ใน 3 ขั้นตอน</h2>
        <div className="hts-progress" aria-label={`ทำแล้ว ${count} จาก 3 ขั้นตอน`}>
          <i>
            <em style={{ width: (count / 3) * 100 + "%" }} />
          </i>
          <small>{groups === null ? "กำลังตรวจสอบ…" : `ทำแล้ว ${count}/3`}</small>
        </div>
      </header>
      <ol className="hts-steps">
        {steps.map((s, i) => (
          <li key={s.title} className={"hts-step" + (done[i] ? " done" : "")} style={{ "--c": s.color } as React.CSSProperties}>
            <div className="hts-top">
              <span className="hts-num">{done[i] ? <Check size={16} /> : i + 1}</span>
              <span className="hts-ic">
                <s.icon size={22} />
              </span>
              {done[i] && <span className="hts-done">เรียบร้อย</span>}
            </div>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
            {i === 2 && (
              <div className="hts-chat" aria-hidden>
                <span className="me">ซื้อกระดาษ A4 5 รีม 650 บาท</span>
                <span className="bot">
                  <Bot size={12} /> บันทึกค่าใช้จ่าย ฿650 แล้ว
                </span>
                <span className="dash">
                  <LayoutDashboard size={12} /> ขึ้นบน Dashboard
                </span>
              </div>
            )}
            <button className="hts-go" onClick={() => navigate(s.go)}>
              {s.button} <ArrowRight size={15} />
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
