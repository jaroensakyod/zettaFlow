import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { validateEntity } from "../src/lib/domain";
import { validatePayload } from "../src/lib/d1/validate";

test("event file positions survive API and D1 validation independently of the 10,000-character note", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(readFileSync("cloudflare/d1/0001_schema.sql", "utf8"));
    db.exec(readFileSync("cloudflare/d1/0003_seed.sql", "utf8"));
    const migration = readFileSync("cloudflare/d1/0015_event_note_layout.sql", "utf8");
    db.exec(migration);
    db.exec(migration);
    const row = db.prepare("select fields from entity_schemas where kind='events'").get() as { fields: string };
    const fields = JSON.parse(row.fields);
    assert.equal(fields.filter((f: {key:string}) => f.key === "noteLayout").length, 1);
    const noteLayout = JSON.stringify([["img", 1], ["pdf", 1], ["img2", 10000]]);
    const notes = "ก".repeat(10000);
    const data = validateEntity("events", { status: "planning", name: "ประชุม", startDate: "2027-01-01", notes, noteLayout });
    const stored = await validatePayload(fields, data, async () => false);
    assert.equal(stored.notes, notes);
    assert.equal(stored.noteLayout, noteLayout);
  } finally {
    db.close();
  }
});
