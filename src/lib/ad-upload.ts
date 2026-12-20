import { assert } from "./domain";
import { durationError, maxAdBytes, maxAdSeconds } from "./ad-media";

const invalid = "อ่านวิดีโอไม่ได้ กรุณาใช้ไฟล์ MP4 หรือ MOV ที่เล่นได้";
type Box = { type: string; data: DataView };

// MP4 and QuickTime share the ISO box layout. Bound every read to its parent.
// Accept regular files only: fragmented movies can append more video after the declared duration.
function boxes(view: DataView): Box[] {
  const result: Box[] = [];
  for (let pos = 0; pos < view.byteLength;) {
    assert(result.length < 4096 && pos + 8 <= view.byteLength, invalid);
    let size = view.getUint32(pos);
    const type = code(view, pos + 4);
    const header = size === 1 ? 16 : 8;
    assert(pos + header <= view.byteLength, invalid);
    if (size === 1) size = Number(view.getBigUint64(pos + 8));
    if (!size) size = view.byteLength - pos;
    assert(size >= header && pos + size <= view.byteLength, invalid);
    result.push({ type, data: new DataView(view.buffer, view.byteOffset + pos + header, size - header) });
    pos += size;
  }
  return result;
}

function code(view: DataView, pos: number) {
  assert(view.byteLength >= pos + 4, invalid);
  return String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + pos, 4));
}
function one(list: Box[], type: string) {
  const found = list.filter(b => b.type === type);
  assert(found.length === 1, invalid);
  return found[0].data;
}
function checkDuration(duration: number, scale: number, limit: number) {
  assert(duration > 0 && scale > 0, invalid);
  assert(duration <= scale * limit, durationError(limit));
}
function checkHeader(header: DataView, limit: number) {
  assert(header.byteLength >= 20 && header.getUint8(0) <= 1, invalid);
  const wide = header.getUint8(0) === 1;
  assert(!wide || header.byteLength >= 32, invalid);
  const scale = header.getUint32(wide ? 20 : 12);
  checkDuration(wide ? Number(header.getBigUint64(24)) : header.getUint32(16), scale, limit);
  return scale;
}
export function checkAdMovie(view: DataView, limit = maxAdSeconds) {
  const file = boxes(view);
  assert(file.some(b => b.type === "mdat" && b.data.byteLength) && !file.some(b => b.type === "moof"), invalid);
  checkMovieMetadata(one(file, "moov"), limit);
}

export function checkMovieMetadata(metadata: DataView, limit: number) {
  const movie = boxes(metadata);
  checkHeader(one(movie, "mvhd"), limit);
  let video = false;
  for (const track of movie.filter(b => b.type === "trak")) {
    const media = boxes(one(boxes(track.data), "mdia"));
    if (code(one(media, "hdlr"), 8) !== "vide") continue;
    video = true;
    const scale = checkHeader(one(media, "mdhd"), limit);
    const table = boxes(one(boxes(one(media, "minf")), "stbl"));
    const times = one(table, "stts");
    assert(times.byteLength >= 8, invalid);
    const count = times.getUint32(4);
    assert(count <= 10000 && times.byteLength === 8 + count * 8, invalid);
    let ticks = 0;
    for (let i = 0; i < count; i++) ticks += times.getUint32(8 + i * 8) * times.getUint32(12 + i * 8);
    checkDuration(ticks, scale, limit);
  }
  assert(video, invalid);
}

export async function validateAdFile(file: File, limit = maxAdSeconds) {
  assert(file.size && file.size <= maxAdBytes, "กรุณาเลือกไฟล์ขนาดไม่เกิน 20 MB", 413);
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const mime = file.type;
  if (mime === "video/mp4" || mime === "video/quicktime") {
    checkAdMovie(view, limit);
    return { bytes, mime, ext: mime === "video/mp4" ? "mp4" : "mov" };
  }
  // The mobile composer re-encodes photos, stripping camera metadata.
  assert(file.size >= 24 && file.size <= 4_000_000, "ขนาดรูปไม่ถูกต้อง");
  if (mime === "image/jpeg" && view.getUint16(0) === 0xffd8 && view.getUint16(file.size - 2) === 0xffd9)
    return { bytes, mime, ext: "jpg" };
  assert(mime === "image/png" && view.getBigUint64(0) === BigInt("0x89504e470d0a1a0a") && code(view, 12) === "IHDR", "รูปไม่ถูกต้อง");
  return { bytes, mime, ext: "png" };
}
