import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { sqliteDriver, type SqlValue } from "../src/lib/d1/driver";
import { serviceTenant } from "../src/lib/d1/common";
import { claimIngestion } from "../src/lib/d1/ingestion";
import { claimNotifications } from "../src/lib/d1/company-share";

function fixture() {
  const db = new DatabaseSync(":memory:");
  for (const file of ["0001_schema", "0007_notification_outbox_queue"])
    db.exec(readFileSync(`cloudflare/d1/${file}.sql`, "utf8"));
  db.exec("INSERT INTO companies (id, name) VALUES ('c', 'Test')");
  const sql = sqliteDriver(db);
  const add = (id: string, status: string, attempts = 0, until: string | null = null, next = "2000-01-01T00:00:00.000Z") => {
    const created = "2020-01-01T00:00:00.000Z";
    db.prepare("INSERT INTO ingestions (company_id,template,department,id,status,attempts,lease_until,created_at) VALUES ('c','{}','it',?,?,?,?,?)")
      .run(id, status, attempts, until, created);
    db.prepare("INSERT INTO notification_outbox (company_id,target,body,id,status,attempts,lease_until,created_at,next_at) VALUES ('c','test','test',?,?,?,?,?,?)")
      .run(id, status, attempts, until, created, next);
  };
  return { db, sql, add };
}

test("queue claims merge expired and queued jobs in order and never reclaim active leases", async (t) => {
  const { db, sql, add } = fixture();
  t.after(() => db.close());
  const past = "2001-01-01T00:00:00.000Z", future = "2099-01-01T00:00:00.000Z";
  add("done", "failed");
  add("busy", "processing", 1, future);
  add("missing", "processing");
  add("exhausted", "processing", 5, past);
  add("queued-limit", "queued", 5);
  add("first", "queued");
  add("expired", "processing", 4, past);
  add("delayed", "queued", 0, null, future);
  for (const id of ["a", "b", "c", "d", "target"]) add(id, "queued");
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
  assert.deepEqual(ids(await claimIngestion(sql, "target")), ["target"]);
  assert.deepEqual(ids(await claimIngestion(sql, "target")), []);
  assert.deepEqual(ids(await claimIngestion(sql)), ["first", "expired", "delayed"]);
  assert.deepEqual(ids(await claimNotifications(sql)), ["first", "expired", "a", "b", "c"]);
  assert.deepEqual(ids(await claimNotifications(sql)), ["d", "target"]);
  assert.deepEqual(await claimNotifications(sql), []);
  assert.equal(db.prepare("SELECT status FROM ingestions WHERE id='exhausted'").get()?.status, "failed");
  assert.equal(db.prepare("SELECT attempts FROM notification_outbox WHERE id='expired'").get()?.attempts, 5);
});

test("both queue branches use ordered index searches without sorting the history", async (t) => {
  const { db, sql, add } = fixture();
  t.after(() => db.close());
  const at = "2026-01-01T00:00:00.000Z";
  add("exact", "processing", 1, at);
  add("due", "queued", 0, null, at);
  const plans: string[][] = [];
  const tenant = serviceTenant({ ...sql, async all<T>(query: string, params: SqlValue[] = []) {
    plans.push(db.prepare("EXPLAIN QUERY PLAN " + query).all(...params).map((r) => String(r.detail)));
    return sql.all<T>(query, params);
  } });
  assert.deepEqual((await tenant.ingestionCandidates(at, null)).map(r => r.id), ["due"]);
  assert.deepEqual((await tenant.notificationCandidates(at)).map(r => r.id), ["due"]);
  for (const [i, index] of ["ingestion_queue", "notification_outbox_queue"].entries()) {
    assert.equal(plans[i].filter(p => p.includes("SEARCH") && p.includes(index)).length, 2, plans[i].join("\n"));
    assert.ok(!plans[i].some(p => /SCAN |TEMP B-TREE/.test(p)), plans[i].join("\n"));
  }
});
