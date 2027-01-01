"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Paperclip, Send, X, Check, FileText, ArrowRight, Mic, Square, Volume2, VolumeX, Trash2, MessageSquareHeart, MessageCircle } from "lucide-react";
import { departmentNames } from "@/lib/catalog";
import type { FlowAction, FlowCard } from "@/lib/flow";
import { spokenReply } from "@/lib/flow-speech";
import { agendaDestination } from "@/lib/planner-link";
import type { TaskDraft } from "@/lib/flow-intent";
import type { Context } from "@/lib/types";
import { api } from "./shared";
import { uploadFile } from "./platform";
import { deptLabels } from "./home-dashboard";
import { FlowMascot, type FlowAct, type FlowMood } from "./mascot";
import { useActiveCharacter } from "./theme-apply";
import { assistantStyle, styledLine } from "@/lib/assistant-style";
import { speakLine, stopVoice, voiceRequest } from "@/lib/assistant-voice";
import { CharacterArt } from "./app-shop";

// Browser speech APIs (Chrome / Edge / Safari). Minimal typing: not every TS DOM lib ships these.
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
const recognitionClass = () =>
  typeof window === "undefined"
    ? undefined
    : ((window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition);


type Msg =
  | { id: number; from: "me"; text: string; file?: string }
  | { id: number; from: "bot"; text: string; actions: FlowAction[]; cards: FlowCard[]; done?: string[] };
type NewMsg = Msg extends infer M ? (M extends Msg ? Omit<M, "id"> : never) : never;
const STORE = "eliteflow-flow-chat";
const prompts = ["ใบแจ้งหนี้ไหนค้างจ่ายบ้าง", "งานที่ใกล้ครบกำหนด", "สินค้าไหนใกล้หมด", "สรุปยอดขายสัปดาห์นี้", "แจ้งปัญหา / เสนอแนะ", "ติดต่อเจ้าหน้าที่"];
const load = (key: string): Msg[] => {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(sessionStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
};

export function FlowAssistant({
  ctx,
  navigate,
  notify,
}: {
  ctx: Context;
  navigate: (v: string) => void;
  notify: (s: string) => void;
}) {
  const chatKey = [STORE, ctx.company.id, ctx.user.id].join(":");
  const character = useActiveCharacter();
  const [rough, setRough] = useState(false);
  const personality = assistantStyle(character, rough);
  const assistantName = personality.name;
  useEffect(() => {
    setRough(false);
    setVoiceError("");
    setSpeaking(false);
    stopVoice();
  }, [character]);
  const [open, setOpen] = useState(false),
    // Read lazily: the panel starts closed, so this never changes the server-rendered markup.
    [messages, setMessages] = useState<Msg[]>(() => load(chatKey)),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [hello, setHello] = useState(false),
    [listening, setListening] = useState(false),
    [speaking, setSpeaking] = useState(false),
    [readId, setReadId] = useState<number | null>(null),
    [voiceError, setVoiceError] = useState(""),
    [onlineVoice, setOnlineVoice] = useState(false),
    [voiceOn, setVoiceOn] = useState(false),
    [canListen, setCanListen] = useState(false),
    [act, setAct] = useState<FlowAct>(""),
    recRef = useRef<Recognition | null>(null),
    charRef = useRef<HTMLElement | null>(null),
    listRef = useRef<HTMLDivElement>(null),
    fileRef = useRef<HTMLInputElement>(null),
    inputRef = useRef<HTMLInputElement>(null),
    swipeY = useRef(0),
    // Attached files stay in memory only (chat history in sessionStorage keeps just the names).
    filesRef = useRef(new Map<number, File>());
  const sendFeedback = async (msgId: number, a: Extract<FlowAction, { type: "feedback" }>) => {
    setBusy(true);
    try {
      await api("/flow/feedback", { method: "POST", body: { kind: a.kind, text: a.text } });
      markDone(msgId, "feedback");
      push({
        from: "bot",
        text:
          (a.kind === "bug" ? "ส่งเรื่องถึงทีม EliteFlow แล้วค่ะ ทีมจะรีบตรวจสอบและแก้ไขให้นะคะ" : "ส่งไอเดียถึงทีม EliteFlow แล้วค่ะ ขอบคุณที่ช่วยให้ EliteFlow ดีขึ้นทุกวันนะคะ") +
          " ทีมตอบกลับในแชท **คุยกับเจ้าหน้าที่** ค่ะ (ถามน้องโฟลว์ว่า \"ติดต่อเจ้าหน้าที่\" เพื่อเปิดดูได้เลย)",
        actions: [],
        cards: [],
      });
      notify("ส่งให้ทีม EliteFlow แล้ว");
    } catch (e) {
      push({ from: "bot", text: "ส่งไม่สำเร็จ: " + (e as Error).message + " ลองใหม่อีกครั้งได้เลยค่ะ", actions: [], cards: [] });
    } finally {
      setBusy(false);
    }
  };
  const sendReceipt = async (msgId: number) => {
    const file = filesRef.current.get(msgId);
    if (!file) {
      push({ from: "bot", text: "ไฟล์นี้ไม่อยู่ในหน้านี้แล้ว แนบใบเสร็จใหม่อีกครั้งได้เลยค่ะ", actions: [], cards: [] });
      return;
    }
    setBusy(true);
    try {
      const attachmentId = await uploadFile(file, "Finance");
      const r: { error?: string } = await api("/receipts", { method: "POST", body: { attachmentId } });
      markDone(msgId, "receipt");
      push({
        from: "bot",
        text: r.error ? "ส่งเข้าระบบบัญชีแล้ว แต่ AI อ่านไม่ได้ กรุณากรอกข้อมูลเองค่ะ" : "ส่งเข้าระบบบัญชีแล้ว AI กรอกข้อมูลให้ รอคุณตรวจและกดบันทึกค่ะ",
        actions: [{ type: "open", view: "expenses", label: "เปิดหน้าระบบบัญชี" }],
        cards: [],
      });
    } catch (e) {
      push({ from: "bot", text: "ส่งใบเสร็จไม่สำเร็จ: " + (e as Error).message, actions: [], cards: [] });
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    try {
      if (sessionStorage.getItem(STORE + "-open") === "1") setOpen(true);
      setCanListen(!!recognitionClass());
      setVoiceOn(localStorage.getItem(STORE + "-voice") === "1");
      if (!sessionStorage.getItem(STORE + "-hello")) {
        setHello(true);
        sessionStorage.setItem(STORE + "-hello", "1");
      }
    } catch {}
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(chatKey, JSON.stringify(messages.slice(-40)));
    } catch {}
    const last = messages.at(-1);
    const list = listRef.current;
    const row = list?.querySelector("[data-latest-reply]");
    if (list && row && last?.from === "bot" && last.cards.length) {
      list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - 8;
    } else list?.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
  }, [messages, chatKey]);
  useEffect(() => {
    try {
      sessionStorage.setItem(STORE + "-open", open ? "1" : "0");
    } catch {}
    if (!open) {
      setRough(false);
      setOnlineVoice(false);
      setVoiceError("");
      setSpeaking(false);
      recRef.current?.abort();
      stopVoice();
      return;
    }
    // Phones and tablets: the chat pops up as a card over a dimmed page. No keyboard until the user taps the
    // box; the page behind stays still; the card follows the visible area so the keyboard never covers it.
    const compact = window.matchMedia("(max-width: 1024px)").matches;
    if (!compact) inputRef.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", esc);
    const vv = window.visualViewport,
      root = document.documentElement,
      pageY = window.scrollY,
      timers: ReturnType<typeof setTimeout>[] = [];
    const fit = () => {
      if (!vv) return;
      // Keyboard closed (the visible area is back to about full height): sit at the top again. iPhone does not
      // always report the last offset after the keyboard goes away, which left the card shifted down.
      const closed = vv.height > window.innerHeight - 80;
      root.style.setProperty("--flow-vvh", (closed ? window.innerHeight : vv.height) + "px");
      root.style.setProperty("--flow-vvt", (closed ? 0 : vv.offsetTop) + "px");
      // keyboard open: the text box sits right on it (no home-bar gap) and the latest message stays in view
      const was = root.classList.contains("flow-kb");
      root.classList.toggle("flow-kb", !closed);
      if (!closed && !was) listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
      if (closed && window.scrollY !== pageY) window.scrollTo(0, pageY);
    };
    // The keyboard animates in and out: measure again while it settles.
    const settle = () => {
      fit();
      timers.push(...[60, 250, 500, 900].map((ms) => setTimeout(fit, ms)));
    };
    if (compact) {
      document.body.classList.add("flow-lock");
      fit();
      vv?.addEventListener("resize", settle);
      vv?.addEventListener("scroll", fit);
      window.addEventListener("resize", settle);
      document.addEventListener("focusin", settle);
      document.addEventListener("focusout", settle);
    }
    return () => {
      document.removeEventListener("keydown", esc);
      document.body.classList.remove("flow-lock");
      vv?.removeEventListener("resize", settle);
      vv?.removeEventListener("scroll", fit);
      window.removeEventListener("resize", settle);
      document.removeEventListener("focusin", settle);
      document.removeEventListener("focusout", settle);
      timers.forEach(clearTimeout);
      root.style.removeProperty("--flow-vvh");
      root.style.removeProperty("--flow-vvt");
      root.classList.remove("flow-kb");
    };
  }, [open]);
  // Idle life: every few seconds Flow waves, hops, glances around or wiggles its antenna.
  useEffect(() => {
    if (listening || busy || speaking) return;
    const acts: FlowAct[] = ["wave", "hop", "look", "wiggle"];
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        setAct(acts[Math.floor(Math.random() * acts.length)]);
        timer = setTimeout(() => {
          setAct("");
          next();
        }, 1600);
      }, 4000 + Math.random() * 5000);
    };
    next();
    return () => clearTimeout(timer);
  }, [listening, busy, speaking]);
  // Eyes follow the pointer.
  useEffect(() => {
    let frame = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = charRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect(),
          dx = e.clientX - (r.left + r.width / 2),
          dy = e.clientY - (r.top + r.height / 2),
          d = Math.hypot(dx, dy) || 1,
          k = Math.min(1, d / 260);
        el.style.setProperty("--ex", ((dx / d) * 4 * k).toFixed(2) + "px");
        el.style.setProperty("--ey", ((dy / d) * 3 * k).toFixed(2) + "px");
      });
    };
    window.addEventListener("pointermove", move);
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, []);
  const push = (m: NewMsg) => {
    const text = m.from === "bot" ? styledLine(personality, m.text) : m.text;
    setMessages((list) => [...list, { ...m, text, id: Date.now() + Math.random() }]);
  };
  const markDone = (id: number, key: string) =>
    setMessages((list) =>
      list.map((m) => (m.id === id && m.from === "bot" ? { ...m, done: [...(m.done || []), key] } : m)),
    );
  // Do not start a late reply after the user closes the panel or changes audio settings.
  const voiceSession = useRef(0);
  useEffect(() => {
    voiceSession.current++;
    return () => { voiceSession.current++; };
  }, [open, onlineVoice, character]);
  const speak = (line: string, force = false, id?: number) => {
    if (!voiceOn && !force) return;
    setVoiceError("");
    speakLine(character, personality, line, on => {
      setSpeaking(on);
      setReadId(on ? id ?? null : null);
    }, setVoiceError, onlineVoice && line !== personality.greeting);
  };
  const toggleVoice = () => {
    voiceSession.current++;
    const next = !voiceOn;
    setVoiceOn(next);
    try {
      localStorage.setItem(STORE + "-voice", next ? "1" : "0");
    } catch {}
    if (!next) {
      stopVoice();
      setSpeaking(false);
    } else speak(personality.greeting, true);
  };
  const listen = () => {
    if (listening) return recRef.current?.stop();
    const Rec = recognitionClass();
    if (!Rec) return notify("เบราว์เซอร์นี้ยังไม่รองรับการพูด ลองใช้ Chrome หรือ Edge");
    stopVoice();
    const rec = new Rec();
    rec.lang = "th-TH";
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      setText(finalText + interim);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed")
        notify("ยังไม่ได้อนุญาตให้ใช้ไมโครโฟน กดอนุญาตที่แถบที่อยู่ของเบราว์เซอร์");
      else if (e.error !== "no-speech" && e.error !== "aborted") notify("ฟังไม่ได้: " + e.error);
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
      if (finalText.trim()) {
        // Talking to Flow turns spoken replies on.
        if (!voiceOn) {
          setVoiceOn(true);
          try {
            localStorage.setItem(STORE + "-voice", "1");
          } catch {}
        }
        send(finalText.trim(), undefined, true);
      }
    };
    recRef.current = rec;
    setListening(true);
    setText("");
    rec.start();
  };
  const openView = (view: string) => {
    // Older conversations can still contain the old calendar action.
    if (view === "calendar") view = "dashboard?planner=month";
    if (view.startsWith("dashboard?planner=")) {
      setOpen(false);
      try { sessionStorage.setItem(STORE + "-open", "0"); } catch {}
    }
    navigate(view);
  };
  const send = async (message: string, file?: File, spoken = false) => {
    if (busy || (!message.trim() && !file)) return;
    push({ from: "me", text: message || "สรุปเอกสารนี้ให้หน่อย", file: file?.name });
    setText("");
    if (!file && voiceRequest(message)) {
      const id = Date.now() + Math.random();
      setMessages(list => [...list, { id, from: "bot", text: personality.greeting, actions: [], cards: [] }]);
      speak(personality.greeting, true, id);
      return;
    }
    const session = voiceSession.current;
    setBusy(true);
    try {
      let reply: { reply: string; actions: FlowAction[]; cards: FlowCard[] };
      if (file) {
        const form = new FormData();
        form.set("file", file);
        const r = await fetch("/api/flow", { method: "POST", body: form });
        reply = await r.json();
        if (!r.ok) throw Error((reply as unknown as { error: string }).error);
      } else {
        // Recent turns let follow-ups like "ใคร" or "แล้วอันนี้ล่ะ" make sense.
        const history = messages.slice(-10).map((m) => ({ from: m.from, text: m.text.slice(0, 1500) }));
        reply = await api("/flow", { method: "POST", body: { message, history, rough: personality.familiar } });
      }
      const auto = reply.actions.find((a) => a.type === "open" && a.auto);
      const botId = Date.now() + Math.random();
      if (file) filesRef.current.set(botId, file);
      const bot: Msg = {
        id: botId,
        from: "bot",
        text: reply.reply,
        actions: reply.actions,
        cards: reply.cards,
        done: auto && auto.type === "open" ? ["open:" + auto.view] : undefined,
      };
      setMessages((list) => {
        const next = [...list, bot];
        // Save before navigating: a route change can remount the workspace.
        try {
          sessionStorage.setItem(chatKey, JSON.stringify(next.slice(-40)));
        } catch {}
        return next;
      });
      if (session === voiceSession.current) speak(spokenReply(reply.reply, reply.cards, personality), spoken, botId);
      if (auto && auto.type === "open") setTimeout(() => openView(auto.view), 0);
    } catch (e) {
      push({ from: "bot", text: "ขอโทษค่ะ ตอนนี้ตอบไม่ได้: " + (e as Error).message, actions: [], cards: [] });
    } finally {
      setBusy(false);
    }
  };
  const mood: FlowMood = listening ? "listening" : busy ? "thinking" : speaking ? "talking" : "idle",
    status = listening
      ? "กำลังฟัง… พูดได้เลย"
      : busy
        ? "กำลังคิด…"
        : speaking
          ? "กำลังพูด…"
          : personality.label;
  // Phones and tablets: a round picture beside every message, the same size on both sides (hidden on desktop).
  const logo = ctx.company.profile.logo ? String(ctx.company.profile.logo) : "";
  const meAv = (
    <span className="flow-av me" aria-hidden>
      {logo ? <img src={logo} alt="" /> : (ctx.user.name || ctx.user.email || "?").slice(0, 1).toUpperCase()}
    </span>
  );
  const botAv = (
    <span className="flow-av bot" aria-hidden>
      {character === "nong_flow" ? <FlowMascot size={26} /> : <CharacterArt id={character} size={30} framed={false} />}
    </span>
  );
  return (
    <>
      {!open && (
        <div className="flow-fab-wrap">
          {hello && (
            <div className="flow-hello" role="status">
              <button aria-label="ปิดคำทักทาย" onClick={() => setHello(false)}>
                <X size={12} />
              </button>
              <strong>{assistantName} · {personality.label}</strong>
              <span>{personality.greeting}</span>
            </div>
          )}
          <button
            ref={(el) => {
              if (el) charRef.current = el;
            }}
            className="flow-fab"
            aria-label={"เปิดผู้ช่วย AI " + assistantName}
            onClick={() => {
              setOpen(true);
              setHello(false);
            }}
          >
            {character !== "nong_flow" ? <CharacterArt id={character} size={76} framed={false} /> : <FlowMascot size={84} animated mood="idle" act={act} />}
            <span className="flow-fab-shadow" />
          </button>
        </div>
      )}
      {/* phones and tablets only: dims the page behind the chat card; tap to close */}
      {open && <button className="flow-scrim" aria-label="ปิดผู้ช่วย" tabIndex={-1} onClick={() => setOpen(false)} />}
      {open && (
        <aside className="flow-panel" role="dialog" aria-label={"ผู้ช่วย AI " + assistantName}>
          <header className="flow-head">
            <span
              className="flow-head-char"
              ref={(el) => {
                if (el) charRef.current = el;
              }}
            >
              {character === "nong_flow" ? (
                <FlowMascot size={62} label="น้องโฟลว์" animated mood={mood} act={mood === "idle" ? act : ""} />
              ) : (
                <CharacterArt id={character} size={62} framed={false} />
              )}
            </span>
            <div>
              <strong>{assistantName}</strong>
              <span>
                <i className={mood} />
                {status}
              </span>
            </div>
            <button
              className="icon-button"
              aria-label={voiceOn ? "ปิดเสียงตอบ" : "เปิดเสียงตอบ"}
              aria-pressed={voiceOn}
              title={voiceOn ? "ปิดเสียงตอบ" : "ให้" + assistantName + "พูดตอบ"}
              onClick={toggleVoice}
            >
              {voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
            {messages.length > 0 && (
              <button className="flow-clear" onClick={() => setMessages([])}>
                ล้างแชท
              </button>
            )}
            <button className="icon-button" aria-label="ปิดผู้ช่วย" onClick={() => setOpen(false)}>
              <X size={18} />
            </button>
          </header>
          <div className="flow-voice-tools">
            <button type="button" onClick={() => speaking ? stopVoice() : speak(personality.greeting, true)}>
              {speaking ? <Square size={13}/> : <Volume2 size={15}/>}
              {speaking ? "หยุดเสียง" : "ทดสอบเสียง"}
            </button>
            {!ctx.demo && <label>
              <input type="checkbox" checked={onlineVoice} onChange={e => {
                if (e.target.checked && !confirm("ส่งคำตอบรวมถึงชื่องานและรายละเอียดในการ์ดให้ Gemini อ่านเป็นช่วงละไม่เกิน 400 ตัวอักษร แต่ละช่วงใช้โควตา AI และอาจมีค่าใช้จ่าย ต้องการเปิดไหม")) return;
                stopVoice();
                setVoiceError("");
                setOnlineVoice(e.target.checked);
              }}/>
              เสียงออนไลน์
            </label>}
            {voiceError && <small role="alert">{voiceError}</small>}
          </div>
          {character === "portrait_kai" && (
            <label className="ef-familiar">
              <input type="checkbox" checked={rough} onChange={e => setRough(e.target.checked)} />
              เพื่อนซี้ · ใช้กู–มึงและคำหยาบในแชตนี้
            </label>
          )}
          <div
            className="flow-list"
            ref={listRef}
            aria-live="polite"
            // Like LINE: while typing, a swipe down on the messages puts the keyboard away.
            onTouchStart={(e) => {
              swipeY.current = e.touches[0].clientY;
            }}
            onTouchMove={(e) => {
              if (document.activeElement === inputRef.current && e.touches[0].clientY - swipeY.current > 24) inputRef.current?.blur();
            }}
          >
            {!messages.length && (
              <div className="flow-empty">
                {character !== "nong_flow" ? <CharacterArt id={character} size={110} framed={false} /> : <FlowMascot size={120} animated mood={mood === "idle" ? "happy" : mood} />}
                <strong>{personality.greeting}</strong>
                <span>พิมพ์หรือกดไมค์คุยได้เลย ถามงานค้าง ใบแจ้งหนี้ สต็อก ยอดขาย สั่งสร้างงาน หรือแนบเอกสารให้สรุปก็ได้</span>
                <span className="flow-empty-fb">
                  <MessageSquareHeart size={15} /> เจอปัญหา หรืออยากให้ EliteFlow มีอะไรเพิ่ม บอก{assistantName}ได้เลย เราจะส่งต่อให้ทีมพัฒนา
                </span>
              </div>
            )}
            {messages.map((m) =>
              m.from === "me" ? (
                <div className="flow-row me" key={m.id}>
                  {meAv}
                  <div className="flow-me">
                    {m.file && (
                      <span className="flow-file">
                        <FileText size={14} />
                        {m.file}
                      </span>
                    )}
                    {m.text}
                  </div>
                </div>
              ) : (
                <div className="flow-row bot" key={m.id} data-latest-reply={m === messages.at(-1) ? "" : undefined}>
                  {botAv}
                  <div className="flow-bot">
                  <FlowText text={m.text} />
                  <button className="flow-replay" type="button" onClick={() => readId === m.id ? stopVoice() : speak(spokenReply(m.text, m.cards, personality), true, m.id)}>
                    {readId === m.id ? <Square size={12}/> : <Volume2 size={14}/>}
                    {readId === m.id ? "หยุดเสียง" : "ฟังคำตอบ"}
                  </button>
                  {m.cards.map((c, i) => (
                    <button key={i} className={"flow-card " + (c.tone || "")} onClick={() => {
                      if (!c.view) return;
                      setOpen(false);
                      try { sessionStorage.setItem(STORE + "-open", "0"); } catch {}
                      navigate(agendaDestination(c.view));
                    }}>
                      <strong>{c.title}</strong>
                      <small>{c.sub}</small>
                      {c.view?.includes("?") && <b style={{ color: "var(--accent)", fontSize: 13 }}>{agendaDestination(c.view).startsWith("dashboard?planner=") ? "ดูรายละเอียดในปฏิทิน" : "เปิดบันทึกต้นฉบับ"} →</b>}
                    </button>
                  ))}
                  {m.actions.map((a, i) =>
                    a.type === "open" ? (
                      m.done?.includes("open:" + a.view) ? (
                        <span key={i} className="flow-done">
                          <Check size={14} />
                          {a.label}แล้ว
                        </span>
                      ) : (
                        <button
                          key={i}
                          className="secondary flow-action"
                          onClick={() => {
                            openView(a.view);
                            markDone(m.id, "open:" + a.view);
                          }}
                        >
                          {a.label}
                          <ArrowRight size={14} />
                        </button>
                      )
                    ) : a.type === "receipt" ? (
                      m.done?.includes("receipt") ? (
                        <span key={i} className="flow-done">
                          <Check size={14} />
                          ส่งเข้าระบบบัญชีแล้ว
                        </span>
                      ) : (
                        <button key={i} className="secondary flow-action" disabled={busy} onClick={() => sendReceipt(m.id)}>
                          {a.label}
                          <ArrowRight size={14} />
                        </button>
                      )
                    ) : a.type === "feedback" ? (
                      m.done?.includes("feedback") ? (
                        <span key={i} className="flow-done">
                          <Check size={14} />
                          ส่งให้ทีม EliteFlow แล้ว
                        </span>
                      ) : (
                        <div key={i} className={"flow-fb " + a.kind}>
                          <small>{a.kind === "bug" ? "แจ้งปัญหา" : "ข้อเสนอแนะ"} ที่จะส่งให้ทีม EliteFlow</small>
                          <p>{a.text.split("\n\nข้อความเดิม:")[0]}</p>
                          <button className="primary flow-action" disabled={busy} onClick={() => sendFeedback(m.id, a)}>
                            <Send size={14} />
                            {a.label}
                          </button>
                        </div>
                      )
                    ) : a.type === "contact" ? (
                      <button
                        key={i}
                        className="flow-action contact"
                        onClick={() => {
                          // SupportChat (engage.tsx) listens for this; the assistant closes so the chat is in view.
                          window.dispatchEvent(new Event("ef:support-open"));
                          setOpen(false);
                        }}
                      >
                        <MessageCircle size={14} />
                        {a.label}
                      </button>
                    ) : a.type === "delete_task" ? (
                      <DeleteTaskConfirm
                        key={i}
                        action={a}
                        done={m.done?.includes("delete:" + a.id)}
                        onDeleted={() => {
                          markDone(m.id, "delete:" + a.id);
                          notify("ลบงานแล้ว (กู้คืนได้จากหน้างาน)");
                        }}
                      />
                    ) : (
                      <TaskConfirm
                        key={i}
                        draft={a.draft}
                        done={m.done?.includes("task")}
                        onCreated={() => {
                          markDone(m.id, "task");
                          push({
                            from: "bot",
                            text: "สร้างงานให้แล้วค่ะ",
                            actions: [{ type: "open", view: "tasks", label: "เปิดหน้างาน" }],
                            cards: [],
                          });
                          notify("สร้างงานแล้ว");
                        }}
                      />
                    ),
                  )}
                  </div>
                </div>
              ),
            )}
            {busy && (
              <div className="flow-row bot">
                {botAv}
                <div className="flow-bot flow-typing" aria-label={assistantName + "กำลังพิมพ์"}>
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            )}
          </div>
          <div className="flow-foot">
            <div className="flow-prompts">
              {prompts.map((p) => (
                <button key={p} disabled={busy} onClick={() => send(p)}>
                  {p}
                </button>
              ))}
            </div>
            <form
              className="flow-input"
              onSubmit={(e) => {
                e.preventDefault();
                send(text);
              }}
            >
              <button type="button" className="flow-icon" aria-label="แนบเอกสาร PDF หรือรูปภาพ" onClick={() => fileRef.current?.click()}>
                <Paperclip size={18} />
              </button>
              <input
                ref={fileRef}
                type="file"
                className="sr-only"
                tabIndex={-1}
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) send(text, f);
                }}
              />
              <label className="sr-only" htmlFor="flow-text">
                พิมพ์ถาม{assistantName}
              </label>
              <input
                id="flow-text"
                ref={inputRef}
                maxLength={1500}
                placeholder={listening ? "กำลังฟัง… พูดได้เลย" : "พิมพ์ หรือกดไมค์คุยกับ" + assistantName + "…"}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button
                type="button"
                className={"flow-icon flow-mic" + (listening ? " on" : "")}
                aria-label={listening ? "หยุดฟัง" : "กดแล้วพูด"}
                aria-pressed={listening}
                title={canListen ? (listening ? "หยุดฟัง" : "กดแล้วพูดภาษาไทย") : "เบราว์เซอร์นี้ยังไม่รองรับการพูด ใช้ Chrome หรือ Edge"}
                disabled={busy || !canListen}
                onClick={listen}
              >
                {listening ? <Square size={16} /> : <Mic size={19} />}
              </button>
              <button className="primary flow-send" aria-label="ส่งข้อความ" disabled={busy || !text.trim()}>
                <Send size={17} />
              </button>
            </form>
            <p className="flow-note">{assistantName}จะถามยืนยันก่อนบันทึกอะไรทุกครั้ง · {ctx.company.name}</p>
          </div>
        </aside>
      )}
    </>
  );
}

function TaskConfirm({ draft, done, onCreated }: { draft: TaskDraft; done?: boolean; onCreated: () => void }) {
  const [d, setD] = useState(draft),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (done)
    return (
      <span className="flow-done">
        <Check size={14} />
        สร้างงาน “{d.name}” แล้ว
      </span>
    );
  return (
    <form
      className="flow-task"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api("/entities/tasks", {
            method: "POST",
            body: {
              data: {
                name: d.name,
                department: d.department,
                dueDate: d.dueDate || undefined,
                priority: d.priority,
                assignee: d.assignee?.trim() || undefined,
                notes: d.notes?.trim() || undefined,
                status: "pending",
              },
            },
          });
          onCreated();
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        ชื่องาน
        <input required maxLength={200} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      </label>
      <label>
        ผู้รับผิดชอบ
        <input maxLength={200} value={d.assignee || ""} placeholder="ไม่ระบุ" onChange={(e) => setD({ ...d, assignee: e.target.value })} />
      </label>
      <div className="flow-task-row">
        <label>
          แผนก
          <select value={d.department} onChange={(e) => setD({ ...d, department: e.target.value })}>
            {departmentNames.map((n) => (
              <option key={n} value={n}>
                {deptLabels[n] || n}
              </option>
            ))}
          </select>
        </label>
        <label>
          ครบกำหนด
          <input type="date" value={d.dueDate} onChange={(e) => setD({ ...d, dueDate: e.target.value })} />
        </label>
        <label>
          ความสำคัญ
          <select value={d.priority} onChange={(e) => setD({ ...d, priority: e.target.value as TaskDraft["priority"] })}>
            <option value="normal">ปกติ</option>
            <option value="high">สำคัญ</option>
            <option value="urgent">ด่วน</option>
          </select>
        </label>
      </div>
      <label>
        รายละเอียด
        <textarea rows={2} maxLength={2000} value={d.notes || ""} placeholder="เวลา สถานที่ หรือหมายเหตุ" onChange={(e) => setD({ ...d, notes: e.target.value })} />
      </label>
      {error && <p className="form-error">{error}</p>}
      <button className="primary" disabled={busy || !d.name.trim()}>
        <Check size={15} />
        {busy ? "กำลังสร้าง…" : "ยืนยันสร้างงาน"}
      </button>
    </form>
  );
}

function DeleteTaskConfirm({
  action,
  done,
  onDeleted,
}: {
  action: Extract<FlowAction, { type: "delete_task" }>;
  done?: boolean;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (done)
    return (
      <span className="flow-done">
        <Check size={14} />
        ลบงาน “{action.name}” แล้ว
      </span>
    );
  return (
    <div className="flow-delete">
      <span>
        <Trash2 size={15} />
        ลบงาน <strong>{action.name}</strong>
      </span>
      {error && <p className="form-error">{error}</p>}
      <button
        className="danger"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await api(`/entities/tasks/${action.id}`, { method: "DELETE", body: {} });
            onDeleted();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Trash2 size={14} />
        {busy ? "กำลังลบ…" : action.label}
      </button>
    </div>
  );
}

// Renders the small Markdown subset the assistant is asked to use: paragraphs, "- " / "1. " lists, **bold**,
// and "**หัวข้อ**" lines. Built from React elements only, so model output can never inject HTML.
const inline = (s: string) =>
  s.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) =>
    /^\*\*[^*\n]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part.replace(/\*\*/g, ""),
  );
function FlowText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const items = list.items.map((t, i) => <li key={i}>{inline(t)}</li>);
    blocks.push(list.ordered ? <ol key={blocks.length}>{items}</ol> : <ul key={blocks.length}>{items}</ul>);
    list = null;
  };
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim(),
      bullet = /^[-•*]\s+(.+)$/.exec(line),
      numbered = /^\d+[.)]\s+(.+)$/.exec(line);
    if (bullet || numbered) {
      const ordered = !!numbered;
      if (list && list.ordered !== ordered) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet || numbered)![1]);
      continue;
    }
    flush();
    if (!line) continue;
    const heading = /^#{1,4}\s+(.+)$/.exec(line) || /^\*\*([^*]+)\*\*:?$/.exec(line);
    blocks.push(
      heading ? (
        <h4 key={blocks.length}>{heading[1].replace(/\*\*/g, "")}</h4>
      ) : (
        <p key={blocks.length}>{inline(line)}</p>
      ),
    );
  }
  flush();
  return <div className="flow-text">{blocks}</div>;
}
