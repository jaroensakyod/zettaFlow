import { test } from "node:test";
import assert from "node:assert/strict";
import { assistantStyle } from "../src/lib/assistant-style";
import { speechChunks } from "../src/lib/assistant-voice";
import { spokenReply } from "../src/lib/flow-speech";
import { agendaQuery, agendaResult } from "../src/lib/flow-agenda";
import type { Entity } from "../src/lib/types";

const today = "2027-01-02",
  day = "2027-01-03",
  style = assistantStyle("portrait_kai");
const row = (id: string, kind: string, data: Entity["data"]): Entity => ({
  id,
  kind,
  data,
  company_id: "co",
  department: "Operations",
  created_at: today,
  updated_at: today,
  created_by: "user",
  version: 1,
  archived_at: null,
});
test("spoken agenda includes ordered titles, dates, times, location, note and one relevant suggestion", () => {
  const rows = [
    row("t", "tasks", {
      name: "ส่งเอกสาร",
      dueDate: day,
      notes: "เวลา 14:30 น.",
    }),
    row("e", "events", {
      name: "ถ่ายคอนเทนต์ EP.01 — อิสระในการทำงาน",
      startDate: day,
      startTime: "09:00",
      location: "เชียงใหม่",
      notes: "อิสระในการทำงาน\nชื่อตอน วันทำงาน\nเตรียมไมค์ให้พร้อม",
    }),
  ];
  const { cards, reply } = agendaResult(
    rows,
    agendaQuery("พรุ่งนี้มีงานอะไรบ้าง", today)!,
  );
  const speech = spokenReply(reply, cards, style, today);
  assert.match(speech, /พรุ่งนี้ มี 2 รายการ/);
  assert.match(speech, /9 โมงเช้า ถ่ายคอนเทนต์ ตอนที่ 1.*เชียงใหม่/);
  assert.match(speech, /เตรียมไมค์ให้พร้อม/);
  assert.match(speech, /แนะนำว่า.*สคริปต์/);
  assert.match(speech, /บ่าย 2 โมงครึ่ง ส่งเอกสาร/);
  assert.equal(speech.match(/อิสระในการทำงาน/g)?.length, 1);
  assert.doesNotMatch(speech, /กดที่รายการ|กู|มึง/);
  assert.match(spokenReply(reply, cards, style, day), /วันนี้/);
});
test("no invented time or advice on cancelled event and previous cards still read out", () => {
  const { cards, reply } = agendaResult(
    [
      row("e", "events", {
        name: "ประชุมทีม",
        startDate: day,
        status: "cancelled",
      }),
    ],
    agendaQuery("พรุ่งนี้มีงานอะไรบ้าง", today)!,
  );
  const speech = spokenReply(reply, cards, style, today);
  assert.match(speech, /ประชุมทีม ยกเลิก/);
  assert.doesNotMatch(speech, /โมง|แนะนำ/);
  assert.match(
    spokenReply("มี 1 รายการ", [{ title: "ชื่อเดิม", sub: "รายละเอียด" }], style),
    /ชื่อเดิม รายละเอียด/,
  );
  assert.equal(spokenReply("ไม่มีงาน", [], style), "ไม่มีงาน");
});
test("long local and online responses retain every title and stay within limits", () => {
  const text = Array.from(
    { length: 50 },
    (_, i) => "ประชุมกับทีมขายชุดที่ " + i + " เพื่อเตรียมเอกสาร",
  ).join("\n");
  for (const size of [180, 400]) {
    const chunks = speechChunks(text, size);
    assert.ok(chunks.length > 1 && chunks.every((c) => c.length <= size));
    assert.equal(
      chunks.join(" ").replaceAll("\n", " "),
      text.replaceAll("\n", " "),
    );
  }
});
