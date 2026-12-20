import { test } from "node:test";
import assert from "node:assert/strict";
import { validateAdFile } from "../src/lib/ad-upload";
import { openLocalD1 } from "../src/lib/d1/local";
import { Tenant } from "../src/lib/d1/tenant";
import { buyFeedAd, feedAdsLive, myFeedAds, setFeedAdStatus } from "../src/lib/d1/billing-ads";

function box(name: string, ...parts: Buffer[]) {
  const data = Buffer.concat([Buffer.alloc(8), ...parts]);
  data.writeUInt32BE(data.length);
  data.write(name, 4);
  return data;
}
function movie(ms: number, sampleMs = ms) {
  const header = Buffer.alloc(20);
  header.writeUInt32BE(1000, 12);
  header.writeUInt32BE(ms, 16);
  const samples = Buffer.alloc(16);
  samples.writeUInt32BE(1, 4);
  samples.writeUInt32BE(1, 8);
  samples.writeUInt32BE(sampleMs, 12);
  const media = box("mdia", box("mdhd", header), box("hdlr", Buffer.alloc(8), Buffer.from("vide")),
    box("minf", box("stbl", box("stts", samples))));
  return new File([box("moov", box("mvhd", header), box("trak", media)), box("mdat", Buffer.alloc(10))],
    "clip.mp4", { type: "video/mp4" });
}

test("ads: accept five seconds, reject longer movies, inconsistent timing and invalid files", async () => {
  assert.equal((await validateAdFile(movie(5000))).ext, "mp4");
  await assert.rejects(validateAdFile(movie(5001)), /5 วินาที/);
  await assert.rejects(validateAdFile(movie(4000, 6000)), /5 วินาที/);
  await assert.rejects(validateAdFile(new File(["bad"], "clip.mov", { type: "video/quicktime" })), /วิดีโอ/);
  await assert.rejects(validateAdFile(new File(["not a photo"], "photo.jpg", { type: "image/jpeg" })), /รูป/);
});

test("ads: media survives purchase and is served in the active feed without exposing the storage key", async () => {
  const db = openLocalD1(":memory:");
  const company = crypto.randomUUID(), other = crypto.randomUUID();
  await db.run("INSERT INTO companies(id,name) VALUES (?, 'A'), (?, 'B')", [company, other]);
  await db.run("INSERT INTO coin_wallets(company_id,balance) VALUES (?, 30)", [company]);
  const tenant = (companyId: string) => new Tenant(db, { companyId, userId: crypto.randomUUID(), role: "owner", departments: [], email: "a@example.com" });
  const owner = tenant(company), viewer = tenant(other);
  const key = `ads/${company}/clip.mov`;
  const ad = await buyFeedAd(owner, "d3", { title: "New", media_key: key });
  assert.equal(ad.media_key, key);
  const [live] = await feedAdsLive(viewer);
  assert.deepEqual(live.media, { url: `/api/ads/${ad.id}/media`, video: true });
  assert.ok(!("media_key" in live));
  assert.deepEqual(await feedAdsLive(owner), []);
  const [mine] = await myFeedAds(owner);
  assert.deepEqual(mine.media, live.media);
  assert.ok(!("media_key" in mine));
  await setFeedAdStatus(owner, ad.id, "paused");
  assert.deepEqual(await feedAdsLive(viewer), []);
  assert.deepEqual((await myFeedAds(owner))[0].media, live.media);
});

test("placements are independent, preserve legacy ads and charge per selected slot", async () => {
  const db = openLocalD1(":memory:");
  const company = crypto.randomUUID(), other = crypto.randomUUID();
  await db.run("INSERT INTO companies(id,name) VALUES (?, 'A'), (?, 'B')", [company, other]);
  await db.run("INSERT INTO coin_wallets(company_id,balance) VALUES (?, 150)", [company]);
  const tenant = (companyId: string) => new Tenant(db, { companyId, userId: crypto.randomUUID(), role: "owner", departments: [], email: "a@example.com" });
  const owner = tenant(company), viewer = tenant(other);
  await buyFeedAd(owner, "d3", { title: "old" });
  await buyFeedAd(owner, "d3", { title: "overview only", placements: ["dashboard"] });
  await assert.rejects(buyFeedAd(owner, "d3", { title: "stale", placements: ["feed", "sidebar"], quotedCoins: 30 }), /ราคาเปลี่ยน/);
  const network = await buyFeedAd(owner, "d3", { title: "network", quotedCoins: 60, placements: ["feed", "sidebar"] });
  assert.equal(network.coins, 60);
  assert.equal((await db.all("SELECT delta FROM coin_ledger WHERE ref=?", [network.id]))[0].delta, -60);
  await assert.rejects(buyFeedAd(owner, "d3", { title: "all", placements: ["dashboard", "feed", "sidebar"] }), /90/);
  await buyFeedAd(owner, "d3", { title: "right", placements: ["sidebar"] });
  for (const slot of ["dashboard", "feed", "sidebar"] as const) {
    const titles = (await feedAdsLive(viewer, slot)).map(a => a.title).sort();
    assert.deepEqual(titles, slot === "dashboard" ? ["old", "overview only"] : slot === "feed" ? ["network", "old"] : ["network", "old", "right"]);
    assert.deepEqual(await feedAdsLive(owner, slot), []);
  }
  assert.deepEqual((await myFeedAds(owner)).find(a => a.title === "network")?.placements, ["feed", "sidebar"]);
  assert.equal((await db.all("SELECT balance FROM coin_wallets"))[0].balance, 0);
});

test("stories accept exactly one minute and reject longer video timelines", async () => {
  const { maxStorySeconds } = await import("../src/lib/ad-media");
  assert.equal((await validateAdFile(movie(60000), maxStorySeconds)).ext, "mp4");
  await assert.rejects(validateAdFile(movie(60001), maxStorySeconds), /60 วินาที/);
  await assert.rejects(validateAdFile(movie(30000, 61000), maxStorySeconds), /60 วินาที/);
});
