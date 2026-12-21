// LINE bot helpers: replies and read-only answers to common executive questions in chat.
export type QuickStats = {
  company: string;
  review: number;
  missing: number;
  pendingDeals: number;
  openTasks: number;
  activeProjects: number;
  salesToday: number;
  salesMonth: number;
};
const baht = (n: number) => "฿" + Number(n || 0).toLocaleString("th-TH");
/** A message is a question for the bot when it mentions the bot or ends with a question marker. */
export function isQuestion(text: string) {
  const t = text.trim();
  return (
    /^(@?zetta|@?บอท|ถาม)(\s|$)/i.test(t) ||
    /(\?|？|ไหม|มั้ย|กี่|เท่าไร|เท่าไหร่|อะไรบ้าง)\s*$/.test(t)
  );
}
/** Deterministic Thai answers from database numbers. Never claims actions; read-only. */
export function answerQuestion(text: string, s: QuickStats) {
  const t = text.toLowerCase();
  const lines: string[] = [];
  if (/อนุมัติ|approve|review|ตรวจ/.test(t))
    lines.push(`มี ${s.review} งานรออนุมัติครับ` + (s.missing ? ` (ในนั้น ${s.missing} งานยังขาดข้อมูล)` : ""));
  if (/ขาย|ยอด|sales/.test(t))
    lines.push(`ยอดขายวันนี้ ${baht(s.salesToday)} · เดือนนี้ ${baht(s.salesMonth)}`);
  if (/ดีล|พื้นที่|space|deal/.test(t)) lines.push(`ดีล/พื้นที่รออนุมัติ ${s.pendingDeals} รายการ`);
  if (/งาน|task/.test(t) && !/อนุมัติ/.test(t)) lines.push(`งานที่ยังไม่เสร็จ ${s.openTasks} งาน`);
  if (/โครงการ|project/.test(t)) lines.push(`โครงการที่กำลังดำเนินการ ${s.activeProjects} โครงการ`);
  if (!lines.length)
    lines.push(
      `สรุป ${s.company}: รออนุมัติ ${s.review} · งานค้าง ${s.openTasks} · โครงการ ${s.activeProjects} · ยอดขายวันนี้ ${baht(s.salesToday)}`,
    );
  return lines.join("\n");
}
/** Messages from the database still say "@บอท"; the bot is called @EliteFlow in the group. */
const botWord = (t: string) => t.replace(/@บอท/g, "@EliteFlow");
export async function lineReply(replyToken: string | undefined, text: string) {
  return (await lineReplyId(replyToken, text)).ok;
}
/** Reply and return the id LINE gave the sent message (so a member's Reply to it can be traced back). */
export async function lineReplyId(replyToken: string | undefined | null, text: string | Record<string, unknown> | Record<string, unknown>[]): Promise<{ ok: boolean; id: string | null }> {
  if (!replyToken || !process.env.LINE_CHANNEL_ACCESS_TOKEN) return { ok: false, id: null };
  const r = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ replyToken, messages: Array.isArray(text) ? text.slice(0, 5) : [typeof text === "string" ? { type: "text", text: botWord(text).slice(0, 4900) } : text] }),
  }).catch(() => null);
  if (!r?.ok) return { ok: false, id: null };
  return { ok: true, id: await sentMessageId(r) };
}
/** LINE answers reply/push with {"sentMessages":[{"id": ...}]}. */
export async function sentMessageId(r: Response) {
  try {
    const id = ((await r.json()) as { sentMessages?: { id?: string }[] }).sentMessages?.[0]?.id;
    return id ? String(id) : null;
  } catch {
    return null;
  }
}

const groupInfo = new Map<string, { at: number; info: { name: string; picture: string | null } }>();
/** Group name and picture as LINE shows them (free API call). Null when LINE is not configured or the bot left. */
export async function lineGroup(groupId: string, refresh = false) {
  if (!process.env.LINE_CHANNEL_ACCESS_TOKEN) return null;
  const cached = groupInfo.get(groupId);
  if (!refresh && cached && Date.now() - cached.at < 300000) return cached.info;
  const r = await fetch(`https://api.line.me/v2/bot/group/${encodeURIComponent(groupId)}/summary`, {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
    headers: { Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}` },
  }).catch(() => null);
  const j = r?.ok ? ((await r.json().catch(() => null)) as { groupName?: string; pictureUrl?: string }) : null;
  const info = j?.groupName ? { name: j.groupName, picture: j.pictureUrl || null } : null;
  if (info) groupInfo.set(groupId, { at: Date.now(), info });
  else groupInfo.delete(groupId);
  return info;
}

