// Shared UI pieces: icons, chips, the form dialog, confirm dialog, toast, printing and downloads.

import { esc, uid } from "./utils.js";

// ---- Icons (inline SVG, so there is nothing to download) ----
const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  alert: '<path d="M12 4 2.5 20h19L12 4zM12 10v4.5M12 17.5v.01"/>',
  board: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  print: '<path d="M7 9V4h10v5M7 17H5v-6h14v6h-2M7 14h10v6H7z"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  folder: '<path d="M3 7h6l2 2h10v10H3z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
};

export function icon(name, cls = "") {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;
}

// ---- Small building blocks ----
export const chip = (text, tone = "neutral") => `<span class="chip chip-${tone}">${esc(text)}</span>`;

export const RAG_TEXT = { green: "On track", amber: "At risk", red: "Off track" };
export const rag = (r, text) => `<span class="rag rag-${r}"><i></i>${esc(text || RAG_TEXT[r])}</span>`;

export function progressBar(pct, tone = "") {
  return `<div class="bar ${tone}" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>`;
}

export function emptyState(title, text, action = "") {
  return `<div class="empty"><p class="empty-title">${esc(title)}</p><p>${esc(text)}</p>${action}</div>`;
}

export function toast(message) {
  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("role", "status");
  el.textContent = message;
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.remove(), 250); }, 2400);
}

// ---- Dialogs ----
function makeDialog(className, html) {
  const dlg = document.createElement("dialog");
  dlg.className = className;
  dlg.innerHTML = html;
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

export function confirmDialog(message, okLabel = "Delete") {
  return new Promise((resolve) => {
    let answer = false;
    const dlg = makeDialog("sheet sheet-sm", `
      <div class="sheet-body"><p class="confirm-text">${esc(message)}</p></div>
      <footer class="sheet-foot"><span class="spacer"></span>
        <button class="btn btn-ghost" data-no>Cancel</button>
        <button class="btn btn-danger" data-yes>${esc(okLabel)}</button></footer>`);
    dlg.addEventListener("click", (e) => {
      if (e.target.closest("[data-yes]")) { answer = true; dlg.close(); }
      else if (e.target.closest("[data-no]")) dlg.close();
    });
    dlg.addEventListener("close", () => resolve(answer));
  });
}

// ---- Form dialog ----
// fields: [{ name, label, type: text|textarea|select|date|number|checklist, options, list, required, half, rows, help, placeholder }]

function fieldHtml(f, value) {
  const id = `f_${f.name}`;
  const cls = `field${f.half ? " half" : ""}`;
  const label = `<label for="${id}">${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ""}</label>`;
  const help = f.help ? `<small>${esc(f.help)}</small>` : "";
  const v = value ?? "";
  if (f.type === "textarea") return `<div class="${cls}">${label}<textarea id="${id}" name="${f.name}" rows="${f.rows || 4}" placeholder="${esc(f.placeholder || "")}">${esc(v)}</textarea>${help}</div>`;
  if (f.type === "select") {
    const opts = f.options.map((o) => { const [val, text] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}"${String(val) === String(v) ? " selected" : ""}>${esc(text)}</option>`; }).join("");
    return `<div class="${cls}">${label}<select id="${id}" name="${f.name}">${opts}</select>${help}</div>`;
  }
  if (f.type === "checklist") {
    const rows = (Array.isArray(value) ? value : []).map(checkRow).join("");
    return `<div class="${cls}" data-checklist="${f.name}"><span class="lbl">${esc(f.label)}</span><div class="cl-rows">${rows}</div><button type="button" class="btn btn-ghost btn-sm" data-cl-add>${icon("plus")}Add item</button></div>`;
  }
  const type = f.type || "text";
  const list = f.list?.length ? ` list="dl_${f.name}"` : "";
  const dl = f.list?.length ? `<datalist id="dl_${f.name}">${f.list.map((o) => `<option value="${esc(o)}">`).join("")}</datalist>` : "";
  return `<div class="${cls}">${label}<input id="${id}" name="${f.name}" type="${type}" value="${esc(v)}" placeholder="${esc(f.placeholder || "")}"${f.type === "number" ? ' step="any" min="0"' : ""}${list} autocomplete="off">${dl}${help}</div>`;
}

const checkRow = (item = {}) =>
  `<div class="cl-row" data-id="${esc(item.id || uid("c"))}"><input type="checkbox"${item.done ? " checked" : ""} aria-label="Done"><input type="text" value="${esc(item.text || "")}" placeholder="Checklist item"><button type="button" class="icon-btn" data-cl-del aria-label="Remove item">${icon("x")}</button></div>`;

function readField(form, f) {
  if (f.type === "checklist") {
    return [...form.querySelectorAll(`[data-checklist="${f.name}"] .cl-row`)]
      .map((row) => ({ id: row.dataset.id, text: row.querySelector('input[type="text"]').value.trim(), done: row.querySelector('input[type="checkbox"]').checked }))
      .filter((r) => r.text);
  }
  const el = form.elements[f.name];
  const raw = el ? el.value.trim() : "";
  if (f.type === "number") return raw === "" ? 0 : Math.max(0, parseFloat(raw) || 0);
  return raw;
}

export function openForm({ title, fields, values = {}, saveLabel = "Save", onSave, onDelete }) {
  const dlg = makeDialog("sheet", `
    <form class="sheet-form" novalidate>
      <header class="sheet-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon("x")}</button></header>
      <div class="sheet-body grid2">${fields.map((f) => fieldHtml(f, values[f.name])).join("")}</div>
      <footer class="sheet-foot">
        ${onDelete ? `<button type="button" class="btn btn-danger-ghost" data-delete>${icon("trash")}Delete</button>` : ""}
        <span class="spacer"></span>
        <button type="button" class="btn btn-ghost" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${esc(saveLabel)}</button>
      </footer>
    </form>`);
  const form = dlg.querySelector("form");

  dlg.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) dlg.close();
    const add = e.target.closest("[data-cl-add]");
    if (add) {
      const rows = add.parentElement.querySelector(".cl-rows");
      rows.insertAdjacentHTML("beforeend", checkRow());
      rows.lastElementChild.querySelector('input[type="text"]').focus();
    }
    const del = e.target.closest("[data-cl-del]");
    if (del) del.closest(".cl-row").remove();
    if (e.target.closest("[data-delete]")) {
      confirmDialog("Delete this? This can't be undone.").then((ok) => { if (ok) { dlg.close(); onDelete(); } });
    }
  });
  // Enter inside a checklist item adds the next one, rather than submitting the form
  form.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches(".cl-row input[type=text]")) {
      e.preventDefault();
      e.target.closest("[data-checklist]").querySelector("[data-cl-add]").click();
    }
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const out = {};
    for (const f of fields) {
      out[f.name] = readField(form, f);
      if (f.required && !out[f.name]) {
        form.elements[f.name]?.focus();
        form.elements[f.name]?.classList.add("invalid");
        return;
      }
    }
    dlg.close();
    onSave(out);
  });
  form.querySelector("input:not([type=checkbox]), textarea, select")?.focus();
  return dlg;
}

// ---- Download / print / copy ----
export function downloadFile(name, text, mime = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printDoc(html) {
  let root = document.getElementById("print-root");
  if (!root) {
    root = document.createElement("div");
    root.id = "print-root";
    document.body.append(root);
  }
  root.innerHTML = html;
  document.body.classList.add("printing");
  const done = () => { document.body.classList.remove("printing"); root.innerHTML = ""; window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  window.print();
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied to clipboard");
  } catch {
    toast("Couldn't copy. Select the text and copy it manually.");
  }
}

/** Builds one document two ways at once: HTML (for the screen and printing) and plain text (to copy). */
export function docBuilder(title, subtitle = "") {
  const html = [`<h1>${esc(title)}</h1>`, subtitle ? `<p class="doc-sub">${esc(subtitle)}</p>` : ""];
  const text = [title, subtitle, ""].filter((x, i) => x || i === 2);
  const api = {
    h(t) { html.push(`<h2>${esc(t)}</h2>`); text.push("", t.toUpperCase()); return api; },
    sub(t) { html.push(`<h3>${esc(t)}</h3>`); text.push("", `${t}:`); return api; },
    p(t) { if (t && String(t).trim()) { html.push(`<p>${esc(t).replace(/\n/g, "<br>")}</p>`); text.push(String(t)); } return api; },
    ul(items) { if (items.length) { html.push(`<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`); items.forEach((i) => text.push(`- ${i}`)); } return api; },
    kv(rows) { html.push(`<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v || "—")}</dd>`).join("")}</dl>`); rows.forEach(([k, v]) => text.push(`${k}: ${v || "—"}`)); return api; },
    table(head, rows) {
      if (!rows.length) return api;
      html.push(`<table><thead><tr>${head.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      rows.forEach((r) => text.push(`- ${r.join(" | ")}`));
      return api;
    },
    build: () => ({ html: html.join(""), text: text.join("\n") }),
  };
  return api;
}
