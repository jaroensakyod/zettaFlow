import { noteExcerpt } from "./flow-speech";
import { matchingNotes, plannerLink } from "./planner-link";
import { statusLabels } from "./catalog";
import { addDays, parseDue } from "./flow-intent";
import type { Entity } from "./types";

const sources: Record<string, string> = {
  events: "กิจกรรม",
  tasks: "งาน",
  work_orders: "ใบสั่งงาน",
  projects: "โปรเจกต์",
  deals: "ดีล",
  content: "กำหนดเผยแพร่",
  design_requests: "บรีฟออกแบบ",
  data_requests: "คำขอข้อมูล",
};
export const agendaKinds = Object.keys(sources);

export function agendaQuery(message: string, today: string, previous = "") {
  const text = message.replace(/\s/g, "");
  if (
    /^(?:ช่วย)?(?:เปิดหน้า|ไปหน้า|พาไป|สร้าง|เพิ่ม|มอบหมาย|ตั้งเตือน|เตือน|จดให้|ลบ|ยกเลิก|แก้ไข|บันทึก(?!ไว้|อะไร|ไหน))/.test(
      text,
    ) ||
    /(?:ช่วย|ขอให้|อยากให้)(?:สร้าง|เพิ่ม|จด|ตั้ง|นัด|บันทึก)|(?:สร้าง|เพิ่ม|จด|เตือน|นัด|บันทึก).*ให้(?:หน่อย|ที|ด้วย)|ใบแจ้งหนี้|ยอดขาย|กำไร|สต็อก|รายได้|แจ้งปัญหา/.test(
      text,
    )
  )
    return null;
  if (
    /^(?:ช่วย)?(?:นัด|จด|ตั้ง|จัดตาราง)/.test(text) &&
    !/อะไร|บ้าง|ไหน|ไหม|มั้ย|หรือเปล่า|ไว้/.test(text)
  )
    return null;
  const week = /(?:สัปดาห์|(?<!วัน)อาทิตย์)(นี้|หน้า)/.exec(text);
  const month = /เดือน(นี้|หน้า)/.exec(text);
  const iso = text.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  const day =
    iso || (/เมื่อวาน/.test(text) ? addDays(today, -1) : parseDue(text, today));
  const dated = !!(week || month || day);
  if (/^(?:เปิด|ไปที่|พาไป)/.test(text) && !dated) return null;
  const topic =
    /(?:(?<!พนัก|ราย|ใช้|ทำ)งาน|นัด|ประชุม|กิจกรรม|ตารางงาน|ตารางนัด|ตารางวันนี้|ตารางพรุ่งนี้|แพลน|ปฏิทิน|คิว|บันทึกไว้|จดไว้|บันทึกแล้ว|บันทึกไป|กำหนดการ|ต้องทำอะไร|มีอะไรต้องทำ|มีไปไหน|ต้องไปไหน)/;
  const asking =
    /มี|บันทึกไว้|จดไว้|ค้าง|ใกล้|เลยกำหนด|ครบกำหนด|ต้องทำ|อะไร|บ้าง|ไหน|ทั้งหมด|ทุกงาน|กี่|เช็[คก]|ค้น|หางาน|ดู|สรุป|แสดง|บอก|หรือเปล่า|ไหม|มั้ย|\?/;
  if (
    !(
      topic.test(text) &&
      (dated || asking.test(text) || /^(งาน|นัด|ตาราง|แพลน)$/.test(text))
    ) &&
    !(
      dated &&
      (/ไปไหน|ทำไร|ทำอะไร|มีไร|มีอะไร|ว่าง|ไปที่ไหน/.test(text) ||
        (/^(แล้ว)?(วันนี้|พรุ่งนี้|มะรืน|เมื่อวาน)/.test(text) && topic.test(previous)))
    ) &&
    !/มีบันทึกอะไร|บันทึกอะไรไว้|มีอะไรที่.*บันทึก/.test(text)
  )
    return null;
  let from = "",
    to = "";
  if (week) {
    from = addDays(
      today,
      -((new Date(today).getUTCDay() + 6) % 7) + (week[1] === "หน้า" ? 7 : 0),
    );
    to = addDays(from, 6);
  } else if (month) {
    from = today.slice(0, 7) + "-01";
    if (month[1] === "หน้า") from = addDays(from, 32).slice(0, 7) + "-01";
    to = addDays(addDays(from, 32).slice(0, 7) + "-01", -1);
  } else if (day) from = to = day;
  const mode = /เลยกำหนด|เกินกำหนด/.test(text)
    ? "late"
    : /ใกล้|deadline/i.test(text)
      ? "due"
      : /ค้าง|ยังไม่เสร็จ|ต้องทำ/.test(text)
        ? "pending"
        : "all";
  if (!dated && mode === "due") to = addDays(today, 3);
  return { from, to, mode, today };
}
const fmt = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
function dates(a: string, b: string) {
  const show = (s: string) =>
    s && !isNaN(Date.parse(s)) ? fmt.format(new Date(s)) : "";
  return a && a !== b ? show(a) + " – " + show(b) : show(b) || "ไม่ระบุวัน";
}
export function agendaResult(
  rows: Entity[],
  query: NonNullable<ReturnType<typeof agendaQuery>>,
) {
  const { from, to, mode, today } = query;
  const events = new Map<string, Entity[]>();
  for (const row of rows) {
    if (row.kind !== "events") continue;
    const date = String(row.data.startDate);
    if (!events.has(date)) events.set(date, []);
    events.get(date)!.push(row);
  }
  const items = rows
    .flatMap((row) => {
      const { kind, id, data: d, archived_at } = row;
      if (archived_at || !agendaKinds.includes(kind)) return [];
      const start = String(
        d.startDate || d.dueDate || d.publishDate || d.date || d.endDate || "",
      );
      const end = String(d.endDate || d.dueDate || start);
      if (
        (mode === "due" || mode === "late") &&
        !d.dueDate &&
        !d.endDate &&
        !d.publishDate &&
        kind !== "events"
      )
        return [];
      const status = String(d.status || "");
      if (
        mode !== "all" &&
        /^(done|completed|cancelled|เสร็จแล้ว|ยกเลิก|เผยแพร่แล้ว|ส่งแล้ว|อนุมัติแล้ว)$/.test(
          status,
        )
      )
        return [];
      if (mode === "late" && (!end || end >= today)) return [];
      if (
        (from || to) &&
        (!start || end < from || (to && (mode === "due" ? end : start) > to))
      )
        return [];
      const time = String(d.startTime || d.time || "").slice(0, 5);
      const day = from && start < from && end >= from ? from : start;
      const notes = String(d.notes || d.description || d.purpose || "").trim();
      const noteTime = /^(?:เวลา\s*)?(\d{1,2}:\d\d)(?:\s*น\.)?$/m.exec(
        notes,
      )?.[1];
      const speechTime = time || noteTime?.padStart(5, "0") || "";
      const sub = [
        sources[kind],
        dates(start, end),
        [time, d.endTime].filter(Boolean).join("–"),
        d.location,
        d.assignee || d.owner || d.designer,
        statusLabels[status] || status,
        notes.length > 160 ? notes.slice(0, 160) + "…" : notes,
      ]
        .filter(Boolean)
        .join(" · ");
      const notesForTask =
        kind === "tasks" ? matchingNotes(row, events.get(start) || []) : [];
      const view =
        notesForTask.length === 1
          ? plannerLink("events", notesForTask[0].id, start)
          : kind === "events" || kind === "tasks"
            ? plannerLink(kind, id, start)
            : kind +
              (kind === "projects" ? "?id=" : "?record=") +
              encodeURIComponent(id);
      return [
        {
          key: (day || "9999") + (speechTime || "99"),
          card: {
            title: String(d.name || sources[kind]),
            sub,
            view,
            agenda: {
              day,
              time: day === start ? speechTime : "",
              until: day === end ? String(d.endTime || "") : "",
              location: String(d.location || ""),
              status: statusLabels[status] || status,
              detail: noteExcerpt(String(d.name || ""), notes.slice(0, 160)),
            },
          },
        },
      ];
    })
    .sort((a, b) => a.key.localeCompare(b.key));
  const scope =
    (mode === "late"
      ? "เลยกำหนด"
      : mode === "pending"
        ? "งานค้าง "
        : mode === "due"
          ? "ครบกำหนดถึง "
          : "") +
    (to ? dates(from, to) : mode === "all" ? "ทุกวัน รวมงานที่ไม่ระบุวัน" : "");
  return {
    reply:
      scope +
      " · " +
      (items.length
        ? "พบ " + items.length + " รายการ กดที่รายการเพื่อเปิดต้นฉบับได้เลยค่ะ"
        : "ไม่พบบันทึกในงานและปฏิทินที่คุณมีสิทธิ์ดูค่ะ"),
    actions: [],
    cards: items.map((i) => i.card),
    engine: "rules",
  };
}
