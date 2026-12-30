"use client";
import { useState, useEffect, useRef } from "react";
import {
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
import "./admin-financial.css";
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
            );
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
function report(canvas: HTMLCanvasElement, s: Model) {
  const r = forecast(s),
    c = canvas.getContext("2d")!;
  canvas.width = 2400;
  canvas.height = 1520;
  c.scale(2, 2);
  const g = c.createLinearGradient(0, 0, 1200, 760);
  g.addColorStop(0, "#20164b");
  g.addColorStop(1, "#5736b5");
  c.fillStyle = g;
  c.fillRect(0, 0, 1200, 760);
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
  const line = (a: string, b: string, y: number, right = false) => {
    const x = right ? 652 : 50;
    text(a, x, y, 19, "#ede9ff", 300);
    text(b, x + 496, y, 20, "#fff", 200, true);
  };
  text("แพ็กเกจ  ·  จำนวนรายเดือน / รายปี", 50, 290, 22, "#93ffe4");
  text("ต้นทุนและผลตอบแทน", 652, 290, 22, "#93ffe4");
  r.rows.forEach((p, i) =>
    line(p.name + "   " + p.m + " / " + p.y, money(p.revenue), 339 + i * 42),
  );
  line("ส่วนเสริม / เดือน", money(r.extra), 507);
  line("ภาษีขายเฉลี่ย " + s.vat + "% / เดือน", money(r.vat), 549);
  line("คงที่และบัญชีฟรี / เดือน", money(r.fixed), 339, true);
  line("ผันแปรและค่ารับเงิน / เดือน", money(r.cost - r.fixed), 381, true);
  line(
    "จุดคุ้มทุนโดยประมาณ",
    r.needed(0) == null ? "—" : r.needed(0) + " บริษัท",
    423,
    true,
  );
  line("กำไรติดตั้งครั้งเดียว", money(r.setup - r.setupExpense), 465, true);
  line("เงินลงทุนเริ่มต้น", money(r.initial), 507, true);
  line("กำไรปีแรกก่อนหักเงินลงทุน", money(r.yearProfit), 549, true);
  c.fillStyle = "#ffffff24";
  c.fillRect(48, 581, 1104, 1);
  text("เงินสดสะสมปลายปีหลังหักเงินลงทุน", 50, 634, 23);
  text(money(r.cash[11].balance), 1150, 635, 31, "#93ffe4", 520, true);
  text(
    "สถานการณ์จำลอง • จำนวนสมาชิกคงที่ 12 เดือน รายได้ไม่รวม VAT • ค่ารับชำระ " +
      s.fee +
      "% ของยอดก่อน VAT",
    50,
    690,
    17,
    "#ebe4ff",
  );
  text(
    "กำไรก่อนดอกเบี้ย ภาษีเงินได้ ค่าเสื่อมราคาและค่าตัดจำหน่าย  •  ยังไม่ใช่ผลประกอบการจริง",
    50,
    723,
    17,
    "#ebe4ff",
  );
}
export function Financial({ load }: { load?: () => Promise<PriceList> }) {
  const [tab, show] = useState(0),
    [compare, setCompare] = useState([20, 50, 100]);
  const [s, update] = useState(() => scenario(undefined, "empty")),
    [status, msg] = useState(load ? "กำลังอ่านราคา…" : "ราคาเริ่มต้น"),
    [cycle, setCycle] = useState<"m" | "y" | "both">("m");
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!load) return;
    let live = true;
    load()
      .then((c) => {
        if (live) {
          update(scenario(c, "empty"));
          msg("อ้างอิงราคาในหลังบ้านก่อนปรับ");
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
  function change(f: (a: Model) => void) {
    const next = structuredClone(s);
    f(next);
    update(next);
  }
  function switchCycle(mode: typeof cycle) {
    if (mode !== "both") {
      change((a) =>
        a.plans.forEach((p) => {
          const count = p.m + p.y;
          p.m = mode === "m" ? count : 0;
          p.y = mode === "y" ? count : 0;
        }),
      );
    }
    setCycle(mode);
  }
  function field(
    title: string,
    k:
      | "free"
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
    report(el, s);
    const a = document.createElement("a");
    a.download = "EliteFlow-Financial-" + r.paid + ".png";
    a.href = el.toDataURL();
    a.click();
  }
  if (status === "กำลังอ่านราคา…") return <p>{status}</p>;
  return (
    <div className="efp">
      <div className="efp-head">
        <div>
          <h2>
            <Calculator /> Financial
          </h2>
          <small>
            แบบจำลองสำหรับผู้บริหาร · {status} · การแก้ไขไม่กระทบราคาขายจริง
          </small>
        </div>
        <button className="efp-save" onClick={save}>
          <Download size={18} /> บันทึกภาพให้นักลงทุน
        </button>
      </div>
      <canvas hidden ref={canvas} />
      <div className="efp-kpi" aria-live="polite">
        <div>
          <span>
            <ArrowUpRight />
            รายได้เฉลี่ยก่อน VAT
          </span>
          <strong>{money(r.revenue)}</strong>ต่อเดือน · {r.paid} บริษัท
        </div>
        <div>
          <span>ภาษีขายเฉลี่ย {s.vat}%</span>
          <strong>{money(r.vat)}</strong>รวม VAT {money(r.revenue + r.vat)}
        </div>
        <div>
          <span>
            <Wallet />
            ต้นทุนรวมต่อเดือน
          </span>
          <strong>{money(r.cost)}</strong>รวมค่ารับชำระ {s.fee}%
        </div>
        <div>
          <span>
            <ChartNoAxesCombined />
            {r.profit < 0 ? "ขาดทุน" : "กำไร"}เดือนปกติ
          </span>
          <strong>{money(r.profit)}</strong>อัตรากำไร {margin(r.margin)}
        </div>
      </div>

      <section className="efp-sheet">
        <div className="efp-nav">
          {[
            "แพ็กเกจ",
            "ต้นทุนต่อบริษัท",
            "ค่าใช้จ่ายและลงทุน",
            "ส่วนเสริม",
            "VAT และค่ารับเงิน",
          ].map((name, i) => (
            <button key={name} aria-pressed={tab === i} onClick={() => show(i)}>
              {name}
            </button>
          ))}
        </div>
        <div className="efp-caption">
          <small>ช่องสีฟ้าแก้ไขได้ · คำนวณทันทีเมื่อพิมพ์</small>
          <small>
            ราคาขาย{s.inclusive ? "รวม" : "ยังไม่รวม"} VAT {s.vat}% · หน่วยบาท
          </small>
        </div>
        {tab === 0 && (
          <div className="efp-cycle">
            <b>รอบที่ใช้คำนวณกำไร</b>
            {(["m", "y", "both"] as const).map((mode, i) => (
              <button
                key={mode}
                aria-pressed={cycle === mode}
                onClick={() => switchCycle(mode)}
              >
                {["รายเดือน", "รายปี", "แยกจำนวนรายเดือน / ปี"][i]}
              </button>
            ))}
          </div>
        )}
        {tab < 2 && (
          <div className="efp-scroll">
            <table className="efp-edit" key={tab}>
              <thead>
                <tr>
                  <th rowSpan={2}>แพ็กเกจ</th>
                  {tab === 0 ? (
                    <>
                      <th rowSpan={2}>
                        {cycle === "both" ? "บริษัท (เดือน / ปี)" : "จำนวนบริษัท"}
                      </th>
                      <th colSpan={2}>เทียบราคาเมื่อทุกบริษัทเลือกรอบเดียวกัน</th>
                    </>
                  ) : (
                    <>
                      <th rowSpan={2}>บริษัท</th>
                      <th colSpan={3}>ต้นทุนต่อบริษัท / เดือน</th>
                    </>
                  )}
                  <th colSpan={3}>ผลลัพธ์ต่อเดือน · ไม่รวม VAT</th>
                </tr>
                <tr>
                  {(tab === 0
                    ? ["รวมรายเดือน", "รวมรายปี"]
                    : ["AI", "พื้นที่", "ดูแลเพิ่ม"]
                  ).map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                  <th>รายได้</th>
                  <th>ต้นทุน + ค่ารับเงิน</th>
                  <th>ส่วนเหลือ</th>
                </tr>
              </thead>
              <tbody>
                {r.rows.map((p, i) => (
                  <tr key={p.name}>
                    <th scope="row" style={{ color: colors[i] }}>
                      {p.name}
                      {tab === 0 && (
                        <div className="efp-prices">
                          {(["price", "annual"] as const).map((k, j) => (
                            <Field
                              key={k}
                              context={p.name}
                              title={j ? "฿ / ปี" : "฿ / เดือน"}
                              value={p[k]}
                              set={(n) => change((a) => (a.plans[i][k] = n))}
                            />
                          ))}
                        </div>
                      )}
                    </th>
                    {tab === 0 ? (
                      <>
                        <td className="efp-count">
                          {(["m", "y"] as const)
                            .filter((k) => cycle === "both" || cycle === k)
                            .map((k) => (
                              <Field
                                key={k}
                                context={p.name}
                                title={
                                  k === "m" ? "บริษัท / รายเดือน" : "บริษัท / รายปี"
                                }
                                count
                                value={p[k]}
                                set={(n) => change((a) => (a.plans[i][k] = n))}
                              />
                            ))}
                        </td>
                        <td
                          data-title="รวมรายเดือน"
                          className={cycle === "m" ? "efp-picked" : ""}
                        >
                          {fmt(p.monthQuote)}
                        </td>
                        <td
                          data-title="รวมรายปี"
                          className={cycle === "y" ? "efp-picked" : ""}
                        >
                          {fmt(p.yearQuote)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td data-title="บริษัท">{p.count}</td>
                        {p.costs.map((c, j) => (
                          <td key={j}>
                            <Field
                              context={p.name}
                              title={["AI", "พื้นที่", "ดูแลเพิ่ม"][j]}
                              value={c}
                              set={(v) =>
                                change((a) => (a.plans[i].costs[j] = v))
                              }
                            />
                          </td>
                        ))}
                      </>
                    )}
                    <td data-title="รายได้">{fmt(p.revenue)}</td>
                    <td data-title="ต้นทุน + ค่ารับเงิน">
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
                  <th colSpan={tab === 0 ? 2 : 5}>รวม {r.paid} บริษัท</th>
                  {tab === 0 && (
                    <>
                      <td data-title="รวมรายเดือน">{fmt(r.monthQuote)}</td>
                      <td data-title="รวมรายปี">{fmt(r.yearQuote)}</td>
                    </>
                  )}
                  <td data-title="รายได้">{fmt(r.subscriptions)}</td>
                  <td data-title="ต้นทุน + ค่ารับเงิน">{fmt(packageCost)}</td>
                  <td data-title="ส่วนเหลือ">
                    {fmt(r.subscriptions - packageCost)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {tab < 2 && (
          <small>
            {tab === 0 && "ยอดเปรียบเทียบใช้ราคาที่กรอก ไม่บวกสองรอบเข้าด้วยกัน · "}
            รายได้รายปีเฉลี่ย 12 เดือน · ส่วนเหลือของแพ็กเกจยังไม่หักค่าใช้จ่ายประจำและบัญชีฟรี
          </small>
        )}
        {tab === 2 && (
          <div className="efp-costs">
            {" "}
            {(["fixed", "initial"] as const).map((k, i) => (
              <section key={k}>
                <h3>
                  {i ? "เงินลงทุนครั้งเดียว" : "ค่าใช้จ่ายประจำและบัญชีฟรี / เดือน"} ·{" "}
                  {money(i ? r.initial : r.fixed)}
                </h3>
                <div className="efp-fields">
                  {s[k].map((v, j) => (
                    <Field
                      key={j}
                      title={
                        (i
                          ? [
                              "พัฒนาระบบ",
                              "ออกแบบและทดสอบ",
                              "อุปกรณ์",
                              "เอกสารและสัญญา",
                              "เปิดตัว",
                            ]
                          : [
                              "ทีมพัฒนา",
                              "ทีมขาย",
                              "คลาวด์กลาง",
                              "การตลาด",
                              "บัญชีและสำนักงาน",
                              "ซอฟต์แวร์",
                            ])[j]
                      }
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
              <h3>งานติดตั้งครั้งเดียว · รายได้ {money(r.setup)}</h3>
              <div className="efp-fields">
                {field("จำนวนงานเดือนแรก", "installs", true)}
                {field("ราคาต่องาน", "setup")}
                {field("ต้นทุนต่องาน", "setupCost")}
              </div>
            </section>
          </div>
        )}
        {tab === 3 && (
          <div className="efp-scroll">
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
        )}
        {tab === 4 && (
          <section>
            <h3>VAT และค่ารับชำระ</h3>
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
          </section>
        )}
      </section>
      <div className="efp-layout">
        <section>
          <h3>สรุปต่อเดือน</h3>
          {pairs([
            ["ยอดขายรวม VAT เฉลี่ย", r.revenue + r.vat],
            ["หักภาษีขายเฉลี่ย", r.vat],
            ["รายได้ไม่รวม VAT", r.revenue],
            ["ต้นทุนตรงและส่วนเสริม", r.direct + r.extraCost],
            ["ค่ารับชำระ", r.fees],
            ["ค่าใช้จ่ายประจำรวมบัญชีฟรี", r.fixed],
            ["กำไรเดือนปกติ", r.profit],
          ])}
          <small>
            เฉลี่ยค่ารายปี 12 เดือน · ภาษีขายแยกออกครั้งเดียว ภาษีที่ต้องนำส่งดูตามเดือนรับเงินจริง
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
          <small>คงสัดส่วนแพ็กเกจ ค่าใช้จ่าย บัญชีฟรี และยอดขายเสริมเท่าเดิม</small>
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
      <section>
        <h3>เงินสดและ VAT รายเดือน</h3>
        <small>
          รับรายปีล่วงหน้าและส่งมอบงานติดตั้งเดือนแรก · สมมตินำส่ง VAT ในเดือนเดียวกัน
          ยอดสะสมเริ่มจากหักเงินลงทุน {money(r.initial)}
        </small>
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
    </div>
  );
}
