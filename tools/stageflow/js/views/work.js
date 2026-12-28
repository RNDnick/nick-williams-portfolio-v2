// Work: tasks as a board (drag between columns) or a list grouped by category (tick things off).

import { update, notify } from "../store.js";
import { isOverdue } from "../metrics.js";
import { openForm, chip, emptyState, icon } from "../ui.js";
import { esc, uid, todayISO, fmtDate } from "../utils.js";
import { TASK_STATUS, PRIORITY, PRIORITY_ORDER, label } from "../constants.js";

// View settings survive re-renders (but reset on reload).
const view = { mode: "board", stage: "all", cat: "all", projectId: null, refocus: false };

const byPriority = (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || a.title.localeCompare(b.title);

function setStatus(projectId, taskId, status) {
  update((s) => {
    const t = s.projects.find((x) => x.id === projectId).tasks.find((x) => x.id === taskId);
    if (!t || t.status === status) return;
    t.status = status;
    t.completedAt = status === "done" ? todayISO() : null;
  });
}

function taskCard(t, p) {
  const stage = p.stages.find((s) => s.id === t.stageId);
  const subs = t.subtasks.length ? `${t.subtasks.filter((x) => x.done).length}/${t.subtasks.length}` : "";
  return `
    <article class="task prio-${esc(t.priority)}" tabindex="0" draggable="true" data-task="${esc(t.id)}">
      <div class="task-title">${esc(t.title)}</div>
      <div class="task-meta">
        ${chip(label(PRIORITY, t.priority).replace(" (this time)", ""), t.priority === "must" ? "accent" : "neutral")}
        ${t.category ? chip(t.category) : ""}
        ${stage ? chip(stage.name) : ""}
        ${t.due ? `<span class="due ${isOverdue(t) ? "late" : ""}">${icon("calendar")}${esc(fmtDate(t.due))}</span>` : ""}
        ${subs ? `<span class="due">${icon("check")}${subs}</span>` : ""}
      </div>
    </article>`;
}

function board(tasks, p) {
  return `<div class="board">${TASK_STATUS.map(([key, name]) => {
    const col = tasks.filter((t) => t.status === key).sort(byPriority);
    return `<section class="col" data-col="${key}" aria-label="${esc(name)}">
      <header><h3>${esc(name)}</h3><span class="count">${col.length}</span></header>
      <div class="col-body">${col.map((t) => taskCard(t, p)).join("") || '<p class="col-empty">Nothing here</p>'}</div>
    </section>`;
  }).join("")}</div>`;
}

function listView(tasks, p) {
  const groups = {};
  tasks.forEach((t) => (groups[t.category || "Uncategorised"] ||= []).push(t));
  const names = Object.keys(groups).sort();
  return `<div class="list-groups">${names.map((name) => {
    const items = groups[name].sort((a, b) => (a.status === "done") - (b.status === "done") || byPriority(a, b));
    const done = items.filter((t) => t.status === "done").length;
    return `<section class="card">
      <header class="lg-head"><h3>${esc(name)}</h3><span class="muted">${done}/${items.length} done</span></header>
      <ul class="lg-items">${items.map((t) => `
        <li class="${t.status === "done" ? "is-done" : ""}">
          <button class="check ${t.status === "done" ? "on" : ""}" data-toggle="${esc(t.id)}" aria-pressed="${t.status === "done"}" aria-label="Mark ${esc(t.title)} ${t.status === "done" ? "not done" : "done"}">${t.status === "done" ? icon("check") : ""}</button>
          <button class="lg-title" data-task="${esc(t.id)}">${esc(t.title)}</button>
          <span class="lg-meta">${t.status !== "done" && t.status !== "backlog" ? chip(label(TASK_STATUS, t.status), t.status === "doing" ? "accent" : "neutral") : ""}${chip(label(PRIORITY, t.priority).replace(" (this time)", ""))}${t.subtasks.length ? `<span class="due">${icon("check")}${t.subtasks.filter((x) => x.done).length}/${t.subtasks.length}</span>` : ""}</span>
        </li>`).join("")}</ul>
    </section>`;
  }).join("")}</div>`;
}

function openTask(p, existing, defaults = {}) {
  const cats = [...new Set(p.tasks.map((t) => t.category).filter(Boolean))].sort();
  const stageOpts = [["", "Unassigned"], ...p.stages.map((s) => [s.id, s.name])];
  openForm({
    title: existing ? "Edit task" : "New task",
    values: existing || { status: "backlog", priority: "should", ...defaults },
    fields: [
      { name: "title", label: "Task", required: true },
      { name: "status", label: "Status", type: "select", options: TASK_STATUS, half: true },
      { name: "priority", label: "Priority (MoSCoW)", type: "select", options: PRIORITY, half: true },
      { name: "category", label: "Category", list: cats, half: true },
      p.type === "prince2" ? { name: "stageId", label: "Stage", type: "select", options: stageOpts, half: true } : { name: "due", label: "Due", type: "date", half: true },
      ...(p.type === "prince2" ? [{ name: "due", label: "Due", type: "date", half: true }] : []),
      { name: "notes", label: "Notes", type: "textarea", rows: 3 },
      { name: "subtasks", label: "Checklist", type: "checklist" },
    ],
    onSave: (v) => update((s) => {
      const proj = s.projects.find((x) => x.id === p.id);
      let t = existing && proj.tasks.find((x) => x.id === existing.id);
      if (!t) { t = { id: uid("t"), created: todayISO(), completedAt: null, stageId: "" }; proj.tasks.push(t); }
      const wasDone = t.status === "done";
      Object.assign(t, v);
      if (t.status === "done" && !wasDone) t.completedAt = todayISO();
      if (t.status !== "done") t.completedAt = null;
    }),
    onDelete: existing ? () => update((s) => { const proj = s.projects.find((x) => x.id === p.id); proj.tasks = proj.tasks.filter((x) => x.id !== existing.id); }) : null,
  });
}

export function render(host, p) {
  if (view.projectId !== p.id) Object.assign(view, { projectId: p.id, stage: "all", cat: "all" });
  const prince2 = p.type === "prince2";
  const cats = [...new Set(p.tasks.map((t) => t.category).filter(Boolean))].sort();
  if (view.cat !== "all" && !cats.includes(view.cat)) view.cat = "all";

  const tasks = p.tasks.filter((t) =>
    (view.stage === "all" || (view.stage === "none" ? !t.stageId : t.stageId === view.stage)) &&
    (view.cat === "all" || t.category === view.cat));

  host.innerHTML = `
    <form class="quick-add" data-quick>
      <input name="title" placeholder="Add a task and press Enter" aria-label="New task title" autocomplete="off">
      <button class="btn btn-primary" type="submit">${icon("plus")}Add</button>
    </form>
    <div class="toolbar">
      <div class="seg" role="group" aria-label="View">
        <button data-mode="board" class="${view.mode === "board" ? "on" : ""}">${icon("board")}Board</button>
        <button data-mode="list" class="${view.mode === "list" ? "on" : ""}">${icon("list")}By category</button>
      </div>
      <div class="filters">
        ${prince2 ? `<select data-filter="stage" aria-label="Filter by stage"><option value="all">All stages</option><option value="none"${view.stage === "none" ? " selected" : ""}>Unassigned</option>${p.stages.map((s) => `<option value="${esc(s.id)}"${view.stage === s.id ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select>` : ""}
        ${cats.length ? `<select data-filter="cat" aria-label="Filter by category"><option value="all">All categories</option>${cats.map((c) => `<option${view.cat === c ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>` : ""}
        <button class="btn btn-ghost btn-sm" data-new>${icon("plus")}Detailed task</button>
      </div>
    </div>
    ${!p.tasks.length ? emptyState("No tasks yet", "Type one above to start.") : view.mode === "board" ? board(tasks, p) : listView(tasks, p)}`;

  if (view.refocus) { view.refocus = false; host.querySelector("[data-quick] input").focus(); }

  const find = (id) => p.tasks.find((t) => t.id === id);
  const defaults = () => ({ category: view.cat !== "all" ? view.cat : "", stageId: !["all", "none"].includes(view.stage) ? view.stage : "" });

  host.addEventListener("submit", (e) => {
    const form = e.target.closest("[data-quick]");
    if (!form) return;
    e.preventDefault();
    const title = form.elements.title.value.trim();
    if (!title) return;
    view.refocus = true;
    update((s) => s.projects.find((x) => x.id === p.id).tasks.push({
      id: uid("t"), title, status: "backlog", priority: "should", due: "", notes: "", subtasks: [], created: todayISO(), completedAt: null, ...defaults(),
    }));
  });

  host.addEventListener("click", (e) => {
    const mode = e.target.closest("[data-mode]");
    if (mode) { view.mode = mode.dataset.mode; notify(); return; }
    if (e.target.closest("[data-new]")) { openTask(p, null, defaults()); return; }
    const tog = e.target.closest("[data-toggle]");
    if (tog) { const t = find(tog.dataset.toggle); setStatus(p.id, t.id, t.status === "done" ? "next" : "done"); return; }
    const card = e.target.closest("[data-task]");
    if (card) openTask(p, find(card.dataset.task));
  });

  host.addEventListener("keydown", (e) => {
    const card = e.target.closest?.(".task");
    if (card && e.key === "Enter") openTask(p, find(card.dataset.task));
  });

  host.addEventListener("change", (e) => {
    const f = e.target.closest("[data-filter]");
    if (f) { view[f.dataset.filter] = f.value; notify(); }
  });

  // Drag a card to another column
  host.addEventListener("dragstart", (e) => {
    const card = e.target.closest?.(".task");
    if (!card) return;
    e.dataTransfer.setData("text/plain", card.dataset.task);
    e.dataTransfer.effectAllowed = "move";
    card.classList.add("dragging");
  });
  host.addEventListener("dragend", (e) => e.target.closest?.(".task")?.classList.remove("dragging"));
  host.addEventListener("dragover", (e) => {
    const col = e.target.closest(".col");
    if (!col) return;
    e.preventDefault();
    host.querySelectorAll(".col.over").forEach((c) => c !== col && c.classList.remove("over"));
    col.classList.add("over");
  });
  host.addEventListener("dragleave", (e) => { if (!e.relatedTarget?.closest?.(".col")) host.querySelectorAll(".col.over").forEach((c) => c.classList.remove("over")); });
  host.addEventListener("drop", (e) => {
    const col = e.target.closest(".col");
    if (!col) return;
    e.preventDefault();
    setStatus(p.id, e.dataTransfer.getData("text/plain"), col.dataset.col);
  });
}
