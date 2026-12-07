// Brief & PID: a guided builder. Each section has a prompt; text saves as you leave the box.

import { update } from "../store.js";
import { PID_GROUPS, TEAM_ROLES, pidProgress } from "../pid-template.js";
import { buildPid } from "./reports.js";
import { progressBar, icon, printDoc, copyText, toast } from "../ui.js";
import { esc } from "../utils.js";

export function render(host, p) {
  const { done, total } = pidProgress(p);
  const pct = Math.round((done / total) * 100);

  const section = (s) => {
    const v = p.pid[s.key] || "";
    return `
      <details class="pid-section" ${v ? "" : "open"}>
        <summary><span class="pid-state ${v.trim() ? "ok" : ""}">${v.trim() ? icon("check") : ""}</span><span class="pid-title">${esc(s.title)}</span><small class="muted">${esc(s.help)}</small></summary>
        <textarea data-pid="${s.key}" rows="4" placeholder="${esc(s.ph)}" aria-label="${esc(s.title)}">${esc(v)}</textarea>
      </details>`;
  };

  const team = `
    <details class="pid-section" ${p.team.executive ? "" : "open"}>
      <summary><span class="pid-state ${p.team.executive?.trim() && p.team.projectManager?.trim() ? "ok" : ""}">${p.team.executive?.trim() && p.team.projectManager?.trim() ? icon("check") : ""}</span><span class="pid-title">Project management team</span><small class="muted">Who fills each role. Executive and Project Manager are the minimum.</small></summary>
      <div class="team-grid">${TEAM_ROLES.map(([k, l]) => `<label>${esc(l)}<input data-team="${k}" value="${esc(p.team[k] || "")}" autocomplete="off"></label>`).join("")}</div>
    </details>`;

  host.innerHTML = `
    <div class="card pid-head">
      <div><h3>Project Brief and PID</h3><p class="muted">${done} of ${total} sections written. The Brief decides whether to start; the rest becomes the PID the Project Board signs off.</p></div>
      <div class="pid-actions">
        <button class="btn btn-ghost btn-sm" data-copy>${icon("copy")}Copy text</button>
        <button class="btn btn-primary btn-sm" data-print>${icon("print")}Print / save PDF</button>
      </div>
      ${progressBar(pct)}
    </div>
    ${PID_GROUPS.map((g) => `
      <h2 class="group-title">${esc(g.title)}</h2><p class="muted group-note">${esc(g.note)}</p>
      ${g.sections.map(section).join("")}
      ${g.title === "Project Brief" ? team : ""}`).join("")}`;

  host.addEventListener("change", (e) => {
    const key = e.target.dataset.pid;
    const role = e.target.dataset.team;
    if (!key && !role) return;
    // Save quietly so the page doesn't redraw while you're typing; the tick updates when you leave the box
    update((s) => {
      const proj = s.projects.find((x) => x.id === p.id);
      if (key) proj.pid[key] = e.target.value.trim();
      else proj.team[role] = e.target.value.trim();
    }, { render: false });
    toast("Saved");
  });
  host.addEventListener("click", (e) => {
    if (e.target.closest("[data-copy]")) copyText(buildPid(p).text);
    if (e.target.closest("[data-print]")) printDoc(`<article class="doc">${buildPid(p).html}</article>`);
  });
}
