// Project settings: details, tolerances, export and delete.

import { update, deleteProject, exportJSON } from "../store.js";
import { confirmDialog, downloadFile, toast, icon } from "../ui.js";
import { esc } from "../utils.js";
import { PROJECT_STATUS } from "../constants.js";

export function render(host, p) {
  const prince2 = p.type === "prince2";
  const input = (name, text, value, type = "text", extra = "") => `<label>${esc(text)}<input name="${name}" type="${type}" value="${esc(value ?? "")}" ${extra} autocomplete="off"></label>`;

  host.innerHTML = `
    <form class="card settings-form" data-form>
      <h3>Project details</h3>
      <div class="grid2">
        ${input("name", "Name", p.name, "text", "required")}
        ${input("code", "Reference", p.code)}
        <label>Status<select name="status">${PROJECT_STATUS.map(([v, l]) => `<option value="${v}"${p.status === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
        ${input("manager", "Project manager", p.manager)}
        ${prince2 ? input("sponsor", "Sponsor / Executive", p.sponsor) : ""}
        ${input("start", "Start", p.start, "date")}
        ${input("end", "Target end", p.end, "date")}
        ${prince2 ? input("budget", "Total budget (£)", p.budget || "", "number", 'min="0" step="any"') : ""}
        <label class="wide">Summary<textarea name="summary" rows="2">${esc(p.summary)}</textarea></label>
      </div>
      ${prince2 ? `
      <h3>Tolerances</h3>
      <p class="muted">How far the project can drift before it must be escalated to the Project Board. These drive the red / amber / green status.</p>
      <div class="grid2">
        ${input("timeDays", "Time (days late)", p.tolerance.timeDays, "number", 'min="0"')}
        ${input("costPct", "Cost (% over budget)", p.tolerance.costPct, "number", 'min="0" step="any"')}
        <label class="wide">Scope tolerance<input name="scope" value="${esc(p.tolerance.scope)}" autocomplete="off"></label>
      </div>` : ""}
      <div class="form-actions"><button class="btn btn-primary" type="submit">Save changes</button></div>
    </form>

    <div class="card">
      <h3>Export or delete</h3>
      <p class="muted">Your data lives in this browser only. Export a copy to keep it safe or move it to another device.</p>
      <div class="form-actions">
        <button class="btn btn-ghost" data-export>${icon("download")}Export this project</button>
        <button class="btn btn-danger-ghost" data-delete>${icon("trash")}Delete project</button>
      </div>
    </div>`;

  host.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const num = (n, d) => (f[n] && f[n].value !== "" ? Math.max(0, parseFloat(f[n].value) || 0) : d);
    update((s) => {
      const proj = s.projects.find((x) => x.id === p.id);
      Object.assign(proj, {
        name: f.name.value.trim() || proj.name, code: f.code.value.trim(), status: f.status.value, manager: f.manager.value.trim(),
        start: f.start.value, end: f.end.value, summary: f.summary.value.trim(),
      });
      if (prince2) {
        proj.sponsor = f.sponsor.value.trim();
        proj.budget = num("budget", 0);
        proj.tolerance = { timeDays: num("timeDays", 5), costPct: num("costPct", 10), scope: f.scope.value.trim() };
      }
    });
    toast("Saved");
  });

  host.addEventListener("click", async (e) => {
    if (e.target.closest("[data-export]")) {
      downloadFile(`stageflow-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project"}.json`, exportJSON(p.id));
    }
    if (e.target.closest("[data-delete]") && await confirmDialog(`Delete "${p.name}" and everything in it? This can't be undone.`)) {
      location.hash = "#/";
      deleteProject(p.id);
    }
  });
}
