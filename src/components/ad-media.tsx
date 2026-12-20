"use client";

import { ImagePlus, RefreshCw, Trash2, Video } from "lucide-react";
import { useRef } from "react";
import { durationError, maxAdBytes, maxAdSeconds, maxStoryBytes, maxStorySeconds, type AdMedia } from "@/lib/ad-media";

export type Attachment = AdMedia & { file: File; width: number; height: number; duration?: number };

function readVideo(url: string, limit: number) {
  return new Promise<{duration: number; width: number; height: number}>((resolve, reject) => {
    const player = document.createElement("video");
    const fail = () => reject(Error("เล่นวิดีโอนี้ไม่ได้ ลองใช้ไฟล์ MP4 หรือ MOV อื่น"));
    const timeout = window.setTimeout(fail, 12000);
    player.preload = "metadata";
    player.playsInline = true;
    player.onloadedmetadata = () => {
      clearTimeout(timeout);
      if (!player.videoWidth || !Number.isFinite(player.duration) || player.duration <= 0) return fail();
      if (player.duration > limit) return reject(Error(durationError(limit)));
      resolve({ duration: player.duration, width: player.videoWidth, height: player.videoHeight });
    };
    player.onerror = () => { clearTimeout(timeout); fail(); };
    player.src = url;
  });
}

export async function prepareAttachment(file: File, limit = maxAdSeconds): Promise<Attachment> {
  if (limit === maxStorySeconds) {
    if (!file.size || file.size > maxStoryBytes) throw Error("เปิดไฟล์นี้ไม่ได้ ลองเลือกไฟล์ที่เล็กลง");
  } else if (!file.size || file.size > maxAdBytes) throw Error("กรุณาเลือกไฟล์ขนาดไม่เกิน 20 MB");
  if (["video/mp4", "video/quicktime"].includes(file.type)) {
    const url = URL.createObjectURL(file);
    try {
      return { file, url, video: true, ...await readVideo(url, limit) };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) throw Error("กรุณาเลือกรูปภาพหรือวิดีโอ MP4 / MOV");
  const image = await createImageBitmap(file).catch(() => { throw Error("เปิดรูปนี้ไม่ได้ ลองใช้ JPG หรือ PNG"); });
  const canvas = document.createElement("canvas");
  const ratio = Math.min(1, 1920 / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * ratio));
  canvas.height = Math.max(1, Math.round(image.height * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) { image.close(); throw Error("เปิดรูปนี้ไม่ได้"); }
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const jpg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!jpg || jpg.size > 4000000) throw Error("กรุณาเลือกรูปที่เล็กลง");
  return { file: new File([jpg], "ad.jpg", { type: jpg.type }), url: URL.createObjectURL(jpg), video: false, width: canvas.width, height: canvas.height };
}

export function AdVisual({ media, title }: { media: AdMedia; title: string }) {
  return media.video
    ? <video className="ad-visual" aria-label={title} src={media.url + "#t=0.001"} playsInline controls preload="metadata" />
    : <img className="ad-visual" src={media.url} alt={title} loading="lazy" />;
}

export function AdSize({ media }: { media: Attachment }) {
  const size = media.file.size >= 1_000_000
    ? (media.file.size / 1_000_000).toFixed(2) + " MB"
    : Math.ceil(media.file.size / 1000) + " KB";
  return <small className="ad-file-size">{media.width} × {media.height} พิกเซล · {size}</small>;
}

export function AdPicker({ media, pending, error, onSelect }: {
  media?: Attachment; pending: boolean; error: string; onSelect: (file?: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="ad-picker">
      <input hidden ref={input} type="file" aria-label="แนบรูปหรือวิดีโอ"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,video/mp4,video/quicktime,.mov"
        onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onSelect(file);
        }} />
      {media ? <>
        <AdVisual media={media} title="ตัวอย่างไฟล์โฆษณา" />
        <AdSize media={media} />
        <div className="ad-file-actions">
          <strong>{media.duration ? `วิดีโอ ${+media.duration.toFixed(2)} วิ` : "รูปภาพ"}</strong>
          <button type="button" disabled={pending} onClick={() => input.current?.click()}><RefreshCw size={15}/>เปลี่ยนไฟล์</button>
          <button type="button" disabled={pending} onClick={() => onSelect()}><Trash2 size={15}/>ลบ</button>
        </div>
      </> : <button className="ad-attach" type="button" disabled={pending} onClick={() => input.current?.click()}>
        <span><ImagePlus size={23}/><Video size={14}/></span>
        <div><strong>เพิ่มรูปภาพหรือวิดีโอ</strong><small>วิดีโอไม่เกิน 5 วินาที · 1 ไฟล์ สูงสุด 20 MB</small></div>
      </button>}
      <div className="ad-sizing">
        <strong>กรอบโฆษณาแนวนอน 16:9</strong>
        <span>แนะนำรูปและวิดีโอ 1280 × 720 พิกเซล</span>
        <small>ขนาดอื่นก็แสดงครบ ไม่ตัดภาพ แต่อาจมีขอบว่าง</small>
      </div>
      {pending && <small role="status">กำลังเตรียมตัวอย่าง…</small>}
      {error && <div role="alert" className="form-error">{error}{media && " (ยังใช้ไฟล์เดิมอยู่)"}</div>}
    </div>
  );
}
