import { test } from "node:test";
import assert from "node:assert/strict";
import { scenario, forecast } from "../src/lib/financial-model";
const close = (a: number, b: number) =>
  assert.ok(Math.abs(a - b) < 0.005, a + " vs " + b);
test("Starter 20 • VAT exclusive, inclusive and credit carry", () => {
  const m = scenario(),
    r = forecast(m);
  close(r.revenue, 51800);
  close(r.profit, -55754);
  close(r.vat, 3626);
  m.inclusive = true;
  m.inputVAT = 4000;
  const t = forecast(m);
  close(t.revenue, 51800 / 1.07);
  close(t.vat + t.revenue, 51800);
  close(t.cash[11].credit, (4000 - t.vat) * 12);
  close(t.cash[11].balance, t.yearProfit - t.initial - t.cash[11].credit);
});
test("50 subscriptions match financial workbook including setup and annual advance", () => {
  const m = scenario(undefined, "mix"),
    r = forecast(m);
  close(r.revenue, 208316.67);
  close(r.cost, 144999.5);
  close(r.yearProfit, 788306);
  close(r.cash[0].output, 45738);
  close(r.cash[11].balance, 578306);
  assert.equal(r.needed(0), 31);
  assert.equal(r.needed(m.target), 46);
  assert.equal(r.payback, 3);
});
test("zero volume, edited prices and add-ons", () => {
  const m = scenario(undefined, "empty");
  assert.equal(forecast(m).needed(0), null);
  m.plans[0].price = 1000;
  m.plans[0].m = 1;
  m.extras[0].qty = 2;
  const r = forecast(m);
  close(r.revenue, 2198);
  close(r.cost, 100000 + 300 + 240 + 2198 * 0.03);
  close(r.volume(1), r.profit);
});
test("monthly and annual subscriptions keep independent counts, prices and cash flows", () => {
  const s = scenario();
  close(forecast(s).annual, 0);
  s.plans[0].y = 5;
  s.plans[1].m = 1;
  s.plans[1].y = 2;
  s.plans[1].annual = 30000;
  const mixed = forecast(s);
  assert.deepEqual(
    [mixed.monthCount, mixed.yearCount, mixed.paid],
    [21, 7, 28],
  );
  close(mixed.monthSales, 55390);
  close(mixed.annual, 189500);
  close(mixed.subscriptions, 55390 + 189500 / 12);
  close(mixed.cash[0].receipts, 244890);
  close(mixed.cash[1].receipts, 55390);
  s.inclusive = true;
  s.plans[0].m = 0;
  const changed = forecast(s);
  close(changed.monthSales, 3590 / 1.07);
  close(changed.annual, 189500 / 1.07);
  close(changed.rows[0].monthSales, 0);
  close(changed.rows[0].yearSales, 129500 / 1.07);
});

test("App Shop and ads use edited coin prices once per sale and include fees, costs and VAT", () => {
  const m = scenario(
    {
      plans: [],
      addons: [],
      coinPacks: [
        { coins: 100, price: 900 },
        { coins: 50, price: 500 },
      ],
      shop: {
        items: [
          { name: "A", price: 100, kind: "system", active: true },
          { name: "B", price: 50, kind: "system", active: false },
          { name: "C", price: 50, kind: "theme", active: true },
        ],
        adPackages: [{ name: "Ads", days: 3, coins: 10 }],
      },
    },
    "empty",
  );
  assert.equal(m.systems.length, 1);
  assert.equal(m.coinRate, 9);
  Object.assign(m.systems[0], { qty: 2, cost: 100 });
  m.ads[0].cost = 10;
  m.ads[0].placements = { dashboard: 1, feed: 1, sidebar: 1 };
  const r = forecast(m);
  close(r.systems.income, 1800);
  close(r.ads.income, 270);
  close(r.soldSlots, 3);
  close(r.ads.cost, 30);
  close(r.revenue, 2070);
  close(r.paid, 0);
  close(r.profit, 2070 * 0.97 - 230 - 100000);
  close(r.yearProfit, r.profit * 12);
  close(r.cash[11].balance, r.yearProfit - r.initial);
  close(r.cash[0].payable, 2070 * 0.07);
  m.inclusive = true;
  m.coinRate = 10.7;
  m.plans[0].m = 1;
  const v = forecast(m);
  close(v.ads.income, 300);
  close(v.systems.income, 2000);
  close(v.volume(1), v.profit);
  close(v.cash[0].flow, v.profit);
});

test("Ad placements aggregate across durations without charging unselected slots", () => {
  const m = scenario(undefined, "empty");
  m.ads[0].placements.feed = 2;
  m.ads[1].placements.feed = 1;
  m.ads[1].placements.sidebar = 3;
  const r = forecast(m);
  assert.deepEqual(
    r.placements.map((p) => p.qty),
    [0, 3, 3],
  );
  close(r.soldSlots, 6);
  close(r.revenue, (2 * 30 + 4 * 60) * m.coinRate);
  close(r.cash[11].balance, r.yearProfit - r.initial);
});
