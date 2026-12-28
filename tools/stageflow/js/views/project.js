// A single project: header plus a row of tabs. Each tab is its own module.

import { getProject } from "../store.js";
import { projectMetrics } from "../metrics.js";
import { rag, chip, icon } from "../ui.js";
import { esc } from "../utils.js";
import { label, PROJECT_STATUS } from "../constants.js";

import * as Overview from "./overview.js";
import * as Pid from "./pid.js";
import * as Stages from "./stages.js";
import * as Products from "./products.js";
import * as Work from "./work.js";
import * as Registers from "./registers.js";
import * as Reports from "./reports.js";
import * as ProjectSettings from "./project-settings.js";

export const meta = { title: "Project" };

const TABS = {
  overview: { label: "Overview", mod: Overview },
  pid: { label: "Brief & PID", mod: Pid },
  stages: { label: "Stages", mod: Stages },
  products: { label: "Products", mod: Products },
  work: { label: "Work", mod: Work },
  risks: { label: "Risks", mod: Registers.risks },
  issues: { label: "Issues & changes", mod: Registers.issues },
  lessons: { label: "Lessons", mod: Registers.lessons },
  log: { label: "Daily log", mod: Registers.log },
  reports: { label: "Reports", mod: Reports },
  settings: { label: "Settings", mod: ProjectSettings },
};
const PRINCE2_TABS = Object.keys(TABS);
const BACKLOG_TABS = ["work", "overview", "log", "settings"];

export function render(host, id, tab) {
  const p = getProject(id);
  const root = document.createElement("div");
  host.append(root);
  if (!p) {
    root.innerHTML = `<div class="empty"><p class="empty-title">Project not found</p><a class="btn btn-primary" href="#/">Back to projects</a></div>`;
    return;
  }
  const prince2 = p.type === "prince2";
  const tabs = prince2 ? PRINCE2_TABS : BACKLOG_TABS;
  const active = tabs.includes(tab) ? tab : tabs[0];
  const m = projectMetrics(p);
  document.title = `${p.name} · StageFlow`;

  root.innerHTML = `
    <a class="back" href="#/">${icon("back")}All projects</a>
    <header class="proj-head">
      <div>
        <div class="pc-chips">${chip(prince2 ? "PRINCE2-style" : "Backlog", prince2 ? "accent" : "neutral")}${chip(label(PROJECT_STATUS, p.status))}${p.example ? chip("Example") : ""}</div>
        <h1>${esc(p.name)}</h1>
        ${p.summary ? `<p class="muted proj-sum">${esc(p.summary)}</p>` : ""}
      </div>
      <div class="proj-rag">${rag(m.overall)}</div>
    </header>
    <nav class="tabs" aria-label="Project sections">
      ${tabs.map((t) => `<a class="tab${t === active ? " active" : ""}" href="#/p/${esc(p.id)}/${t}"${t === active ? ' aria-current="page"' : ""}>${esc(TABS[t].label)}</a>`).join("")}
    </nav>
    <section class="tab-body" id="tab-body"></section>`;
  TABS[active].mod.render(root.querySelector("#tab-body"), p);
}
