import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assistantStyle,
  stylePrompt,
  styledLine,
} from "../src/lib/assistant-style";
import { chooseVoice } from "../src/lib/assistant-voice";
import { portraits } from "../src/lib/portraits";

const ids = [
  ...portraits.map((p) => p.id),
  "nong_flow",
  "siri_style",
  "elite_style",
  "neo_anime",
  "nova_anime",
  "flow_dog",
  "mochi_cat",
  "elitebot",
  "flow_dragon",
];
test("all shop characters have distinct greetings and voice profiles", () => {
  const profiles = ids.map((id) => assistantStyle(id));
  assert.equal(new Set(profiles.map((p) => p.greeting)).size, ids.length);
  assert.equal(
    new Set(profiles.map((p) => [p.rate, p.pitch].join("/"))).size,
    ids.length,
  );
  for (const p of profiles) {
    assert.ok(stylePrompt(p).includes(p.name));
    assert.ok(stylePrompt(p).includes(p.manner));
    assert.ok(styledLine(p, "มียอดขาย 12,450.75 บาทค่ะ").includes("12,450.75"));
  }
  assert.equal(assistantStyle("__proto__").name, "น้องโฟลว์");
});
test("only Kai opts into familiar language and it is off by default", () => {
  assert.equal(assistantStyle("portrait_kai").familiar, false);
  assert.deepEqual(
    ids.filter((id) => assistantStyle(id, true).familiar),
    ["portrait_kai"],
  );
  assert.match(assistantStyle("portrait_kai", true).greeting, /มึง/);
  assert.match(styledLine(assistantStyle("portrait_jin"), "ได้เลยค่ะ"), /ครับ$/);
});
test("voice choices respect a saved device voice before using automatic matching", () => {
  const voices = [
    { name: "Kanya", voiceURI: "a" },
    { name: "Niwat", voiceURI: "b" },
  ] as SpeechSynthesisVoice[];
  const jin = assistantStyle("portrait_jin");
  assert.equal(chooseVoice(voices, jin, ""), voices[1]);
  assert.equal(chooseVoice(voices, jin, "a"), voices[0]);
  assert.equal(chooseVoice([], jin, ""), undefined);
});

import { voiceRequest } from "../src/lib/assistant-voice";
import { statSync } from "node:fs";

test("requests to hear the assistant play a sample, not feedback or other work", () => {
  for (const message of [
    "อยากฟังเสียง",
    "ขอฟังเสียงไคหน่อยค่ะ",
    "พูดให้ฟัง",
    "ลองเสียง",
    "ทดสอบเสียง",
  ]) {
    assert.equal(voiceRequest(message), true, message);
  }
  for (const message of [
    "ไม่มีเสียง",
    "เสียงเบา",
    "อยากฟังเสียงลูกค้า",
    "เปิดเสียงแล้วไม่มีเสียง",
    "ช่วยเปิดหน้างาน",
  ]) {
    assert.equal(voiceRequest(message), false, message);
  }
});
test("all characters have bundled greetings even if the device has no Thai voice", () => {
  for (const id of [...ids, "portrait_kai_rough"])
    assert.ok(statSync("public/voices/" + id + ".mp3").size > 8000);
});
