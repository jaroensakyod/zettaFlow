"use client";
import { useEffect, useRef, useState } from "react";
import {
  ImagePlus,
  Paperclip,
  FileText,
  X,
  NotebookPen,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { statusLabels } from "@/lib/catalog";
import { api, Modal } from "./shared";
import type { Attachment, Entity } from "@/lib/types";

import { NoteComposer, images, documents } from "./note-composer";
import { unpackNote, type NoteBlock } from "@/lib/note-format";
export type { NoteBlock } from "@/lib/note-format";
const size = (bytes: number) =>
  bytes < 1000000
    ? Math.ceil(bytes / 1000) + " KB"
    : (bytes / 1000000).toFixed(1) + " MB";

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
  const actions = useRef<{
    insert: (list: FileList) => void;
    focus: () => void;
  } | null>(null);
  const photos = useRef<HTMLInputElement>(null),
    files = useRef<HTMLInputElement>(null);
  const count = blocks.reduce((n, b) => n + b.text.length, 0);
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
            actions.current?.focus();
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
            if (e.target.files) actions.current?.insert(e.target.files);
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
            if (e.target.files) actions.current?.insert(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {warning && (
        <small role="alert" className="ev-note-warning">
          {warning}
        </small>
      )}
      <NoteComposer
        change={change}
        uploaded={uploaded}
        warn={warn}
        actions={actions}
      />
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
  const { files: layout, runs } = unpackNote(
    event.data.noteLayout,
    notes.length,
  );
  function addText(start: number, end: number) {
    let at = start;
    for (const [from, to, style] of runs) {
      if (to <= start || from >= end) continue;
      const left = Math.max(start, from),
        right = Math.min(end, to);
      parts.push(notes.slice(at, left));
      const text = (
        <span
          className={style.sticker ? "ev-sticker" : undefined}
          style={{
            fontWeight: style.bold ? 800 : style.light ? 300 : undefined,
            fontStyle: style.italic ? "italic" : undefined,
            textDecoration: style.underline ? "underline" : undefined,
            color: style.ink,
            backgroundColor: style.highlight,
          }}
        >
          {notes.slice(left, right)}
        </span>
      );
      parts.push(
        style.link ? (
          <a
            key={left}
            href={style.link}
            target="_blank"
            rel="noopener noreferrer"
          >
            {text}
          </a>
        ) : (
          <span key={left}>{text}</span>
        ),
      );
      at = right;
    }
    parts.push(notes.slice(at, end));
  }
  if (Array.isArray(layout))
    for (const entry of layout) {
      if (!Array.isArray(entry)) continue;
      const [id, pos] = entry,
        file = pending.get(id);
      if (!file || !Number.isInteger(pos) || pos < cursor || pos > notes.length)
        continue;
      addText(cursor, pos);
      show(file);
      pending.delete(id);
      cursor = pos;
    }
  addText(cursor, notes.length);
  pending.forEach(show);
  return (
    <Modal title="รายละเอียดกิจกรรม" className="ev-reader" onClose={close}>
      <h3>{String(event.data.name)}</h3>
      {event.kind === "tasks" && (
        <p>{[event.data.department, event.data.assignee, statusLabels[String(event.data.status)], event.data.dueDate || "ไม่ระบุวัน"].filter(Boolean).join(" · ")}</p>
      )}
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
