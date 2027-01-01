import type { AssistantStyle } from "./assistant-style";

export const voiceKey = (id: string) => "ef-voice-" + id;
export function thaiVoices() {
  return typeof speechSynthesis === "undefined"
    ? []
    : speechSynthesis.getVoices().filter((v) => /^th(-|_|$)/i.test(v.lang));
}
export function chooseVoice(
  voices: SpeechSynthesisVoice[],
  style: AssistantStyle,
  preferred: string,
) {
  const saved = voices.find((v) => v.voiceURI === preferred);
  if (saved) return saved;
  const male = /niwat|pattara|narong|\bmale\b|ผู้ชาย/i;
  const female = /kanya|premwadee|achara|pattaranan|female|ผู้หญิง/i;
  const matching = voices.filter((v) =>
    (style.male ? male : female).test(v.name),
  );
  const pool = matching.length ? matching : voices;
  return pool.length
    ? pool[Math.round(style.pitch * 100) % pool.length]
    : undefined;
}

export function savedVoice(id: string) {
  try {
    return localStorage.getItem(voiceKey(id)) || "";
  } catch {
    return "";
  }
}
export function speakLine(
  id: string,
  style: AssistantStyle,
  line: string,
  playing: (on: boolean) => void,
  error: (msg: string) => void,
) {
  if (
    typeof speechSynthesis === "undefined" ||
    typeof SpeechSynthesisUtterance === "undefined"
  ) {
    error("เบราว์เซอร์นี้ไม่รองรับเสียงอ่าน");
    return;
  }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(
    line.replace(/[*#•]/g, "").slice(0, 400),
  );
  u.lang = "th-TH";
  const voice = chooseVoice(thaiVoices(), style, savedVoice(id));
  if (voice) u.voice = voice;
  u.pitch = style.pitch;
  u.rate = style.rate;
  u.onstart = () => playing(true);
  u.onend = () => playing(false);
  u.onerror = (e) => {
    playing(false);
    if (!["canceled", "interrupted"].includes(e.error))
      error("เปิดเสียงไม่ได้ โปรดตรวจสอบเสียงภาษาไทยในเครื่อง");
  };
  speechSynthesis.speak(u);
}
