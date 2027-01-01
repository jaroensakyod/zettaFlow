"use client";
import { useRef, useState, useLayoutEffect } from "react";
import {
  Schema,
  Fragment,
  type MarkSpec,
  type Node as Doc,
} from "prosemirror-model";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, undo, redo } from "prosemirror-history";
import { baseKeymap, toggleMark } from "prosemirror-commands";
import { keymap } from "prosemirror-keymap";
import {
  Bold,
  Italic,
  Underline,
  Highlighter,
  Link2,
  Sticker,
  Undo2,
  Redo2,
  RemoveFormatting,
  Baseline,
  Unlink,
} from "lucide-react";
import { webLink, type Style, type NoteBlock } from "@/lib/note-format";

const colorMark = (property: string): MarkSpec => ({
  attrs: { value: {} },
  toDOM: (m) => ["span", { style: property + ":" + m.attrs.value }, 0],
});
const schema = new Schema({
  nodes: {
    doc: { content: "inline*", whitespace: "pre" },
    text: { group: "inline" },
    file: {
      inline: true,
      group: "inline",
      atom: true,
      attrs: { file: {} },
      toDOM: (node) => ["span", node.attrs.file.name],
    },
  },
  marks: {
    link: {
      attrs: { value: {} },
      inclusive: false,
      toDOM: (m) => [
        "a",
        { href: m.attrs.value, target: "_blank", rel: "noopener noreferrer" },
        0,
      ],
    },
    bold: { excludes: "light", toDOM: () => ["strong", 0] },
    light: {
      excludes: "bold",
      toDOM: () => ["span", { style: "font-weight:300" }, 0],
    },
    italic: { toDOM: () => ["em", 0] },
    underline: { toDOM: () => ["u", 0] },
    ink: colorMark("color"),
    highlight: colorMark("background-color"),
    sticker: {
      inclusive: false,
      toDOM: () => ["span", { class: "ev-sticker" }, 0],
    },
  },
});
function blocksOf(doc: Doc) {
  const blocks: NoteBlock[] = [{ text: "" }];
  doc.forEach((node) => {
    if (node.type === schema.nodes.file) {
      blocks.push({ text: "", file: node.attrs.file });
      return;
    }
    const b = blocks[blocks.length - 1],
      start = b.text.length;
    b.text += node.text;
    if (node.marks.length) {
      const style: Style = Object.fromEntries(
        node.marks.map((m) => [m.type.name, m.attrs.value ?? true]),
      );
      (b.runs ??= []).push([start, b.text.length, style]);
    }
  });
  return blocks;
}
const inks = [
  "#20213c",
  "#dc234c",
  "#ce520a",
  "#997100",
  "#16804a",
  "#007e88",
  "#1265ce",
  "#7538da",
  "#bc2380",
];
const lights = [
  "#fff09c",
  "#ffcbd3",
  "#ffd8ae",
  "#c6f6ce",
  "#b7f1ef",
  "#c9e4ff",
  "#e5d4ff",
  "#ffcfef",
  "#e3e7ef",
];
const stickers = [
  "⭐",
  "💜",
  "✅",
  "📌",
  "💡",
  "🔥",
  "🎯",
  "🎉",
  "🚀",
  "📣",
  "📅",
  "📝",
  "📷",
  "🎬",
  "💰",
  "⏰",
  "☕",
  "🌈",
  "🥰",
  "👍",
  "✨",
  "🌷",
  "🐻",
  "😊",
];
export const images = "image/jpeg,image/png,image/webp";
export const documents =
  "application/pdf,text/plain,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
type Props = {
  change: (blocks: NoteBlock[]) => void;
  uploaded: Map<File, string>;
  warn: (s: string) => void;
  actions: {
    current: null | { insert: (list: FileList) => void; focus: () => void };
  };
};
export function NoteComposer({ change, uploaded, warn, actions }: Props) {
  const host = useRef<HTMLDivElement>(null),
    editor = useRef<EditorView | null>(null);
  const [active, setActive] = useState<Record<string, string>>({});
  const [panel, setPanel] = useState(""),
    [url, setUrl] = useState(""),
    [label, setLabel] = useState("");
  useLayoutEffect(() => {
    function insert(list: FileList) {
      const files = Array.from(list);
      if (!files.length || view.dom.closest("fieldset:disabled")) return;
      const bad = files.find(
        (f) =>
          ![...images.split(","), ...documents.split(",")].includes(f.type) ||
          !f.size ||
          f.size > 15000000,
      );
      if (bad)
        return warn(
          bad.name +
            " · เลือก JPG, PNG, WebP, PDF, CSV, TXT หรือ XLSX ไม่เกิน 15 MB",
        );
      const { state } = view;
      const pos = state.selection.from;
      const tr = state.tr.insert(
        pos,
        Fragment.fromArray(
          files.map((file) => schema.nodes.file.create({ file })),
        ),
      );
      view.dispatch(
        tr
          .setSelection(TextSelection.create(tr.doc, pos + files.length))
          .scrollIntoView(),
      );
      view.focus();
    }
    const enter = (
      s: EditorState,
      dispatch?: (tr: EditorState["tr"]) => void,
    ) => {
      dispatch?.(s.tr.insertText("\n").scrollIntoView());
      return true;
    };
    const view = new EditorView(host.current!, {
      state: EditorState.create({
        schema,
        plugins: [
          history(),
          keymap({
            Enter: enter,
            "Shift-Enter": enter,
            "Mod-z": undo,
            "Mod-y": redo,
            "Shift-Mod-z": redo,
            "Mod-b": toggleMark(schema.marks.bold),
            "Mod-i": toggleMark(schema.marks.italic),
            "Mod-u": toggleMark(schema.marks.underline),
          }),
          keymap(baseKeymap),
        ],
      }),
      attributes: {
        class: "ev-rich",
        id: "event-details",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "รายละเอียดกิจกรรม",
      },
      nodeViews: {
        file(node, v, getPos) {
          const f: File = node.attrs.file,
            dom = document.createElement("span");
          dom.className = "ev-attachment";
          const src = f.type.startsWith("image/") ? URL.createObjectURL(f) : "";
          if (src) {
            const img = document.createElement("img");
            img.alt = f.name;
            img.src = src;
            img.onload = () => {
              if (v.hasFocus() && getPos() === v.state.selection.from - 1)
                v.dispatch(v.state.tr.scrollIntoView());
            };
            dom.append(img);
          }
          const text = document.createElement("span");
          text.textContent =
            (src ? "" : "📎 ") +
            f.name +
            " · " +
            (f.size < 1000000
              ? Math.ceil(f.size / 1000) + " KB"
              : (f.size / 1000000).toFixed(1) + " MB");
          const btn = document.createElement("button");
          btn.type = "button";
          btn.textContent = "×";
          btn.setAttribute("aria-label", "เอาออก " + f.name);
          btn.onclick = () => {
            const p = getPos();
            if (p != null) v.dispatch(v.state.tr.delete(p, p + 1));
            v.focus();
          };
          dom.append(text, btn);
          return {
            dom,
            stopEvent: (e) => e.target === btn,
            destroy() {
              if (src) URL.revokeObjectURL(src);
            },
          };
        },
      },
      handlePaste(v, e) {
        if (e.clipboardData?.files.length) {
          insert(e.clipboardData.files);
          return true;
        }
        const text = e.clipboardData?.getData("text/plain");
        if (text) v.dispatch(v.state.tr.insertText(text).scrollIntoView());
        return true;
      },
      handleDOMEvents: {
        drop(v, e) {
          if (e.dataTransfer?.files.length) {
            e.preventDefault();
            insert(e.dataTransfer.files);
            return true;
          }
          return false;
        },
      },
      dispatchTransaction(tr) {
        if (tr.docChanged) {
          if (view.dom.closest("fieldset:disabled")) return;
          const blocks = blocksOf(tr.doc);
          if (tr.doc.textContent.length > 10000)
            return warn("เขียนได้สูงสุด 10,000 ตัวอักษร");
          if (blocks.length > 101) return warn("แนบได้สูงสุด 100 ไฟล์ต่อกิจกรรม");
          for (const f of uploaded.keys())
            if (!blocks.some((b) => b.file === f)) return warn("ไฟล์นี้อัปโหลดแล้ว");
          warn("");
          change(blocks);
        }
        const next = view.state.apply(tr);
        view.updateState(next);
        const marks =
          next.storedMarks ??
          (next.selection.empty
            ? next.selection.$from.marks()
            : next.selection.$from.marksAcross(next.selection.$to)) ??
          [];
        setActive(
          Object.fromEntries(
            marks.map((m) => [m.type.name, m.attrs.value || "on"]),
          ),
        );
      },
    });
    editor.current = view;
    actions.current = { insert, focus: () => view.focus() };
    return () => {
      actions.current = null;
      editor.current = null;
      view.destroy();
    };
  }, [change, uploaded, warn, actions]);
  function command(name: string, value?: string) {
    const v = editor.current!;
    const { state: s } = v;
    const { from, to, empty } = s.selection;
    const tr = s.tr,
      mark = schema.marks[name];
    if (name === "undo" || name === "redo") {
      (name === "undo" ? undo : redo)(s, v.dispatch);
    } else if (name === "clear") {
      if (empty) tr.setStoredMarks([]);
      else tr.removeMark(from, to);
      v.dispatch(tr);
    } else if (name === "sticker") {
      v.dispatch(
        tr
          .replaceSelectionWith(
            schema.text(value!, [schema.marks.sticker.create()]),
            false,
          )
          .setStoredMarks([])
          .scrollIntoView(),
      );
    } else if (name === "link" && value) {
      const href = webLink(value);
      if (!href) return warn("กรุณาใส่ลิงก์เว็บไซต์ http หรือ https ที่ถูกต้อง");
      const text = label.trim() || href;
      if (!empty && text === s.doc.textBetween(from, to))
        tr.addMark(from, to, mark.create({ value: href }));
      else
        tr.replaceSelectionWith(
          schema.text(text, [mark.create({ value: href })]),
          false,
        );
      v.dispatch(tr.removeStoredMark(mark).scrollIntoView());
      warn("");
    } else if (value !== undefined) {
      const m = value ? mark.create({ value }) : null;
      if (empty) {
        tr.removeStoredMark(mark);
        if (m) tr.addStoredMark(m);
      } else {
        tr.removeMark(from, to, mark);
        if (m) tr.addMark(from, to, m);
      }
      v.dispatch(tr);
    } else toggleMark(mark)(s, v.dispatch);
    setPanel("");
    v.focus();
  }
  function menu(name: string) {
    if (name === "link") {
      const v = editor.current!;
      const { doc, selection } = v.state;
      let { from, to } = selection;
      if (selection.empty && active.link) {
        const sameLink = (n: Doc | null) =>
          n?.isText &&
          schema.marks.link.isInSet(n.marks)?.attrs.value === active.link;
        while (from > 0 && sameLink(doc.childBefore(from).node))
          from = doc.childBefore(from).offset;
        while (to < doc.content.size && sameLink(doc.childAfter(to).node)) {
          const { node, offset } = doc.childAfter(to);
          to = offset + node!.nodeSize;
        }
        v.dispatch(
          v.state.tr.setSelection(TextSelection.create(doc, from, to)),
        );
      }
      setLabel(doc.textBetween(from, to));
      setUrl(active.link || "");
    }
    setPanel((p) => (p === name ? "" : name));
  }
  const tools = [
    ["undo", "ย้อนกลับ", Undo2],
    ["redo", "ทำซ้ำ", Redo2],
    ["light", "ตัวบาง", null],
    ["bold", "ตัวหนา", Bold],
    ["italic", "ตัวเอียง", Italic],
    ["underline", "ขีดเส้นใต้", Underline],
    ["ink", "สีตัวอักษร", Baseline],
    ["highlight", "ไฮไลต์", Highlighter],
    ["link", "แทรกลิงก์", Link2],
    ["sticker", "สติกเกอร์", Sticker],
    ["clear", "ล้างรูปแบบ", RemoveFormatting],
  ] as const;
  return (
    <>
      <div className="ev-tools" role="group" aria-label="จัดรูปแบบข้อความ">
        {tools.map(([name, title, Icon]) => (
          <button
            type="button"
            key={name}
            title={title}
            aria-label={title}
            aria-pressed={!!active[name] || panel === name}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() =>
              ["ink", "highlight", "link", "sticker"].includes(name)
                ? menu(name)
                : command(name)
            }
            style={
              name === "ink" || name === "highlight"
                ? {
                    borderBottomColor:
                      active[name] || (name === "ink" ? "#7538da" : "#ffcc35"),
                  }
                : undefined
            }
          >
            {Icon ? <Icon size={17} /> : "บาง"}
          </button>
        ))}
      </div>
      {panel && (
        <div
          className="ev-palette"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              e.preventDefault();
              setPanel("");
              editor.current?.focus();
            }
          }}
        >
          {panel === "link" ? (
            <>
              <input
                aria-label="ข้อความลิงก์"
                placeholder="ข้อความที่แสดง"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
              />
              <input
                autoFocus
                aria-label="ที่อยู่เว็บไซต์"
                placeholder="https://…"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    command("link", url.trim() || " ");
                  }
                }}
              />
              <button
                type="button"
                onClick={() => command("link", url.trim() || " ")}
              >
                ใส่ลิงก์
              </button>
              <button
                type="button"
                aria-label="เอาลิงก์ออก"
                onClick={() => command("link", "")}
              >
                <Unlink size={16} />
              </button>
            </>
          ) : panel === "sticker" ? (
            stickers.map((x) => (
              <button
                key={x}
                type="button"
                onClick={() => command("sticker", x)}
              >
                {x}
              </button>
            ))
          ) : (
            <>
              {(panel === "ink" ? inks : lights).map((x) => (
                <button
                  key={x}
                  type="button"
                  aria-label={x}
                  style={{ background: x }}
                  onClick={() => command(panel, x)}
                />
              ))}
              <button type="button" onClick={() => command(panel, "")}>
                ค่าเดิม
              </button>
            </>
          )}
          <button
            aria-label="ปิดเครื่องมือ"
            type="button"
            onClick={() => {
              setPanel("");
              editor.current?.focus();
            }}
          >
            ×
          </button>
        </div>
      )}
      <div
        className="ev-paper"
        ref={host}
        onClick={(e) => {
          if (e.target === e.currentTarget) editor.current?.focus();
          setPanel("");
        }}
      />
    </>
  );
}
