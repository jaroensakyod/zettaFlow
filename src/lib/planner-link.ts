import type { Entity } from "./types";

export function plannerLink(
  kind: "events" | "tasks",
  id: string,
  day?: string,
) {
  const params = new URLSearchParams({ planner: "month", [kind]: id });
  if (day) params.set("day", day);
  return "dashboard?" + params;
}

// Cards already saved in this tab used the module record URL.
export function agendaDestination(view: string) {
  const [kind, query] = view.split("?");
  if (kind !== "tasks" && kind !== "events") return view;
  const id = new URLSearchParams(query).get("record");
  return id ? plannerLink(kind, id) : view;
}

const title = (row: Entity) =>
  String(row.data.name || "")
    .normalize()
    .toLowerCase()
    .replace(/[\s\u200b]+/g, "")
    .replace(/[–—]/g, "-");

// Workflow and the notebook have separate IDs. Never infer an event by date alone.
export function matchingNotes(task: Entity, rows: Entity[]) {
  const day = task.data.dueDate;
  const name = title(task);
  if (!day || !name) return [];
  const matches = rows.filter(
    (e) =>
      e.kind === "events" &&
      !e.archived_at &&
      e.company_id === task.company_id &&
      e.data.startDate === day &&
      title(e) === name &&
      !(
        task.data.projectId &&
        e.data.projectId &&
        task.data.projectId !== e.data.projectId
      ),
  );
  const time = /(?:เวลา\s*)?(\d{1,2}):(\d{2})/.exec(
    String(task.data.startTime || task.data.notes || ""),
  );
  if (!time) return matches;
  const at = time[1].padStart(2, "0") + ":" + time[2];
  const exact = matches.filter(
    (e) => String(e.data.startTime || "").slice(0, 5) === at,
  );
  return exact.length ? exact : matches.filter((e) => !e.data.startTime);
}
