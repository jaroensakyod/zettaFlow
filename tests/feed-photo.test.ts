import assert from "node:assert/strict";
import { test } from "node:test";
import { prepareFeedPhoto } from "../src/lib/feed-photo";

test("feed photos fall back to JPEG if WebP canvas exports a large PNG", async () => {
  const formats: string[] = [];
  let closed = false;
  const canvas = {
    width: 0, height: 0,
    getContext: () => ({ drawImage() {}, fillRect() {} }),
    toBlob(done: (blob: Blob) => void, format: string) {
      formats.push(format);
      const jpeg = format === "image/jpeg";
      done(new Blob([new Uint8Array(jpeg ? 310000 : 900000)], {
        type: jpeg ? format : "image/png",
      }));
    },
  };
  const env = Object.getOwnPropertyDescriptors(globalThis);
  try {
    Object.assign(globalThis, {
      createImageBitmap: async () => ({ width: 4032, height: 3024, close() { closed = true; } }),
      document: { createElement: () => canvas },
    });
    const result = await prepareFeedPhoto(new File(["photo"], "photo.jpg"));
    assert.equal(result.type, "image/jpeg");
    assert.ok(result.size <= 400000);
    assert.deepEqual(formats, ["image/webp", "image/jpeg"]);
    assert.ok(closed);
    assert.equal(canvas.width, 0);
  } finally {
    for (const name of ["createImageBitmap", "document"] as const) {
      if (env[name]) Object.defineProperty(globalThis, name, env[name]);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});
