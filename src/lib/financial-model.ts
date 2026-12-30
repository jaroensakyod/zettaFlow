import { adSlots, type AdSlot } from "./ad-placements";
import { plans, addons, VAT, overageRates } from "./billing";

export type PriceList = {
  coinPacks?: { coins: number; price: number }[];
  shop?: {
    items: { kind: string; name: string; price: number; active: boolean }[];
    adPackages: { name: string; days: number; coins: number }[];
  } | null;
  plans: { id: string; monthly: number; yearly: number }[];
  addons: { id: string; price: number }[];
};
const costs: Record<string, number[]> = {
  starter: [150, 50, 100],
  growth: [300, 80, 170],
  business: [600, 150, 300],
  enterprise: [1500, 300, 600],
};
export function scenario(
  catalog: PriceList = { plans, addons },
  preset = "starter",
) {
  const rates = catalog.coinPacks
    ?.map((p) => p.price / p.coins)
    .filter((n) => Number.isFinite(n) && n > 0);
  const systems = catalog.shop?.items
    .filter((p) => p.kind === "system" && p.active)
    .map((p) => ({ name: p.name, coins: p.price })) ?? [
    { name: "ระบบบริหารคอนโด / ปล่อยเช่า", coins: 1200 },
    { name: "ระบบบริหารคลินิกความงาม", coins: 1500 },
    { name: "ระบบบริหารร้านอาหารและคาเฟ่", coins: 900 },
    { name: "ระบบบริหารคลินิกการแพทย์", coins: 1800 },
    { name: "ระบบอสังหาริมทรัพย์ (โครงการ)", coins: 2000 },
  ];
  const ads = catalog.shop?.adPackages.map((p) => ({
    name: p.name.includes(p.days + " วัน")
      ? p.name
      : p.name + " · " + p.days + " วัน",
    coins: p.coins,
  })) ?? [
    { name: "3 วัน", coins: 30 },
    { name: "7 วัน", coins: 60 },
    { name: "30 วัน", coins: 200 },
  ];
  const blank = ({ name, coins }: { name: string; coins: number }) => ({
    name,
    coins,
    qty: 0,
    cost: 0,
  });
  const mix = preset === "mix";
  return {
    coinRate: rates?.length ? Math.round(Math.min(...rates) * 100) / 100 : 8,
    systems: systems.map(blank),
    ads: ads.map((a) => ({
      ...a,
      cost: 0,
      placements: Object.fromEntries(
        adSlots.map((slot) => [slot, 0]),
      ) as Record<AdSlot, number>,
    })),
    plans: plans.map((p, i) => {
      const price = catalog.plans?.find((v) => v.id === p.id) ?? p;
      return {
        name: p.name,
        price: price.monthly,
        annual: price.yearly,
        m: mix
          ? [16, 12, 8, 4][i]
          : Number(preset === "starter" && i === 0) * 20,
        y: mix ? [4, 3, 2, 1][i] : 0,
        costs: [...costs[p.id]],
      };
    }),
    extras: [
      ...addons.map((a, i) => ({
        name: a.name,
        price: catalog.addons?.find((v) => v.id === a.id)?.price ?? a.price,
        cost: [120, 150, 20, 300, 1200, 900][i],
        qty: 0,
      })),
      ...Object.values(overageRates).map((price, i) => ({
        name: ["เอกสารเกินโควตา", "OCR เกินโควตา", "AI เกินโควตา"][i],
        price,
        cost: [0.1, 0.2, 0.4][i],
        qty: 0,
      })),
    ],
    fixed: [45000, 25000, 8000, 12000, 6000, 4000],
    initial: [120000, 35000, 30000, 10000, 15000],
    free: mix ? 100 : 0,
    freeCost: 20,
    fee: 3,
    vat: Math.round(VAT * 100),
    inclusive: false,
    inputVAT: 0,
    installs: mix ? 10 : 0,
    setup: 5000,
    setupCost: 2000,
    target: 50000,
  };
}
export type Model = ReturnType<typeof scenario>;
const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);
export function forecast(s: Model) {
  const rate = s.vat / 100,
    fee = s.fee / 100;
  // Catalog prices exclude VAT. Inclusive mode treats edited inputs as gross.
  const net = (v: number) => (s.inclusive ? v / (1 + rate) : v);
  const rows = s.plans.map((p) => {
    const count = p.m + p.y,
      monthSales = net(p.m * p.price),
      yearSales = net(p.y * p.annual),
      revenue = monthSales + yearSales / 12;
    const direct = count * sum(p.costs);
    return {
      ...p,
      count,
      monthSales,
      yearSales,
      revenue,
      direct,
      left: revenue * (1 - fee) - direct,
    };
  });
  const paid = sum(rows.map((r) => r.count)),
    subscriptions = sum(rows.map((r) => r.revenue)),
    direct = sum(rows.map((r) => r.direct));
  const extra = net(sum(s.extras.map((a) => a.price * a.qty))),
    extraCost = sum(s.extras.map((a) => a.cost * a.qty));
  // Count redemptions as modeled sales, never also count coin top-ups.
  const sales = (items: Model["systems"]) => {
    const lines = items.map((item) => {
      const income = net(item.qty * item.coins * s.coinRate);
      const expense = item.qty * item.cost;
      return { ...item, income, expense, left: income * (1 - fee) - expense };
    });
    return {
      lines,
      income: sum(lines.map((l) => l.income)),
      cost: sum(lines.map((l) => l.expense)),
      left: sum(lines.map((l) => l.left)),
    };
  };
  const systems = sales(s.systems),
    ads = sales(
      s.ads.map((a) => ({
        ...a,
        qty: sum(adSlots.map((slot) => a.placements[slot])),
      })),
    );
  const placements = adSlots.map((slot) => ({
    slot,
    qty: sum(s.ads.map((a) => a.placements[slot])),
  }));
  const soldSlots = sum(placements.map((p) => p.qty));
  const otherSales = extra + systems.income + ads.income,
    otherCosts = extraCost + systems.cost + ads.cost;
  const revenue = subscriptions + otherSales,
    fixed = sum(s.fixed) + s.free * s.freeCost,
    initial = sum(s.initial);
  const fees = revenue * fee,
    cost = fixed + direct + otherCosts + fees,
    profit = revenue - cost;
  const setup = net(s.installs * s.setup),
    setupExpense = s.installs * s.setupCost + setup * fee,
    first = profit + setup - setupExpense;
  const yearProfit = profit * 12 + setup - setupExpense,
    yearRevenue = revenue * 12 + setup;
  const contribution = paid ? (subscriptions * (1 - fee) - direct) / paid : 0,
    burden = fixed - otherSales * (1 - fee) + otherCosts;
  const needed = (target: number) =>
    burden + target <= 0
      ? 0
      : contribution > 0
        ? Math.ceil((burden + target) / contribution - 1e-10)
        : null;
  const volume = (n: number) => n * contribution - burden;
  const monthSales = sum(rows.map((r) => r.monthSales)),
    monthly = monthSales + otherSales,
    annual = sum(rows.map((r) => r.yearSales));
  // All annual contracts start in month 1. Costs are net of deductible input VAT.
  let balance = -initial,
    credit = 0;
  const cash = Array.from({ length: 12 }, (_, i) => {
    const receipts = monthly + (i === 0 ? annual + setup : 0),
      output = receipts * rate;
    const due = output - s.inputVAT - credit;
    credit = Math.max(0, -due);
    const expense =
      fixed +
      direct +
      otherCosts +
      receipts * fee +
      (i === 0 ? s.installs * s.setupCost : 0);
    const payable = Math.max(0, due);
    const flow = receipts + output - expense - s.inputVAT - payable;
    balance += flow;
    return { receipts, output, payable, credit, expense, flow, balance };
  });
  return {
    rows,
    monthSales,
    monthCount: sum(rows.map((p) => p.m)),
    yearCount: sum(rows.map((p) => p.y)),
    paid,
    subscriptions,
    direct,
    extra,
    extraCost,
    systems,
    ads,
    placements,
    soldSlots,
    otherCosts,
    revenue,
    fixed,
    fees,
    cost,
    profit,
    margin: revenue ? profit / revenue : null,
    setup,
    setupExpense,
    first,
    initial,
    yearProfit,
    yearRevenue,
    contribution,
    needed,
    volume,
    cash,
    vat: revenue * rate,
    annual,
    monthly,
    payback: !initial
      ? 0
      : first >= initial
        ? 1
        : profit > 0
          ? 1 + Math.ceil((initial - first) / profit - 1e-10)
          : null,
  };
}
