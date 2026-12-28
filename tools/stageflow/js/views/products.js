// Products: what the project will deliver, each with the quality criteria it must meet.

import { update } from "../store.js";
import { openForm, chip, icon, emptyState } from "../ui.js";
import { esc, uid } from "../utils.js";
import { PRODUCT_STATUS, label } from "../constants.js";

const TONE = { todo: "neutral", dev: "accent", review: "amber", approved: "green" };

function openProduct(p, existing) {
  openForm({
    title: existing ? "Edit product" : "New product",
    values: existing || { status: "todo" },
    fields: [
      { name: "title", label: "Product", required: true, placeholder: "e.g. Network design" },
      { name: "purpose", label: "Purpose", type: "textarea", rows: 2, help: "Why does this product exist?" },
      { name: "composition", label: "Composition", type: "textarea", rows: 2, help: "What it's made up of." },
      { name: "criteria", label: "Quality criteria", type: "textarea", rows: 2, help: "How you'll know it's good enough." },
      { name: "method", label: "Quality method", half: true, placeholder: "Review, test, inspection" },
      { name: "reviewer", label: "Reviewer / approver", half: true },
      { name: "owner", label: "Producer", half: true },
      { name: "stageId", label: "Stage", type: "select", options: [["", "Unassigned"], ...p.stages.map((s) => [s.id, s.name])], half: true },
      { name: "status", label: "Status", type: "select", options: PRODUCT_STATUS, half: true },
    ],
    onSave: (v) => update((s) => {
      const proj = s.projects.find((x) => x.id === p.id);
      let item = existing && proj.products.find((x) => x.id === existing.id);
      if (!item) { item = { id: uid("pr") }; proj.products.push(item); }
      Object.assign(item, v);
    }),
    onDelete: existing ? () => update((s) => { const proj = s.projects.find((x) => x.id === p.id); proj.products = proj.products.filter((x) => x.id !== existing.id); }) : null,
  });
}

export function render(host, p) {
  const groups = [...p.stages.map((s) => [s.name, p.products.filter((x) => x.stageId === s.id)]), ["Unassigned", p.products.filter((x) => !p.stages.some((s) => s.id === x.stageId))]]
    .filter(([, items]) => items.length);
  const approved = p.products.filter((x) => x.status === "approved").length;

  host.innerHTML = `
    <div class="toolbar"><p class="muted">${approved} of ${p.products.length} products approved</p><button class="btn btn-primary btn-sm" data-new>${icon("plus")}Add product</button></div>
    ${groups.length ? groups.map(([name, items]) => `
      <section class="prod-group"><h3 class="group-title">${esc(name)}</h3>
        <div class="prod-grid">${items.map((x) => `
          <article class="card prod" tabindex="0" data-edit="${esc(x.id)}">
            <header><h4>${esc(x.title)}</h4>${chip(label(PRODUCT_STATUS, x.status), TONE[x.status])}</header>
            ${x.purpose ? `<p class="muted">${esc(x.purpose)}</p>` : ""}
            ${x.criteria ? `<p class="prod-crit"><b>Quality criteria:</b> ${esc(x.criteria)}</p>` : ""}
            <footer class="muted">${esc([x.owner && `Producer: ${x.owner}`, x.reviewer && `Reviewer: ${x.reviewer}`].filter(Boolean).join(" · "))}</footer>
          </article>`).join("")}</div>
      </section>`).join("") : emptyState("No products yet", "List what the project will deliver, with the quality criteria for each. That's what the work is signed off against.")}`;

  host.addEventListener("click", (e) => {
    if (e.target.closest("[data-new]")) return openProduct(p, null);
    const c = e.target.closest("[data-edit]");
    if (c) openProduct(p, p.products.find((x) => x.id === c.dataset.edit));
  });
  host.addEventListener("keydown", (e) => {
    const c = e.target.closest?.("[data-edit]");
    if (c && e.key === "Enter") openProduct(p, p.products.find((x) => x.id === c.dataset.edit));
  });
}
