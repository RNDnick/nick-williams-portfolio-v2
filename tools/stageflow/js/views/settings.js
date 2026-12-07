// App settings: theme, backup/restore and resetting the examples.

import { getState, update, exportJSON, importJSON, resetDemo, clearAll } from "../store.js";
import { confirmDialog, downloadFile, toast, icon } from "../ui.js";
import { todayISO } from "../utils.js";

export const meta = { title: "Settings" };

export function render(host) {
  const theme = getState().settings.theme;
  const root = document.createElement("div");
  host.append(root);
  root.innerHTML = `
    <div class="page-head"><div><h1>Settings</h1><p class="muted">Everything is stored in this browser. Nothing is sent anywhere.</p></div></div>

    <div class="card">
      <h3>Appearance</h3>
      <div class="seg" role="group" aria-label="Theme">
        ${[["auto", "Match my device"], ["light", "Light"], ["dark", "Dark"]].map(([v, l]) => `<button data-theme="${v}" class="${theme === v ? "on" : ""}">${l}</button>`).join("")}
      </div>
    </div>

    <div class="card">
      <h3>Back up and restore</h3>
      <p class="muted">Export everything to a file you can keep, or import one to replace what's here. Importing replaces all current projects.</p>
      <div class="form-actions">
        <button class="btn btn-ghost" data-export>${icon("download")}Export everything</button>
        <button class="btn btn-ghost" data-import>${icon("upload")}Import a file</button>
        <input type="file" accept="application/json,.json" data-file hidden>
      </div>
    </div>

    <div class="card">
      <h3>Examples and reset</h3>
      <p class="muted">Put the two example projects back (this replaces everything), or clear the lot and start empty.</p>
      <div class="form-actions">
        <button class="btn btn-ghost" data-reset>Reset to examples</button>
        <button class="btn btn-danger-ghost" data-clear>${icon("trash")}Delete everything</button>
      </div>
    </div>

    <div class="card">
      <h3>About</h3>
      <p class="muted">StageFlow is a lightweight project planner using PRINCE2-style ideas: stages, a business case, tolerances, registers and reports. PRINCE2® is a registered trademark of AXELOS Limited, used under permission of AXELOS Limited. This is an independent tool and isn't affiliated with or endorsed by AXELOS or PeopleCert.</p>
    </div>`;

  root.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-theme]");
    if (t) update((s) => (s.settings.theme = t.dataset.theme));
    if (e.target.closest("[data-export]")) downloadFile(`stageflow-backup-${todayISO()}.json`, exportJSON());
    if (e.target.closest("[data-import]")) root.querySelector("[data-file]").click();
    if (e.target.closest("[data-reset]") && await confirmDialog("Replace everything with the two example projects?", "Reset")) { resetDemo(); toast("Examples restored"); }
    if (e.target.closest("[data-clear]") && await confirmDialog("Delete all projects? This can't be undone, so export a backup first if you might want it.")) { clearAll(); toast("Everything deleted"); }
  });
  root.addEventListener("change", async (e) => {
    const file = e.target.matches("[data-file]") && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (await confirmDialog(`Replace everything here with "${file.name}"?`, "Import")) { importJSON(text); toast("Imported"); }
    } catch (err) {
      toast(err.message);
    }
    e.target.value = "";
  });
}
