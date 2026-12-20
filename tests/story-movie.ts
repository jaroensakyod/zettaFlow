export function box(name: string, ...parts: Buffer[]) {
  const data = Buffer.concat([Buffer.alloc(8), ...parts]);
  data.writeUInt32BE(data.length);
  data.write(name, 4);
  return data;
}
export function movie(ms: number, sampleMs = ms) {
  const header = Buffer.alloc(20);
  header.writeUInt32BE(1000, 12);
  header.writeUInt32BE(ms, 16);
  const samples = Buffer.alloc(16);
  samples.writeUInt32BE(1, 4);
  samples.writeUInt32BE(1, 8);
  samples.writeUInt32BE(sampleMs, 12);
  const media = box("mdia", box("mdhd", header), box("hdlr", Buffer.alloc(8), Buffer.from("vide")),
    box("minf", box("stbl", box("stts", samples))));
  return new File([box("moov", box("mvhd", header), box("trak", media)), box("mdat", Buffer.alloc(10))],
    "clip.mp4", { type: "video/mp4" });
}
