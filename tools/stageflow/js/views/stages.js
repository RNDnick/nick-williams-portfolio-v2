// Stages: the plan, a timeline, and a checklist to close each stage cleanly.

import { update } from "../store.js";
import { totalBudget, totalActual } from "../metrics.js";
import { openForm, chip, icon, emptyState, progressBar } from "../ui.js";
import { esc, uid, fmtDate, money, daysBetween, todayISO, clamp } from "../utils.js";
import { STAGE_STATUS, STAGE_CHECKS, label } from "../constants.js";

function timeline(p) {
  const dated = p.stages.filter((s) => s.start && s.end);
  if (!dated.length) return "";
  const lo = [p.start, ...dated.map((s) => s.start)].filter(Boolean).sort()[0];
  const hi = [p.end, ...dated.map((s) => s.end)].filter(Boolean).sort().pop();
  const span = Math.max(1, daysBetween(lo, hi));
  const pos = (iso) => clamp((daysBetween(lo, iso) / span) * 100, 0, 100);
  const today = todayISO();
  return `
    <div class="card gantt" aria-label="Stage timeline">
      <h3>Timeline</h3>
      <div class="g-axis"><span>${esc(fmtDate(lo, true))}</span><span>${esc(fmtDate(hi, true))}</span></div>
      <div class="g-rows">
        ${today >= lo && today <= hi ? `<div class="g-today" style="left:${pos(today)}%"><span>Today</span></div>` : ""}
        ${dated.map((s) => `<div class="g-row"><div class="g-bar ${esc(s.status)}" style="left:${pos(s.start)}%;width:${Math.max(1.5, pos(s.end) - pos(s.start))}%" title="${esc(s.name)}: ${esc(fmtDate(s.start))} to ${esc(fmtDate(s.end))}"><span>${esc(s.name)}</span></div></div>`).join("")}
      </div>
    </div>`;
}

function stageCard(s, i, p) {
  const tasks = p.tasks.filter((t) => t.stageId === s.id);
  const done = tasks.filter((t) => t.status === "done").length;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const checks = STAGE_CHECKS.filter(([k]) => s.checks?.[k]).length;
  const variance = (Number(s.actual) || 0) - (Number(s.budget) || 0);
  return `
    <article class="card stage ${esc(s.status)}">
      <header class="stage-head">
        <div><span class="stage-no">Stage ${i + 1}</span><h3>${esc(s.name)}</h3></div>
        ${chip(label(STAGE_STATUS, s.status), s.status === "active" ? "accent" : s.status === "done" ? "green" : "neutral")}
      </header>
      ${s.objective ? `<p class="muted">${esc(s.objective)}</p>` : ""}
      <dl class="stage-facts">
        <dt>Dates</dt><dd>${esc(fmtDate(s.start))} to ${esc(fmtDate(s.end, true))}</dd>
        <dt>Budget</dt><dd>${money(s.budget)}</dd>
        <dt>Actual</dt><dd>${money(s.actual)} ${s.status !== "planned" && variance ? `<span class="${variance > 0 ? "late" : "good"}">(${variance > 0 ? "+" : ""}${money(variance)})</span>` : ""}</dd>
        <dt>Tasks</dt><dd>${done} of ${tasks.length} done</dd>
      </dl>
      ${tasks.length ? progressBar(pct) : ""}
      <details class="checks">
        <summary>Stage boundary checklist <span class="muted">${checks}/${STAGE_CHECKS.length}</span></summary>
        <ul>${STAGE_CHECKS.map(([k, l]) => `<li><label><input type="checkbox" data-check="${esc(s.id)}:${k}"${s.checks?.[k] ? " checked" : ""}> ${esc(l)}</label></li>`).join("")}</ul>
      </details>
      <footer class="stage-foot">
        ${s.status === "planned" ? `<button class="btn btn-ghost btn-sm" data-set="${esc(s.id)}:active">Start stage</button>` : ""}
        ${s.status === "active" ? `<button class="btn btn-ghost btn-sm" data-set="${esc(s.id)}:done">${icon("check")}Complete stage</button>` : ""}
        ${s.status === "done" ? `<button class="btn btn-ghost btn-sm" data-set="${esc(s.id)}:active">Reopen</button>` : ""}
        <span class="spacer"></span>
        <button class="icon-btn" data-move="${esc(s.id)}:-1" aria-label="Move earlier"${i === 0 ? " disabled" : ""}>${icon("back")}</button>
        <button class="icon-btn" data-move="${esc(s.id)}:1" aria-label="Move later"${i === p.stages.length - 1 ? " disabled" : ""}>${icon("chevron")}</button>
        <button class="btn btn-ghost btn-sm" data-edit="${esc(s.id)}">${icon("edit")}Edit</button>
      </footer>
    </article>`;
}

function openStage(p, existing) {
  openForm({
    title: existing ? "Edit stage" : "New stage",
    values: existing || { status: "planned" },
    fields: [
      { name: "name", label: "Stage name", required: true },
      { name: "objective", label: "Objective", type: "textarea", rows: 2, help: "What this stage must achieve." },
      { name: "start", label: "Start", type: "date", half: true },
      { name: "end", label: "End", type: "date", half: true },
      { name: "budget", label: "Budget (£)", type: "number", half: true },
      { name: "actual", label: "Actual spend (£)", type: "number", half: true },
      { name: "status", label: "Status", type: "select", options: STAGE_STATUS, half: true },
    ],
    onSave: (v) => update((s) => {
      const proj = s.projects.find((x) => x.id === p.id);
      let st = existing && proj.stages.find((x) => x.id === existing.id);
      if (!st) { st = { id: uid("s"), checks: {}, recommendation: "" }; proj.stages.push(st); }
      Object.assign(st, v);
    }),
    onDelete: existing ? () => update((s) => { const proj = s.projects.find((x) => x.id === p.id); proj.stages = proj.stages.filter((x) => x.id !== existing.id); proj.tasks.forEach((t) => { if (t.stageId === existing.id) t.stageId = ""; }); proj.products.forEach((x) => { if (x.stageId === existing.id) x.stageId = ""; }); }) : null,
  });
}

export function render(host, p) {
  host.innerHTML = `
    <div class="toolbar"><p class="muted">Budget ${money(totalBudget(p))} · spent ${money(totalActual(p))}</p><button class="btn btn-primary btn-sm" data-new>${icon("plus")}Add stage</button></div>
    ${timeline(p)}
    ${p.stages.length ? `<div class="stage-list">${p.stages.map((s, i) => stageCard(s, i, p)).join("")}</div>` : emptyState("No stages yet", "PRINCE2 breaks a project into stages with a go/no-go at each boundary. Add the first one.")}`;

  host.addEventListener("click", (e) => {
    if (e.target.closest("[data-new]")) return openStage(p, null);
    const edit = e.target.closest("[data-edit]");
    if (edit) return openStage(p, p.stages.find((s) => s.id === edit.dataset.edit));
    const set = e.target.closest("[data-set]");
    if (set) {
      const [id, status] = set.dataset.set.split(":");
      update((s) => {
        const proj = s.projects.find((x) => x.id === p.id);
        const st = proj.stages.find((x) => x.id === id);
        st.status = status;
        if (status === "done" && (!st.end || st.end > todayISO())) st.end = todayISO();
        if (status === "active") proj.stages.forEach((o) => { if (o.id !== id && o.status === "active") o.status = "done"; });
      });
    }
    const mv = e.target.closest("[data-move]");
    if (mv) {
      const [id, dir] = mv.dataset.move.split(":");
      update((s) => {
        const list = s.projects.find((x) => x.id === p.id).stages;
        const i = list.findIndex((x) => x.id === id);
        const j = i + Number(dir);
        if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
      });
    }
  });
  host.addEventListener("change", (e) => {
    const c = e.target.dataset.check;
    if (!c) return;
    const [id, key] = c.split(":");
    update((s) => { s.projects.find((x) => x.id === p.id).stages.find((x) => x.id === id).checks[key] = e.target.checked; });
  });
}
