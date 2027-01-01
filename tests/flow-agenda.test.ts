import { test } from "node:test";
import assert from "node:assert/strict";
import { agendaQuery, agendaResult } from "../src/lib/flow-agenda";
import type { Entity } from "../src/lib/types";
const today = "2027-01-02";
const row = (id: string, kind: string, data: Record<string, unknown>) =>
  ({
    id,
    kind,
    data: { name: id, ...data },
    company_id: "co",
    department: "Operations",
    created_at: today,
    updated_at: today,
    created_by: "user",
    version: 1,
    archived_at: null,
  }) satisfies Entity;
test("Thai questions and corrections retrieve the original, no draft", () => {
  const rows = [
    row("ep", "events", {
      startDate: today,
      endDate: "2027-01-03",
      startTime: "09:00",
      location: "สตูดิโอ",
      notes: "ถ่ายคอนเทนต์",
    }),
    row("old", "tasks", { dueDate: today }),
  ];
  for (const text of [
    "พรุ่งนี้กูมีไปไหนป่ะ",
    "ไม่มีเหี้ยอะไรกูบันทึกไว้พรุ่งนี้ถ่ายคอนเทนต์ควาย",
    "3/1/2570 มีงานอะไรบ้าง",
    "พรุ่งนี้มีอะไรบ้าง",
  ]) {
    const result = agendaResult(rows, agendaQuery(text, today)!);
    assert.deepEqual(result.actions, []);
    assert.deepEqual(
      result.cards.map((c) => c.view),
      ["events?record=ep"],
    );
    assert.match(result.cards[0].sub, /09:00.*สตูดิโอ.*ถ่ายคอนเทนต์/);
  }
});
test("no preview limit, undated and finished included, archived excluded", () => {
  const rows: Entity[] = Array.from({ length: 55 }, (_, i) =>
    row(String(i), "tasks", { status: "done" }),
  );
  rows.push(
    { ...rows[0], archived_at: today },
    row("xyz", "projects", { startDate: today }),
    row("wo", "work_orders", { dueDate: today }),
  );
  const result = agendaResult(rows, agendaQuery("มีงานอะไรบ้างทั้งหมด", today)!);
  assert.equal(result.cards.length, 57);
  assert.equal(result.cards[0].view, "projects?id=xyz");
  assert.equal(
    agendaResult(rows, agendaQuery("งานใกล้ครบกำหนด", today)!).cards.length,
    1,
  );
});
test("explicit commands and finance still route normally", () => {
  for (const text of [
    "ช่วยสร้างงานพรุ่งนี้",
    "เพิ่มงานประชุมพรุ่งนี้",
    "ลบงานพรุ่งนี้",
    "วันนี้ยอดขายเท่าไร",
    "เปิดหน้างาน",
    "เช็คพนักงานวันนี้",
  ])
    assert.equal(agendaQuery(text, today), null, text);
  assert.equal(
    agendaQuery("แล้วพรุ่งนี้ล่ะ", today, "วันนี้มีงานอะไรบ้าง")?.from,
    "2027-01-03",
  );
});
