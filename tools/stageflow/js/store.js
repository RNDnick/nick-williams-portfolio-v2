// App state, kept in localStorage. Everything lives in the browser: there is no server.
// update(fn) runs your change, saves, and re-renders. Pass { render: false } to save quietly
// (used for text boxes, so typing isn't interrupted by a redraw).

import { seedData } from "./data.js";
import { uid, todayISO } from "./utils.js";

const KEY = "stageflow.state.v1";
const ARRAYS = ["stages", "products", "tasks", "risks", "issues", "lessons", "log"];

/** Fill in anything missing so older or imported data never breaks the app. */
function migrate(state) {
  state.settings ||= { theme: "auto" };
  state.projects = Array.isArray(state.projects) ? state.projects : [];
  for (const p of state.projects) {
    ARRAYS.forEach((k) => (p[k] = Array.isArray(p[k]) ? p[k] : []));
    p.pid ||= {};
    p.team ||= {};
    p.auth ||= {};
    p.notes ||= {};
    p.tolerance ||= { timeDays: 5, costPct: 10, scope: "" };
    p.tasks.forEach((t) => (t.subtasks = Array.isArray(t.subtasks) ? t.subtasks : []));
    p.stages.forEach((s) => (s.checks ||= {}));
  }
  return state;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return migrate(JSON.parse(raw));
  } catch (e) {
    console.warn("Could not read saved data, starting from the example projects.", e);
  }
  const fresh = migrate(seedData());
  persist(fresh);
  return fresh;
}

function persist(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn("Could not save.", e);
  }
}

let state = load();
const listeners = new Set();

export const getState = () => state;
export const getProject = (id) => state.projects.find((p) => p.id === id);
export const notify = () => listeners.forEach((fn) => fn(state));

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function update(mutator, { render = true } = {}) {
  mutator(state);
  persist(state);
  if (render) notify();
}

const newStage = (name, status = "planned") => ({ id: uid("s"), name, objective: "", start: "", end: "", budget: 0, actual: 0, status, checks: {}, recommendation: "" });

export function newProject({ name, type, manager, start, end }) {
  const id = uid("p");
  const prince2 = type === "prince2";
  const project = {
    id, type, name, code: "", status: prince2 ? "initiating" : "active",
    manager: manager || "", sponsor: "", start: start || todayISO(), end: end || "", summary: "", budget: 0,
    tolerance: { timeDays: 5, costPct: 10, scope: "Must-haves fixed; Could-haves flexible." },
    pid: {}, team: {}, auth: {}, notes: {},
    stages: prince2 ? [newStage("Initiation", "active"), newStage("Delivery"), newStage("Closure")] : [],
    products: [], tasks: [], risks: [], issues: [], lessons: [], log: [], created: todayISO(),
  };
  update((s) => s.projects.unshift(project));
  return id;
}

export function deleteProject(id) {
  update((s) => (s.projects = s.projects.filter((p) => p.id !== id)));
}

export function resetDemo() {
  state = migrate(seedData());
  persist(state);
  notify();
}

export const exportJSON = (projectId) =>
  JSON.stringify(projectId ? { settings: state.settings, projects: state.projects.filter((p) => p.id === projectId) } : state, null, 2);

/** Replace everything with an exported file. Throws a readable error if the file isn't one of ours. */
export function importJSON(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  const ok = data && Array.isArray(data.projects) && data.projects.every((p) => p && typeof p.id === "string" && typeof p.name === "string" && (p.type === "prince2" || p.type === "backlog"));
  if (!ok) throw new Error("That doesn't look like a StageFlow export.");
  state = migrate(data);
  persist(state);
  notify();
}

export function clearAll() {
  state = migrate({ settings: state.settings, projects: [] });
  persist(state);
  notify();
}
