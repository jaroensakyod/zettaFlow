"use client";
import { useEffect, useState } from "react";
import { Volume2, Square } from "lucide-react";
import { assistantStyle } from "@/lib/assistant-style";
import {
  savedVoice,
  speakLine,
  thaiVoices,
  voiceKey,
} from "@/lib/assistant-voice";

export function VoicePreview({ id }: { id: string }) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selected, select] = useState("");
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const p = assistantStyle(id);
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const update = () => {
      const list = thaiVoices();
      setVoices(list);
      select(list.find((v) => v.voiceURI === savedVoice(id))?.voiceURI || "");
    };
    update();
    speechSynthesis.addEventListener("voiceschanged", update);
    return () => {
      speechSynthesis.removeEventListener("voiceschanged", update);
      speechSynthesis.cancel();
    };
  }, [id]);
  return (
    <div className="ef-voice">
      {voices.length > 0 && (
        <select
          aria-label="เสียงภาษาไทยสำหรับตัวละครนี้"
          value={selected}
          onChange={(e) => {
            speechSynthesis.cancel();
            setPlaying(false);
            try {
              localStorage.setItem(voiceKey(id), e.target.value);
              select(e.target.value);
            } catch {
              setError("บันทึกตัวเลือกเสียงในเครื่องไม่ได้");
            }
          }}
        >
          <option value="">เสียงอัตโนมัติ</option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        className="as-ghost"
        onClick={() => {
          setError("");
          if (playing) {
            speechSynthesis.cancel();
            setPlaying(false);
          } else speakLine(id, p, p.greeting, setPlaying, setError);
        }}
      >
        {playing ? <Square size={14} /> : <Volume2 size={16} />}
        {playing ? "หยุดเสียง" : "ลองฟังเสียง"}
      </button>
      <small role="status">
        {error || "ใช้เสียงภาษาไทยในเครื่อง ปรับระดับเสียงสูงต่ำและความเร็วตามบุคลิก"}
      </small>
    </div>
  );
}
