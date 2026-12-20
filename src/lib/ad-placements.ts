export const adSlots = ["dashboard", "feed", "sidebar"] as const;
export type AdSlot = typeof adSlots[number];
export const slotNames: Record<AdSlot, string> = {
  dashboard: "ภาพรวม",
  feed: "ฟีดเครือข่ายธุรกิจ",
  sidebar: "แถบขวาเครือข่ายธุรกิจ",
};
export const slotSummary = (slots?: readonly AdSlot[] | null) =>
  (slots ?? adSlots).map(s => slotNames[s]).join(" · ");
