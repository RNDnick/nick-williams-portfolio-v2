// Derived numbers: progress and the red/amber/green (RAG) status for each project.
// RAG is calculated from the project's own data, so it can't drift out of date.

import { daysBetween, todayISO } from "./utils.js";
import { OPEN_ISSUE } from "./constants.js";

const RANK = { green: 0, amber: 1, red: 2 };
export const worst = (...rags) => rags.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), "green");

export const riskScore = (r) => (Number(r.probability) || 0) * (Number(r.impact) || 0);
export const riskTone = (score) => (score >= 15 ? "red" : score >= 8 ? "amber" : "green");

export const openRisks = (p) => p.risks.filter((r) => r.status !== "closed");
export const openIssues = (p) => p.issues.filter((i) => OPEN_ISSUE.includes(i.status));
export const isOverdue = (t) => t.status !== "done" && t.due && t.due < todayISO();

export function currentStage(p) {
  return p.stages.find((s) => s.status === "active") || p.stages.find((s) => s.status === "planned") || p.stages[p.stages.length - 1] || null;
}

export function totalBudget(p) {
  return Number(p.budget) || p.stages.reduce((sum, s) => sum + (Number(s.budget) || 0), 0);
}

export function totalActual(p) {
  return p.stages.reduce((sum, s) => sum + (Number(s.actual) || 0), 0);
}

/** Overspend so far as a % of budget: finished stages count their full variance, the active stage only if it's over. */
function overspendPct(p) {
  const budget = totalBudget(p);
  if (!budget) return 0;
  let variance = 0;
  for (const s of p.stages) {
    const diff = (Number(s.actual) || 0) - (Number(s.budget) || 0);
    if (s.status === "done") variance += diff;
    else if (s.status === "active") variance += Math.max(0, diff);
  }
  return (variance / budget) * 100;
}

export function projectMetrics(p) {
  const today = todayISO();
  const tol = p.tolerance || {};
  const total = p.tasks.length;
  const done = p.tasks.filter((t) => t.status === "done").length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const overdue = p.tasks.filter(isOverdue);
  const maxOverdue = overdue.reduce((m, t) => Math.max(m, daysBetween(t.due, today)), 0);
  const byStatus = { backlog: 0, next: 0, doing: 0, done: 0 };
  p.tasks.forEach((t) => (byStatus[t.status] = (byStatus[t.status] || 0) + 1));

  // Time: overdue work, judged against the time tolerance (in days)
  let time = "green";
  if (overdue.length) time = maxOverdue > (tol.timeDays ?? 5) ? "red" : "amber";
  const projectLate = p.end && p.end < today && p.status !== "closed" && pct < 100;
  if (projectLate) time = "red";

  // Cost: overspend against the cost tolerance (% of budget)
  const over = overspendPct(p);
  const cost = over > (tol.costPct ?? 10) ? "red" : over > 0 ? "amber" : "green";

  // Risk: worst open risk score
  const risks = openRisks(p);
  const topRisk = risks.reduce((m, r) => Math.max(m, riskScore(r)), 0);
  const risk = topRisk >= 15 ? "red" : topRisk >= 8 ? "amber" : "green";

  // Issues: open high / critical problems
  const issues = openIssues(p);
  const serious = issues.filter((i) => i.type !== "change" && (i.priority === "high" || i.priority === "critical"));
  const issue = serious.length >= 2 ? "red" : serious.length === 1 ? "amber" : "green";

  // Scope: change requests waiting for a decision
  const pendingChanges = issues.filter((i) => i.type === "change");
  const scope = pendingChanges.length >= 3 ? "red" : pendingChanges.length ? "amber" : "green";

  const overall = p.type === "prince2" ? worst(time, cost, risk, issue, scope) : time;
  return {
    total, done, pct, byStatus, overdue, maxOverdue, projectLate,
    time, cost, risk, issue, scope, overall,
    overspendPct: over, risks, topRisk, issues, serious, pendingChanges,
  };
}
