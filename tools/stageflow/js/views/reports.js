// Reports: Highlight Report, End Stage Report and the PID as a document.
// Each is built from the project's own data, then you can copy it or print / save it as a PDF.

import { update, notify } from "../store.js";
import { projectMetrics, currentStage, riskScore, openRisks, openIssues, totalBudget, totalActual } from "../metrics.js";
import { docBuilder, printDoc, copyText, icon, rag, RAG_TEXT } from "../ui.js";
import { esc, fmtDate, money, addDays, todayISO } from "../utils.js";
import { PID_GROUPS, TEAM_ROLES } from "../pid-template.js";
import { label, RISK_RESPONSE, ISSUE_TYPE, ISSUE_PRIORITY, ISSUE_STATUS, PRODUCT_STATUS, LESSON_CATEGORY, STAGE_CHECKS } from "../constants.js";

const state = { kind: "highlight", period: 7, stageId: "" };

export function buildHighlight(p, days) {
  const m = projectMetrics(p);
  const stage = currentStage(p);
  const since = addDays(todayISO(), -days);
  const doneRecently = p.tasks.filter((t) => t.status === "done" && t.completedAt && t.completedAt >= since);
  const nextUp = p.tasks.filter((t) => t.status !== "done" && (t.status === "doing" || t.status === "next" || (t.due && t.due <= addDays(todayISO(), days))));
  const risks = openRisks(p).sort((a, b) => riskScore(b) - riskScore(a)).slice(0, 5);
  const doc = docBuilder(`Highlight Report: ${p.name}`, `${p.code ? p.code + " · " : ""}Period: ${fmtDate(since)} to ${fmtDate(todayISO(), true)} · Project Manager: ${p.manager || "—"}`);
  doc.h("Status")
    .kv([
      ["Overall", RAG_TEXT[m.overall]],
      ["Stage", stage ? `${stage.name} (${stage.status})` : "—"],
      ["Time", `${RAG_TEXT[m.time]}${m.overdue.length ? ` · ${m.overdue.length} overdue task(s)` : ""}`],
      ["Cost", `${RAG_TEXT[m.cost]} · ${money(totalActual(p))} spent of ${money(totalBudget(p))}`],
      ["Scope", `${RAG_TEXT[m.scope]}${m.pendingChanges.length ? ` · ${m.pendingChanges.length} change(s) pending` : ""}`],
      ["Risk", `${RAG_TEXT[m.risk]} · ${m.risks.length} open`],
      ["Issues", `${RAG_TEXT[m.issue]} · ${m.issues.length} open`],
      ["Work complete", `${m.pct}% (${m.done} of ${m.total} tasks)`],
    ]);
  doc.h("Project Manager's commentary").p(p.notes.highlight || "(none written)");
  doc.h(`Completed in the last ${days} days`).ul(doneRecently.map((t) => t.title));
  if (!doneRecently.length) doc.p("Nothing completed in this period.");
  doc.h("Planned for the next period").ul(nextUp.map((t) => `${t.title}${t.due ? ` (due ${fmtDate(t.due)})` : ""}`));
  if (!nextUp.length) doc.p("Nothing scheduled.");
  doc.h("Top risks").table(["Risk", "Score", "Response", "Owner"], risks.map((r) => [r.title, String(riskScore(r)), label(RISK_RESPONSE, r.response), r.owner || "—"]));
  if (!risks.length) doc.p("No open risks.");
  doc.h("Open issues and change requests").table(["Item", "Type", "Priority", "Status"], openIssues(p).map((i) => [i.title, label(ISSUE_TYPE, i.type), label(ISSUE_PRIORITY, i.priority), label(ISSUE_STATUS, i.status)]));
  if (!m.issues.length) doc.p("None open.");
  return doc.build();
}

export function buildEndStage(p, stageId) {
  const stage = p.stages.find((s) => s.id === stageId) || currentStage(p);
  if (!stage) return docBuilder("End Stage Report").p("This project has no stages yet.").build();
  const tasks = p.tasks.filter((t) => t.stageId === stage.id);
  const done = tasks.filter((t) => t.status === "done");
  const open = tasks.filter((t) => t.status !== "done");
  const products = p.products.filter((x) => x.stageId === stage.id);
  const variance = (Number(stage.actual) || 0) - (Number(stage.budget) || 0);
  const doc = docBuilder(`End Stage Report: ${stage.name}`, `${p.name} · ${fmtDate(stage.start)} to ${fmtDate(stage.end, true)}`);
  doc.h("Stage objective").p(stage.objective || "(not set)");
  doc.h("Performance against plan").kv([
    ["Budget", money(stage.budget)],
    ["Actual", money(stage.actual)],
    ["Variance", `${variance > 0 ? "+" : ""}${money(variance)} (${stage.budget ? ((variance / stage.budget) * 100).toFixed(1) : "0"}%)`],
    ["Tasks completed", `${done.length} of ${tasks.length}`],
  ]);
  doc.h("Products").table(["Product", "Status"], products.map((x) => [x.title, label(PRODUCT_STATUS, x.status)]));
  if (!products.length) doc.p("No products recorded against this stage.");
  doc.h("Completed work").ul(done.map((t) => t.title));
  doc.h("Carried forward (not finished)").ul(open.map((t) => t.title));
  doc.h("Risks and issues to carry forward").table(["Item", "Detail"], [
    ...openRisks(p).map((r) => ["Risk", `${r.title} (score ${riskScore(r)})`]),
    ...openIssues(p).map((i) => ["Issue", `${i.title} (${label(ISSUE_PRIORITY, i.priority)})`]),
  ]);
  doc.h("Lessons").table(["Category", "Lesson", "Recommendation"], p.lessons.map((l) => [label(LESSON_CATEGORY, l.category), l.text, l.recommendation || "—"]));
  doc.h("Stage boundary checklist").ul(STAGE_CHECKS.map(([k, l]) => `${stage.checks?.[k] ? "[x]" : "[ ]"} ${l}`));
  doc.h("Recommendation to the Project Board").p(stage.recommendation || "(not written yet)");
  return doc.build();
}

export function buildPid(p) {
  const doc = docBuilder(`Project Initiation Document: ${p.name}`, `${p.code ? p.code + " · " : ""}Project Manager: ${p.manager || "—"} · ${fmtDate(p.start, true)} to ${fmtDate(p.end, true)}`);
  for (const g of PID_GROUPS) {
    doc.h(g.title);
    for (const s of g.sections) {
      const v = (p.pid[s.key] || "").trim();
      doc.sub(s.title).p(v || "(not written yet)");
    }
    if (g.title === "Project Brief") doc.h("Project team").kv(TEAM_ROLES.map(([k, l]) => [l, p.team[k]]));
  }
  doc.h("Stages").table(["Stage", "Dates", "Budget", "Objective"], p.stages.map((s) => [s.name, `${fmtDate(s.start)} to ${fmtDate(s.end)}`, money(s.budget), s.objective || "—"]));
  doc.h("Tolerances").kv([["Time", `${p.tolerance.timeDays} days`], ["Cost", `${p.tolerance.costPct}% over budget`], ["Scope", p.tolerance.scope]]);
  return doc.build();
}

const KINDS = [["highlight", "Highlight Report"], ["stage", "End Stage Report"]];

export function render(host, p) {
  if (!p.stages.some((s) => s.id === state.stageId)) state.stageId = (currentStage(p) || {}).id || "";
  const built = state.kind === "highlight" ? buildHighlight(p, state.period) : buildEndStage(p, state.stageId);

  host.innerHTML = `
    <div class="toolbar">
      <div class="seg" role="group" aria-label="Report type">${KINDS.map(([k, l]) => `<button data-kind="${k}" class="${state.kind === k ? "on" : ""}">${esc(l)}</button>`).join("")}</div>
      <div class="filters">
        ${state.kind === "highlight" ? `<select data-period aria-label="Reporting period">${[7, 14, 28].map((d) => `<option value="${d}"${state.period === d ? " selected" : ""}>Last ${d} days</option>`).join("")}</select>` : `<select data-stage aria-label="Stage">${p.stages.map((s) => `<option value="${esc(s.id)}"${state.stageId === s.id ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select>`}
        <button class="btn btn-ghost btn-sm" data-copy>${icon("copy")}Copy text</button>
        <button class="btn btn-primary btn-sm" data-print>${icon("print")}Print / save PDF</button>
      </div>
    </div>
    ${state.kind === "highlight" ? `<div class="card"><label class="lbl" for="commentary">Your commentary for this report</label><textarea id="commentary" rows="3" placeholder="What the Project Board needs to know this period.">${esc(p.notes.highlight || "")}</textarea></div>` : state.stageId ? `<div class="card"><label class="lbl" for="recommendation">Recommendation to the Project Board</label><textarea id="recommendation" rows="3" placeholder="Proceed, proceed with changes, or stop, and why.">${esc(p.stages.find((s) => s.id === state.stageId)?.recommendation || "")}</textarea></div>` : ""}
    <article class="doc card">${built.html}</article>`;

  host.addEventListener("click", (e) => {
    const k = e.target.closest("[data-kind]");
    if (k) { state.kind = k.dataset.kind; notify(); return; }
    if (e.target.closest("[data-copy]")) copyText(built.text);
    if (e.target.closest("[data-print]")) printDoc(`<article class="doc">${built.html}</article>`);
  });
  host.addEventListener("change", (e) => {
    if (e.target.matches("[data-period]")) { state.period = Number(e.target.value); notify(); }
    if (e.target.matches("[data-stage]")) { state.stageId = e.target.value; notify(); }
    if (e.target.id === "commentary") update((s) => { s.projects.find((x) => x.id === p.id).notes.highlight = e.target.value.trim(); });
    if (e.target.id === "recommendation") update((s) => { s.projects.find((x) => x.id === p.id).stages.find((x) => x.id === state.stageId).recommendation = e.target.value.trim(); });
  });
}
