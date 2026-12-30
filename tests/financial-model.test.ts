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
test("same company count quotes both cycles without double counting subscriptions", () => {
  const s = scenario();
  const r = forecast(s);
  close(r.monthQuote, 51800);
  close(r.yearQuote, 518000);
  s.plans[0].m = 5;
  s.plans[0].y = 15;
  s.plans[1].m = 1;
  s.plans[1].annual = 30000;
  const mixed = forecast(s);
  close(mixed.monthQuote, 55390);
  close(mixed.yearQuote, 548000);
  close(mixed.subscriptions, 5 * 2590 + (15 * 25900) / 12 + 3590);
});
