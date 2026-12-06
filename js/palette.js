// Command palette: Ctrl/Cmd+K (or "/") to jump to any tool, post or section.
// Built on the native <dialog>, so focus trapping, Esc and the backdrop are free.
// Items come from data/commands.json (the build appends every blog post to it).

const FALLBACK = [
  { group: "Sections", title: "Work", desc: "Every tool, live", href: "#work", c: "accent" },
  { group: "Sections", title: "Blog", desc: "Build logs and career notes", href: "blog/", c: "accent" },
  { group: "Sections", title: "About", desc: "Two careers, one habit", href: "#about", c: "accent" },
];

export function initPalette() {
  const dlg = document.getElementById("palette");
  if (!dlg || typeof dlg.showModal !== "function") return;

  const input = dlg.querySelector("#pal-q");
  const list = dlg.querySelector("#pal-list");
  const root = new URL(document.documentElement.dataset.root || "./", location.href);

  let items = null;
  let view = [];
  let active = 0;

  async function load() {
    if (items) return;
    let data;
    try {
      const res = await fetch(new URL("data/commands.json", root));
      data = await res.json();
    } catch {
      data = FALLBACK;
    }
    items = data.map((it) => ({ ...it, url: new URL(it.href, root).href, hay: `${it.title} ${it.desc || ""} ${it.group} ${it.kw || ""}`.toLowerCase() }));
  }

  const score = (it, terms) => {
    let s = 0;
    const title = it.title.toLowerCase();
    for (const t of terms) {
      const at = it.hay.indexOf(t);
      if (at < 0) return -1;
      s += title.startsWith(t) ? 0 : title.includes(t) ? 2 : 5;
    }
    return s;
  };

  function filter() {
    const terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    view = terms.length
      ? items.map((it) => [score(it, terms), it]).filter(([s]) => s >= 0).sort((a, b) => a[0] - b[0]).map(([, it]) => it)
      : items.slice();
    active = 0;
  }

  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function render() {
    if (!view.length) {
      list.innerHTML = '<li class="pal-empty" role="presentation">Nothing matches that.</li>';
      input.removeAttribute("aria-activedescendant");
      return;
    }
    let html = "";
    let group = "";
    view.forEach((it, i) => {
      if (it.group !== group) {
        group = it.group;
        html += `<li class="pal-group" role="presentation">${esc(group)}</li>`;
      }
      html += `<li class="pal-item" role="option" id="pal-o${i}" data-i="${i}" aria-selected="${i === active}" style="--c:var(--${it.c || "accent"})">
        <i></i><span><b>${esc(it.title)}</b>${it.desc ? `<small>${esc(it.desc)}</small>` : ""}</span><span class="go">↵</span></li>`;
    });
    list.innerHTML = html;
    input.setAttribute("aria-activedescendant", `pal-o${active}`);
  }

  function select(i, scroll = true) {
    if (!view.length) return;
    active = (i + view.length) % view.length;
    list.querySelectorAll(".pal-item").forEach((el) => el.setAttribute("aria-selected", String(+el.dataset.i === active)));
    const el = list.querySelector(`#pal-o${active}`);
    input.setAttribute("aria-activedescendant", `pal-o${active}`);
    if (scroll && el) el.scrollIntoView({ block: "nearest" });
  }

  function go(it) {
    dlg.close();
    const here = new URL(location.href);
    const dest = new URL(it.url);
    if (dest.origin === here.origin && dest.pathname === here.pathname && dest.hash) {
      location.hash = dest.hash;
    } else {
      location.href = it.url;
    }
  }

  async function open() {
    if (dlg.open) return;
    await load();
    input.value = "";
    filter();
    render();
    dlg.showModal();
    input.focus();
  }

  input.addEventListener("input", () => { filter(); render(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); select(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); select(active - 1); }
    else if (e.key === "Home") { e.preventDefault(); select(0); }
    else if (e.key === "End") { e.preventDefault(); select(view.length - 1); }
    else if (e.key === "Enter" && view[active]) { e.preventDefault(); go(view[active]); }
  });
  list.addEventListener("pointermove", (e) => { const el = e.target.closest(".pal-item"); if (el && +el.dataset.i !== active) select(+el.dataset.i, false); });
  list.addEventListener("click", (e) => { const el = e.target.closest(".pal-item"); if (el) go(view[+el.dataset.i]); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); dlg.open ? dlg.close() : open(); }
    else if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); open(); }
  });
  document.querySelectorAll("[data-open-palette]").forEach((b) => b.addEventListener("click", open));
}
