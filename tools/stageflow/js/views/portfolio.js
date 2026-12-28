// Home: every project at a glance, plus the "new project" form.

import { getState, newProject } from "../store.js";
import { projectMetrics, currentStage } from "../metrics.js";
import { openForm, rag, chip, progressBar, emptyState, icon } from "../ui.js";
import { esc, fmtDate, relDays, todayISO, addDays } from "../utils.js";

export const meta = { title: "Projects" };

function card(p) {
  const m = projectMetrics(p);
  const stage = currentStage(p);
  const stageNo = stage ? p.stages.indexOf(stage) + 1 : 0;
  const next = p.tasks.filter((t) => t.status !== "done" && t.due).sort((a, b) => a.due.localeCompare(b.due))[0];
  const prince2 = p.type === "prince2";
  const line = prince2 && stage ? `Stage ${stageNo} of ${p.stages.length}: ${stage.name}` : `${m.done} of ${m.total} done`;
  return `
    <a class="card project-card" href="#/p/${esc(p.id)}">
      <div class="pc-top">
        <div class="pc-chips">${chip(prince2 ? "PRINCE2-style" : "Backlog", prince2 ? "accent" : "neutral")}${p.example ? chip("Example") : ""}</div>
        ${rag(m.overall)}
      </div>
      <h3>${esc(p.name)}</h3>
      <p class="muted pc-sub">${esc([p.code, p.manager].filter(Boolean).join(" · ")) || "&nbsp;"}</p>
      <p class="pc-line">${esc(line)}</p>
      ${progressBar(m.pct, m.overall === "red" ? "red" : "")}
      <p class="pc-foot muted">${m.pct}% of tasks done${next ? ` · next due ${esc(fmtDate(next.due))} (${esc(relDays(next.due))})` : ""}</p>
    </a>`;
}

function summary(projects) {
  const all = projects.map((p) => ({ p, m: projectMetrics(p) }));
  const live = all.filter(({ p }) => p.status !== "closed");
  const stat = (n, l, tone = "") => `<div class="stat ${tone}"><b>${n}</b><span>${l}</span></div>`;
  return `<div class="stats">
    ${stat(live.length, "Live projects")}
    ${stat(all.reduce((n, x) => n + x.m.overdue.length, 0), "Overdue tasks", all.some((x) => x.m.overdue.length) ? "amber" : "")}
    ${stat(all.reduce((n, x) => n + x.m.risks.length, 0), "Open risks")}
    ${stat(all.filter((x) => x.m.overall === "red").length, "Off track", all.some((x) => x.m.overall === "red") ? "red" : "")}
  </div>`;
}

function openNew() {
  openForm({
    title: "New project",
    saveLabel: "Create project",
    values: { type: "prince2", start: todayISO(), end: addDays(todayISO(), 90) },
    fields: [
      { name: "name", label: "Project name", required: true },
      { name: "type", label: "Type", type: "select", options: [["prince2", "PRINCE2-style: stages, PID, registers, reports"], ["backlog", "Simple backlog: just a task board"]], help: "A backlog is good for a to-do list that doesn't need the full method." },
      { name: "manager", label: "Project manager", half: true },
      { name: "start", label: "Start", type: "date", half: true },
      { name: "end", label: "Target end", type: "date", half: true },
    ],
    onSave: (v) => { location.hash = `#/p/${newProject(v)}`; },
  });
}

export function render(host) {
  const root = document.createElement("div");
  host.append(root);
  const { projects } = getState();
  root.innerHTML = `
    <div class="page-head">
      <div><h1>Projects</h1><p class="muted">Plan, run and close projects in the PRINCE2 style, or keep a simple backlog.</p></div>
      <button class="btn btn-primary" data-new>${icon("plus")}New project</button>
    </div>
    ${projects.length ? summary(projects) : ""}
    ${projects.length ? `<div class="card-grid">${projects.map(card).join("")}</div>` : emptyState("No projects yet", "Create one to get started, or reset the example projects in Settings.", `<button class="btn btn-primary" data-new>${icon("plus")}New project</button>`)}`;
  root.addEventListener("click", (e) => { if (e.target.closest("[data-new]")) openNew(); });
}
