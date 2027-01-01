"use client";
// Home (ภาพรวม) — design page 16: greeting + 6 KPI cards, calendar & today's agenda, my diary, sales overview,
// งานของฉัน (items to approve / review / follow), alerts, recent activity and this month's sales goal.
// Finance rows and tasks come from GET /home; notes, goal, my work, activity and avatar from GET /home/extra.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  CalendarOff,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  ClipboardCheck,
  Clock,
  Coins,
  Droplet,
  Ellipsis,
  FileText,
  Flag,
  Flame,
  Handshake,
  History,
  Hourglass,
  Info,
  Layers,
  ListChecks,
  ListTodo,
  MessageSquareText,
  NotebookPen,
  Pencil,
  Percent,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Store,
  Target,
  Trash2,
  TriangleAlert,
  UserPlus,
  X,
  ChartColumn,
  Bell,
  CircleAlert,
  Eye,
  EyeOff,
  Sparkles,
  Lock,
  Camera,
  Building2,
  Users,
  Package,
  Zap,
  MessagesSquare,
  type LucideIcon,
} from "lucide-react";
import type { Context, Entity, HomeData } from "@/lib/types";
import type { HomeExtra, HomeMe, NoteItem, UserNote, WorkItem, Activity, SentItem } from "@/lib/home-extra";
import type { B2bThread } from "@/lib/b2b";
import { homeMode } from "@/lib/home-mode";
import { accessLevel, canRead, canWrite } from "@/lib/domain";
import { systemDepartment } from "@/lib/departments";
import { deptThai } from "@/lib/line-message";
import { PersonAvatar, toAvatar } from "./chat-people";
import { CompanyLogo } from "./feed";
import { api, money, Loading, Modal } from "./shared";
import { HowToStart } from "./how-to-start";
import { HelloAd } from "./hello-ad";
import { EventReader } from "./event-notebook";
import { EventModal } from "./event-modal";
import { useSearchParams, useRouter } from "next/navigation";
import { PlanYear } from "./plan-year";
import { homeSample, homeIsEmpty } from "@/lib/mock/home";
import { isCostCategory } from "@/lib/expense-categories";

/** True while the dashboard shows the sample ("ตัวอย่าง") dataset: cards get a badge and every write is disabled. */
const SampleCtx = createContext(false);
const useSample = () => useContext(SampleCtx);
function SampleBadge() {
  return useSample() ? <span className="sample-badge hd-sample-badge">ตัวอย่าง</span> : null;
}

const BKK = "Asia/Bangkok";
export const deptLabels: Record<string, string> = {
  Operations: "ปฏิบัติการ",
  "Business Development": "พัฒนาธุรกิจ",
  Design: "ออกแบบ",
  Purchasing: "จัดซื้อ",
  Warehouse: "สต็อก",
  Sales: "ฝ่ายขาย",
  Finance: "บัญชี",
  Marketing: "Marketing",
  HR: "HR",
  IT: "IT",
  "Customer Service": "Customer Service",
  Legal: "กฎหมาย",
  Data: "DATA",
};
const kindLabels: Record<string, string> = {
  tasks: "งาน",
  events: "อีเวนต์",
  deals: "ดีล",
  projects: "โครงการ",
};
const weekdays = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const quotes = [
  "จัดการงาน วันนี้ให้สำเร็จ แล้วไปต่อกับเป้าหมายใหญ่กันค่ะ",
  "ทีละก้าวเล็ก ๆ คือทางไปสู่ความสำเร็จที่ยิ่งใหญ่",
  "โฟกัสสิ่งที่สำคัญที่สุดก่อน แล้ววันนี้จะเบาลง",
  "ทุกตัวเลขที่ดีขึ้น เริ่มจากการลงมือวันนี้",
  "วางแผนให้ชัด ลงมือให้ไว แล้วผลลัพธ์จะตามมา",
  "ความสม่ำเสมอชนะทุกอย่าง สู้ ๆ นะคะ",
  "วันนี้คือโอกาสใหม่ที่จะทำให้ดีกว่าเมื่อวาน",
];

const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: BKK });
const addDays = (s: string, n: number) => {
  const d = new Date(s + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dayDiff = (a: string, b: string) =>
  Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 864e5);
const monthDays = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
const shiftMonth = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
const thai = (s: string, o: Intl.DateTimeFormatOptions) =>
  new Date(s + "T00:00:00Z").toLocaleDateString("th-TH", { ...o, timeZone: "UTC" });
const stamp = (iso: string) =>
  new Date(iso).toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: BKK,
  }) + " น.";
const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: BKK });
const compact = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (a >= 1e3) return Math.round(n / 1e3) + "K";
  return String(Math.round(n));
};
const niceMax = (n: number) => {
  if (n <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(n));
  return Math.ceil(n / (step / 2)) * (step / 2);
};
const greeting = () => {
  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: BKK })) % 24;
  return hour < 12 ? "สวัสดีตอนเช้า" : hour < 17 ? "สวัสดีตอนบ่าย" : "สวัสดีตอนเย็น";
};
const tones = ["#7c5cf0", "#f08a5c", "#3b9bf0", "#2fb37a", "#e85d9b", "#e0a92e"];
const toneOf = (s: string) => tones[[...s].reduce((h, c) => h + c.charCodeAt(0), 0) % tones.length];
const initial = (s: string) => (s.trim()[0] || "?").toUpperCase();
// Range of an entry on the calendar: events and projects span days, tasks sit on their due date.
const entrySpan = (e: Entity) => {
  const d = e.data,
    start = String(d.startDate || d.dueDate || d.date || ""),
    end = String(d.endDate || start);
  return [start, end < start ? start : end];
};
const entryTime = (e: Entity) => String(e.data.startTime || e.data.time || "").slice(0, 5);

type Summary = {
  pendingDeals: number;
  lowStock: Entity[];
  widgets?: { key: string; name: string; label: string; total: number; count: number }[];
};
type Navigate = (v: string) => void;

export function HomeDashboard({
  ctx,
  summary,
  navigate,
  notify,
  refreshKey,
}: {
  ctx: Context;
  summary: Summary;
  navigate: Navigate;
  notify: (s: string) => void;
  refreshKey: number;
}) {
  const [home, setHome] = useState<HomeData | null>(null),
    [extra, setExtra] = useState<HomeExtra | null>(null),
    [upcoming, setUpcoming] = useState<Entity[]>([]),
    [error, setError] = useState(""),
    [workFilter, setWorkFilter] = useState<"all" | "approve" | "review" | "follow">("all"),
    [calKey, setCalKey] = useState(0),
    // Phones and tablets: the calendar and งานของฉัน live in a drawer opened from the left screen edge.
    [side, setSide] = useState(false),
    // The calendar's day and period (วัน / สัปดาห์ / เดือน / ปี): every overview card totals that period.
    [period, setPeriod] = useState<Period>("month"),
    [picked, setPicked] = useState(todayIso),
    // "auto" = show the sample only while the company has nothing of its own here; "on" / "off" = the user's choice.
    [sampleMode, setSampleMode] = useState<"auto" | "on" | "off">("auto"),
    // Staff / viewers get their own workspace instead of the company's money (home-mode.ts; the API enforces it too).
    personal = homeMode(ctx) === "personal",
    [me, setMe] = useState<HomeMe | null>(null),
    [threads, setThreads] = useState<B2bThread[] | null>(null);
  const today = todayIso(),
    tomorrow = addDays(today, 1);
  const realEmpty = !!home && !!extra && homeIsEmpty(home, extra),
    // Samples only in the public demo; a real company sees its own data or empty states.
    sample = !personal && !!ctx.demo && (sampleMode === "on" || (sampleMode === "auto" && realEmpty)),
    demo = useMemo(() => homeSample(today), [today]);
  // Never mix: in sample mode every card reads the sample set only.
  const vHome = sample ? demo.home : home,
    vExtra = sample ? demo.extra : extra,
    vSummary = sample ? demo.summary : summary,
    vUpcoming = sample ? demo.calendar : upcoming;
  const loadExtra = useCallback(
    () =>
      api("/home/extra")
        .then((d: HomeExtra) => setExtra(d))
        .catch((e) => setError((e as Error).message)),
    [],
  );
  useEffect(() => {
    let live = true;
    api("/home")
      .then((d) => live && (setHome(d), setError("")))
      .catch((e) => live && setError((e as Error).message));
    api("/home/extra")
      .then((d) => live && setExtra(d))
      .catch((e) => live && setError((e as Error).message));
    api("/calendar?month=" + tomorrow.slice(0, 7))
      .then((rows: Entity[]) => live && setUpcoming(rows))
      .catch(() => live && setUpcoming([]));
    if (personal) {
      api("/home/me")
        .then((d: HomeMe) => live && setMe(d))
        .catch((e) => live && setError((e as Error).message));
      api("/b2b")
        .then((rows: B2bThread[]) => live && setThreads(Array.isArray(rows) ? rows : []))
        .catch(() => live && setThreads([]));
    }
    return () => {
      live = false;
    };
  }, [refreshKey, tomorrow, calKey, personal]);
  const firstName = ctx.user.name.trim().split(/\s+/)[0] || ctx.user.name;
  const showWork = (f: "approve" | "review" | "follow") => {
    setWorkFilter(f);
    const phone = window.matchMedia("(max-width: 1024px)").matches;
    if (phone) setSide(true);
    setTimeout(() => document.getElementById("hd-work")?.scrollIntoView({ behavior: "smooth", block: "start" }), phone ? 320 : 0);
  };
  useEffect(() => {
    document.body.classList.toggle("li-drawer-lock", side);
    if (!side) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setSide(false);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.classList.remove("li-drawer-lock");
    };
  }, [side]);
  const pendingApprovals = sample ? demo.extra.work.filter((w) => w.group === "approve" && w.status === "pending").length : extra?.counts.approve || 0;
  if (personal)
    return (
      <div className="hd hd-personal">
        {error && <p className="form-error">{error}</p>}
        <div className="hd-top">
          <ProfileCard ctx={ctx} me={me} today={today} notify={notify} ad={<HelloAd key={ctx.company.id} ctx={ctx} />} />
          <MyNumbers ctx={ctx} me={me} extra={extra} threads={threads} today={today} navigate={navigate} />
        </div>
        <div className="hd-mid">
          <CalendarCard
            ctx={ctx}
            today={today}
            navigate={navigate}
            notify={notify}
            onAdded={() => setCalKey((k) => k + 1)}
            refreshKey={refreshKey + calKey}
            period={period}
            setPeriod={setPeriod}
            selected={picked}
            setSelected={setPicked}
            periods={false}
          />
          <Diary today={today} extra={extra} notify={notify} reload={loadExtra} />
          <SentCard me={me} navigate={navigate} />
          <MyWork extra={extra} filter={workFilter} setFilter={setWorkFilter} navigate={navigate} />
        </div>
        <div className="hd-bottom">
          <Alerts
            today={today}
            tomorrow={tomorrow}
            summary={summary}
            tasks={home?.tasks || []}
            upcoming={upcoming}
            approvals={extra?.counts.approve || 0}
            navigate={navigate}
            showWork={showWork}
          />
          <ChatsCard threads={threads} navigate={navigate} />
          <ActivityCard activity={extra?.activity || null} today={today} navigate={navigate} title="สิ่งที่ฉันทำล่าสุด" />
        </div>
        {/* No "how to start" here: setting up the company and LINE is the owner's job. */}
      </div>
    );
  return (
    <SampleCtx.Provider value={sample}>
    <div className={"hd" + (sample ? " hd-is-sample" : "")}>
      {sample && (
        <div className="hd-sample-banner" role="status">
          <Sparkles size={18} />
          <p>
            <b>กำลังดูตัวอย่าง</b> — ข้อมูลสมมติเพื่อให้เห็นหน้าตาเมื่อมีข้อมูลจริง
            {realEmpty ? " (ยังไม่มีงาน ยอดขาย บันทึก หรือรายการรออนุมัติของบริษัท ตัวอย่างจะหายไปเองเมื่อมีข้อมูลจริง)" : ""}
          </p>
          <div>
            <button className="secondary" onClick={() => setSampleMode("off")}>
              <EyeOff size={15} />
              {realEmpty ? "เริ่มใช้งานจริง" : "ปิดตัวอย่าง"}
            </button>
          </div>
        </div>
      )}
      {error && !sample && <p className="form-error">{error}</p>}
      <div className="hd-top">
        <Hello
          name={firstName}
          today={today}
          avatar={sample ? null : extra?.avatar || null}
          ad={<HelloAd key={ctx.company.id} ctx={ctx} />}
          action={
            ctx.demo && <button className={"hd-sample-toggle" + (sample ? " on" : "")} aria-pressed={sample} onClick={() => setSampleMode(sample ? "off" : "on")}>
              {sample ? <EyeOff size={14} /> : <Eye size={14} />}
              {sample ? "ปิดตัวอย่าง" : "ดูตัวอย่าง"}
            </button>
          }
        />
        {vHome && (
          <PhoneKpiPeriod period={period} day={picked} today={today} openCalendar={() => {
            if (window.matchMedia("(max-width: 1024px)").matches) setSide(true);
            else document.querySelector(".hd-cal")?.scrollIntoView({ block: "center" });
          }}
            select={(next, date) => { setPeriod(next); setPicked(date); }} />
        )}
        {vHome ? (
          <Kpis
            home={vHome}
            today={today}
            period={period}
            day={picked}
            navigate={navigate}
            sampleRows={sample ? demo.home.finance : undefined}
            refreshKey={refreshKey}
          />
        ) : (
          <section className="hd-card hd-kpis-loading">
            <Loading />
          </section>
        )}
      </div>
      <div className={"hd-mid" + (side ? " side-open" : "")}>
        {/* phones and tablets only: the tab on the left edge and the drawer it opens (computers: plain grid cards) */}
        <button className="hd-edge" onClick={() => setSide(true)} aria-label="เปิดปฏิทิน งานของฉัน ไดอารี่ และกิจกรรมล่าสุด" aria-expanded={side}>
          <CalendarDays size={18} />
          <span>ปฏิทิน · งาน</span>
          {pendingApprovals > 0 && <b>{pendingApprovals}</b>}
        </button>
        {side && <div className="hd-scrim" onClick={() => setSide(false)} aria-hidden="true" />}
        <div className="hd-side">
        <div className="hd-side-head">
          <b>ปฏิทิน งาน และบันทึกของฉัน</b>
          <button onClick={() => setSide(false)} aria-label="ปิด">
            <X size={18} />
          </button>
        </div>
        <CalendarCard
          ctx={ctx}
          today={today}
          navigate={navigate}
          notify={notify}
          onAdded={() => setCalKey((k) => k + 1)}
          refreshKey={refreshKey + calKey}
          sampleEntries={sample ? demo.calendar : undefined}
          period={period}
          setPeriod={setPeriod}
          selected={picked}
          setSelected={setPicked}
        />
        <MyWork extra={vExtra} filter={workFilter} setFilter={setWorkFilter} navigate={navigate} />
        <Diary today={today} extra={vExtra} notify={notify} reload={loadExtra} />
        {/* phones and tablets: กิจกรรมล่าสุด in the drawer; computers keep it in the bottom row */}
        <div className="hd-side-only">
          <ActivityCard activity={vExtra?.activity || null} today={today} navigate={navigate} />
        </div>
        </div>
        {vHome ? (
          <SalesCard today={today} home={vHome} />
        ) : (
          <section className="hd-card">
            <Loading />
          </section>
        )}
      </div>
      <div className="hd-bottom">
        <Alerts
          today={today}
          tomorrow={tomorrow}
          summary={vSummary}
          tasks={vHome?.tasks || []}
          upcoming={vUpcoming}
          approvals={
            sample ? demo.extra.work.filter((w) => w.group === "approve" && w.status === "pending").length : extra?.counts.approve || 0
          }
          navigate={navigate}
          showWork={showWork}
        />
        <div className="hd-main-only">
          <ActivityCard activity={vExtra?.activity || null} today={today} navigate={navigate} />
        </div>
        <GoalCard today={today} home={vHome} extra={vExtra} notify={notify} reload={loadExtra} />
      </div>
      {/* How to start: company details → connect LINE → type in the LINE chat. (The widget board lives on the executive dashboard.) */}
      <HowToStart ctx={ctx} navigate={navigate} />
    </div>
    </SampleCtx.Provider>
  );
}

/* ---------- greeting ---------- */
function Hello({ name, today, avatar, action, ad }: { name: string; today: string; avatar: string | null; action?: React.ReactNode; ad?: React.ReactNode }) {
  const quote = quotes[Math.floor(Date.parse(today) / 864e5) % quotes.length];
  return (
    <section className="hd-card hd-hello">
      <div className="hd-avatar-ring">
        {avatar ? (
          <img className="hd-avatar" src={"/api/files/" + avatar} alt="" />
        ) : (
          <svg className="hd-avatar" viewBox="0 0 80 80" aria-hidden="true">
            <defs>
              <linearGradient id="hd-av-bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#efe8ff" />
                <stop offset="1" stopColor="#ffe6f1" />
              </linearGradient>
              <linearGradient id="hd-av-body" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#8b6cf5" />
                <stop offset="1" stopColor="#6a4bdb" />
              </linearGradient>
            </defs>
            <circle cx="40" cy="40" r="40" fill="url(#hd-av-bg)" />
            <path d="M14 80c2-16 13-24 26-24s24 8 26 24z" fill="url(#hd-av-body)" />
            <circle cx="40" cy="34" r="15" fill="#ffd9c2" />
            <text x="40" y="76" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff">
              {initial(name)}
            </text>
          </svg>
        )}
      </div>
      <div className="hd-hello-text">
        <h1>
          {greeting()}, คุณ {name} <span aria-hidden="true">👋</span>
        </h1>
        <p className="hd-hello-date">
          {thai(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </p>
        <p className="hd-hello-quote">“{quote}”</p>
        {action && <div className="hd-hello-actions">{action}<SampleBadge /></div>}
      </div>
      {ad}
    </section>
  );
}

/* ---------- KPI cards ---------- */
function Spark({ values, color }: { values: number[]; color: string }) {
  const v = values.length > 1 ? values : [values[0] || 0, values[0] || 0],
    min = Math.min(...v),
    max = Math.max(...v),
    span = max - min || 1,
    pts = v.map((y, i) => [(i / (v.length - 1)) * 100, 28 - ((y - min) / span) * 24]),
    line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "),
    id = "hd-sp-" + color.slice(1);
  return (
    <svg className="hd-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,30 ${line} 100,30`} fill={`url(#${id})`} />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
type Kpi = {
  key: string;
  label: string;
  value: string;
  icon: LucideIcon;
  color: string;
  change?: { text: string; up: boolean; good: boolean } | null;
  note?: React.ReactNode;
  spark?: number[];
  /** Shown beside the value in place of the sparkline (the profit card's margin). */
  side?: React.ReactNode;
  view: string;
  /** Phones and tablets only: the small glass pill under the value, and the task cards' progress ring (0–100). */
  pill?: { text: string; tone: "good" | "bad" | "none"; arrow?: "up" | "down" };
  ring?: number;
};
/** Phones and tablets: a smooth area sparkline in the card's colour; flat when there is no history yet. */
function MiniSpark({ values, id }: { values?: number[]; id: string }) {
  const v = values && values.length > 1 ? values : [0, 0],
    min = Math.min(...v),
    max = Math.max(...v),
    span = max - min,
    pts = v.map((y, i) => [(i / (v.length - 1)) * 100, span ? 26 - ((y - min) / span) * 20 : 18] as const);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i],
      p1 = pts[i],
      p2 = pts[i + 1],
      p3 = pts[i + 2] || p2;
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(2)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(2)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(2)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
  }
  const gid = "hd-ms-" + id;
  return (
    <svg className="hd-kc-msp" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" key={v.join(",")}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.38" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="hd-kc-msp-fill" d={d + " L100,30 L0,30 Z"} fill={`url(#${gid})`} />
      <path className="hd-kc-msp-line" d={d} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" pathLength={1} />
    </svg>
  );
}
/** Phones and tablets: a small progress ring with the percentage inside. */
function MiniRing({ pct }: { pct: number }) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <span className="hd-kc-ring" aria-hidden="true">
      <svg viewBox="0 0 36 36">
        <circle cx="18" cy="18" r="15" pathLength={100} className="hd-kc-ring-bg" />
        <circle cx="18" cy="18" r="15" pathLength={100} className="hd-kc-ring-fg" style={{ strokeDashoffset: 100 - p }} />
      </svg>
      <b>{p}%</b>
    </span>
  );
}
const periodNames: Record<Period, string> = { day: "วัน", week: "สัปดาห์", month: "เดือน", year: "ปี" };
/** The day, week (Sunday to Saturday), month or year that `day` falls in. */
function periodRange(period: Period, day: string) {
  if (period === "day") return { from: day, to: day };
  if (period === "week") {
    const from = addDays(day, -new Date(day + "T00:00:00Z").getUTCDay());
    return { from, to: addDays(from, 6) };
  }
  if (period === "month") return { from: day.slice(0, 8) + "01", to: day.slice(0, 8) + monthDays(day.slice(0, 7)) };
  return { from: day.slice(0, 4) + "-01-01", to: day.slice(0, 4) + "-12-31" };
}
/** A day in the period before. */
const periodBefore = (period: Period, from: string) =>
  period === "day" ? addDays(from, -1) : period === "week" ? addDays(from, -7) : period === "month" ? shiftMonth(from.slice(0, 7), -1) + "-01" : Number(from.slice(0, 4)) - 1 + "-01-01";
/** "9–15 พ.ย. 2569", "พฤศจิกายน 2569", "ปี 2569"… */
function periodText(period: Period, from: string, to: string) {
  if (period === "day") return thai(from, { day: "numeric", month: "short", year: "numeric" });
  if (period === "week")
    return from.slice(0, 7) === to.slice(0, 7)
      ? `${Number(from.slice(8))}–${thai(to, { day: "numeric", month: "short", year: "numeric" })}`
      : `${thai(from, { day: "numeric", month: "short" })} – ${thai(to, { day: "numeric", month: "short", year: "numeric" })}`;
  if (period === "month") return thai(from, { month: "long", year: "numeric" });
  return "ปี " + (Number(from.slice(0, 4)) + 543);
}
/** What the cards compare with: a period still running is compared up to the same point of the one before. */
function periodWindow(period: Period, day: string, today: string) {
  const { from, to } = periodRange(period, day),
    running = from <= today && today <= to,
    end = running ? today : to,
    prev = periodRange(period, periodBefore(period, from)),
    prevTo = running ? [addDays(prev.from, dayDiff(end, from)), prev.to].sort()[0] : prev.to;
  return { from, to, end, prevFrom: prev.from, prevTo, running };
}
function financeKpis(rows: HomeData["finance"], period: Period, w: ReturnType<typeof periodWindow>) {
  const part = (r: HomeData["finance"][number]) => (r.kind === "sales" ? "sales" : isCostCategory(r.category) ? "cost" : "expense"),
    total = (a: string, b: string) => {
      const t = { sales: 0, cost: 0, expense: 0 };
      for (const r of rows) if (r.date >= a && r.date <= b) t[part(r)] += r.amount;
      return t;
    },
    profitOf = (t: { sales: number; cost: number; expense: number }) => t.sales - t.cost - t.expense,
    marginOf = (t: { sales: number; cost: number; expense: number }) => (t.sales ? (profitOf(t) / t.sales) * 100 : 0);
  // Whole period for the figures; the same stretch of the period before for the change.
  const cur = total(w.from, w.to),
    now = total(w.from, w.end),
    old = total(w.prevFrom, w.prevTo);
  // Running totals for the sparklines: by day, or by month for a year.
  const series = { sales: [] as number[], cost: [] as number[], expense: [] as number[], profit: [] as number[], margin: [] as number[] };
  const steps: [string, string][] = [];
  if (period === "year")
    for (let m = 1; m <= 12; m++) {
      const mm = w.from.slice(0, 5) + String(m).padStart(2, "0");
      if (mm + "-01" > w.end) break;
      steps.push([mm + "-01", mm + "-" + monthDays(mm)]);
    }
  else if (period !== "day") for (let d = w.from; d <= w.end; d = addDays(d, 1)) steps.push([d, d]);
  const run = { sales: 0, cost: 0, expense: 0 };
  for (const [a, b] of steps) {
    const t = total(a, b);
    run.sales += t.sales;
    run.cost += t.cost;
    run.expense += t.expense;
    series.sales.push(run.sales);
    series.cost.push(run.cost);
    series.expense.push(run.expense);
    series.profit.push(profitOf(run));
    series.margin.push(marginOf(run));
  }
  const pct = (x: number, y: number, upIsGood = true) => {
    if (!y) return null;
    const p = ((x - y) / Math.abs(y)) * 100;
    return { text: Math.abs(p).toFixed(1) + "%", up: p >= 0, good: p >= 0 === upIsGood };
  };
  const mDiff = marginOf(now) - marginOf(old);
  return {
    cur,
    profit: profitOf(cur),
    margin: marginOf(cur),
    series: steps.length > 1 ? series : null,
    change: {
      cost: pct(now.cost, old.cost, false),
      expense: pct(now.expense, old.expense, false),
      sales: pct(now.sales, old.sales),
      profit: pct(profitOf(now), profitOf(old)),
      margin: old.sales ? { text: Math.abs(mDiff).toFixed(1) + " จุด", up: mDiff >= 0, good: mDiff >= 0 } : null,
    },
  };
}
function PhoneKpiPeriod({ period, day, today, select, openCalendar }: {
  period: Period; day: string; today: string;
  select: (period: Period, date: string) => void; openCalendar: () => void;
}) {
  const { from, to } = periodRange(period, day);
  const current = from <= today && today <= to;
  function move(date: string) {
    const next = periodRange(period, date);
    select(period, next.from <= today && today <= next.to ? today : date);
  }
  return (
    <section className="hd-phone-range" aria-label="ช่วงเวลาของการ์ดภาพรวม">
      <div className="hd-phone-dates">
        <button aria-label={periodNames[period] + "ก่อนหน้า"} onClick={() => move(addDays(from, -1))}>
          <ChevronLeft size={19} />
        </button>
        <button onClick={openCalendar} aria-label={"เปิดปฏิทิน " + periodText(period, from, to)}>
          <CalendarDays size={17} />
          <span aria-live="polite">{periodText(period, from, to)}</span>
        </button>
        <button aria-label={periodNames[period] + "ถัดไป"} onClick={() => move(addDays(to, 1))}>
          <ChevronRight size={19} />
        </button>
      </div>
      <div className="hd-period" role="group" aria-label="เลือกช่วงเวลาปัจจุบัน">
        {(Object.keys(periodNames) as Period[]).map(p => (
          <button key={p} className={current && period === p ? "on" : ""} aria-pressed={current && period === p}
            onClick={() => select(p, today)}>
            {p === "day" ? "วันนี้" : periodNames[p] + "นี้"}
          </button>
        ))}
      </div>
    </section>
  );
}

function Kpis({
  home,
  today,
  period,
  day,
  navigate,
  sampleRows,
  refreshKey,
}: {
  home: HomeData;
  today: string;
  period: Period;
  /** Any day of the period to show (the day picked on the calendar). */
  day: string;
  navigate: Navigate;
  /** Sample mode: these rows instead of GET /home/finance. */
  sampleRows?: HomeData["finance"];
  refreshKey: number;
}) {
  const sample = useSample(),
    w = useMemo(() => periodWindow(period, day, today), [period, day, today]),
    [fetched, setFetched] = useState<{ key: string; rows: HomeData["finance"] } | null>(null),
    key = w.prevFrom + "|" + w.to;
  useEffect(() => {
    if (sampleRows) return;
    let live = true;
    api(`/home/finance?from=${w.prevFrom}&to=${w.to}`)
      .then((rows: HomeData["finance"]) => live && setFetched({ key, rows }))
      .catch(() => live && setFetched({ key, rows: [] }));
    return () => {
      live = false;
    };
  }, [key, w.prevFrom, w.to, sampleRows, refreshKey]);
  const rows = sampleRows || fetched?.rows || [],
    loading = !sampleRows && fetched?.key !== key,
    f = useMemo(() => financeKpis(rows, period, w), [rows, period, w]);
  // Tasks due in the period (or created in it when they have no due date).
  const due = (t: Entity) => String(t.data.dueDate || t.created_at.slice(0, 10)),
    inPeriod = home.tasks.filter((t) => due(t) >= w.from && due(t) <= w.to),
    open = inPeriod.filter((t) => t.data.status !== "done"),
    late = open.filter((t) => t.data.dueDate && String(t.data.dueDate) < today).length,
    done = inPeriod.length - open.length,
    name = periodNames[period],
    thisName = w.running ? (period === "day" ? "วันนี้" : name + "นี้") : name + "ที่เลือก",
    noPrev = `ไม่มียอด${name}ก่อนหน้าให้เทียบ`,
    spark = (k: "sales" | "cost" | "expense" | "profit" | "margin") => f.series?.[k];
  const baht = (n: number) => (n < 0 ? "-฿" : "฿") + money(Math.abs(Math.round(n)));
  const marginPill = (
    <span className="hd-kpi-margin-line">
      <Percent size={12} /> อัตรากำไร <b>{f.margin.toFixed(1)}%</b>
      {f.change.margin && (
        <span className={f.change.margin.good ? "good" : "bad"}>({(f.change.margin.up ? "+" : "-") + f.change.margin.text})</span>
      )}
    </span>
  );
  // ต้นทุน first, then sales, running costs and profit (with its margin); tasks below.
  const pillOf = (c: Kpi["change"]): Kpi["pill"] =>
    c ? { text: c.text, tone: c.good ? "good" : "bad", arrow: c.up ? "up" : "down" } : { text: "ไม่มีข้อมูลเทียบ", tone: "none" };
  const share = (n: number) => (inPeriod.length ? (n / inPeriod.length) * 100 : 0);
  // ต้นทุน first, then sales, running costs and profit (with its margin); tasks below.
  const cards: Kpi[] = [
    { key: "cost", label: "ต้นทุน", value: baht(f.cur.cost), icon: Coins, color: "#f97316", change: f.change.cost, note: f.change.cost ? undefined : noPrev, spark: spark("cost"), view: "expenses", pill: pillOf(f.change.cost) },
    { key: "sales", label: "ยอดขาย", value: baht(f.cur.sales), icon: ChartColumn, color: "#3b82f6", change: f.change.sales, note: f.change.sales ? undefined : noPrev, spark: spark("sales"), view: "sales", pill: pillOf(f.change.sales) },
    { key: "expense", label: "ค่าใช้จ่าย", value: baht(f.cur.expense), icon: Receipt, color: "#e11d48", change: f.change.expense, note: f.change.expense ? undefined : noPrev, spark: spark("expense"), view: "expenses", pill: pillOf(f.change.expense) },
    { key: "profit", label: f.profit < 0 ? "ขาดทุน" : "กำไร / ขาดทุน", value: baht(f.profit), icon: Target, color: "#16a34a", change: f.change.profit, side: marginPill, spark: spark("profit"), view: "reports", pill: { text: "กำไร " + f.margin.toFixed(1) + "%", tone: f.margin < 0 ? "bad" : "good" } },
    { key: "tasks", label: "งานทั้งหมด", value: inPeriod.length + " งาน", icon: ListChecks, color: "#0ea5e9", note: `เสร็จแล้ว ${done} งาน`, view: "tasks", ring: share(done) },
    { key: "open", label: "งานคงค้าง", value: open.length + " งาน", icon: Hourglass, color: "#db2777", note: late ? <span className="bad">เลยกำหนด {late} งาน</span> : "ไม่มีงานเลยกำหนด", view: "tasks", ring: share(open.length) },
  ];
  const compare = w.running ? `เทียบช่วงเดียวกันของ${name}ก่อน` : `เทียบกับ${name}ก่อนหน้า`,
    range = periodText(period, w.from, w.to);
  return (
    <div className={"hd-kpis" + (sample ? " sample" : "") + (loading ? " loading" : "")} aria-busy={loading}>
      {sample && <span className="sample-badge hd-sample-badge hd-kpis-badge">ตัวอย่าง</span>}
      {cards.map((k) => (
        <button
          key={k.key}
          className={"hd-card hd-kc hd-kc-" + k.key}
          style={{ "--c": k.color } as React.CSSProperties}
          onClick={() => navigate(k.view)}
          title={`${range} · ${compare}`}
        >
          <span className="hd-kc-top">
            <span className="hd-kc-ic">
              <k.icon size={16} />
            </span>
            <span className="hd-kc-label">{k.label}</span>
            {k.change && (
              <span className={"hd-kc-chg " + (k.change.good ? "good" : "bad")}>
                {k.change.up ? "▲" : "▼"} {k.change.text}
              </span>
            )}
          </span>
          <span className="hd-kc-mid">
            <strong className="hd-kc-value" style={{ "--len": k.value.length } as React.CSSProperties}>{k.value}</strong>
            {k.side || (k.spark && <Spark values={k.spark} color={k.color} />)}
          </span>
          {k.note && <span className="hd-kc-note">{k.note}</span>}
          {/* phones and tablets only (hidden on computers): glass pill, smooth sparkline or progress ring */}
          {k.pill && (
            <span className={"hd-kc-pill " + k.pill.tone}>
              {k.pill.arrow === "up" ? "▲ " : k.pill.arrow === "down" ? "▼ " : ""}
              {k.pill.text}
            </span>
          )}
          {k.ring != null ? <MiniRing pct={k.ring} /> : <MiniSpark values={k.spark} id={k.key} />}
        </button>
      ))}
      <ClockCard label={"ยอด" + thisName} range={range} compare={compare} />
    </div>
  );
}

/** Big Bangkok clock, the period the cards show, and baht rates for USD / EUR / CNY. */
const fxList = [
  { code: "USD", sign: "$", name: "ดอลลาร์สหรัฐ" },
  { code: "EUR", sign: "€", name: "ยูโร" },
  { code: "CNY", sign: "¥", name: "หยวนจีน" },
] as const;
function ClockCard({ label, range, compare }: { label?: string; range?: string; compare?: string }) {
  const [now, setNow] = useState<Date | null>(null),
    [rates, setRates] = useState<Record<string, number | null>>({});
  useEffect(() => {
    // Last rates seen, shown at once while fresh ones load.
    try {
      const last = JSON.parse(localStorage.getItem("ef_fx_last") || "null");
      if (last && typeof last === "object") setRates((r) => (Object.keys(r).length ? r : last));
    } catch {}
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    let live = true;
    const load = () =>
      Promise.all(
        fxList.map((c) =>
          api("/fx?currency=" + c.code)
            .then((r: { rate: number }) => [c.code, r.rate] as const)
            .catch(() => [c.code, null] as const),
        ),
      ).then((list) => {
        if (!live) return;
        const got = Object.fromEntries(list);
        setRates(got);
        try {
          if (list.every(([, v]) => v != null)) localStorage.setItem("ef_fx_last", JSON.stringify(got));
        } catch {}
      });
    load();
    const t = setInterval(load, 30 * 60 * 1000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  const part = (o: Intl.DateTimeFormatOptions) => (now ? now.toLocaleString("en-GB", { ...o, timeZone: BKK }) : "--");
  return (
    <div className="hd-card hd-clockcard" role="group" aria-label="เวลาและอัตราแลกเปลี่ยน">
      <i className="hd-clockcard-glow" aria-hidden />
      <div className="hd-clock">
        <span className="hd-clock-time" suppressHydrationWarning>
          {part({ hour: "2-digit", hour12: false })}
          <i>:</i>
          {part({ minute: "2-digit" }).padStart(2, "0")}
          <small>{part({ second: "2-digit" }).padStart(2, "0")}</small>
        </span>
        <span className="hd-clock-sub">
          <span className="hd-clock-date">
            {now ? now.toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: BKK }) : ""}
          </span>
          {label && (
            <span className="hd-clock-period" title={compare + " · เปลี่ยนได้ที่ปฏิทิน"}>
              <CalendarDays size={12} /> {label}: <b>{range}</b>
            </span>
          )}
        </span>
      </div>
      <div className="hd-fx">
        <span className="hd-fx-head">อัตราแลกเปลี่ยน (บาท)</span>
        {fxList.map((c) => (
          <span key={c.code} className="hd-fx-row" title={c.name}>
            <i>{c.sign}</i>
            <b>{c.code}</b>
            <span>{rates[c.code] == null ? (c.code in rates ? "—" : "…") : "฿" + rates[c.code]!.toFixed(2)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------- calendar + today's agenda ---------- */
const agendaIcons: Record<string, LucideIcon> = { events: CalendarDays, tasks: ListTodo, deals: Handshake, projects: Layers };
function CalendarCard({
  ctx,
  today,
  navigate,
  notify,
  onAdded,
  refreshKey,
  sampleEntries,
  period,
  setPeriod,
  selected,
  setSelected,
  periods = true,
}: {
  ctx: Context;
  today: string;
  navigate: Navigate;
  notify: (s: string) => void;
  onAdded: () => void;
  /** Show the วัน / สัปดาห์ / เดือน / ปี switch for the overview cards (not in the personal home). */
  periods?: boolean;
  refreshKey: number;
  /** Sample mode: show these instead of GET /calendar. */
  sampleEntries?: Entity[];
  /** Period the overview cards total, around the selected day. */
  period: Period;
  setPeriod: (p: Period) => void;
  selected: string;
  setSelected: (d: string) => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const mode = params.get("planner");
  const planner = mode === "month" || mode === "year" || mode === "bars" ? mode : null;
  const day = params.get("day") || "";
  const eventId = planner && params.get("events");
  const taskId = planner && params.get("tasks");
  const recordPath = eventId ? "events?record=" + encodeURIComponent(eventId)
    : taskId ? "tasks?record=" + encodeURIComponent(taskId) : "";
  const initialDay = /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day ? day : undefined;
  const [month, setMonth] = useState(selected.slice(0, 7)),
    [realEntries, setEntries] = useState<Entity[]>([]),
    [adding, setAdding] = useState(false),
    [planYear, setPlanYear] = useState(false),
    [reading, setReading] = useState<Entity | null>(null),
    entries = sampleEntries || realEntries;
  // Keep the calendar in step when the mobile overview changes the selected date.
  useEffect(() => { setMonth(selected.slice(0, 7)); }, [selected]);
  useEffect(() => {
    let live = true;
    if (sampleEntries) return;
    api("/calendar?month=" + month)
      .then((rows) => live && setEntries(rows))
      .catch(() => live && setEntries([]));
    return () => {
      live = false;
    };
  }, [month, refreshKey, sampleEntries]);
  const [y, m] = month.split("-").map(Number),
    first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(),
    days = monthDays(month),
    on = (day: string) =>
      entries.filter((e) => {
        const [start, end] = entrySpan(e);
        return start && start <= day && day <= end;
      }),
    agenda = on(selected).sort((a, b) => (entryTime(a) || "99").localeCompare(entryTime(b) || "99")),
    range = periodRange(period, selected),
    // Moving the month moves a month / year view with it (to today in the current month, else the 1st).
    goMonth = (n: number) => {
      const next = shiftMonth(month, n);
      setMonth(next);
      if (period === "month" || period === "year") setSelected(next === today.slice(0, 7) ? today : next + "-01");
    };
  return (
    <section className="hd-card hd-cal">
      <div className="hd-cal-head">
        <strong>
          {thai(month + "-01", { month: "long", year: "numeric" })}
          <SampleBadge />
        </strong>
        <div>
          <button className="hd-round" aria-label="เดือนก่อนหน้า" onClick={() => goMonth(-1)}>
            <ChevronLeft size={16} />
          </button>
          <button className="hd-round" aria-label="เดือนถัดไป" onClick={() => goMonth(1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      {periods && (
        <>
          <div className="hd-period" role="group" aria-label="ดูยอดการ์ดภาพรวมแบบ">
            {(Object.keys(periodNames) as Period[]).map((p) => (
              <button key={p} className={period === p ? "on" : ""} aria-pressed={period === p} onClick={() => setPeriod(p)}>
                ราย{periodNames[p]}
              </button>
            ))}
          </div>
          <p className="hd-period-range">
            ยอดในการ์ด: <b>{periodText(period, range.from, range.to)}</b>
          </p>
        </>
      )}
      <div className="hd-cal-grid">
        {weekdays.map((d) => (
          <span className="hd-cal-dow" key={d}>
            {d}
          </span>
        ))}
        {Array.from({ length: first }, (_, i) => (
          <span key={"blank" + i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, "0")}`,
            busy = on(day).length > 0;
          return (
            <button
              key={day}
              className={
                "hd-cal-day" +
                (day === today ? " today" : "") +
                (day === selected ? " selected" : "") +
                (periods && (period === "week" || period === "day") && day >= range.from && day <= range.to ? " in-range" : "")
              }
              onClick={() => setSelected(day)}
              aria-label={thai(day, { day: "numeric", month: "long" }) + (busy ? ` มี ${on(day).length} รายการ` : "")}
            >
              {i + 1}
              {busy && <i />}
            </button>
          );
        })}
      </div>
      <div className="hd-cal-legend">
        <span>
          <i className="dot" />
          มีกิจกรรม / งาน
        </span>
        <span>
          <i className="ring" />
          วันนี้
        </span>
      </div>
      <button className="hd-planyear" onClick={() => setPlanYear(true)} title="ดูและวางแผนทั้ง 12 เดือน">
        <CalendarDays size={16} /> PlanYear <small>วางแผนทั้งปี</small>
      </button>
      <div className="hd-agenda">
        <div className="hd-agenda-head">
          <strong>
            {selected === today ? "วันนี้ - " : ""}
            {thai(selected, { day: "numeric", month: "short", year: "numeric" })}
          </strong>
          <small>{agenda.length} รายการ</small>
        </div>
        <ul className="hd-agenda-list">
          {agenda.slice(0, 6).map((e) => {
            const Icon = agendaIcons[e.kind] || CalendarDays;
            return (
              <li key={e.id}>
                <button onClick={() => e.kind === "events" && !sampleEntries ? setReading(e) : navigate(e.kind === "events" ? "calendar" : e.kind)}>
                  <span className="hd-agenda-time">{entryTime(e) || kindLabels[e.kind] || "ทั้งวัน"}</span>
                  <Icon size={15} className={"hd-agenda-icon " + e.kind} />
                  <span className="hd-agenda-title">{String(e.data.name)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {!agenda.length && <p className="hd-empty">ไม่มีกำหนดการ</p>}
        {agenda.length > 6 && (
          <button className="hd-link" onClick={() => navigate("calendar")}>
            ดูอีก {agenda.length - 6} รายการในปฏิทิน
          </button>
        )}
        <button className="hd-add" onClick={() => setAdding(true)} disabled={ctx.member.role === "viewer" || !!sampleEntries}>
          <Plus size={15} />
          เพิ่มกิจกรรม
        </button>
      </div>
      {/* Rendered on the page itself: on phones the calendar sits in the side drawer, whose slide would
          otherwise keep PlanYear to the drawer's width instead of the whole screen. */}
      {(planYear || (planner && typeof document !== "undefined")) &&
        createPortal(
          <PlanYear key={planner + day + recordPath} ctx={ctx} today={today} sampleEntries={recordPath ? undefined : sampleEntries}
            recordPath={recordPath}
            initialView={planner || "month"} initialDay={planner ? initialDay : undefined}
            onClose={() => {
              setPlanYear(false);
              if (planner) router.replace("/workspace/dashboard", { scroll: false });
            }} onAdded={onAdded} />,
          document.body,
        )}
      {reading && <EventReader event={reading} close={() => setReading(null)} />}
      {adding && !sampleEntries && (
        <EventModal
          ctx={ctx}
          day={selected}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            notify("เพิ่มกิจกรรมแล้ว");
            onAdded();
          }}
        />
      )}
    </section>
  );
}
/* ---------- diary ---------- */
function Notebook() {
  return (
    <svg className="hd-notebook" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id="hd-nb" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b18cff" />
          <stop offset="1" stopColor="#6d43e0" />
        </linearGradient>
      </defs>
      <path d="M70 26c10-20 30-22 38-18-4 12-18 24-38 18z" fill="#7bc77e" />
      <path d="M62 30c-2-18 10-28 18-30 2 12-6 26-18 30z" fill="#9ad68f" />
      <rect x="30" y="28" width="62" height="80" rx="9" transform="rotate(-10 61 68)" fill="#e9defe" />
      <rect x="26" y="26" width="62" height="80" rx="9" transform="rotate(-10 57 66)" fill="url(#hd-nb)" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <circle key={i} cx={26 + i * 0.4} cy={36 + i * 12} r="3" transform="rotate(-10 57 66)" fill="#fff" opacity="0.85" />
      ))}
      <text x="60" y="62" transform="rotate(-10 57 66)" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff" opacity="0.9">
        EliteFlow
      </text>
    </svg>
  );
}
function Diary({
  today,
  extra,
  notify,
  reload,
}: {
  today: string;
  extra: HomeExtra | null;
  notify: (s: string) => void;
  reload: () => Promise<unknown>;
}) {
  const [day, setDay] = useState(today),
    [menu, setMenu] = useState(false),
    [editing, setEditing] = useState(false),
    [local, setLocal] = useState<UserNote | null | undefined>(undefined),
    sample = useSample();
  const stored = extra?.notes.find((n) => n.day === day) || null,
    note = local !== undefined ? local : stored;
  useEffect(() => setLocal(undefined), [extra, day]);
  async function save(body: string, items: NoteItem[]) {
    if (sample) return;
    await api("/home/notes", { method: "PUT", body: { day, body, items } });
    await reload();
  }
  async function toggle(i: number) {
    if (!note || sample) return;
    const items = note.items.map((it, j) => (j === i ? { ...it, done: !it.done } : it));
    setLocal({ ...note, items });
    try {
      await save(note.body, items);
    } catch (e) {
      setLocal(undefined);
      notify((e as Error).message);
    }
  }
  async function remove() {
    setMenu(false);
    if (!note || sample || !confirm("ลบบันทึกของวันนี้?")) return;
    try {
      await api("/home/notes/" + day, { method: "DELETE" });
      await reload();
      notify("ลบบันทึกแล้ว");
    } catch (e) {
      notify((e as Error).message);
    }
  }
  const done = note?.items.filter((i) => i.done).length || 0;
  return (
    <section className="hd-card hd-diary" id="hd-diary">
      <div className="hd-head">
        <h2>
          <NotebookPen size={18} className="hd-head-icon" />
          ไดอารี่ของฉัน <span aria-hidden="true">✨</span>
          <SampleBadge />
        </h2>
        <div className="hd-head-actions">
          <button className="hd-pill-btn" onClick={() => setEditing(true)} disabled={sample}>
            <Plus size={14} />
            เขียนบันทึก
          </button>
          <div className="hd-menu-wrap">
            <button className="hd-round" aria-label="ตัวเลือกไดอารี่" aria-expanded={menu} onClick={() => setMenu(!menu)} disabled={sample}>
              <Ellipsis size={16} />
            </button>
            {menu && (
              <div className="hd-menu" role="menu">
                <small>บันทึกย้อนหลัง</small>
                <button role="menuitem" className={day === today ? "active" : ""} onClick={() => (setDay(today), setMenu(false))}>
                  วันนี้
                </button>
                {(extra?.notes || [])
                  .filter((n) => n.day !== today)
                  .slice(0, 8)
                  .map((n) => (
                    <button
                      role="menuitem"
                      key={n.day}
                      className={day === n.day ? "active" : ""}
                      onClick={() => (setDay(n.day), setMenu(false))}
                    >
                      {thai(n.day, { weekday: "short", day: "numeric", month: "short" })}
                    </button>
                  ))}
                {note && (
                  <button role="menuitem" className="danger" onClick={remove}>
                    <Trash2 size={13} />
                    ลบบันทึกนี้
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="hd-diary-body">
        <div className="hd-date-badge">
          <strong>{Number(day.slice(8))}</strong>
          <small>{thai(day, { month: "short" })}</small>
        </div>
        <div className="hd-diary-note">
          <h3>
            {day === today ? "บันทึกวันนี้" : "บันทึก " + thai(day, { day: "numeric", month: "short" })}{" "}
            <span aria-hidden="true">✏️</span>
            {note && note.items.length > 0 && (
              <small>
                {done}/{note.items.length} เสร็จ
              </small>
            )}
          </h3>
          {!extra ? (
            <Loading />
          ) : note ? (
            <>
              {note.body && <p className="hd-diary-text">{note.body}</p>}
              <ul className="hd-check">
                {note.items.map((it, i) => (
                  <li key={i}>
                    <label className={it.done ? "done" : ""}>
                      <input type="checkbox" checked={it.done} onChange={() => toggle(i)} disabled={sample} />
                      <span>{it.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
              {!sample && (
                <button className="hd-link" onClick={() => setEditing(true)}>
                  <Pencil size={12} />
                  แก้ไขบันทึก
                </button>
              )}
            </>
          ) : (
            <p className="hd-empty">
              ยังไม่มีบันทึก — จดสิ่งที่ต้องทำและเรื่องสำคัญของวันไว้ที่นี่ (เห็นเฉพาะคุณ)
            </p>
          )}
        </div>
        <Notebook />
      </div>
      {editing && !sample && (
        <NoteEditor
          day={day}
          note={note}
          onClose={() => setEditing(false)}
          onSave={async (body, items) => {
            await save(body, items);
            setEditing(false);
            notify("บันทึกไดอารี่แล้ว");
          }}
        />
      )}
    </section>
  );
}
function NoteEditor({
  day,
  note,
  onClose,
  onSave,
}: {
  day: string;
  note: UserNote | null;
  onClose: () => void;
  onSave: (body: string, items: NoteItem[]) => Promise<void>;
}) {
  const [body, setBody] = useState(note?.body || ""),
    [items, setItems] = useState<NoteItem[]>(note?.items.length ? note.items : [{ text: "", done: false }]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const set = (i: number, patch: Partial<NoteItem>) => setItems((s) => s.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSave(body, items.filter((i) => i.text.trim()));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  const filled = items.filter((i) => i.text.trim()),
    doneCount = filled.filter((i) => i.done).length;
  return (
    <Modal title={"บันทึก " + thai(day, { weekday: "long", day: "numeric", month: "long" })} onClose={onClose}>
      <form onSubmit={submit} className="hd-editor">
        <div className="hd-ed-banner">
          <span className="hd-ed-date">
            <b>{thai(day, { day: "numeric" })}</b>
            <small>{thai(day, { month: "short" })}</small>
          </span>
          <span>
            <b>{thai(day, { weekday: "long" })}</b>
            <small>
              <Lock size={12} /> จดเรื่องสำคัญและสิ่งที่ต้องทำของวันนี้ · เห็นเฉพาะคุณ
            </small>
          </span>
        </div>
        <fieldset disabled={busy}>
          <label className="hd-ed-note">
            <span className="hd-ed-title">
              <i className="t-amber">
                <NotebookPen size={15} />
              </i>
              บันทึกของวันนี้
              <small>{body.length}/4000</small>
            </span>
            <textarea rows={4} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="วันนี้มีอะไรสำคัญบ้าง… เช่น นัดลูกค้า เรื่องที่ต้องติดตาม" />
          </label>
          <div className="hd-editor-items">
            <span className="hd-ed-title">
              <i className="t-green">
                <ListChecks size={15} />
              </i>
              รายการที่ต้องทำ
              {filled.length > 0 && (
                <small className="hd-ed-count">
                  เสร็จ {doneCount}/{filled.length}
                </small>
              )}
            </span>
            {filled.length > 0 && (
              <i className="hd-ed-progress" aria-hidden>
                <b style={{ width: (doneCount / filled.length) * 100 + "%" }} />
              </i>
            )}
            {items.map((it, i) => (
              <div className={"hd-editor-item" + (it.done ? " done" : "")} key={i}>
                <label className="hd-ed-check">
                  <input type="checkbox" checked={it.done} onChange={(e) => set(i, { done: e.target.checked })} aria-label="ทำเสร็จแล้ว" />
                  <Check size={13} />
                </label>
                <input
                  value={it.text}
                  maxLength={200}
                  placeholder={"รายการที่ " + (i + 1)}
                  onChange={(e) => set(i, { text: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (items.length < 30) setItems((s) => [...s.slice(0, i + 1), { text: "", done: false }, ...s.slice(i + 1)]);
                    }
                  }}
                />
                <button type="button" className="hd-round" aria-label="ลบรายการ" onClick={() => setItems((s) => s.filter((_, j) => j !== i))}>
                  <X size={14} />
                </button>
              </div>
            ))}
            {items.length < 30 && (
              <button type="button" className="hd-ed-add" onClick={() => setItems((s) => [...s, { text: "", done: false }])}>
                <Plus size={15} />
                เพิ่มรายการ <small>(กด Enter ในช่องก็เพิ่มได้)</small>
              </button>
            )}
          </div>
        </fieldset>
        <p role="alert" className="form-error">
          {error}
        </p>
        <div className="modal-footer">
          <button type="button" className="secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button className="primary" disabled={busy}>
            <Check size={15} />
            {busy ? "กำลังบันทึก…" : "บันทึก"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- sales overview ---------- */
type Period = "day" | "week" | "month" | "year";
function buckets(period: Period, today: string) {
  if (period === "day")
    return Array.from({ length: 14 }, (_, i) => {
      const d = addDays(today, i - 13);
      return { label: String(Number(d.slice(8))), from: d, to: d };
    });
  if (period === "week") {
    // This week, Sunday to Saturday.
    const start = addDays(today, -new Date(today + "T00:00:00Z").getUTCDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      return { label: weekdays[i] + ".", from: d, to: d };
    });
  }
  if (period === "month") {
    // Every day of this month.
    const start = today.slice(0, 8) + "01";
    return Array.from({ length: monthDays(today.slice(0, 7)) }, (_, i) => {
      const d = addDays(start, i);
      return { label: String(i + 1), from: d, to: d };
    });
  }
  const year = today.slice(0, 4);
  return Array.from({ length: 12 }, (_, i) => {
    const mm = String(i + 1).padStart(2, "0");
    return {
      label: thai(`${year}-${mm}-01`, { month: "short" }),
      from: `${year}-${mm}-01`,
      to: `${year}-${mm}-${monthDays(`${year}-${mm}`)}`,
    };
  });
}
function SalesCard({ today, home }: { today: string; home: HomeData }) {
  const [period, setPeriod] = useState<Period>("month"),
    [mode, setMode] = useState<"branch" | "project">("branch"),
    [project, setProject] = useState("all");
  const view = useMemo(() => {
    const rows = home.finance.filter((r) => mode === "branch" || project === "all" || r.projectId === project),
      sum = (from: string, to: string, kind: string) =>
        rows.filter((r) => r.kind === kind && r.date >= from && r.date <= to).reduce((n, r) => n + r.amount, 0),
      bs = buckets(period, today),
      start = bs[0].from,
      end = bs[bs.length - 1].to,
      // Days of the range that have happened (to today) and the run rate per day so far.
      upto = end < today ? end : today,
      elapsed = upto < start ? 0 : dayDiff(upto, start) + 1,
      soFar = { sales: sum(start, upto, "sales"), cost: sum(start, upto, "expenses") },
      perDay = { sales: elapsed ? soFar.sales / elapsed : 0, cost: elapsed ? soFar.cost / elapsed : 0 };
    const groups = bs.map((b) => {
      const sales = sum(b.from, b.to, "sales"),
        cost = sum(b.from, b.to, "expenses"),
        // A bucket entirely after today is forecast at the run rate; one running today gets the rest of its days.
        aheadDays = b.to <= today ? 0 : dayDiff(b.to, b.from < today ? today : addDays(b.from, -1)),
        fSales = sales + perDay.sales * aheadDays,
        fCost = cost + perDay.cost * aheadDays;
      const expected = b.from > today || b.to >= today ? fSales : perDay.sales * (dayDiff(b.to, b.from) + 1);
      return { ...b, sales, cost, profit: sales - cost, future: b.from > today, fSales, fCost, fProfit: fSales - fCost, expected };
    });
    const total = { sales: sum(start, end, "sales"), cost: sum(start, end, "expenses") },
      ahead = end > today && elapsed > 0,
      forecast = ahead ? { sales: groups.reduce((n, g) => n + g.fSales, 0), cost: groups.reduce((n, g) => n + g.fCost, 0) } : null;
    return {
      groups,
      total: { ...total, profit: total.sales - total.cost },
      forecast: forecast && { ...forecast, profit: forecast.sales - forecast.cost },
      empty: groups.every((g) => !g.sales && !g.cost),
      max: niceMax(Math.max(0, ...groups.flatMap((g) => [g.sales, g.cost, g.future ? Math.max(g.fSales, g.fCost) : 0]))),
      hasRate: elapsed > 0,
    };
  }, [home, period, project, mode, today]);
  const signed = (n: number) => (n < 0 ? "-฿" : "+฿") + money(Math.abs(Math.round(n)));
  return (
    <section className="hd-card hd-sales">
      <div className="hd-head">
        <h2>
          <ChartColumn size={18} className="hd-head-icon" />
          ภาพรวมยอดขาย
          <SampleBadge />
        </h2>
      </div>
      <div className="hd-sales-controls">
        <div className="hd-toggle" role="tablist" aria-label="มุมมอง">
          <button role="tab" aria-selected={mode === "branch"} className={mode === "branch" ? "active" : ""} onClick={() => setMode("branch")}>
            <Store size={14} />
            สาขา
          </button>
          <button role="tab" aria-selected={mode === "project"} className={mode === "project" ? "active" : ""} onClick={() => setMode("project")}>
            <Layers size={14} />
            โปรเจกต์
          </button>
        </div>
        {mode === "branch" ? (
          <select className="hd-select" value="all" disabled aria-label="สาขา">
            <option value="all">ทุกสาขา</option>
          </select>
        ) : (
          <select className="hd-select" value={project} onChange={(e) => setProject(e.target.value)} aria-label="โปรเจกต์">
            <option value="all">ทุกโปรเจกต์</option>
            {home.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <div className="hd-periods" role="tablist" aria-label="ช่วงเวลา">
          {(
            [
              ["day", "รายวัน"],
              ["month", "รายเดือน"],
              ["year", "รายปี"],
            ] as [Period, string][]
          ).map(([key, label]) => (
            <button key={key} role="tab" aria-selected={period === key} className={period === key ? "active" : ""} onClick={() => setPeriod(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={"hd-chart" + (view.empty ? " empty" : "") + (view.groups.length > 16 ? " dense" : "")}>
        {view.empty && <p className="hd-chart-empty">ยังไม่มียอดขายหรือค่าใช้จ่ายที่ยืนยันในช่วงนี้</p>}
        <div className="hd-axis">
          <span>{compact(view.max)}</span>
          <span>{compact(view.max / 2)}</span>
          <span>0</span>
        </div>
        <div className="hd-bars">
          {view.groups.map((g, n) => {
            const elapsedAny = view.hasRate;
            // One bar per period: expenses (orange) topped by profit (green) up to the sales line, or by the loss (red) above it.
            const fc = g.future,
              sales = fc ? g.fSales : g.sales,
              cost = fc ? g.fCost : g.cost,
              top = Math.max(sales, cost),
              pct = (n: number) => (n / view.max) * 100 + "%",
              profit = sales - cost,
              edge = n >= view.groups.length / 2 ? " right" : " left";
            return (
              <div className={"hd-group" + (fc ? " forecast" : "")} key={g.from} tabIndex={0}>
                {(sales > 0 || cost > 0) && (
                  <div className={"hd-tip" + edge} role="tooltip">
                    <b className="hd-tip-head">
                      {g.from === g.to ? thai(g.from, { day: "numeric", month: "short", year: "numeric" }) : g.label}
                      {fc && <em>คาดการณ์</em>}
                    </b>
                    {elapsedAny && (
                      <span className="fc" title="ยอดขายเฉลี่ยต่อวันของช่วงนี้ × จำนวนวันของแท่งนี้">
                        <i />
                        Forecast ยอดขาย<b>฿{money(Math.round(g.expected))}</b>
                      </span>
                    )}
                    <span className="sales">
                      <i />
                      ยอดขาย<b>฿{money(Math.round(g.sales))}</b>
                    </span>
                    <span className="cost">
                      <i />
                      ค่าใช้จ่าย<b>฿{money(Math.round(cost))}</b>
                    </span>
                    <span className={profit < 0 ? "loss" : "profit"}>
                      <i />
                      {profit < 0 ? "ขาดทุน" : "กำไร"}
                      <b>{signed(profit)}</b>
                    </span>
                  </div>
                )}
                <div className="hd-stack-wrap">
                  {top > 0 && (
                    <span className={"hd-stack-val " + (profit < 0 ? "neg" : "pos")} style={{ bottom: pct(top) }}>
                      {(profit < 0 ? "-" : "+") + compact(Math.abs(profit))}
                    </span>
                  )}
                  <div className="hd-stack" style={{ height: pct(top) }}>
                    {profit < 0 && <i className="loss" style={{ flexGrow: -profit }} />}
                    {profit > 0 && <i className="profit" style={{ flexGrow: profit }} />}
                    {Math.min(sales, cost) > 0 && <i className="cost" style={{ flexGrow: Math.min(sales, cost) }} />}
                  </div>
                </div>
                <small>{g.label}</small>
              </div>
            );
          })}
        </div>
      </div>
      <div className="hd-legend">
        <span>
          <i className="cost" />
          ค่าใช้จ่าย
        </span>
        <span>
          <i className="profit" />
          กำไร
        </span>
        <span>
          <i className="loss" />
          ขาดทุน
        </span>
        {view.forecast && (
          <span>
            <i className="fc" />
            คาดการณ์
          </span>
        )}
      </div>
    </section>
  );
}

/* ---------- my work ---------- */
const workIcons: Record<string, LucideIcon> = {
  ingestion: MessageSquareText,
  purchases: ShoppingCart,
  expenses: Receipt,
  leaves: CalendarOff,
  tasks: ListTodo,
};
const priorityChip = {
  urgent: { label: "ด่วน", icon: Flame },
  high: { label: "สำคัญ", icon: Flag },
  normal: { label: "ทั่วไป", icon: Droplet },
};
function WorkStatusCell({ w }: { w: WorkItem }) {
  if (w.status === "approved" || w.status === "rejected") {
    const Icon = w.status === "approved" ? CircleCheck : CircleX;
    return (
      <span className={"hd-status-box " + w.status}>
        <Icon size={18} />
        <span>
          <strong>{w.status === "approved" ? "อนุมัติแล้ว" : "ไม่อนุมัติ"}</strong>
          <small>
            {w.decidedBy ? "โดย " + w.decidedBy : ""}
            {w.decidedAt ? <br /> : null}
            {w.decidedAt ? stamp(w.decidedAt) : ""}
          </small>
        </span>
      </span>
    );
  }
  const s = {
    pending: { label: "รออนุมัติ", icon: Clock },
    review: { label: "รอตรวจสอบ", icon: Search },
    follow: { label: "ติดตาม", icon: History },
  }[w.status];
  return (
    <span className={"hd-status " + w.status}>
      <s.icon size={14} />
      {s.label}
    </span>
  );
}
function MyWork({
  extra,
  filter,
  setFilter,
  navigate,
}: {
  extra: HomeExtra | null;
  filter: "all" | "approve" | "review" | "follow";
  setFilter: (f: "all" | "approve" | "review" | "follow") => void;
  navigate: Navigate;
}) {
  const [more, setMore] = useState(false);
  const rows = (extra?.work || []).filter((w) => filter === "all" || w.group === filter),
    shown = more ? rows : rows.slice(0, 6);
  const pills: ["all" | "approve" | "review" | "follow", string, number][] = [
    ["all", "ทั้งหมด", extra?.counts.all || 0],
    ["approve", "รออนุมัติ", extra?.counts.approve || 0],
    ["review", "รอตรวจสอบ", extra?.counts.review || 0],
    ["follow", "ติดตาม", extra?.counts.follow || 0],
  ];
  return (
    <section className="hd-card hd-work" id="hd-work">
      <div className="hd-head">
        <h2>
          <ClipboardCheck size={18} className="hd-head-icon" />
          งานของฉัน <span className="hd-head-sub">(รายการที่ต้องอนุมัติ / ติดตาม)</span>
          <SampleBadge />
        </h2>
        <div className="hd-pills" role="tablist">
          {pills.map(([key, label, n]) => (
            <button
              key={key}
              role="tab"
              aria-selected={filter === key}
              className={"hd-pill " + key + (filter === key ? " active" : "")}
              onClick={() => (setFilter(key), setMore(false))}
            >
              {label} ({n})
            </button>
          ))}
        </div>
      </div>
      {!extra ? (
        <Loading />
      ) : rows.length ? (
        <ul className="hd-work-list">
          {shown.map((w) => {
            const Icon = w.source === "tasks" && w.group === "review" ? ClipboardCheck : workIcons[w.source] || FileText,
              p = priorityChip[w.priority];
            return (
              <li key={w.source + w.id}>
                <button className="hd-work-row" onClick={() => navigate(w.view)}>
                  <span className={"hd-work-icon " + w.source}>
                    <Icon size={18} />
                  </span>
                  <span className="hd-work-title">
                    <strong>{w.title}</strong>
                    <small>{w.sub}</small>
                  </span>
                  <span className="hd-work-who">
                    <span className="hd-mini-avatar" style={{ background: toneOf(w.requester) }}>
                      {initial(w.requester)}
                    </span>
                    <span>
                      <strong>
                        {w.requester}
                        {w.department ? ` (${deptLabels[w.department] || w.department})` : ""}
                      </strong>
                      <small>
                        <CalendarDays size={12} /> ส่งมา {stamp(w.at)}
                      </small>
                    </span>
                  </span>
                  <span className={"hd-prio " + w.priority}>
                    <p.icon size={13} />
                    {p.label}
                  </span>
                  <WorkStatusCell w={w} />
                  <ChevronRight size={16} className="hd-chev" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="hd-empty hd-work-empty">
          <CircleCheck size={18} />
          ไม่มีรายการค้างในตัวกรองนี้
        </p>
      )}
      {rows.length > 6 && (
        <button className="hd-link hd-work-more" onClick={() => setMore(!more)}>
          {more ? "ย่อรายการ" : `ดูทั้งหมด (${rows.length})`}
        </button>
      )}
    </section>
  );
}

/* ---------- alerts ---------- */
function Alerts({
  today,
  tomorrow,
  summary,
  tasks,
  upcoming,
  approvals,
  navigate,
  showWork,
}: {
  today: string;
  tomorrow: string;
  summary: Summary;
  tasks: Entity[];
  upcoming: Entity[];
  approvals: number;
  navigate: Navigate;
  showWork: (f: "approve") => void;
}) {
  const open = tasks.filter((t) => t.data.status !== "done" && t.data.dueDate),
    overdue = open.filter((t) => String(t.data.dueDate) < today),
    soon = open.filter((t) => {
      const diff = dayDiff(String(t.data.dueDate), today);
      return diff >= 0 && diff <= 3;
    }),
    meetings = upcoming.filter((e) => e.kind === "events" && entrySpan(e)[0] === tomorrow);
  const items: { tone: "danger" | "warn" | "info"; icon: LucideIcon; title: string; go: () => void }[] = [
    ...summary.lowStock.slice(0, 3).map((p) => ({
      tone: "danger" as const,
      icon: TriangleAlert,
      title: `สินค้าใกล้หมด: ${String(p.data.name)} (คงเหลือ ${money(p.data.stock)} ชิ้น)`,
      go: () => navigate("products"),
    })),
    ...(approvals ? [{ tone: "warn" as const, icon: CircleAlert, title: `มี ${approvals} งานรอการอนุมัติ`, go: () => showWork("approve") }] : []),
    ...(overdue.length
      ? [{ tone: "danger" as const, icon: TriangleAlert, title: `งานเลยกำหนด ${overdue.length} งาน: ${String(overdue[0].data.name)}`, go: () => navigate("tasks") }]
      : []),
    ...(soon.length ? [{ tone: "warn" as const, icon: Clock, title: `งานครบกำหนดใน 3 วัน ${soon.length} งาน`, go: () => navigate("tasks") }] : []),
    ...meetings.slice(0, 2).map((e) => ({
      tone: "info" as const,
      icon: Info,
      title: `${String(e.data.name)} พรุ่งนี้${entryTime(e) ? " เวลา " + entryTime(e) + " น." : ""}`,
      go: () => navigate("calendar"),
    })),
    ...(summary.pendingDeals
      ? [{ tone: "info" as const, icon: Handshake, title: `ดีลรออนุมัติ ${summary.pendingDeals} รายการ`, go: () => navigate("deals") }]
      : []),
  ];
  return (
    <section className="hd-card hd-alerts">
      <div className="hd-head">
        <h2>
          <Bell size={18} className="hd-head-icon" />
          แจ้งเตือนสำคัญ
          {items.length > 0 && <span className="hd-badge">{items.length}</span>}
          <SampleBadge />
        </h2>
      </div>
      <ul className="hd-alert-list">
        {items.slice(0, 6).map((a) => (
          <li key={a.title}>
            <button className={"hd-alert " + a.tone} onClick={a.go}>
              <a.icon size={16} />
              <span>{a.title}</span>
              <ChevronRight size={15} />
            </button>
          </li>
        ))}
      </ul>
      {!items.length && <p className="hd-empty">ไม่มีเรื่องที่ต้องติดตาม</p>}
    </section>
  );
}

/* ---------- recent activity ---------- */
const activityIcons: Record<Activity["icon"], LucideIcon> = {
  created: UserPlus,
  updated: Layers,
  approved: CircleCheck,
  rejected: CircleX,
};
function ActivityCard({ activity, today, navigate, title = "กิจกรรมล่าสุด" }: { activity: Activity[] | null; today: string; navigate: Navigate; title?: string }) {
  const [all, setAll] = useState(false),
    shown = all ? activity || [] : (activity || []).slice(0, 3);
  return (
    <section className="hd-card hd-activity">
      <div className="hd-head">
        <h2>
          <History size={18} className="hd-head-icon" />
          {title}
          <SampleBadge />
        </h2>
        {(activity?.length || 0) > 3 && (
          <button className="hd-link" onClick={() => setAll(!all)}>
            {all ? "ย่อ" : "ดูทั้งหมด"}
            <ChevronRight size={14} />
          </button>
        )}
      </div>
      {!activity ? (
        <Loading />
      ) : activity.length ? (
        <ol className="hd-timeline">
          {shown.map((a) => {
            const Icon = activityIcons[a.icon],
              day = new Date(a.at).toLocaleDateString("en-CA", { timeZone: BKK });
            return (
              <li key={a.id}>
                <button onClick={() => navigate(a.kind)}>
                  <span className="hd-tl-time">{day === today ? clock(a.at) : thai(day, { day: "numeric", month: "short" })}</span>
                  <span className={"hd-tl-icon " + a.icon}>
                    <Icon size={15} />
                  </span>
                  <span className="hd-tl-text">
                    <strong>{a.text}</strong>
                    <small>
                      {a.by ? "โดย คุณ" + a.by : a.department ? "โดย" + (deptLabels[a.department] || a.department) : ""}
                    </small>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="hd-empty">ยังไม่มีความเคลื่อนไหว</p>
      )}
    </section>
  );
}

/* ---------- monthly goal ---------- */
function TargetArt() {
  return (
    <svg className="hd-target-art" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="58" cy="64" r="46" fill="#ece4ff" />
      <circle cx="58" cy="64" r="36" fill="#fff" />
      <circle cx="58" cy="64" r="28" fill="#b597ff" />
      <circle cx="58" cy="64" r="19" fill="#fff" />
      <circle cx="58" cy="64" r="10" fill="#7c4dff" />
      <path d="M58 64 102 20" stroke="#5b34d6" strokeWidth="4" strokeLinecap="round" />
      <path d="M96 14 110 10 106 24 100 26 94 20z" fill="#f2668b" />
    </svg>
  );
}
function GoalCard({
  today,
  home,
  extra,
  notify,
  reload,
}: {
  today: string;
  home: HomeData | null;
  extra: HomeExtra | null;
  notify: (s: string) => void;
  reload: () => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false),
    [value, setValue] = useState(""),
    [busy, setBusy] = useState(false);
  const month = today.slice(0, 7),
    sales = (home?.finance || [])
      .filter((r) => r.kind === "sales" && r.date.startsWith(month) && r.date <= today)
      .reduce((s, r) => s + r.amount, 0),
    target = extra?.goal?.target || 0,
    pct = target ? Math.min(100, Math.round((sales / target) * 100)) : 0;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!extra?.canSetGoal) return;
    const n = Number(value.replace(/[,\s฿]/g, ""));
    if (!Number.isFinite(n) || n < 0) return notify("ใส่ยอดเป้าหมายเป็นตัวเลข");
    setBusy(true);
    try {
      await api("/home/goal", { method: "PUT", body: { month, target: n } });
      await reload();
      setEditing(false);
      notify("ตั้งเป้าหมายเดือนนี้แล้ว");
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="hd-card hd-goal">
      <div className="hd-head">
        <h2>
          <Target size={18} className="hd-head-icon" />
          เป้าหมายเดือนนี้
          <SampleBadge />
        </h2>
        {extra?.canSetGoal && !editing && (
          <button
            className="hd-round"
            aria-label="ตั้งเป้าหมาย"
            onClick={() => {
              setValue(target ? String(target) : "");
              setEditing(true);
            }}
          >
            <Pencil size={14} />
          </button>
        )}
      </div>
      <div className="hd-goal-body">
        <div className="hd-goal-text">
          <span>ยอดขายรวม · {thai(month + "-01", { month: "long" })}</span>
          {editing ? (
            <form className="hd-goal-form" onSubmit={save}>
              <input
                inputMode="decimal"
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="เช่น 1200000"
                aria-label="ยอดขายเป้าหมาย (บาท)"
              />
              <button className="primary" disabled={busy}>
                <Check size={14} />
              </button>
              <button type="button" className="secondary" onClick={() => setEditing(false)} aria-label="ยกเลิก">
                <X size={14} />
              </button>
            </form>
          ) : target ? (
            <strong>฿{money(target)}</strong>
          ) : (
            <p className="hd-empty">
              {extra?.canSetGoal ? "ยังไม่ได้ตั้งเป้า — กดดินสอเพื่อตั้งยอดขายเป้าหมาย" : "ยังไม่ได้ตั้งเป้าหมายเดือนนี้"}
            </p>
          )}
        </div>
        <TargetArt />
      </div>
      {target > 0 && (
        <div className="hd-goal-progress">
          <div className="hd-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: pct + "%" }} />
          </div>
          <strong>{pct}%</strong>
          <small>
            ทำได้ ฿{money(Math.round(sales))}
            {sales < target ? ` · ขาดอีก ฿${money(Math.round(target - sales))}` : " · ถึงเป้าแล้ว 🎉"}
          </small>
        </div>
      )}
    </section>
  );
}

/* ---------- personal home (staff / viewers): my profile, my numbers, what I sent, who I talk with ---------- */
const roleNames: Record<string, string> = { owner: "เจ้าของบริษัท", manager: "ผู้จัดการ", staff: "พนักงาน", viewer: "ผู้ดูข้อมูล" };
const deptName = (d: string) => deptThai[d] || deptLabels[d] || d;
function ProfileCard({
  ctx,
  me,
  today,
  notify,
  ad,
}: {
  ctx: Context;
  me: HomeMe | null;
  today: string;
  notify: (s: string) => void;
  ad?: React.ReactNode;
}) {
  const [at, setAt] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [input, setInput] = useState<HTMLInputElement | null>(null);
  useEffect(() => {
    if (ctx.demo) return;
    api("/avatar")
      .then((r: { avatar_at: string | null }) => setAt(r.avatar_at))
      .catch(() => {});
  }, [ctx.demo]);
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", await toAvatar(file), "avatar.webp");
      const res = await fetch("/api/avatar", { method: "POST", body: form }),
        r: { avatar_at: string | null; error?: string } = await res.json();
      if (!res.ok) throw new Error(r.error || "ตั้งรูปไม่สำเร็จ");
      setAt(r.avatar_at);
      notify("เปลี่ยนรูปโปรไฟล์แล้ว");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
      if (input) input.value = "";
    }
  };
  const emp = me?.employee,
    name = emp?.name || ctx.member.name || ctx.user.name,
    // ใช้งาน / ดู per department; a viewer only ever reads. Everything else is locked.
    level = (d: string) => (ctx.member.role === "viewer" ? "view" : accessLevel(ctx.member, d)),
    use = ctx.member.departments.filter((d) => level(d) === "use"),
    view = [...new Set([...ctx.member.departments, ...(ctx.member.read_departments || [])])].filter((d) => level(d) === "view"),
    locked = Object.keys(deptThai).some((d) => level(d) === "lock");
  return (
    <section className="hd-card hd-hello hd-me">
      <div className="hd-me-main">
        <button
          type="button"
          className="hd-me-avatar"
          onClick={() => input?.click()}
          disabled={busy || ctx.demo}
          title={ctx.demo ? "โหมดตัวอย่างเปลี่ยนรูปไม่ได้" : "เปลี่ยนรูปโปรไฟล์"}
          aria-label="เปลี่ยนรูปโปรไฟล์"
        >
          <span className="hd-avatar-ring">
            <PersonAvatar userId={ctx.user.id} at={at} name={name} size={80} />
          </span>
          <i className="hd-me-cam" aria-hidden>
            <Camera size={13} />
          </i>
        </button>
        <div className="hd-hello-text">
          <p className="hd-me-greet">
            {greeting()} <span aria-hidden="true">👋</span>
            <small>{thai(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</small>
          </p>
          <h1>{name}</h1>
          <p className="hd-me-role">
            <span>{emp?.position || roleNames[ctx.member.role] || ctx.member.role}</span>
            {emp?.code && <span className="hd-me-code">{emp.code}</span>}
          </p>
          <p className="hd-me-company">
            <Building2 size={13} />
            <span>
              {ctx.company.name}
              {emp?.department ? " · " + deptName(emp.department) : ""}
            </span>
          </p>
        </div>
      </div>
      <div className="hd-me-access" aria-label="สิทธิ์การใช้งานของฉัน">
        {use.map((d) => (
          <span key={"u" + d} className="hd-chip use" title="ใช้งาน: ดูและบันทึกได้">
            <Check size={12} />
            {deptName(d)}
            <small>ใช้งาน</small>
          </span>
        ))}
        {view.map((d) => (
          <span key={"v" + d} className="hd-chip view" title="ดู: อ่านอย่างเดียว">
            <Eye size={12} />
            {deptName(d)}
            <small>ดู</small>
          </span>
        ))}
        {locked && (
          <span className="hd-chip lock" title="ขอสิทธิ์เพิ่มได้จากเจ้าของบริษัท">
            <Lock size={12} />
            ระบบอื่นล็อก
          </span>
        )}
      </div>
      <input ref={setInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {ad}
    </section>
  );
}

type Shortcut = { view: string; label: string; icon: LucideIcon; color: string; write?: boolean };
const shortcuts: Shortcut[] = [
  { view: "tasks", label: "งานของฉัน", icon: ListTodo, color: "#0ea5e9" },
  { view: "expense-new", label: "ส่งค่าใช้จ่าย", icon: Receipt, color: "#e11d48", write: true },
  { view: "leaves", label: "ขอลา", icon: CalendarOff, color: "#f59e0b", write: true },
  { view: "customers", label: "ลูกค้า", icon: Users, color: "#7c3aed" },
  { view: "quotations", label: "ใบเสนอราคา", icon: FileText, color: "#3b82f6" },
  { view: "purchases", label: "ขอซื้อ", icon: ShoppingCart, color: "#16a34a", write: true },
  { view: "products", label: "สินค้า", icon: Package, color: "#f97316" },
  { view: "chat", label: "แชท", icon: MessagesSquare, color: "#db2777" },
  { view: "calendar", label: "ปฏิทิน", icon: CalendarDays, color: "#6366f1" },
];
/** Shortcuts to the systems this member can open (ส่ง / ขอ need ใช้งาน); pages without a department are open to all. */
export function myShortcuts(ctx: Pick<Context, "member">) {
  return shortcuts.filter((s) => {
    const d = systemDepartment(s.view);
    return !d || (s.write ? canWrite(ctx, d) : canRead(ctx, d));
  });
}

function MyNumbers({
  ctx,
  me,
  extra,
  threads,
  today,
  navigate,
}: {
  ctx: Context;
  me: HomeMe | null;
  extra: HomeExtra | null;
  threads: B2bThread[] | null;
  today: string;
  navigate: Navigate;
}) {
  const note = extra?.notes.find((n) => n.day === today),
    items = note?.items.length || 0,
    done = note?.items.filter((i) => i.done).length || 0,
    unread = (threads || []).reduce((n, t) => n + (Number(t.unread) || 0), 0),
    talking = (threads || []).length,
    scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const cards: { key: string; label: string; value: string; icon: LucideIcon; color: string; note: React.ReactNode; go: () => void }[] = [
    {
      key: "open",
      label: "งานค้าง",
      value: me ? me.counts.openTasks + " งาน" : "…",
      icon: Hourglass,
      color: "#db2777",
      note: me?.counts.lateTasks ? <span className="bad">เลยกำหนด {me.counts.lateTasks} งาน</span> : "ไม่มีงานเลยกำหนด",
      go: () => navigate("tasks"),
    },
    {
      key: "waiting",
      label: "รออนุมัติ",
      value: me ? me.counts.waiting + " รายการ" : "…",
      icon: Clock,
      color: "#f59e0b",
      note: "รายการที่ฉันส่ง",
      go: () => scrollTo("hd-sent"),
    },
    {
      key: "chat",
      label: "แชทใหม่",
      value: threads ? unread + " ข้อความ" : "…",
      icon: MessageSquareText,
      color: "#7c3aed",
      note: talking ? `คุยกับ ${talking} บริษัท` : "แชททีมและคู่ค้า",
      go: () => navigate(unread ? "chat?b2b=" : "chat"),
    },
    {
      key: "diary",
      label: "ไดอารี่วันนี้",
      value: items ? `${done}/${items} เสร็จ` : note ? "จดแล้ว" : "ยังไม่จด",
      icon: NotebookPen,
      color: "#16a34a",
      note: items ? (done === items ? "ทำครบทุกข้อแล้ว 🎉" : `เหลืออีก ${items - done} ข้อ`) : "เห็นเฉพาะคุณ",
      go: () => scrollTo("hd-diary"),
    },
  ];
  const links = myShortcuts(ctx).slice(0, 6);
  return (
    <div className="hd-kpis hd-mine">
      {cards.map((k) => (
        <button key={k.key} className={"hd-card hd-kc hd-kc-" + k.key} style={{ "--c": k.color } as React.CSSProperties} onClick={k.go}>
          <span className="hd-kc-top">
            <span className="hd-kc-ic">
              <k.icon size={16} />
            </span>
            <span className="hd-kc-label">{k.label}</span>
          </span>
          <span className="hd-kc-mid">
            <strong className="hd-kc-value">{k.value}</strong>
          </span>
          <span className="hd-kc-note">{k.note}</span>
        </button>
      ))}
      <ClockCard />
      <section className="hd-card hd-shortcuts" aria-label="ทางลัด">
        <span className="hd-shortcuts-head">
          <Zap size={14} /> ทางลัด <small>ระบบที่คุณใช้ได้</small>
        </span>
        <div className="hd-shortcuts-grid">
          {links.map((s) => (
            <button key={s.view} style={{ "--c": s.color } as React.CSSProperties} onClick={() => navigate(s.view)}>
              <i>
                <s.icon size={16} />
              </i>
              <span>{s.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

const sentIcons: Record<string, LucideIcon> = { ...workIcons, quotations: FileText, customers: Users, products: Package };
function SentCard({ me, navigate }: { me: HomeMe | null; navigate: Navigate }) {
  return (
    <section className="hd-card hd-sales hd-sent" id="hd-sent">
      <div className="hd-head">
        <h2>
          <ClipboardCheck size={18} className="hd-head-icon" />
          รายการที่ฉันส่ง
          <span className="hd-head-sub">(บนเว็บและทาง LINE)</span>
        </h2>
      </div>
      {!me ? (
        <Loading />
      ) : me.sent.length ? (
        <ul className="hd-sent-list">
          {me.sent.map((x: SentItem) => {
            const Icon = x.source === "line" ? MessageSquareText : sentIcons[x.kind] || FileText;
            return (
              <li key={x.source + x.id}>
                <button onClick={() => navigate(x.view)}>
                  <span className={"hd-sent-icon " + x.source}>
                    <Icon size={16} />
                  </span>
                  <span className="hd-sent-text">
                    <strong>{x.title}</strong>
                    <small>
                      {x.label} · {stamp(x.at)}
                    </small>
                  </span>
                  <span className={"hd-sent-status " + x.tone}>{x.statusLabel}</span>
                  <ChevronRight size={15} className="hd-chev" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="hd-empty">ยังไม่มีรายการที่คุณส่ง — ส่งค่าใช้จ่าย ขอลา หรือส่งเอกสารในกลุ่ม LINE ของบริษัท แล้วจะขึ้นที่นี่พร้อมสถานะ</p>
      )}
    </section>
  );
}

function ChatsCard({ threads, navigate }: { threads: B2bThread[] | null; navigate: Navigate }) {
  const list = [...(threads || [])].sort((a, b) => (b.unread > 0 ? 1 : 0) - (a.unread > 0 ? 1 : 0) || b.last_at.localeCompare(a.last_at)).slice(0, 5);
  return (
    <section className="hd-card hd-chats">
      <div className="hd-head">
        <h2>
          <MessagesSquare size={18} className="hd-head-icon" />
          คุยงานกับใครบ้าง
        </h2>
        <button className="hd-link" onClick={() => navigate("chat")}>
          แชททีม
          <ChevronRight size={14} />
        </button>
      </div>
      {!threads ? (
        <Loading />
      ) : list.length ? (
        <ul className="hd-chat-list">
          {list.map((t) => (
            <li key={t.id}>
              <button onClick={() => navigate("chat?b2b=" + t.id)}>
                <CompanyLogo id={t.company.id} name={t.company.name} logo={t.company.logo_url || t.company.has_logo} size={34} />
                <span className="hd-chat-text">
                  <strong>{t.company.name}</strong>
                  <small>{t.last ? (t.last.mine ? "คุณ: " : "") + t.last.body : t.post ? "เรื่อง: " + t.post.title : "เริ่มคุยแล้ว"}</small>
                </span>
                {t.unread > 0 ? <span className="hd-badge">{t.unread}</span> : <small className="hd-chat-at">{clock(t.last_at)}</small>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hd-empty">ยังไม่มีบทสนทนากับบริษัทอื่น — คุยกับทีมได้ที่แชททีม</p>
      )}
      {(threads?.length || 0) > 5 && (
        <button className="hd-link" onClick={() => navigate("chat?b2b=")}>
          ดูทั้งหมด ({threads!.length})
        </button>
      )}
    </section>
  );
}
