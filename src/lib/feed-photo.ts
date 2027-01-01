// Leave space for the post and multipart headers within the 4.5 MB request limit.
const PHOTO_BYTES = 400_000;

async function decode(file: File) {
  if (typeof createImageBitmap === "function") {
    try {
      const image = await createImageBitmap(file);
      return { image, release: () => image.close() };
    } catch {
      // Some phone formats only decode through the native image element.
    }
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    return { image, release: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw Error("เปิดรูปไม่ได้ ลองเลือกไฟล์ JPG, PNG หรือ WebP");
  }
}

export async function prepareFeedPhoto(file: File): Promise<Blob> {
  const { image, release } = await decode(file);
  const canvas = document.createElement("canvas");
  try {
    // Safari can decode WebP but return PNG for a WebP canvas export.
    let format = "image/webp";
    for (const side of [1600, 1280, 1024, 800, 640, 480]) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("หน่วยความจำไม่พอ ลองเลือกรูปทีละรูป");
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      if (format === "image/webp") {
        const blob = await encode(canvas, format, 0.84);
        if (blob && fits(blob)) return blob;
        if (blob?.type !== format) format = "image/jpeg";
      }
      if (format === "image/jpeg") {
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      for (const quality of format === "image/jpeg" ? [0.85, 0.72, 0.58] : [0.72, 0.58]) {
        const blob = await encode(canvas, format, quality);
        if (blob && fits(blob)) return blob;
      }
    }
    throw Error("ย่อรูปไม่สำเร็จ ลองบันทึกเป็น JPG แล้วเลือกอีกครั้ง");
  } finally {
    canvas.width = canvas.height = 0;
    release();
  }
}

function encode(canvas: HTMLCanvasElement, format: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format, quality));
}

function fits(blob: Blob): boolean {
  return blob.size > 0 && blob.size <= PHOTO_BYTES;
}
