import type { AssistantStyle } from "./assistant-style";

export type AgendaSpeech = {
  day: string;
  time: string;
  until: string;
  location: string;
  detail: string;
  status: string;
};
type Card = { title: string; sub: string; agenda?: AgendaSpeech };

function clock(value: string) {
  return value.replace(/\b(\d{1,2}):(\d\d)\b(?:\s*น\.)?/g, (_, h, m) => {
    const hour = +h;
    const name =
      hour === 0
        ? "เที่ยงคืน"
        : hour === 12
          ? "เที่ยง"
          : hour < 6
            ? "ตี " + hour
            : hour < 12
              ? hour + " โมงเช้า"
              : hour < 16
                ? "บ่าย " + (hour - 12) + " โมง"
                : hour < 19
                  ? hour - 12 + " โมงเย็น"
                  : hour === 19
                    ? "หนึ่งทุ่ม"
                    : hour - 18 + " ทุ่ม";
    if (+m === 30) return name.replace(/เช้า$|เย็น$/, "") + "ครึ่ง";
    return name + (+m ? " " + Number(m) + " นาที" : "");
  });
}
function spoken(text: string) {
  return clock(
    text
      .replace(/https?:\/\/\S+/gi, "ลิงก์ในบันทึก")
      .replace(/\bep\.?\s*0*(\d+)\b/gi, "ตอนที่ $1")
      .replace(/[·—–]/g, ", ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

export function noteExcerpt(title: string, notes: string) {
  const compact = (s: string) => s.toLowerCase().replace(/[\s.\-–—]/g, "");
  const lines = notes
    .replace(/https?:\/\/\S+/gi, "")
    .split(/[\n•]+/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s &&
        !compact(title).includes(compact(s)) &&
        !/^(?:เวลา\s*)?\d{1,2}:\d\d(?:\s*น\.)?$/.test(s),
    );
  const line =
    lines.find((s) => /เตรียม|ต้อง|อย่าลืม|นำไป|ส่งให้|ตรวจสอบ/.test(s)) ||
    lines[0] ||
    "";
  if (line.length <= 115) return line;
  const cut = line.slice(0, 115).lastIndexOf(" ");
  return cut > 25 ? line.slice(0, cut) : "";
}

function tip(text: string) {
  if (/ถ่าย|คอนเทน[ตท]|วิดีโอ|อัดคลิป/.test(text))
    return "ลองทวนสคริปต์ เช็กแบตกล้อง แล้วอัดเสียงทดสอบก่อนถ่าย";
  if (/นัดลูกค้า|พบลูกค้า|เสนอราคา/.test(text))
    return "ลองทบทวนสิ่งที่ลูกค้าขอไว้ แล้วเตรียมตัวเลขกับเอกสารที่จะใช้คุย";
  if (/ประชุม|คุยทีม|มีตติ้ง/.test(text))
    return "ลองจดประเด็นที่ต้องตัดสินใจ แล้วเตรียมเอกสารให้พร้อมก่อนประชุม";
  if (/ส่ง|รายงาน|ตรวจ/.test(text))
    return "ลองเผื่อเวลาเช็กไฟล์และตรวจรายละเอียดอีกครั้งก่อนส่ง";
  return "ลองจดสิ่งที่ต้องเตรียม แล้วเลือกทำส่วนที่สำคัญที่สุดก่อน";
}

// Render from saved fields for both automatic speech and replay. Older messages only have the card text.
export function spokenReply(
  reply: string,
  cards: Card[],
  style: AssistantStyle,
  today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }),
) {
  if (!cards.length) return reply;
  if (!cards.every((c) => c.agenda))
    return [reply, ...cards.map((c) => spoken(c.title + " " + c.sub))].join(
      "\n",
    );
  const dateName = (day: string) => {
    if (!day || !Number.isFinite(Date.parse(day))) return "ยังไม่ระบุวัน";
    const diff = (Date.parse(day) - Date.parse(today)) / 86400000;
    return diff === 0
      ? "วันนี้"
      : diff === 1
        ? "พรุ่งนี้"
        : diff === 2
          ? "มะรืนนี้"
          : new Date(day).toLocaleDateString("th-TH", {
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            });
  };
  const sameDay = cards.every((c) => c.agenda!.day === cards[0].agenda!.day);
  const intro = [
    style.lead,
    sameDay && cards[0].agenda!.day ? dateName(cards[0].agenda!.day) : "",
    "มี " + cards.length + " รายการ" + style.ending,
  ]
    .filter(Boolean)
    .join(" ");
  const lines = [intro];
  let advised = false;
  for (const [index, c] of cards.entries()) {
    const a = c.agenda!;
    const closed = /ยกเลิก|เสร็จแล้ว|เสร็จสิ้น|เผยแพร่แล้ว|ส่งแล้ว|อนุมัติแล้ว/.test(
      a.status,
    );
    const when = a.time
      ? clock(a.time) + (a.until ? " ถึง " + clock(a.until) : "")
      : "";
    const prefix =
      cards.length === 1
        ? ""
        : index === 0
          ? "งานแรก"
          : index === cards.length - 1
            ? "สุดท้าย"
            : "ถัดมา";
    lines.push(
      [
        prefix,
        !sameDay || !a.day ? dateName(a.day) : "",
        when,
        spoken(c.title),
        a.location ? "ที่ " + spoken(a.location) : "",
        closed ? a.status : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
    if (a.detail) lines.push("ในโน้ตเขียนไว้ว่า " + spoken(a.detail));
    if (!advised && !closed && (!a.day || a.day >= today)) {
      advised = true;
      const advice = tip(c.title + " " + a.detail);
      lines.push(
        (style.familiar ? "กูแนะนำว่า " : "แนะนำว่า ") + advice + style.ending,
      );
    }
  }
  return lines.join("\n");
}
