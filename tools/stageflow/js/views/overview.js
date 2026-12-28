// Overview: the one-screen dashboard for a project (or a progress summary for a backlog).

import { update } from "../store.js";
import { projectMetrics, currentStage, totalBudget, totalActual, riskScore, riskTone, isOverdue } from "../metrics.js";
import { rag, chip, progressBar, icon } from "../ui.js";
import { esc, fmtDate, relDays, money, todayISO, daysBetween } from "../utils.js";
import { AUTHORISATIONS, TASK_STATUS, PRIORITY_ORDER, label, PRIORITY } from "../constants.js";

export function render(host, p) {
  host.innerHTML = p.type === "prince2" ? prince2View(p) : backlogView(p);
  host.addEventListener("click", (e) => {
    const auth = e.target.closest("[data-auth]");
    if (auth) {
      const key = auth.dataset.auth;
      update((s) => {
        const proj = s.projects.find((x) => x.id === p.id);
        const cur = proj.auth[key]?.done;
        proj.auth[key] = { done: !cur, date: cur ? "" : todayISO() };
      });
    }
  });
}

function nextActions(p) {
  return p.tasks
    .filter((t) => t.status !== "done")
    .sort((a, b) => (isOverdue(b) - isOverdue(a)) || (a.due || "9").localeCompare(b.due || "9") || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority])
    .filter((t) => t.status === "doing" || t.status === "next" || t.due)
    .slice(0, 6);
}

function taskLine(t) {
  const late = isOverdue(t);
  return `<li><span class="tl-title">${esc(t.title)}</span><span class="tl-meta ${late ? "late" : ""}">${t.due ? esc(`${late ? "Overdue · " : ""}${fmtDate(t.due)}`) : esc(label(TASK_STATUS, t.status))}</span></li>`;
}

function prince2View(p) {
  const m = projectMetrics(p);
  const stage = currentStage(p);
  const budget = totalBudget(p);
  const actual = totalActual(p);
  const daysLeft = p.end ? daysBetween(todayISO(), p.end) : null;

  const tile = (name, r, metric, sub = "") => `
    <div class="tile"><div class="tile-top"><span>${esc(name)}</span>${rag(r, "")}</div><b>${esc(metric)}</b><small>${esc(sub)}</small></div>`;

  const stepper = p.stages.map((s, i) => `
    <li class="step ${esc(s.status)}"><span class="dot">${s.status === "done" ? icon("check") : i + 1}</span><span class="step-name">${esc(s.name)}</span><small>${esc(s.start ? fmtDate(s.start) : "")}</small></li>`).join("");

  const top = m.risks.slice().sort((a, b) => riskScore(b) - riskScore(a)).slice(0, 3);
  const actions = nextActions(p);

  return `
    <div class="tiles">
      ${tile("Time", m.time, m.overdue.length ? `${m.overdue.length} overdue` : "On schedule", daysLeft === null ? "No end date" : daysLeft >= 0 ? `${daysLeft} days to target end` : `${-daysLeft} days past target end`)}
      ${tile("Cost", m.cost, budget ? `${money(actual)} of ${money(budget)}` : "No budget set", m.overspendPct > 0 ? `${m.overspendPct.toFixed(1)}% over (tolerance ${esc(p.tolerance.costPct)}%)` : "Within budget")}
      ${tile("Scope", m.scope, m.pendingChanges.length ? `${m.pendingChanges.length} change${m.pendingChanges.length > 1 ? "s" : ""} pending` : "Baseline unchanged", p.tolerance.scope || "")}
      ${tile("Risk", m.risk, `${m.risks.length} open`, m.topRisk ? `Highest score ${m.topRisk}` : "None open")}
      ${tile("Issues", m.issue, `${m.issues.length} open`, m.serious.length ? `${m.serious.length} high priority` : "None serious")}
    </div>

    <div class="card">
      <h3>Stages</h3>
      ${p.stages.length ? `<ol class="stepper">${stepper}</ol>` : "<p class='muted'>No stages yet.</p>"}
      ${stage ? `<p class="muted">Current: <b>${esc(stage.name)}</b>${stage.end ? ` · ends ${esc(fmtDate(stage.end))} (${esc(relDays(stage.end))})` : ""}</p>` : ""}
    </div>

    <div class="cols">
      <div class="card">
        <h3>Work progress</h3>
        <div class="big-pct">${m.pct}%</div>
        ${progressBar(m.pct)}
        <ul class="status-list">${TASK_STATUS.map(([k, l]) => `<li><span>${esc(l)}</span><b>${m.byStatus[k] || 0}</b></li>`).join("")}</ul>
      </div>
      <div class="card">
        <h3>Next actions</h3>
        ${actions.length ? `<ul class="task-lines">${actions.map(taskLine).join("")}</ul>` : "<p class='muted'>Nothing due. Add tasks on the Work tab.</p>"}
      </div>
    </div>

    <div class="cols">
      <div class="card">
        <h3>Top risks</h3>
        ${top.length ? `<ul class="task-lines">${top.map((r) => `<li><span class="tl-title">${esc(r.title)}</span>${chip(`Score ${riskScore(r)}`, riskTone(riskScore(r)))}</li>`).join("")}</ul>` : "<p class='muted'>No open risks.</p>"}
      </div>
      <div class="card">
        <h3>Project Board decisions</h3>
        <ul class="auth-list">${AUTHORISATIONS.map(([k, l]) => {
          const a = p.auth[k] || {};
          return `<li><button class="check ${a.done ? "on" : ""}" data-auth="${k}" aria-pressed="${!!a.done}" aria-label="${esc(l)}">${a.done ? icon("check") : ""}</button><span>${esc(l)}</span><small class="muted">${a.done && a.date ? esc(fmtDate(a.date)) : ""}</small></li>`;
        }).join("")}</ul>
      </div>
    </div>

    <div class="card facts">
      <h3>Project facts</h3>
      <dl>
        <dt>Project manager</dt><dd>${esc(p.manager || "—")}</dd>
        <dt>Sponsor / Executive</dt><dd>${esc(p.sponsor || "—")}</dd>
        <dt>Dates</dt><dd>${esc(fmtDate(p.start, true))} to ${esc(fmtDate(p.end, true))}</dd>
        <dt>Tolerances</dt><dd>Time ±${esc(p.tolerance.timeDays)} days · Cost +${esc(p.tolerance.costPct)}% · Scope: ${esc(p.tolerance.scope || "—")}</dd>
      </dl>
    </div>`;
}

function backlogView(p) {
  const m = projectMetrics(p);
  const cats = {};
  p.tasks.forEach((t) => {
    const c = t.category || "Uncategorised";
    (cats[c] ||= { done: 0, total: 0 });
    cats[c].total++;
    if (t.status === "done") cats[c].done++;
  });
  const recent = p.tasks.filter((t) => t.status === "done" && t.completedAt).sort((a, b) => b.completedAt.localeCompare(a.completedAt)).slice(0, 5);
  const upNext = p.tasks.filter((t) => t.status === "next" || t.status === "doing").sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

  return `
    <div class="tiles">
      <div class="tile"><div class="tile-top"><span>Done</span></div><b>${m.byStatus.done}</b><small>of ${m.total}</small></div>
      <div class="tile"><div class="tile-top"><span>In progress</span></div><b>${m.byStatus.doing}</b><small>building now</small></div>
      <div class="tile"><div class="tile-top"><span>Up next</span></div><b>${m.byStatus.next}</b><small>queued</small></div>
      <div class="tile"><div class="tile-top"><span>Backlog</span></div><b>${m.byStatus.backlog}</b><small>ideas waiting</small></div>
    </div>
    <div class="cols">
      <div class="card">
        <h3>Progress by category</h3>
        ${Object.entries(cats).map(([c, v]) => `<div class="cat-row"><div class="cat-top"><span>${esc(c)}</span><span class="muted">${v.done}/${v.total}</span></div>${progressBar(Math.round((v.done / v.total) * 100))}</div>`).join("") || "<p class='muted'>Nothing yet.</p>"}
      </div>
      <div class="card">
        <h3>Up next and in progress</h3>
        ${upNext.length ? `<ul class="task-lines">${upNext.map((t) => `<li><span class="tl-title">${esc(t.title)}</span>${chip(label(PRIORITY, t.priority))}</li>`).join("")}</ul>` : "<p class='muted'>Nothing queued. Move something to Up next on the Work tab.</p>"}
        <h3 class="sub">Recently finished</h3>
        ${recent.length ? `<ul class="task-lines">${recent.map((t) => `<li><span class="tl-title">${esc(t.title)}</span><span class="tl-meta">${esc(fmtDate(t.completedAt))}</span></li>`).join("")}</ul>` : "<p class='muted'>Nothing finished yet.</p>"}
      </div>
    </div>`;
}
