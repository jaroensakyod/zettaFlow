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

export function voiceRequest(message: string) {
  return /^(?:ขอ|ขอให้|ช่วย|อยาก|อยากจะ|ลอง|ขอลอง|ขอให้ลอง)?(?:ฟังเสียง|ได้ยินเสียง|เปิดเสียง(?:ตอบ)?|พูดให้ฟัง|พูดหน่อย|ทดสอบเสียง|ลองเสียง|อ่านออกเสียง)(?:ของ)?(?:ไค|หนู|เธอ|คุณ|มึง|แก|หน่อย|ให้ฟัง|ได้ไหม|ที|นะ|คะ|ค่ะ|ครับ|จ้า|สิ|หน่อยดิ|ดิ|[!?.ๆ])*$/i.test(
    message.replace(/\s/g, ""),
  );
}

let stopCurrent: (() => void) | undefined;
export function stopVoice() {
  stopCurrent?.();
}

// Keep each online request within the API limit and give local voices shorter utterances.
export function speechChunks(line: string, limit = 400) {
  const chunks: string[] = [];
  let rest = line.replace(/[*#•]/g, "").trim();
  while (rest.length > limit) {
    const part = rest.slice(0, limit + 1);
    let cut = part.lastIndexOf("\n");
    if (cut < limit / 3) cut = part.lastIndexOf(" ");
    if (cut <= 0)
      cut = /[\uD800-\uDBFF]/.test(rest[limit - 1]) ? limit - 1 : limit;
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

export function speakLine(
  id: string,
  style: AssistantStyle,
  line: string,
  playing: (on: boolean) => void,
  error: (msg: string) => void,
  online = false,
) {
  stopVoice();
  const greeting = line === style.greeting;
  const chunks = speechChunks(line, online ? 400 : 180);
  if (!chunks.length) return;
  let index = 0;
  const controller = new AbortController();
  const preferred = savedVoice(id);
  let audio: HTMLAudioElement | undefined;
  let utterance: SpeechSynthesisUtterance | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    if (stopCurrent !== stop) return;
    stopCurrent = undefined;
    controller.abort();
    clearTimeout(timer);
    if (utterance) speechSynthesis.cancel();
    audio?.pause();
    playing(false);
  };
  stopCurrent = stop;
  const fail = (msg: string) => {
    if (controller.signal.aborted) return;
    stop();
    error(msg);
  };
  const playSample = () => {
    if (controller.signal.aborted || audio) return;
    clearTimeout(timer);
    if (utterance) {
      utterance.onend = utterance.onerror = utterance.onstart = null;
      speechSynthesis.cancel();
      utterance = undefined;
    }
    const key = style.familiar ? "portrait_kai_rough" : id;
    audio = new Audio("/voices/" + encodeURIComponent(key) + ".mp3");
    audio.onended = stop;
    audio.onplaying = () => {
      if (!controller.signal.aborted) playing(true);
    };
    audio.play().catch(() => fail("กดฟังอีกครั้ง แล้วตรวจว่าแท็บนี้เปิดเสียงอยู่"));
  };
  if (greeting && !preferred) return playSample();
  if (online) {
    playing(true);
    void playOnline(chunks, controller.signal, stop).catch((e) =>
      fail(e.message),
    );
    return;
  }
  const fallback = () =>
    greeting
      ? playSample()
      : fail("เสียงไทยในเครื่องไม่เริ่มเล่น ลองเปิดเสียงออนไลน์แล้วกดฟังคำตอบ");
  const read = () => {
    if (controller.signal.aborted || utterance || audio) return;
    const voice = chooseVoice(thaiVoices(), style, preferred);
    if (!voice) return fallback();
    const u = new SpeechSynthesisUtterance(chunks[index]);
    utterance = u;
    u.lang = "th-TH";
    u.voice = voice;
    u.pitch = style.pitch;
    u.rate = style.rate;
    u.onstart = () => {
      clearTimeout(timer);
      if (!controller.signal.aborted) playing(true);
    };
    u.onend = () => {
      if (controller.signal.aborted || utterance !== u) return;
      clearTimeout(timer);
      utterance = undefined;
      if (++index < chunks.length) read();
      else stop();
    };
    u.onerror = fallback;
    timer = setTimeout(fallback, 4500);
    if (speechSynthesis.paused) speechSynthesis.resume();
    speechSynthesis.speak(u);
  };
  if (
    typeof speechSynthesis === "undefined" ||
    typeof SpeechSynthesisUtterance === "undefined"
  )
    return fallback();
  if (thaiVoices().length) return read();
  // Chrome loads voices asynchronously on first use.
  const ready = () => {
    clearTimeout(timer);
    speechSynthesis.removeEventListener("voiceschanged", ready);
    read();
  };
  timer = setTimeout(ready, 900);
  speechSynthesis.addEventListener("voiceschanged", ready, {
    once: true,
    signal: controller.signal,
  });
}

async function playOnline(
  chunks: string[],
  signal: AbortSignal,
  done: () => void,
) {
  // Resume during the tap, before waiting for the network (mobile autoplay policy).
  const context = new AudioContext();
  signal.addEventListener("abort", () => void context.close(), { once: true });
  const resumed = context.resume().catch(() => {
    throw Error("กดฟังคำตอบอีกครั้งเพื่อเริ่มเล่นเสียง");
  });
  await resumed;
  for (const text of chunks) {
    if (signal.aborted) return;
    const r = await fetch("/api/flow/voice", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!r.ok) throw Error((await r.json()).error || "เปิดเสียงออนไลน์ไม่ได้");
    const buffer = await context.decodeAudioData(await r.arrayBuffer());
    if (signal.aborted) return;
    await new Promise<void>((resolve) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      const finish = () => {
        signal.removeEventListener("abort", finish);
        resolve();
      };
      signal.addEventListener("abort", finish, { once: true });
      source.onended = finish;
      source.start();
    });
  }
  done();
}
