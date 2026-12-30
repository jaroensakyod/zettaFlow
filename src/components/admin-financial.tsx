"use client";
import { useState, useEffect, useRef } from "react";
import {
  Percent,
  Layers,
  Coins,
  CirclePlus,
  Store,
  Megaphone,
  Landmark,
  Crown,
  Rocket,
  Gem,
  ChartColumn,
  BriefcaseBusiness,
  Users,
  Monitor,
  Target,
  Building2,
  ChevronDown,
  CalendarDays,
  CalendarRange,
  Download,
  Calculator,
  ArrowUpRight,
  Wallet,
  ChartNoAxesCombined,
} from "lucide-react";
import {
  scenario,
  forecast,
  type PriceList,
  type Model,
} from "@/lib/financial-model";
import { adSlots, slotNames } from "@/lib/ad-placements";
import "./admin-financial.css";
const panelIcons = [
  Layers,
  Wallet,
  CirclePlus,
  Store,
  Megaphone,
  Percent,
  ChartNoAxesCombined,
  Landmark,
];
const planIcons = [Crown, Rocket, ChartColumn, Gem];
const fmt = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const money = (n: number) => "฿" + fmt(n);
const margin = (n: number | null) =>
  n == null ? "—" : (100 * n).toFixed(2) + "%";
const colors = ["#2563eb", "#7944df", "#dc6217", "#cb2576"];
function Field({
  title,
  context,
  value,
  set,
  count = false,
  max = count ? 1000000 : 999999999,
}: {
  title: string;
  context?: string;
  value: number;
  set: (n: number) => void;
  count?: boolean;
  max?: number;
}) {
  const [draft, edit] = useState<string | null>(null);
  return (
    <label>
      <span>{title}</span>
      <input
        aria-label={context ? context + " " + title : title}
        type="text"
        inputMode={count ? "numeric" : "decimal"}
        value={
          draft ?? value.toLocaleString("en-US", { maximumFractionDigits: 2 })
        }
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            const fields = Array.from(
              e.currentTarget.closest(".efp")!.querySelectorAll("input"),
            ).filter((field) => field.getClientRects().length > 0);
            const next = fields[fields.indexOf(e.currentTarget) + 1];
            if (next) next.focus();
            else e.currentTarget.blur();
          }
        }}
        onBlur={() => edit(null)}
        onChange={(e) => {
          const t = e.target.value.replace(/,/g, "");
          if (!(count ? /^\d*$/ : /^\d*\.?\d{0,2}$/).test(t) || Number(t) > max)
            return;
          edit(t);
          set(Number(t) || 0);
        }}
      />
    </label>
  );
}
const expenseNames = (initial: boolean) =>
  initial
    ? ["พัฒนาระบบ", "ออกแบบและทดสอบ", "อุปกรณ์", "เอกสารและสัญญา", "เปิดตัว"]
    : ["ทีมพัฒนา", "ทีมขาย", "คลาวด์กลาง", "การตลาด", "บัญชีและสำนักงาน", "ซอฟต์แวร์"];
const placementTitle = `พื้นที่โฆษณา ${adSlots.length} ตำแหน่ง`;
const channels = [
  {
    key: "systems",
    number: "05",
    title: "ขายระบบ App Shop",
    unit: "สิทธิ์",
    tone: "#12698c",
  },
  { key: "ads", number: "06", title: "ขายโฆษณา", unit: "ครั้ง", tone: "#a4470c" },
] as const;
function report(canvas: HTMLCanvasElement, s: Model, compare: number[]) {
  const r = forecast(s),
    c = canvas.getContext("2d")!;
  canvas.width = 2400;
  // The report includes one additional 30px row per add-on at double resolution.
  canvas.height =
    3700 +
    224 +
    60 * s.ads.length +
    60 * s.extras.length +
    channels.reduce((h, { key }) => h + 224 + 60 * s[key].length, 0);
  c.scale(2, 2);
  const g = c.createLinearGradient(0, 0, 1200, 760);
  g.addColorStop(0, "#20164b");
  g.addColorStop(1, "#5736b5");
  c.fillStyle = g;
  c.fillStyle = "#f2f4fc";
  c.fillRect(0, 0, 1200, canvas.height / 2);
  c.fillStyle = g;
  c.fillRect(0, 0, 1200, 256);
  function text(
    t: string,
    x: number,
    y: number,
    size = 20,
    col = "#fff",
    width = 1080,
    right = false,
  ) {
    c.fillStyle = col;
    c.font = "600 " + size + "px " + getComputedStyle(canvas).fontFamily;
    c.textAlign = right ? "right" : "left";
    c.fillText(t, x, y, width);
  }
  text("EliteFlow    /    ประมาณการทางการเงิน", 48, 67, 33);
  text(
    r.paid + " บริษัทจ่ายเงิน  •  ฟรี " + s.free + " บริษัท",
    1150,
    65,
    21,
    "#d4f7ff",
    410,
    true,
  );
  [
    ["รายได้เฉลี่ย / เดือน", money(r.revenue)],
    ["ต้นทุน / เดือน", money(r.cost)],
    ["กำไร / เดือน · " + margin(r.margin), money(r.profit)],
  ].forEach(([k, v], i) => {
    const x = 48 + 374 * i;
    c.fillStyle = i === 2 ? (r.profit >= 0 ? "#b8ffed" : "#ffe1e8") : "#f5f3ff";
    c.beginPath();
    c.roundRect(x, 99, 354, 135, 23);
    c.fill();
    text(k, x + 21, 145, 20, "#554985", 310);
    text(v, x + 21, 199, 34, "#201547", 310);
  });
  let y = 276;
  const ink = "#202449",
    purple = "#623ab4",
    blue = "#1462be",
    teal = "#057266",
    orange = "#a34419";
  function box(x: number, top: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, top, w, h, 14);
    c.fill();
  }
  function table(
    title: string,
    tone: string,
    heads: string[],
    widths: number[],
    rows: string[][],
    total = true,
  ) {
    box(34, y, 1132, 72 + rows.length * 30, "white");
    text(title, 50, y + 26, 19, tone);
    y += 34;
    [heads, ...rows].forEach((row, i) => {
      const last = total && i === rows.length;
      if (!i || last || i % 2 === 0)
        box(44, y, 1112, 30, !i ? tone : last ? tone + "18" : "#f5f7fc");
      let x = 52;
      row.forEach((v, j) => {
        const w = widths[j];
        text(
          v,
          j ? x + w - 7 : x,
          y + 21,
          15,
          !i ? "white" : last ? tone : ink,
          w - 12,
          !!j,
        );
        x += w;
      });
      y += 30;
    });
    y += 18;
  }
  table(
    "01   แพ็กเกจ   /   ยอดขายก่อน VAT  •  รายปีเฉลี่ย 12 เดือนเฉพาะตอนคิดกำไรต่อเดือน",
    blue,
    [
      "แพ็กเกจ",
      "บริษัทรายเดือน",
      "ราคา / เดือน",
      "ยอดต่อเดือน",
      "บริษัทรายปี",
      "ราคา / ปี",
      "ยอดต่อปี",
    ],
    [154, 142, 142, 188, 132, 144, 194],
    [
      ...r.rows.map((p) => [
        p.name,
        String(p.m),
        fmt(p.price),
        fmt(p.monthSales),
        String(p.y),
        fmt(p.annual),
        fmt(p.yearSales),
      ]),
      [
        "รวม",
        String(r.monthCount),
        "",
        fmt(r.monthSales),
        String(r.yearCount),
        "",
        fmt(r.annual),
      ],
    ],
  );
  table(
    "02   ต้นทุนต่อบริษัทต่อเดือน   /   ส่วนเหลือก่อนค่าใช้จ่ายประจำ",
    purple,
    [
      "แพ็กเกจ",
      "บริษัท",
      "AI",
      "พื้นที่",
      "ดูแลเพิ่ม",
      "รายได้เฉลี่ย",
      "ต้นทุนรวมค่ารับเงิน",
      "ส่วนเหลือ",
    ],
    [144, 80, 114, 114, 122, 172, 178, 172],
    [
      ...r.rows.map((p) => [
        p.name,
        String(p.count),
        ...p.costs.map(fmt),
        fmt(p.revenue),
        fmt(p.revenue - p.left),
        fmt(p.left),
      ]),
      [
        "รวม",
        String(r.paid),
        "",
        "",
        "",
        fmt(r.subscriptions),
        fmt(r.direct + (r.subscriptions * s.fee) / 100),
        fmt(r.subscriptions * (1 - s.fee / 100) - r.direct),
      ],
    ],
  );
  function panels(data: [string, string, string[][]][]) {
    const height = 50 + Math.max(...data.map((d) => d[2].length)) * 27;
    data.forEach(([title, tone, lines], i) => {
      const x = 34 + i * 382;
      box(x, y, 368, height, "white");
      text(title, x + 14, y + 27, 18, tone, 340);
      lines.forEach(([label, val], j) => {
        const pos = y + 56 + 27 * j;
        text(label, x + 14, pos, 15, ink, 181);
        text(val, x + 354, pos, 15, tone, 154, true);
      });
    });
    y += height + 14;
  }
  const entries = (key: "fixed" | "initial") =>
    expenseNames(key === "initial").map((label, i) => [label, fmt(s[key][i])]);
  panels([
    [
      "03   ค่าใช้จ่ายประจำ / เดือน",
      orange,
      [
        ...entries("fixed"),
        ["บัญชีฟรี " + s.free + " × " + fmt(s.freeCost), fmt(s.free * s.freeCost)],
        ["รวมต่อเดือน", money(r.fixed)],
      ],
    ],
    [
      "ลงทุนครั้งเดียว",
      orange,
      [...entries("initial"), ["รวมเงินลงทุน", money(r.initial)]],
    ],
    [
      "งานติดตั้งเดือนแรก",
      orange,
      [
        ["จำนวนงาน", String(s.installs)],
        ["ราคาต่องาน", fmt(s.setup)],
        ["ต้นทุนต่องาน", fmt(s.setupCost)],
        ["รายได้ก่อน VAT", fmt(r.setup)],
        ["ต้นทุนรวมค่ารับเงิน", fmt(r.setupExpense)],
        ["กำไรติดตั้ง", money(r.setup - r.setupExpense)],
      ],
    ],
  ]);
  table(
    "04   ส่วนเสริมต่อเดือน",
    teal,
    [
      "รายการ",
      "จำนวน",
      "ราคาต่อหน่วย",
      "ต้นทุนต่อหน่วย",
      "รายได้ก่อน VAT",
      "หลังหักต้นทุนและค่ารับเงิน",
    ],
    [266, 82, 154, 156, 174, 264],
    [
      ...s.extras.map((e) => {
        const v = (e.qty * e.price) / (s.inclusive ? 1 + s.vat / 100 : 1);
        return [
          e.name,
          String(e.qty),
          fmt(e.price),
          fmt(e.cost),
          fmt(v),
          fmt(v * (1 - s.fee / 100) - e.qty * e.cost),
        ];
      }),
      [
        "รวม",
        "",
        "",
        "",
        fmt(r.extra),
        fmt(r.extra * (1 - s.fee / 100) - r.extraCost),
      ],
    ],
  );
  for (const { key, title, number, unit, tone } of channels) {
    const group = r[key];
    if (key === "ads") {
      table(
        "06   " + placementTitle + "   •   ยอดขายต่อเดือนแยกตามตำแหน่ง",
        tone,
        ["แพ็กโฆษณา", ...adSlots.map((slot) => slotNames[slot]), "รวมครั้งที่ขาย"],
        [220, ...adSlots.map(() => 690 / adSlots.length), 186],
        [
          ...s.ads.map((a, i) => [
            a.name,
            ...adSlots.map((slot) => String(a.placements[slot])),
            String(r.ads.lines[i].qty),
          ]),
          [
            "รวมต่อเดือน",
            ...r.placements.map((p) => String(p.qty)),
            String(r.soldSlots),
          ],
        ],
      );
    }
    table(
      number +
        "   " +
        title +
        " ต่อเดือน   •   " +
        fmt(s.coinRate) +
        " บาท/เหรียญ   •   รายได้ต่อปี " +
        money(group.income * 12),
      tone,
      [
        "รายการ",
        unit + " / เดือน",
        "เหรียญ / " + unit,
        "ต้นทุนบาท / " + unit,
        "รายได้ก่อน VAT",
        "หลังหักต้นทุนและค่ารับเงิน",
      ],
      [272, 108, 121, 149, 172, 274],
      [
        ...group.lines.map((l) => [
          l.name,
          String(l.qty),
          fmt(l.coins),
          fmt(l.cost),
          fmt(l.income),
          fmt(l.left),
        ]),
        ["รวมต่อเดือน", "", "", "", fmt(group.income), fmt(group.left)],
      ],
    );
  }
  const needed = (n: number) =>
    r.needed(n) == null ? "—" : r.needed(n) + " บริษัท";
  panels([
    [
      "07   VAT และค่ารับเงิน",
      "#9d3368",
      [
        ["ราคาที่กรอก", s.inclusive ? "รวม VAT" : "ยังไม่รวม VAT"],
        ["VAT", s.vat + "%"],
        ["ภาษีซื้อ / เดือน", fmt(s.inputVAT)],
        ["ภาษีขายเฉลี่ย / เดือน", fmt(r.vat)],
        ["ยอดรวม VAT / เดือน", fmt(r.revenue + r.vat)],
        ["ค่ารับเงิน " + s.fee + "% / เดือน", fmt(r.fees)],
      ],
    ],
    [
      "ประมาณการปีแรก",
      blue,
      [
        ["กำไรเดือนแรก", fmt(r.first)],
        ["รายได้ปีแรก", fmt(r.yearRevenue)],
        ["ต้นทุนปีแรก", fmt(r.yearRevenue - r.yearProfit)],
        ["กำไรปีแรก", fmt(r.yearProfit)],
        ["เงินสดสะสมสิ้นปี", money(r.cash[11].balance)],
      ],
    ],
    [
      "จุดคุ้มทุนและกำไรต่อเดือน",
      purple,
      [
        ["คุ้มค่าใช้จ่าย", needed(0)],
        ["เป้ากำไร " + fmt(s.target), needed(s.target)],
        ["คืนทุน", r.payback == null ? "ยังไม่คืนทุน" : r.payback + " เดือน"],
        ...(r.paid ? compare.map((n) => [n + " บริษัท", fmt(r.volume(n))]) : []),
      ],
    ],
  ]);
  table(
    "เงินสดและ VAT   /   รับรายปีและค่าติดตั้งในเดือนแรก  •  หักเงินลงทุนก่อนเริ่ม",
    purple,
    [
      "เดือน",
      "รับรวม VAT",
      "ภาษีขาย",
      "ภาษีซื้อ",
      "นำส่ง",
      "เครดิตยกไป",
      "จ่ายก่อน VAT",
      "สุทธิ",
      "สะสม",
    ],
    [58, 152, 112, 106, 115, 112, 143, 145, 153],
    r.cash.map((m, i) => [
      String(i + 1),
      ...[
        m.receipts + m.output,
        m.output,
        s.inputVAT,
        m.payable,
        m.credit,
        m.expense,
        m.flow,
        m.balance,
      ].map(fmt),
    ]),
    false,
  );
  text(
    "หน่วยบาท  •  ประมาณการเมื่อจำนวนสมาชิกคงที่  •  กำไรก่อนดอกเบี้ย ภาษีเงินได้ ค่าเสื่อมและค่าตัดจำหน่าย",
    48,
    y + 16,
    16,
    ink,
  );
}
export function Financial({ load }: { load?: () => Promise<PriceList> }) {
  const [compare, setCompare] = useState([20, 50, 100]);
  const [s, update] = useState(() => scenario(undefined, "empty")),
    [status, msg] = useState(load ? "กำลังอ่านราคา…" : "ราคาเริ่มต้น");
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!load) return;
    let live = true;
    load()
      .then((c) => {
        if (live) {
          update(scenario(c, "empty"));
          msg(
            !c.plans || !c.addons || !c.shop
              ? "โหลดราคาได้บางส่วนหรือไม่ได้ ใช้ราคาเริ่มต้นสำหรับข้อมูลที่ขาด"
              : "อ้างอิงราคาในหลังบ้านก่อนปรับ",
          );
        }
      })
      .catch(() => {
        if (live) msg("โหลดราคาไม่ได้ • ใช้ราคาเริ่มต้น");
      });
    return () => {
      live = false;
    };
  }, [load]);
  const r = forecast(s);
  const packageCost = r.direct + (r.subscriptions * s.fee) / 100;
  const [expanded, setExpanded] = useState<string[]>([]);
  const sections = ["02", "03", "04", "05", "06", "07", "08", "09"];
  const allOpen = sections.every((id) => expanded.includes(id));
  function mobileColumns(...labels: string[]) {
    return (
      <div className="efp-phone efp-colnames" aria-hidden="true">
        {labels.map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
    );
  }
  function jump(id: string) {
    if (sections.includes(id))
      setExpanded((ids) => (ids.includes(id) ? ids : [...ids, id]));
    requestAnimationFrame(() => {
      const target = document.getElementById("efp-" + id);
      target?.scrollIntoView({ block: "start" });
      target?.focus({ preventScroll: true });
    });
  }
  function preview(id: string) {
    const num = (n: number) =>
      n.toLocaleString("en-US", { maximumFractionDigits: 2 });
    const line = (label: string, value: string, Icon?: typeof Wallet) => (
      <span key={label} className="efp-mini-line">
        {Icon && <Icon size={13} />}
        <span>{label}</span>
        <b>{value}</b>
      </span>
    );
    switch (id) {
      case "02":
        return (
          <span className="efp-mini-table">
            {[
              ["แพ็กเกจ", "AI", "พื้นที่", "ดูแล"],
              ...r.rows.map((p) => [p.name, ...p.costs.map(num)]),
            ].map((row) => (
              <span key={row[0]}>
                {row.map((x, i) => (
                  <span key={i}>{x}</span>
                ))}
              </span>
            ))}
          </span>
        );
      case "03":
        return s.fixed
          .slice(0, 5)
          .map((v, i) =>
            line(
              expenseNames(false)[i],
              num(v),
              [Users, BriefcaseBusiness, Monitor, Target, Building2][i],
            ),
          );
      case "04":
        return (
          <>
            {s.extras.slice(0, 3).map((e) => line(e.name, num(e.price)))}
            <span className="efp-more">ดูทั้งหมด ({s.extras.length} รายการ)</span>
          </>
        );
      case "05":
        return (
          <span className="efp-store">
            <svg viewBox="0 0 96 78" aria-hidden="true">
              <defs>
                <linearGradient id="efp-roof" x2="0" y2="1">
                  <stop stopColor="#cd8fff" />
                  <stop offset="1" stopColor="#7020c9" />
                </linearGradient>
              </defs>
              <rect
                x="11"
                y="23"
                width="74"
                height="47"
                rx="4"
                fill="#9750ed"
              />
              <rect x="16" y="27" width="64" height="39" fill="#f6eaff" />
              <path d="M6 23 19 6H77L90 23Z" fill="url(#efp-roof)" />
              <path
                d="M20 23 29 6H39L34 23H48V6H58L62 23H76L68 6H77L90 23Z"
                fill="#fff2ff"
              />
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <path
                  key={i}
                  transform={`translate(${6 + i * 14} 22)`}
                  d="M0 0h14v5a7 7 0 0 1-14 0Z"
                  fill={i % 2 ? "#e0bdff" : "url(#efp-roof)"}
                />
              ))}
              <path
                d="M36 40h5l4 12h13l4-9H43M45 57h1m10 0h1"
                fill="none"
                stroke="#8934de"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <path d="M4 69H92L85 74H11Z" fill="#6223b9" />
              <path d="M3 50H20L23 71H1ZM72 47H91L95 71H70Z" fill="#ffad54" />
              <path
                d="M7 52V47a5 5 0 0 1 10 0V52M77 51V45a5 5 0 0 1 10 0V51"
                stroke="#d07732"
                fill="none"
                strokeWidth="2"
              />
            </svg>
            <span>
              {line("ระบบ", num(s.systems.length))}
              {line(
                "ขายได้",
                num(s.systems.reduce((v, e) => v + e.qty, 0)) + " สิทธิ์",
              )}
              {line("บาท/เหรียญ", num(s.coinRate))}
            </span>
          </span>
        );
      case "06":
        return r.placements.map((p) =>
          line(slotNames[p.slot], num(p.qty) + " ครั้ง"),
        );
      case "07":
        return (
          <>
            {line("ภาษีขาย", s.vat + "%")}
            {line("ภาษีซื้อ/เดือน", num(s.inputVAT))}
            {line("ค่ารับเงิน", num(r.fees))}
          </>
        );
      case "08":
        return (
          <>
            {line("รายได้ปีแรก", num(r.yearRevenue))}
            {line("ต้นทุนปีแรก", num(r.yearRevenue - r.yearProfit))}
            {line("เงินลงทุน", num(r.initial))}
          </>
        );
      case "09":
        return [0, 5, 11].map((i) =>
          line("สิ้นเดือน " + (i + 1), num(r.cash[i].balance)),
        );
    }
  }
  function compactRow(
    id: string,
    title: string,
    detail: string,
    value: number,
  ) {
    const open = expanded.includes(id);
    const Icon = panelIcons[Number(id) - 2];
    return (
      <button
        className="efp-summary"
        type="button"
        aria-expanded={open}
        aria-label={id + " " + title + " " + money(value)}
        onClick={() =>
          open ? setExpanded((ids) => ids.filter((i) => i !== id)) : jump(id)
        }
      >
        <i>
          <Icon size={16} />
        </i>
        <span className="efp-card-title">
          {id} {title}
          <small>{detail}</small>
        </span>
        <strong>{money(value)}</strong>
        <ChevronDown size={14} />
        {!open && <span className="efp-preview">{preview(id)}</span>}
      </button>
    );
  }
  function change(f: (a: Model) => void) {
    const next = structuredClone(s);
    f(next);
    update(next);
  }
  function field(
    title: string,
    k:
      | "free"
      | "coinRate"
      | "freeCost"
      | "fee"
      | "vat"
      | "inputVAT"
      | "installs"
      | "setup"
      | "setupCost"
      | "target",
    count = false,
  ) {
    return (
      <Field
        title={title}
        value={s[k]}
        count={count}
        max={k === "vat" || k === "fee" ? 100 : undefined}
        set={(n) => change((a) => (a[k] = n))}
      />
    );
  }
  function pairs(lines: [string, number][]) {
    return lines.map(([k, v]) => (
      <div className="efp-line" key={k}>
        <span>{k}</span>
        <b>{money(v)}</b>
      </div>
    ));
  }
  async function save() {
    await document.fonts.ready;
    const el = canvas.current!;
    report(el, s, compare);
    const a = document.createElement("a");
    a.download = "EliteFlow-Financial-" + r.paid + ".png";
    a.href = el.toDataURL();
    a.click();
  }
  if (status === "กำลังอ่านราคา…") return <p>{status}</p>;
  return (
    <div className="efp">
      <div className="efp-content">
        <div className="efp-head">
          <div>
            <h2>
              <Calculator className="efp-wide" />
              <ChartNoAxesCombined className="efp-phone" />
              <span>
                Financial
                <small className="efp-phone">ภาพรวมการเงินและรายได้</small>
              </span>
            </h2>
            <small className="efp-wide">
              แบบจำลองสำหรับผู้บริหาร · {status} · การแก้ไขไม่กระทบราคาขายจริง
            </small>
            <details
              className="efp-phone efp-info"
              open={status.startsWith("โหลดราคา") || undefined}
            >
              <summary>
                จำลองรายได้ <ChevronDown size={15} />
              </summary>
              <small>{status} · การแก้ไขไม่กระทบราคาขายจริง</small>
            </details>
          </div>
        </div>
        <canvas hidden ref={canvas} />
        <div className="efp-kpi" data-expanded={allOpen} aria-live="polite">
          <div>
            <span>
              <ArrowUpRight />
              รายได้เฉลี่ยก่อน VAT
            </span>
            <strong data-long={money(r.revenue).length > 10}>
              {money(r.revenue)}
            </strong>
            รายเดือน {r.monthCount} · รายปี {r.yearCount} บริษัท
          </div>
          <div>
            <span>
              <Percent className="efp-phone" />
              ภาษีขายเฉลี่ย {s.vat}%
            </span>
            <strong data-long={money(r.vat).length > 10}>{money(r.vat)}</strong>
            รวม VAT {money(r.revenue + r.vat)}
          </div>
          <div>
            <span>
              <Wallet />
              ต้นทุนรวมต่อเดือน
            </span>
            <strong data-long={money(r.cost).length > 10}>
              {money(r.cost)}
            </strong>
            รวมค่ารับชำระ {s.fee}%
          </div>
          <div>
            <span>
              <ChartNoAxesCombined />
              {r.profit < 0 ? "ขาดทุน" : "กำไร"}เดือนปกติ
            </span>
            <strong data-long={money(r.profit).length > 10}>
              {money(r.profit)}
            </strong>
            อัตรากำไร {margin(r.margin)}
          </div>
        </div>
        <section tabIndex={-1} id="efp-01" className="efp-sheet">
          <h3>
            <i>
              <span className="efp-wide">01</span>
              <Layers className="efp-phone" size={16} />
            </i>
            แพ็กเกจและยอดขาย
          </h3>{" "}
          <div className="efp-caption">
            <small>
              ราคาขาย{s.inclusive ? "รวม" : "ยังไม่รวม"} VAT {s.vat}% · หน่วยบาท
            </small>
          </div>
          <div className="efp-periods">
            <div className="efp-plan-list">
              <div className="efp-grid-row efp-grid-top">
                <strong>แพ็กเกจ</strong>
                <div className="efp-month">
                  <CalendarDays size={19} /> รายเดือน
                </div>
                <div className="efp-year">
                  <CalendarRange size={19} /> รายปี
                </div>
              </div>
              <div className="efp-grid-row efp-columns" aria-hidden="true">
                <span />
                {["month", "year"].map((k) => (
                  <div key={k} className={"efp-" + k}>
                    <b>รอบ</b>
                    <span>บริษัท</span>
                    <span className="efp-wide">ราคา / บริษัท</span>
                    <span className="efp-phone">ราคา</span>
                    <span className="efp-wide">ยอดขาย</span>
                  </div>
                ))}
              </div>
              {r.rows.map((p, i) => (
                <div className="efp-grid-row" key={p.name}>
                  <div className="efp-brand">
                    <i style={{ background: colors[i] }}>
                      {planIcons.map((Icon, j) =>
                        j === i ? (
                          <Icon key={j} className="efp-phone" size={13} />
                        ) : null,
                      )}
                    </i>
                    {p.name}
                    <small className="efp-phone">
                      {p.count.toLocaleString("en-US")} บริษัท
                    </small>
                  </div>
                  {(["m", "y"] as const).map((k) => {
                    const monthly = k === "m",
                      priceKey = monthly ? "price" : "annual",
                      period = monthly ? "รายเดือน" : "รายปี";
                    return (
                      <div
                        className={monthly ? "efp-month" : "efp-year"}
                        key={k}
                        role="group"
                        aria-label={p.name + " " + period}
                      >
                        <Field
                          context={p.name + " " + period}
                          title="จำนวนบริษัท"
                          count
                          value={p[k]}
                          set={(v) => change((a) => (a.plans[i][k] = v))}
                        />
                        <Field
                          context={p.name + " " + period}
                          title={monthly ? "บาท / เดือน" : "บาท / ปี"}
                          value={p[priceKey]}
                          set={(v) => change((a) => (a.plans[i][priceKey] = v))}
                        />
                        <div className="efp-amount">
                          <strong>
                            {money(monthly ? p.monthSales : p.yearSales)}
                          </strong>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
              <div className="efp-grid-row efp-grid-total" aria-live="polite">
                <strong>
                  <span className="efp-wide">รวมทุกแพ็กเกจ</span>
                  <span className="efp-phone">รวม</span>
                </strong>
                <div className="efp-month">
                  <span>
                    <span className="efp-wide">รายเดือน · </span>
                    {r.monthCount} บริษัท
                  </span>
                  <b>
                    {money(r.monthSales)}
                    <span className="efp-wide"> / เดือน</span>
                  </b>
                </div>
                <div className="efp-year">
                  <span>
                    <span className="efp-wide">รายปี · </span>
                    {r.yearCount} บริษัท
                  </span>
                  <b>
                    {money(r.annual)}
                    <span className="efp-wide"> / ปี</span>
                  </b>
                </div>
              </div>
            </div>
          </div>
          <small>
            ยอดขายก่อน VAT · รายได้เฉลี่ยต่อเดือน = ยอดรายเดือน + ยอดรายปี ÷ 12
          </small>
        </section>
        <nav className="efp-phone efp-shortcuts" aria-label="ทางลัดการเงิน">
          {[Coins, Wallet, CirclePlus, Megaphone, Store].map((Icon, i) => (
            <button
              key={i}
              type="button"
              onClick={() => jump(["02", "03", "04", "06", "05"][i])}
            >
              <Icon size={23} />
              <span>
                {["ต้นทุน", "ค่าใช้จ่าย", "รายได้", "รายได้", "ขายระบบ"][i]}
                <br />
                {["แพ็กเกจ", "ประจำ", "ส่วนเสริม", "โฆษณา", "App Shop"][i]}
              </span>
            </button>
          ))}
        </nav>
        <div className="efp-phone efp-overview">
          <b>สรุปและแก้ไขตัวเลข</b>
          <button
            type="button"
            onClick={() => setExpanded(allOpen ? [] : sections)}
          >
            {allOpen ? "ย่อทั้งหมด" : "ขยายทั้งหมด"}
          </button>
        </div>
        <section tabIndex={-1} id="efp-02" className="efp-sheet cost">
          {compactRow("02", "ต้นทุนแพ็กเกจ", "รวมค่ารับเงิน / เดือน", packageCost)}
          <h3>
            <i>02</i>ต้นทุนต่อบริษัท
          </h3>{" "}
          <div className="efp-scroll">
            {mobileColumns("แพ็กเกจ", "AI", "พื้นที่", "ดูแลเพิ่ม")}
            <table className="efp-edit">
              <thead>
                <tr>
                  <th rowSpan={2}>แพ็กเกจ</th>
                  <th rowSpan={2}>บริษัท</th>
                  <th colSpan={3}>ต้นทุนต่อบริษัท / เดือน</th>
                  <th colSpan={3}>เฉลี่ยต่อเดือน · ไม่รวม VAT</th>
                </tr>
                <tr>
                  {[
                    "AI",
                    "พื้นที่",
                    "ดูแลเพิ่ม",
                    "รายได้",
                    "ต้นทุน + ค่ารับเงิน",
                    "ส่วนเหลือ",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.rows.map((p, i) => (
                  <tr key={p.name}>
                    <th scope="row" style={{ color: colors[i] }}>
                      {p.name}
                      <small className="efp-phone">{p.count} บริษัท</small>
                    </th>
                    <td data-title="บริษัท">{p.count}</td>
                    {p.costs.map((c, j) => (
                      <td key={j}>
                        <Field
                          context={p.name}
                          title={["AI", "พื้นที่", "ดูแลเพิ่ม"][j]}
                          value={c}
                          set={(v) => change((a) => (a.plans[i].costs[j] = v))}
                        />
                      </td>
                    ))}
                    <td data-title="รายได้">{fmt(p.revenue)}</td>
                    <td data-title="ต้นทุน + ค่ารับเงิน" data-short="ต้นทุนรวม">
                      {fmt(p.revenue - p.left)}
                    </td>
                    <td
                      data-title="ส่วนเหลือ"
                      className={p.left < 0 ? "efp-red" : "efp-green"}
                    >
                      {fmt(p.left)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={5}>รวม {r.paid} บริษัท</th>
                  <td data-title="รายได้">{fmt(r.subscriptions)}</td>
                  <td data-title="ต้นทุน + ค่ารับเงิน" data-short="ต้นทุนรวม">
                    {fmt(packageCost)}
                  </td>
                  <td data-title="ส่วนเหลือ">
                    {fmt(r.subscriptions - packageCost)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <small>ส่วนเหลือยังไม่หักค่าใช้จ่ายประจำและบัญชีฟรี</small>
        </section>
        <section tabIndex={-1} id="efp-03" className="efp-sheet invest">
          {compactRow(
            "03",
            "ค่าใช้จ่ายประจำ",
            "ลงทุนครั้งเดียว " + money(r.initial),
            r.fixed,
          )}
          <h3>
            <i>03</i>ค่าใช้จ่ายและลงทุน
          </h3>{" "}
          <div className="efp-costs">
            {" "}
            {(["fixed", "initial"] as const).map((k, i) => (
              <section key={k}>
                <h3>
                  <span className="efp-wide">
                    {i ? "เงินลงทุนครั้งเดียว" : "ค่าใช้จ่ายประจำและบัญชีฟรี / เดือน"}{" "}
                    ·{" "}
                  </span>
                  <span className="efp-phone">
                    {i ? "ลงทุนครั้งเดียว" : "ค่าใช้จ่ายต่อเดือน"}
                  </span>
                  <b>{money(i ? r.initial : r.fixed)}</b>
                </h3>
                <div className="efp-fields">
                  {s[k].map((v, j) => (
                    <Field
                      key={j}
                      title={expenseNames(!!i)[j]}
                      value={v}
                      set={(n) => change((a) => (a[k][j] = n))}
                    />
                  ))}
                  {!i && (
                    <>
                      {field("บัญชีฟรี", "free", true)}
                      {field("ต้นทุนต่อบัญชีฟรี", "freeCost")}
                    </>
                  )}
                </div>
              </section>
            ))}
            <section>
              <h3>
                งานติดตั้งครั้งเดียว <b>รายได้ {money(r.setup)}</b>
              </h3>
              <div className="efp-fields">
                {field("จำนวนงานเดือนแรก", "installs", true)}
                {field("ราคาต่องาน", "setup")}
                {field("ต้นทุนต่องาน", "setupCost")}
              </div>
            </section>
          </div>
        </section>
        <section tabIndex={-1} id="efp-04" className="efp-sheet extras">
          {compactRow("04", "รายได้ส่วนเสริม", "ต่อเดือน · ก่อน VAT", r.extra)}
          <h3>
            <i>04</i>ส่วนเสริมรายเดือน
          </h3>{" "}
          <div className="efp-scroll">
            {mobileColumns("ส่วนเสริม", "หน่วย", "ราคา", "ต้นทุน")}
            <table className="efp-edit">
              <thead>
                <tr>
                  {[
                    "ส่วนเสริม",
                    "หน่วย / เดือน",
                    "ราคา / หน่วย",
                    "ต้นทุน / หน่วย",
                    "รายได้",
                    "เหลือหลังค่ารับเงิน",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.extras.map((e, i) => {
                  const income =
                    (e.qty * e.price) / (s.inclusive ? 1 + s.vat / 100 : 1);
                  return (
                    <tr key={i}>
                      <th scope="row">{e.name}</th>
                      {(["qty", "price", "cost"] as const).map((k, j) => (
                        <td key={k}>
                          <Field
                            context={e.name}
                            title={
                              ["หน่วย / เดือน", "ราคา / หน่วย", "ต้นทุน / หน่วย"][j]
                            }
                            count={!j}
                            value={e[k]}
                            set={(n) => change((a) => (a.extras[i][k] = n))}
                          />
                        </td>
                      ))}
                      <td data-title="รายได้">{fmt(income)}</td>
                      <td data-title="ส่วนเหลือ">
                        {fmt(income * (1 - s.fee / 100) - e.qty * e.cost)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={4}>รวมเฉพาะที่ขายเพิ่ม</th>
                  <td data-title="รายได้">{fmt(r.extra)}</td>
                  <td data-title="ส่วนเหลือ">
                    {fmt(r.extra * (1 - s.fee / 100) - r.extraCost)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
        {channels.map(({ key, title, number, unit }) => {
          const group = r[key];
          const labels = [
            unit + " / เดือน",
            "เหรียญ / " + unit,
            "ต้นทุนบาท / " + unit,
          ];
          return (
            <section
              tabIndex={-1}
              id={"efp-" + number}
              key={key}
              className={"efp-sheet efp-" + key}
            >
              {compactRow(
                number,
                key === "ads" ? "รายได้โฆษณา" : "ขายระบบ App Shop",
                key === "ads"
                  ? placementTitle + " · " + r.soldSlots + " ครั้ง/เดือน"
                  : "รายได้ต่อเดือน · ก่อน VAT",
                group.income,
              )}
              <h3>
                <i>{number}</i>
                {title}
              </h3>
              {key === "systems" ? (
                <div className="efp-rate">
                  {field("บาทต่อเหรียญ", "coinRate")}
                  <small className="efp-phone">ใช้กับระบบและโฆษณา</small>
                  <small className="efp-wide">
                    ใช้ร่วมกับโฆษณา · เริ่มจากราคาต่อเหรียญต่ำสุดของแพ็กเติมเงิน
                    ปรับตามยอดขายเฉลี่ยได้
                    <br />
                    กรอกจำนวนที่ขายต่อเดือนและต้นทุนต่อหน่วย ระบบไม่นับยอดเติมเหรียญซ้ำ
                  </small>
                </div>
              ) : (
                <div>
                  <small className="efp-phone">
                    นับแยกแต่ละตำแหน่ง · {fmt(s.coinRate)} บาท/เหรียญ
                  </small>
                  <small className="efp-wide">
                    กรอกจำนวนครั้งที่ขายต่อเดือนแยกตามตำแหน่ง ถ้าโฆษณาเดียวลง 2 จุด
                    ให้กรอกจุดละ 1 ครั้ง · ใช้อัตรา {fmt(s.coinRate)} บาทต่อเหรียญจากข้อ
                    05
                  </small>
                </div>
              )}
              {key === "ads" && (
                <div className="efp-placements">
                  <div className="efp-placement-title">
                    <strong>{placementTitle}</strong>
                    <b>
                      ขายรวม {r.soldSlots.toLocaleString("en-US")} ครั้ง / เดือน
                    </b>
                  </div>
                  <div
                    className="efp-phone efp-slotlabels"
                    style={{
                      gridTemplateColumns:
                        "minmax(0,1.8fr) repeat(" +
                        s.ads.length +
                        ",minmax(0,1fr)) minmax(0,.7fr)",
                    }}
                  >
                    <span>ตำแหน่ง</span>
                    {s.ads.map((a, i) => (
                      <span key={i}>{a.name}</span>
                    ))}
                    <span>รวม</span>
                  </div>
                  <div
                    className="efp-placement-grid"
                    data-matrix={s.ads.length === 3}
                  >
                    {r.placements.map(({ slot, qty }, index) => (
                      <div key={slot}>
                        <strong>
                          <i>{index + 1}</i>
                          {slotNames[slot]}
                        </strong>
                        {s.ads.map((a, i) => (
                          <Field
                            key={i}
                            title={a.name}
                            context={slotNames[slot]}
                            count
                            value={a.placements[slot]}
                            set={(n) =>
                              change((d) => (d.ads[i].placements[slot] = n))
                            }
                          />
                        ))}
                        <b>
                          <span className="efp-wide">รวม </span>
                          {qty.toLocaleString("en-US")}
                          <span className="efp-wide"> ครั้ง / เดือน</span>
                        </b>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="efp-sales" aria-live="polite">
                <span>
                  รายได้ต่อเดือน <b>{money(group.income)}</b>
                </span>
                <span>
                  รายได้ต่อปี <b>{money(group.income * 12)}</b>
                </span>
                <span>
                  <em className="efp-wide" style={{ fontStyle: "normal" }}>
                    เหลือหลังหักต้นทุนและค่ารับเงิน / เดือน
                  </em>
                  <em className="efp-phone" style={{ fontStyle: "normal" }}>
                    เหลือ / เดือน
                  </em>{" "}
                  <b>{money(group.left)}</b>
                </span>
              </div>
              <div className="efp-scroll">
                {mobileColumns(
                  key === "ads" ? "ระยะเวลา" : "ระบบ",
                  key === "ads" ? "ครั้ง" : "สิทธิ์",
                  "เหรียญ",
                  "ต้นทุน ฿",
                )}
                <table className="efp-edit">
                  <thead>
                    <tr>
                      {["รายการ", ...labels, "รายได้ก่อน VAT", "ส่วนเหลือ"].map(
                        (h) => (
                          <th key={h}>{h}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {group.lines.map((line, i) => (
                      <tr key={i}>
                        <th scope="row">{line.name}</th>
                        {(["qty", "coins", "cost"] as const).map((k, j) =>
                          key === "ads" && k === "qty" ? (
                            <td key={k} data-title="ครั้ง / เดือน">
                              {line.qty.toLocaleString("en-US")}
                            </td>
                          ) : (
                            <td key={k}>
                              <Field
                                title={labels[j]}
                                context={line.name}
                                count={k === "qty"}
                                value={line[k]}
                                set={(n) =>
                                  change((a) => {
                                    if (k === "qty") a.systems[i].qty = n;
                                    else a[key][i][k] = n;
                                  })
                                }
                              />
                            </td>
                          ),
                        )}
                        <td data-title="รายได้ก่อน VAT" data-short="รายได้">
                          {fmt(line.income)}
                        </td>
                        <td data-title="ส่วนเหลือ">{fmt(line.left)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!group.lines.length && <small>ไม่มีรายการเปิดขาย</small>}
              </div>
            </section>
          );
        })}
        <section tabIndex={-1} id="efp-07" className="efp-sheet tax">
          {compactRow(
            "07",
            "ภาษีขายเฉลี่ย",
            "VAT " + s.vat + "% · ค่ารับเงิน " + s.fee + "%",
            r.vat,
          )}
          <h3>
            <i>07</i>VAT และค่ารับเงิน
          </h3>{" "}
          <div className="efp-nav">
            {["ราคายังไม่รวม VAT", "ราคาที่รวม VAT แล้ว"].map((t, i) => (
              <button
                key={t}
                aria-pressed={s.inclusive === !!i}
                onClick={() => change((a) => (a.inclusive = !!i))}
              >
                {t}
              </button>
            ))}
          </div>
          <small>
            เปลี่ยนวิธีอ่านราคาทุกช่องโดยคงตัวเลขเดิม · ค่ารับชำระคิดจากยอดก่อน VAT
          </small>
          <div className="efp-fields">
            {field("VAT (%)", "vat")}
            {field("ค่ารับเงิน (%)", "fee")}
            {field("ภาษีซื้อหักได้ / เดือน", "inputVAT")}
          </div>
          <small>
            กรอกต้นทุนไม่รวมภาษีซื้อที่หักได้ ระบุภาษีซื้อแยกตามใบกำกับ
            ให้เครดิตส่วนเกินยกไปเดือนถัดไป
          </small>
        </section>{" "}
        <div tabIndex={-1} id="efp-08" className="efp-layout">
          {compactRow(
            "08",
            "กำไรปีแรก",
            "คุ้มทุน " + (r.needed(0) == null ? "—" : r.needed(0) + " บริษัท"),
            r.yearProfit,
          )}
          <section>
            <h3>สรุปต่อเดือน</h3>
            {pairs([
              ["แพ็กเกจเฉลี่ย", r.subscriptions],
              ["ส่วนเสริม", r.extra],
              ["ขายระบบ", r.systems.income],
              ["โฆษณา", r.ads.income],
              ["ยอดขายรวม VAT เฉลี่ย", r.revenue + r.vat],
              ["หักภาษีขายเฉลี่ย", r.vat],
              ["รายได้ไม่รวม VAT", r.revenue],
              ["ต้นทุนตรงทุกช่องทาง", r.direct + r.otherCosts],
              ["ค่ารับชำระ", r.fees],
              ["ค่าใช้จ่ายประจำรวมบัญชีฟรี", r.fixed],
              ["กำไรเดือนปกติ", r.profit],
            ])}
            <small>
              เฉลี่ยค่ารายปี 12 เดือน · ภาษีขายแยกออกครั้งเดียว
              ภาษีที่ต้องนำส่งดูตามเดือนรับเงินจริง
            </small>
          </section>
          <section>
            <h3>ปีแรกและเงินสด</h3>
            {pairs([
              ["กำไรเดือนแรกรวมติดตั้ง", r.first],
              ["รายได้ปีแรก", r.yearRevenue],
              ["ต้นทุนปีแรก", r.yearRevenue - r.yearProfit],
              ["กำไรปีแรก", r.yearProfit],
              ["เงินลงทุนก่อนเปิดบริการ", r.initial],
              ["เงินสดสะสมสิ้นปี", r.cash[11].balance],
            ])}
            <small>
              กำไรก่อนดอกเบี้ย ภาษีเงินได้ ค่าเสื่อมและค่าตัดจำหน่าย •
              สมมติไม่มีหนี้สูญและไม่มีการเปลี่ยนสมาชิก
            </small>
          </section>
          <section>
            <h3>จุดคุ้มทุนโดยประมาณ</h3>
            {field("กำไรเป้าหมาย / เดือน", "target")}
            {[
              [0, "คุ้มค่าใช้จ่าย"],
              [s.target, "ถึงเป้ากำไร"],
            ].map(([v, t]) => (
              <div className="efp-line" key={t}>
                <span>{t}</span>
                <b>
                  {r.needed(+v) == null ? "คำนวณไม่ได้" : r.needed(+v) + " บริษัท"}
                </b>
              </div>
            ))}
            <div className="efp-line">
              กำไรสะสมครอบเงินลงทุน
              <b>{r.payback == null ? "ยังไม่คืนทุน" : r.payback + " เดือน"}</b>
            </div>
            <small>
              คงสัดส่วนแพ็กเกจ ค่าใช้จ่าย บัญชีฟรี และยอดขายเสริม ระบบ และโฆษณาเท่าเดิม
            </small>
            {r.paid > 0 &&
              compare.map((n, i) => (
                <div className="efp-line" key={i}>
                  <Field
                    count
                    title="เทียบจำนวนบริษัท"
                    value={n}
                    set={(v) =>
                      setCompare(compare.map((old, j) => (i === j ? v : old)))
                    }
                  />
                  <b>{money(r.volume(n))} / เดือน</b>
                </div>
              ))}
          </section>
        </div>
        <section tabIndex={-1} id="efp-09">
          {compactRow(
            "09",
            "เงินสดสะสมสิ้นปี",
            "หลังหักเงินลงทุน · 12 เดือน",
            r.cash[11].balance,
          )}
          <h3>เงินสดและ VAT รายเดือน</h3>
          <small>
            รับรายปีล่วงหน้าและส่งมอบงานติดตั้งเดือนแรก · สมมตินำส่ง VAT ในเดือนเดียวกัน
            ยอดสะสมเริ่มจากหักเงินลงทุน {money(r.initial)}
          </small>
          <div className="efp-phone efp-ledger">
            <div>
              <span>เดือน</span>
              <span>เงินสดสุทธิ</span>
              <span>ยอดสะสม</span>
            </div>
            {r.cash.map((m, i) => (
              <details key={i}>
                <summary>
                  <span>
                    <ChevronDown size={15} />
                    {i + 1}
                  </span>
                  <b>{fmt(m.flow)}</b>
                  <b className={m.balance < 0 ? "efp-red" : "efp-green"}>
                    {fmt(m.balance)}
                  </b>
                </summary>
                {pairs([
                  ["รับรวม VAT", m.receipts + m.output],
                  ["ภาษีขาย", m.output],
                  ["ภาษีซื้อ", s.inputVAT],
                  ["นำส่ง", m.payable],
                  ["เครดิตยกไป", m.credit],
                  ["จ่ายก่อน VAT", m.expense],
                ])}
              </details>
            ))}
          </div>
          <div className="efp-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "เดือน",
                    "เก็บรวม VAT",
                    "ภาษีขาย",
                    "ภาษีซื้อ",
                    "นำส่ง",
                    "เครดิตยกไป",
                    "จ่ายก่อน VAT",
                    "สุทธิ",
                    "สะสม",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.cash.map((m, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    {[
                      m.receipts + m.output,
                      m.output,
                      s.inputVAT,
                      m.payable,
                      m.credit,
                      m.expense,
                      m.flow,
                      m.balance,
                    ].map((v, j) => (
                      <td key={j}>{fmt(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <div className="efp-dock">
          <select
            aria-label="ไปยังส่วนที่ต้องการ"
            value=""
            onChange={(e) => jump(e.currentTarget.value.slice(-2))}
          >
            <option value="" disabled>
              ไปที่ส่วน…
            </option>
            {[
              "แพ็กเกจ",
              "ต้นทุนต่อบริษัท",
              "ค่าใช้จ่ายและลงทุน",
              "ส่วนเสริม",
              "ขายระบบ",
              "โฆษณา",
              "VAT และค่ารับเงิน",
              "สรุปและจุดคุ้มทุน",
              "เงินสด 12 เดือน",
            ].map((label, i) => (
              <option key={label} value={"efp-0" + (i + 1)}>
                {label}
              </option>
            ))}
          </select>
          <span>
            <span className="efp-wide">กำไรต่อเดือน</span>
            <span className="efp-phone">
              {r.profit < 0 ? "ขาดทุน" : "กำไร"} / เดือน
            </span>{" "}
            <strong className={r.profit < 0 ? "efp-red" : ""}>
              {money(r.profit)}
            </strong>
          </span>
          <button className="efp-save" onClick={save}>
            <Download size={18} /> บันทึกภาพรวม
          </button>
        </div>
      </div>
    </div>
  );
}
