"use client";
// แผนก mega menu: colour-coded department cards with 6 shortcuts each, a search box, and a tools row.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type PointerEventHandler } from "react";
import {
  ChevronRight, X, AppWindow, ArrowLeftRight, Award, BadgePercent, BookOpen, Building2, Calculator, CalendarClock, CalendarDays,
  CalendarOff, Car, ChartNoAxesCombined, ChevronDown, ClipboardCheck, Clock, CreditCard, Files, FileText, Gauge,
  Gavel, Landmark, ListTodo, MapPin, Megaphone, MessageCircle, Monitor, Package, PackageMinus, PackagePlus, Receipt,
  ReceiptText, Scale, Search, ShieldAlert, ShieldCheck, ShoppingCart, Target, Truck, UserPlus, UserRound, Users,
  Wallet, Wrench, FileSpreadsheet, FilePen, FileClock, FileChartColumn, FileDigit, ScrollText, BadgeDollarSign,
  ChartColumn, Settings, TrendingUp, Store, Lock, ClipboardList, FolderKanban, Images, PackageX, Smile, Telescope, Handshake,
  Database, Headset, Palette, Briefcase, type LucideIcon,
} from "lucide-react";
import { departmentMenu, baseView, type DepartmentMenu } from "@/lib/departments";
import { subscriptionActive, type Subscription } from "@/lib/billing";
import { api } from "./shared";

// Which departments a package opens lives in lib/departments (the LINE worker checks it too).
import { departmentLocked, PACKAGE_DEPARTMENTS, SHOP_DEPARTMENTS } from "@/lib/departments";
export { FREE_DEPARTMENT, PACKAGE_DEPARTMENTS, departmentLocked } from "@/lib/departments";

const icons: Record<string, LucideIcon> = {
  AppWindow, ArrowLeftRight, Award, BadgePercent, BookOpen, Building2, Calculator, CalendarClock, CalendarDays,
  CalendarOff, Car, ChartNoAxesCombined, ClipboardCheck, Clock, CreditCard, Files, FileText, Gauge, Gavel, Landmark,
  ListTodo, MapPin, Megaphone, MessageCircle, Monitor, Package, PackageMinus, PackagePlus, Receipt, ReceiptText, Scale,
  ShieldAlert, ShieldCheck, ShoppingCart, Target, Truck, UserPlus, UserRound, Users, Wallet, Wrench,
  FileSpreadsheet, FilePen, FileClock, FileChartColumn, FileDigit, ScrollText, BadgeDollarSign, ChartColumn, Settings, TrendingUp, Store,
  ClipboardList, FolderKanban, Images, PackageX, Smile, Telescope, Handshake, Database, Headset, Palette, Briefcase,
};
/** The department the user last opened a page from; its sidebar wins when a page belongs to several. */
export const DEPT_KEY = "eliteflow-dept";
export const rememberDept = (id: string) => {
  try {
    sessionStorage.setItem(DEPT_KEY, id);
  } catch {}
};
export const MenuIcon = ({ name, size = 16 }: { name: string; size?: number }) => {
  const C = icons[name] || FileText;
  return <C size={size} />;
};

// Package departments open the package page; departments sold one by one open แผนก (buy there); the rest App Shop.
const unlockView = (id: string) => (PACKAGE_DEPARTMENTS.includes(id) ? "pricing" : SHOP_DEPARTMENTS.includes(id) ? "store?tab=departments" : "store");
const lockText = (id: string) =>
  PACKAGE_DEPARTMENTS.includes(id) ? "ล็อกอยู่ · อัปเกรดแพ็กเกจเพื่อใช้งาน" : SHOP_DEPARTMENTS.includes(id) ? "ล็อกอยู่ · ซื้อระบบเพื่อใช้งาน" : "ล็อกอยู่ · เร็วๆ นี้";

export function DepartmentMegaMenu({
  view,
  visible,
  locked: noAccess = () => false,
  unlockAll = false,
  navigate,
  onClose,
  closing = false,
  onPointerEnter,
  onPointerLeave,
}: {
  view: string;
  visible: (key: string) => boolean;
  /** No ดู / ใช้งาน on this page (สิทธิ์การใช้งาน): listed with a lock, opens the lock screen. */
  locked?: (key: string) => boolean;
  navigate: (view: string) => void;
  onClose: () => void;
  closing?: boolean;
  /** Platform admins and the EliteFlow company account: no department is locked. */
  unlockAll?: boolean;
  onPointerEnter?: PointerEventHandler;
  onPointerLeave?: PointerEventHandler;
}) {
  const [query, setQuery] = useState("");
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const sync = () => setPhone(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  // Each department is its own dropdown: one open at a time; a search opens every match.
  const [openId, setOpenId] = useState("");
  // A mouse opens a card just by pointing at it (touch still taps); a short delay lets the pointer cross gaps.
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaveTimer.current), []);
  const hoverOpen = (id: string) => (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(leaveTimer.current);
    setOpenId(id);
  };
  const hoverClose = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(leaveTimer.current);
    leaveTimer.current = setTimeout(() => setOpenId(""), 140);
  };
  const [paid, setPaid] = useState(false);
  useEffect(() => {
    api("/billing")
      .then((b: { subscription?: Subscription }) => setPaid(!!b.subscription && b.subscription.status === "active" && b.subscription.plan !== "free" && subscriptionActive(b.subscription)))
      .catch(() => setPaid(false));
  }, []);
  // Departments sold one by one: open once the company owns that system (App Shop).
  const [owned, setOwned] = useState<string[]>([]);
  useEffect(() => {
    api("/shop")
      .then((s: { modules?: { id: string; owned?: boolean }[] }) => setOwned((s.modules || []).filter((m) => m.owned).map((m) => m.id)))
      .catch(() => setOwned([]));
  }, []);
  const locked = (id: string) => !unlockAll && departmentLocked(id, paid, owned);
  const q = query.trim().toLowerCase();
  const cards = useMemo(
    () =>
      departmentMenu
        .map((d) => ({
          ...d,
          items: d.items.filter(
            (i) => visible(baseView(i.view)) && (!q || (i.label + " " + d.title + " " + d.en).toLowerCase().includes(q)),
          ),
        }))
        .filter((d) => d.items.length)
        // Open departments first (menu order kept), then the locked ones; a system bought later joins the open ones.
        .sort((a, b) => Number(locked(a.id)) - Number(locked(b.id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, visible, paid, owned, unlockAll],
  );
  if (phone) return <PhoneDepartments cards={cards} locked={locked} noAccess={noAccess} view={view}
    query={query} setQuery={setQuery} navigate={navigate} close={onClose} />;
  return (
    <div
      className={"dept-menu" + (q ? " searching" : "") + (closing ? " closing" : "")}
      role="menu"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <div className="dept-menu-head">
        <div>
          <h2>แผนกของฉัน</h2>
          <p>{unlockAll ? "บัญชีนี้เปิดใช้ทุกแผนก (ผู้ดูแลระบบ EliteFlow)" : paid ? "แพ็กเกจของคุณเปิดใช้ การตลาด · เซลล์ · จัดซื้อ · คลัง · HR แล้ว" : "บัญชีและการเงินใช้ได้ฟรี · อัปเกรดแพ็กเกจเพื่อปลดล็อก การตลาด · เซลล์ · จัดซื้อ · คลัง · HR"}</p>
        </div>
        <label className="dept-menu-search">
          <Search size={16} />
          <input autoFocus placeholder="ค้นหาเมนูหรือฟีเจอร์…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="ค้นหาเมนู" />
        </label>
      </div>
      {!cards.length && <p className="dept-menu-empty">ไม่พบเมนู “{query}”</p>}
      {/* One grid: 5 departments a row on wide screens, fewer on narrow ones without gaps. */}
      {[cards].filter((r) => r.length).map((row, i) => (
        <div key={i} className={"dept-menu-grid" + (q ? "" : " cols-5")}>
          {row.map((d, n) => {
          const lock = locked(d.id);
          const isOpen = !lock && (!!q || openId === d.id);
          return (
          <section
            key={d.id}
            className={"dept-menu-card tone-" + d.tone + (isOpen ? " open" : "") + (lock ? " locked" : "")}
            style={{ "--i": i * 5 + n } as CSSProperties}
            onPointerEnter={lock ? undefined : hoverOpen(d.id)}
            onPointerLeave={lock ? undefined : hoverClose}
          >
            {/* The title opens the department main page; the arrow toggles its list (pointing at the card does too). */}
            <div className="dept-menu-title">
              <button
                className="dept-menu-go"
                title={lock ? d.title + " · ล็อกอยู่" : "ไปหน้า" + d.title}
                onClick={() => {
                  if (lock) return navigate(unlockView(d.id));
                  rememberDept(d.id);
                  navigate(d.overview);
                }}
              >
                <span className="dept-menu-icon">
                  <MenuIcon name={d.icon} size={22} />
                </span>
                <span>
                  <b>
                    {d.title} <small>({d.en})</small>
                  </b>
                  <em>{lock ? lockText(d.id) : d.subtitle}</em>
                </span>
              </button>
              {lock ? (
                <button className="dept-menu-lock" aria-label={"ปลดล็อก" + d.title} onClick={() => navigate(unlockView(d.id))}>
                  <Lock size={15} />
                </button>
              ) : (
              <button
                className="dept-menu-toggle"
                aria-label={"เมนูย่อย" + d.title}
                aria-expanded={isOpen}
                onClick={() => setOpenId(openId === d.id ? "" : d.id)}
              >
                <ChevronDown size={16} className={"dept-menu-arrow" + (isOpen ? " flip" : "")} />
              </button>
              )}
            </div>
            {/* Always rendered so it can animate; inert while closed so hidden links can't take focus. */}
            <div className="dept-menu-drop" inert={!isOpen}>
            <ul>
              {d.items.map((i, k) => (
                <li key={i.label} style={{ "--k": k } as CSSProperties}>
                  <button className={baseView(i.view) === view ? "active" : ""} onClick={() => { rememberDept(d.id); navigate(i.view); }}>
                    <MenuIcon name={i.icon} size={15} />
                    {i.label}
                    {noAccess(baseView(i.view)) && <Lock size={12} className="lock-mark" aria-label="ล็อก" />}
                  </button>
                </li>
              ))}
            </ul>
            </div>
          </section>
          );
        })}
        </div>
      ))}

    </div>
  );
}

const shortName: Record<string, string> = {
  accounting: "บัญชี", admin: "งานทั่วไป", event: "อีเวนต์", hr: "บุคคล", warehouse: "คลังสินค้า",
};
const colors: Record<string, string> = {
  violet: "#7145e5", pink: "#dd3479", blue: "#2979de", green: "#119268", amber: "#e28b0b",
  purple: "#9b47d9", orange: "#e36221", indigo: "#5458ca", slate: "#596984", teal: "#058e90",
  cyan: "#0285be", rose: "#e44062", sky: "#346bea", emerald: "#099974", lime: "#75991f",
};

function PhoneDepartments({ cards, locked, noAccess, view, query, setQuery, navigate, close }: {
  cards: DepartmentMenu[]; locked: (id: string) => boolean; noAccess: (view: string) => boolean;
  view: string; query: string; setQuery: (s: string) => void; navigate: (v: string) => void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState("");
  const drawer = useRef<HTMLDialogElement>(null);
  const dragStart = useRef(0);
  const current = cards.find(d => d.id === selected);
  const searching = !!query.trim();
  const style = (d: DepartmentMenu) => ({ "--dept-color": colors[d.tone] || colors.violet } as CSSProperties);

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
  }, [query]);
  useEffect(() => {
    const node = drawer.current;
    if (!node) return;
    node.showModal();
    return () => node.close();
  }, [current?.id]);

  function dismiss() {
    setSelected("");
  }

  function go(d: DepartmentMenu, target: string) {
    if (locked(d.id)) return navigate(unlockView(d.id));
    rememberDept(d.id);
    navigate(target);
  }
  function details(d: DepartmentMenu) {
    const lock = locked(d.id);
    return <section key={d.id} style={style(d)} className="dp-detail">
      <button className="dp-overview" onClick={() => go(d, d.overview)}>
        <span className="dp-icon"><MenuIcon name={d.icon} size={23}/></span>
        <span><b>{d.title}</b><small>{lock ? lockText(d.id) : "เปิดหน้าหลักแผนก"}</small></span>
        {lock ? <Lock size={17}/> : <ChevronRight size={20}/>}
      </button>
      {!lock && <div className="dp-links">
        {d.items.map(item => <button key={item.label} onClick={() => go(d, item.view)}
          aria-current={baseView(item.view) === view ? "page" : undefined}>
          <MenuIcon name={item.icon} size={18}/><span>{item.label}</span>
          {noAccess(baseView(item.view)) && <Lock size={13} aria-label="ล็อก"/>}
        </button>)}
      </div>}
    </section>;
  }
  return <dialog ref={dialog} className="dp-sheet" aria-labelledby="dp-heading" onCancel={e => { if (e.target === e.currentTarget) close(); }}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="dp-inner">
      <div className="dp-head">
        <h2 id="dp-heading">แผนกของฉัน</h2>
        <span>{cards.length}</span>
        <button aria-label="ปิดเมนูแผนก" onClick={close}><X size={19}/></button>
      </div>
      <div className="dp-search">
        <Search size={18}/>
        <input ref={search} placeholder="ค้นหาแผนกหรือเมนู" aria-label="ค้นหาเมนู" value={query}
          onChange={e => setQuery(e.target.value)} enterKeyHint="search"
          onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}/>
        {query && <button aria-label="ล้างคำค้น" onClick={() => { setQuery(""); search.current?.focus(); }}><X size={17}/></button>}
      </div>
      <div ref={panel} className="dp-panel">
        {!cards.length ? <p className="dp-empty" role="status">ไม่พบเมนูที่ค้นหา</p>
          : searching ? cards.map(details) : <div className="dp-grid">
            {cards.map(d => {
              const lock = locked(d.id);
              return <button key={d.id} style={style(d)} className="dp-tile" aria-label={lock ? "ปลดล็อก" + d.title : d.title}
                onClick={() => lock ? navigate(unlockView(d.id)) : setSelected(d.id)}>
                <span className="dp-icon">
                  <MenuIcon name={d.icon} size={24}/>
                  {lock && <i><Lock size={11} strokeWidth={2.6}/></i>}
                </span>
                <span>{shortName[d.id] || d.title}</span>
              </button>;
            })}
          </div>}
      </div>
    </div>
    {current && <dialog ref={drawer} className="dp-drawer" style={style(current)} aria-label={current.title}
      onCancel={e => { e.stopPropagation(); dismiss(); }}
      onClick={e => { if (e.target === e.currentTarget) dismiss(); }}>
      <div className="dp-drawer-body">
        <div className="dp-grip"
          onPointerDown={e => {
            dragStart.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={e => {
            if (e.currentTarget.hasPointerCapture(e.pointerId) && drawer.current)
              drawer.current.style.translate = "0 " + Math.max(0, e.clientY - dragStart.current) + "px";
          }}
          onLostPointerCapture={() => { if (drawer.current) drawer.current.style.translate = ""; }}
          onPointerUp={e => { if (e.clientY - dragStart.current > 45) dismiss(); }}
        />
        <button className="dp-dismiss" aria-label="กลับไปแผนกทั้งหมด" onClick={dismiss}><X size={19}/></button>
        {details(current)}
      </div>
    </dialog>}
  </dialog>;
}
