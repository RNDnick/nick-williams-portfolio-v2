// The registers: risks (with a heat map), issues & changes, lessons and the daily log.
// Each export is a tab module with the same render(host, project) shape.

import { update } from "../store.js";
import { riskScore, riskTone } from "../metrics.js";
import { openForm, chip, icon, emptyState } from "../ui.js";
import { esc, uid, todayISO, fmtDate } from "../utils.js";
import { RISK_RESPONSE, RISK_STATUS, LEVELS, ISSUE_TYPE, ISSUE_PRIORITY, ISSUE_STATUS, OPEN_ISSUE, LESSON_CATEGORY, label } from "../constants.js";

/** Open/edit/delete plumbing shared by every register. */
function register(host, p, key, openItem) {
  host.addEventListener("click", (e) => {
    if (e.target.closest("[data-new]")) return openItem(null);
    const row = e.target.closest("[data-edit]");
    if (row) openItem(p[key].find((x) => x.id === row.dataset.edit));
  });
  host.addEventListener("keydown", (e) => {
    const row = e.target.closest?.("[data-edit]");
    if (row && e.key === "Enter") openItem(p[key].find((x) => x.id === row.dataset.edit));
  });
}

function save(p, key, existing, prefix, values) {
  update((s) => {
    const list = s.projects.find((x) => x.id === p.id)[key];
    let item = existing && list.find((x) => x.id === existing.id);
    if (!item) { item = { id: uid(prefix) }; list.push(item); }
    Object.assign(item, values);
  });
}
const remove = (p, key, existing) => () => update((s) => { const proj = s.projects.find((x) => x.id === p.id); proj[key] = proj[key].filter((x) => x.id !== existing.id); });

// ---------------- Risks ----------------
function heatmap(p) {
  const open = p.risks.filter((r) => r.status !== "closed");
  let rows = "";
  for (let prob = 5; prob >= 1; prob--) {
    rows += `<tr><th scope="row">${prob}</th>${[1, 2, 3, 4, 5].map((imp) => {
      const n = open.filter((r) => Number(r.probability) === prob && Number(r.impact) === imp).length;
      return `<td class="heat-${riskTone(prob * imp)}">${n || ""}</td>`;
    }).join("")}</tr>`;
  }
  return `<div class="card heat"><h3>Risk map</h3><table aria-label="Open risks by probability and impact"><caption class="sr">Rows are probability, columns are impact</caption><tbody>${rows}</tbody><tfoot><tr><th></th>${[1, 2, 3, 4, 5].map((i) => `<th scope="col">${i}</th>`).join("")}</tr></tfoot></table><p class="muted heat-note">Probability ↑ · Impact →</p></div>`;
}

export const risks = {
  render(host, p) {
    const list = p.risks.slice().sort((a, b) => (a.status === "closed") - (b.status === "closed") || riskScore(b) - riskScore(a));
    host.innerHTML = `
      <div class="toolbar"><p class="muted">${p.risks.filter((r) => r.status !== "closed").length} open of ${p.risks.length}</p><button class="btn btn-primary btn-sm" data-new>${icon("plus")}Add risk</button></div>
      <div class="cols cols-heat">
        ${heatmap(p)}
        <div class="rows">${list.map((r) => `
          <article class="card row-card${r.status === "closed" ? " is-closed" : ""}" tabindex="0" data-edit="${esc(r.id)}">
            <div class="row-main"><h4>${esc(r.title)}</h4>${r.description ? `<p class="muted">${esc(r.description)}</p>` : ""}
              <p class="row-meta">${chip(label(RISK_RESPONSE, r.response))}${r.owner ? `<span class="muted">Owner: ${esc(r.owner)}</span>` : ""}</p>
              ${r.mitigation ? `<p class="row-note"><b>Action:</b> ${esc(r.mitigation)}</p>` : ""}</div>
            <div class="score ${riskTone(riskScore(r))}"><b>${riskScore(r)}</b><small>${esc(r.probability)}×${esc(r.impact)}</small></div>
          </article>`).join("") || emptyState("No risks logged", "Add anything that could stop the project hitting its objectives.")}</div>
      </div>`;
    register(host, p, "risks", (existing) => openForm({
      title: existing ? "Edit risk" : "New risk",
      values: existing ? { ...existing, probability: String(existing.probability), impact: String(existing.impact) } : { probability: "3", impact: "3", response: "reduce", status: "open" },
      fields: [
        { name: "title", label: "Risk", required: true, placeholder: "If … then …" },
        { name: "description", label: "Detail", type: "textarea", rows: 2 },
        { name: "probability", label: "Probability", type: "select", options: LEVELS, half: true },
        { name: "impact", label: "Impact", type: "select", options: LEVELS, half: true },
        { name: "response", label: "Response", type: "select", options: RISK_RESPONSE, half: true },
        { name: "status", label: "Status", type: "select", options: RISK_STATUS, half: true },
        { name: "owner", label: "Owner", half: true },
        { name: "mitigation", label: "Action / mitigation", type: "textarea", rows: 2 },
      ],
      onSave: (v) => save(p, "risks", existing, "r", { ...v, probability: Number(v.probability), impact: Number(v.impact) }),
      onDelete: existing ? remove(p, "risks", existing) : null,
    }));
  },
};

// ---------------- Issues & changes ----------------
export const issues = {
  render(host, p) {
    const list = p.issues.slice().sort((a, b) => (!OPEN_ISSUE.includes(a.status)) - (!OPEN_ISSUE.includes(b.status)) || (b.raised || "").localeCompare(a.raised || ""));
    const tone = { low: "neutral", medium: "neutral", high: "amber", critical: "red" };
    host.innerHTML = `
      <div class="toolbar"><p class="muted">${p.issues.filter((i) => OPEN_ISSUE.includes(i.status)).length} open of ${p.issues.length}</p><button class="btn btn-primary btn-sm" data-new>${icon("plus")}Raise issue / change</button></div>
      <div class="rows">${list.map((i) => `
        <article class="card row-card${OPEN_ISSUE.includes(i.status) ? "" : " is-closed"}" tabindex="0" data-edit="${esc(i.id)}">
          <div class="row-main"><h4>${esc(i.title)}</h4>${i.description ? `<p class="muted">${esc(i.description)}</p>` : ""}
            <p class="row-meta">${chip(label(ISSUE_TYPE, i.type), i.type === "change" ? "accent" : "neutral")}${chip(label(ISSUE_PRIORITY, i.priority), tone[i.priority])}${chip(label(ISSUE_STATUS, i.status))}<span class="muted">${i.owner ? `Owner: ${esc(i.owner)} · ` : ""}Raised ${esc(fmtDate(i.raised))}</span></p>
            ${i.decision ? `<p class="row-note"><b>Decision:</b> ${esc(i.decision)}</p>` : ""}</div>
        </article>`).join("") || emptyState("Nothing raised", "Log problems, off-specifications and requests for change here, so scope changes are decided, not drifted into.")}</div>`;
    register(host, p, "issues", (existing) => openForm({
      title: existing ? "Edit item" : "Raise issue / change",
      values: existing || { type: "problem", priority: "medium", status: "open", raised: todayISO() },
      fields: [
        { name: "title", label: "Title", required: true },
        { name: "description", label: "Detail", type: "textarea", rows: 2 },
        { name: "type", label: "Type", type: "select", options: ISSUE_TYPE, half: true },
        { name: "priority", label: "Priority", type: "select", options: ISSUE_PRIORITY, half: true },
        { name: "status", label: "Status", type: "select", options: ISSUE_STATUS, half: true },
        { name: "raised", label: "Raised", type: "date", half: true },
        { name: "owner", label: "Owner", half: true },
        { name: "decision", label: "Decision / outcome", type: "textarea", rows: 2 },
      ],
      onSave: (v) => save(p, "issues", existing, "i", v),
      onDelete: existing ? remove(p, "issues", existing) : null,
    }));
  },
};

// ---------------- Lessons ----------------
export const lessons = {
  render(host, p) {
    const list = p.lessons.slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    host.innerHTML = `
      <div class="toolbar"><p class="muted">${p.lessons.length} lesson${p.lessons.length === 1 ? "" : "s"} captured</p><button class="btn btn-primary btn-sm" data-new>${icon("plus")}Add lesson</button></div>
      <div class="rows">${list.map((l) => `
        <article class="card row-card" tabindex="0" data-edit="${esc(l.id)}">
          <div class="row-main"><p class="row-meta">${chip(label(LESSON_CATEGORY, l.category))}<span class="muted">${esc(fmtDate(l.date, true))}</span></p>
            <h4>${esc(l.text)}</h4>${l.recommendation ? `<p class="row-note"><b>Recommendation:</b> ${esc(l.recommendation)}</p>` : ""}</div>
        </article>`).join("") || emptyState("No lessons yet", "Write them down as you learn them. They're gold at the end of a stage, and for the next project.")}</div>`;
    register(host, p, "lessons", (existing) => openForm({
      title: existing ? "Edit lesson" : "New lesson",
      values: existing || { date: todayISO(), category: "process" },
      fields: [
        { name: "text", label: "What happened / what we learned", type: "textarea", rows: 3, required: true },
        { name: "recommendation", label: "Recommendation for next time", type: "textarea", rows: 2 },
        { name: "category", label: "Category", type: "select", options: LESSON_CATEGORY, half: true },
        { name: "date", label: "Date", type: "date", half: true },
      ],
      onSave: (v) => save(p, "lessons", existing, "l", v),
      onDelete: existing ? remove(p, "lessons", existing) : null,
    }));
  },
};

// ---------------- Daily log ----------------
export const log = {
  render(host, p) {
    const list = p.log.slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    host.innerHTML = `
      <form class="quick-add" data-quick><input name="text" placeholder="Note something and press Enter" aria-label="New log entry" autocomplete="off"><button class="btn btn-primary" type="submit">${icon("plus")}Add</button></form>
      <ul class="log-list">${list.map((g) => `<li><time>${esc(fmtDate(g.date, true))}</time><span>${esc(g.text)}</span><button class="icon-btn" data-del="${esc(g.id)}" aria-label="Delete entry">${icon("x")}</button></li>`).join("") || `<li class="muted">Nothing logged yet.</li>`}</ul>`;
    host.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = e.target.elements.text.value.trim();
      if (text) update((s) => s.projects.find((x) => x.id === p.id).log.push({ id: uid("g"), date: todayISO(), text }));
    });
    host.addEventListener("click", (e) => {
      const del = e.target.closest("[data-del]");
      if (del) update((s) => { const proj = s.projects.find((x) => x.id === p.id); proj.log = proj.log.filter((x) => x.id !== del.dataset.del); });
    });
  },
};
