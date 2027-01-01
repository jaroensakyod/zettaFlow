"use client";
import { useEffect, useLayoutEffect, useRef, useState, Fragment } from "react";
import {
  ImagePlus,
  Paperclip,
  FileText,
  X,
  NotebookPen,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { api, Modal } from "./shared";
import type { Attachment, Entity } from "@/lib/types";

export type NoteBlock = { text: string; file?: File };
const limit = 10000;
const images = "image/jpeg,image/png,image/webp";
const documents =
  "application/pdf,text/plain,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const size = (bytes: number) =>
  bytes < 1000000
    ? Math.ceil(bytes / 1000) + " KB"
    : (bytes / 1000000).toFixed(1) + " MB";

function Preview({ file, remove }: { file: File; remove?: () => void }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="ev-attachment">
      {src ? (
        <img
          src={src}
          alt={file.name}
          onLoad={(e) => {
            const next = e.currentTarget.parentElement?.nextElementSibling;
            if (next === document.activeElement)
              next?.scrollIntoView({ block: "nearest" });
          }}
        />
      ) : (
        <FileText size={24} />
      )}
      <span>
        {file.name} · {size(file.size)}
      </span>
      {remove && (
        <button
          type="button"
          aria-label={"เอาออก " + file.name}
          onClick={remove}
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}

export function EventNotebook({
  blocks,
  change,
  writing,
  expand,
  uploaded,
}: {
  uploaded: Map<File, string>;
  blocks: NoteBlock[];
  change: (b: NoteBlock[]) => void;
  writing: boolean;
  expand: (b: boolean) => void;
}) {
  const [warning, warn] = useState("");
  const active = useRef(0),
    area = useRef<HTMLDivElement>(null),
    photos = useRef<HTMLInputElement>(null),
    files = useRef<HTMLInputElement>(null);
  const count = blocks.reduce((n, b) => n + b.text.length, 0);
  const field = (i: number) => area.current?.querySelectorAll("textarea")[i];
  useLayoutEffect(() => {
    const el = area.current!;
    function resize() {
      el.querySelectorAll("textarea").forEach((t) => {
        const top = el.scrollTop;
        t.style.height = "auto";
        t.style.height = t.scrollHeight + "px";
        el.scrollTop = top;
      });
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [blocks]);
  function focus(i: number, offset?: number) {
    active.current = i;
    requestAnimationFrame(() => {
      const t = field(i);
      if (!t) return;
      t.focus();
      if (offset !== undefined) t.setSelectionRange(offset, offset);
      t.scrollIntoView({ block: "nearest" });
    });
  }
  function insert(list: FileList) {
    const selected = Array.from(list);
    if (!selected.length) return;
    if (blocks.length - 1 + selected.length > 100)
      return warn("แนบได้สูงสุด 100 ไฟล์ต่อกิจกรรม");
    const bad = selected.find(
      (f) =>
        ![...images.split(","), ...documents.split(",")].includes(f.type) ||
        !f.size ||
        f.size > 15000000,
    );
    if (bad)
      return warn(
        bad.name +
          " · เลือก JPG, PNG, WebP, PDF, CSV, TXT หรือ XLSX ขนาดไม่เกิน 15 MB และไฟล์ต้องไม่ว่าง",
      );
    warn("");
    const i = active.current,
      b = blocks[i],
      pos = field(i)?.selectionStart ?? b.text.length;
    const added = selected.map((file, j) => ({
      file,
      text: j === selected.length - 1 ? b.text.slice(pos) : "",
    }));
    change([
      ...blocks.slice(0, i),
      { ...b, text: b.text.slice(0, pos) },
      ...added,
      ...blocks.slice(i + 1),
    ]);
    focus(i + added.length, 0);
  }
  function remove(i: number) {
    const previous = blocks[i - 1];
    change([
      ...blocks.slice(0, i - 1),
      { ...previous, text: previous.text + blocks[i].text },
      ...blocks.slice(i + 1),
    ]);
    focus(i - 1, previous.text.length);
    warn("");
  }
  return (
    <section className="ev-notes">
      <div className="ev-note-head">
        <label htmlFor="event-details">
          <NotebookPen size={17} />
          รายละเอียดกิจกรรม
        </label>
        <span>{count.toLocaleString("en-US")} / 10,000</span>
        <button type="button" onClick={() => photos.current?.click()}>
          <ImagePlus size={16} />
          เพิ่มรูป
        </button>
        <button type="button" onClick={() => files.current?.click()}>
          <Paperclip size={15} />
          แนบไฟล์
        </button>
        <button
          type="button"
          aria-pressed={writing}
          onClick={() => {
            expand(!writing);
            focus(active.current);
          }}
        >
          {writing ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          {writing ? "ย่อ" : "ขยาย"}
        </button>
        <input
          hidden
          type="file"
          ref={photos}
          multiple
          accept={images}
          aria-label="เลือกรูป"
          onChange={(e) => {
            if (e.target.files) insert(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          hidden
          type="file"
          ref={files}
          multiple
          accept={documents + "," + images}
          aria-label="เลือกไฟล์"
          onChange={(e) => {
            if (e.target.files) insert(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {warning && (
        <small role="alert" className="ev-note-warning">
          {warning}
        </small>
      )}
      <div
        ref={area}
        className="ev-paper"
        onClick={(e) => {
          if (e.target === e.currentTarget) focus(blocks.length - 1);
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) e.preventDefault();
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files.length) {
            e.preventDefault();
            insert(e.dataTransfer.files);
          }
        }}
      >
        {blocks.map(({ file, text }, i) => (
          <Fragment key={i}>
            {file && (
              <Preview
                file={file}
                remove={uploaded.has(file) ? undefined : () => remove(i)}
              />
            )}
            <textarea
              id={i ? undefined : "event-details"}
              rows={1}
              aria-label={i ? "เขียนต่อหลัง " + file?.name : "รายละเอียดกิจกรรม"}
              value={text}
              onFocus={() => (active.current = i)}
              onPaste={(e) => {
                if (e.clipboardData.files.length) {
                  e.preventDefault();
                  insert(e.clipboardData.files);
                }
              }}
              onChange={(e) =>
                change(
                  blocks.map((b, j) =>
                    j === i ? { ...b, text: e.target.value } : b,
                  ),
                )
              }
              maxLength={limit - count + text.length}
              placeholder={
                i ? "เขียนต่อที่นี่…" : "เขียนวาระ สิ่งที่ต้องเตรียม หรือวางรูปภาพ…"
              }
            />
          </Fragment>
        ))}
      </div>
    </section>
  );
}

// Use only the current event's authorized file list, never URLs embedded in notes.
export function EventReader({
  event,
  close,
}: {
  event: Entity;
  close: () => void;
}) {
  const [files, setFiles] = useState<Attachment[] | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    api("/files?entity=" + encodeURIComponent(event.id))
      .then((rows: Attachment[]) => {
        if (live) setFiles(rows.filter((f) => f.entity_id === event.id));
      })
      .catch(() => {
        if (live) setError("โหลดไฟล์แนบไม่สำเร็จ");
      });
    return () => {
      live = false;
    };
  }, [event.id]);
  const notes = String(event.data.notes || "");
  const pending = new Map(files?.map((f) => [f.id, f]));
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  function show(file: Attachment) {
    const url = "/api/files/" + encodeURIComponent(file.id);
    parts.push(
      <a
        className="ev-attachment"
        key={file.id}
        href={url}
        target="_blank"
        rel="noreferrer"
      >
        {file.mime.startsWith("image/") ? (
          <img src={url} alt={file.name} loading="lazy" />
        ) : (
          <FileText size={22} />
        )}
        <span>
          {file.name} · {size(file.size)}
        </span>
      </a>,
    );
  }
  let layout: unknown;
  try {
    layout = JSON.parse(String(event.data.noteLayout || "[]"));
  } catch {
    layout = [];
  }
  if (Array.isArray(layout))
    for (const entry of layout) {
      if (!Array.isArray(entry)) continue;
      const [id, pos] = entry,
        file = pending.get(id);
      if (!file || !Number.isInteger(pos) || pos < cursor || pos > notes.length)
        continue;
      parts.push(notes.slice(cursor, pos));
      show(file);
      pending.delete(id);
      cursor = pos;
    }
  parts.push(notes.slice(cursor));
  pending.forEach(show);
  return (
    <Modal title="รายละเอียดกิจกรรม" className="ev-reader" onClose={close}>
      <h3>{String(event.data.name)}</h3>
      <div className="ev-read-body">
        {parts}
        {error ||
          (!files
            ? "กำลังโหลดไฟล์แนบ…"
            : !notes && !files.length
              ? "ไม่มีรายละเอียดเพิ่มเติม"
              : "")}
      </div>
    </Modal>
  );
}
