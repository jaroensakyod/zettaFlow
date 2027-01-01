// All offsets are UTF-16 positions in plain notes. No HTML is stored or trusted.
export type Style = {
  bold?: true;
  light?: true;
  italic?: true;
  underline?: true;
  sticker?: true;
  ink?: string;
  highlight?: string;
  link?: string;
};
export type Run = [number, number, Style];
export type NoteBlock = { text: string; file?: File; runs?: Run[] };

export function webLink(raw: string) {
  const s = raw.trim();
  if (!s || /[\u0000-\u001f]/.test(s)) return "";
  try {
    const url = new URL(/^[a-z][a-z\d+.\-]*:/i.test(s) ? s : "https://" + s);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      !url.hostname.includes(".")
    )
      return "";
    return url.href;
  } catch {
    return "";
  }
}
export function safeStyle(input: unknown): Style {
  const out: Style = {};
  if (!input || typeof input !== "object") return out;
  const v = input as Record<string, unknown>;
  for (const name of [
    "bold",
    "light",
    "italic",
    "underline",
    "sticker",
  ] as const)
    if (v[name] === true) out[name] = true;
  for (const name of ["ink", "highlight"] as const)
    if (typeof v[name] === "string" && /^#[0-9a-f]{6}$/i.test(v[name]))
      out[name] = v[name];
  if (typeof v.link === "string") out.link = webLink(v.link);
  return out;
}
export function noteRuns(blocks: NoteBlock[], text: string) {
  const length = text.trim().length;
  let offset = text.trimStart().length - text.length;
  const runs: Run[] = [];
  for (const b of blocks) {
    for (const [a, z, style] of b.runs || []) {
      const start = Math.max(0, offset + a),
        end = Math.min(length, offset + z);
      if (end > start) runs.push([start, end, style]);
    }
    offset += b.text.length;
  }
  return runs;
}
export function packNote(runs: Run[], files: [string, number][]) {
  return JSON.stringify(runs.length ? { files, runs } : files);
}
export function unpackNote(raw: unknown, length: number) {
  const runs: Run[] = [];
  let files: unknown = [];
  try {
    const value = JSON.parse(String(raw || "[]"));
    files = Array.isArray(value) ? value : value?.files;
    let cursor = 0;
    if (Array.isArray(value?.runs))
      for (const r of value.runs) {
        if (!Array.isArray(r)) continue;
        const [a, z, s] = r;
        if (
          !Number.isInteger(a) ||
          !Number.isInteger(z) ||
          a < cursor ||
          z <= a ||
          z > length
        )
          continue;
        runs.push([a, z, safeStyle(s)]);
        cursor = z;
      }
  } catch {
    /* Plain notes remain readable. */
  }
  return { files: Array.isArray(files) ? files : [], runs };
}
