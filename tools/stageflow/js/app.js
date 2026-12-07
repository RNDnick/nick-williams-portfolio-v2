// App shell and router. Routes are hash-based (#/, #/p/<id>/<tab>, #/settings), so it works on any static host.

import { getState, subscribe, update } from "./store.js";
import { icon } from "./ui.js";
import * as Portfolio from "./views/portfolio.js";
import * as Project from "./views/project.js";
import * as Settings from "./views/settings.js";

const ROUTES = [
  { re: /^#\/$/, view: Portfolio, nav: "home" },
  { re: /^#\/p\/(\w+)(?:\/(\w+))?$/, view: Project, nav: "home" },
  { re: /^#\/settings$/, view: Settings, nav: "settings" },
];

const root = document.getElementById("app");

function applyTheme() {
  const { theme } = getState().settings;
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

const isDark = () => (document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);

function shell() {
  root.innerHTML = `
    <a class="skip" href="#main">Skip to content</a>
    <header class="topbar">
      <a class="brand" href="#/" aria-label="StageFlow, all projects"><span class="logo" aria-hidden="true">SF</span><span class="brand-name">StageFlow</span></a>
      <nav class="topnav" aria-label="Primary">
        <a href="#/" data-nav="home">Projects</a>
        <a href="#/settings" data-nav="settings">Settings</a>
        <button class="icon-btn" data-theme-toggle aria-label="Switch between light and dark theme"></button>
      </nav>
    </header>
    <main id="main" class="main"></main>`;
  root.querySelector("[data-theme-toggle]").addEventListener("click", () => update((s) => (s.settings.theme = isDark() ? "light" : "dark")));
}

let lastHash = null;

function renderView() {
  const hash = location.hash || "#/";
  const route = ROUTES.find((r) => r.re.test(hash)) || ROUTES[0];
  const params = (hash.match(route.re) || []).slice(1);
  const main = root.querySelector("#main");
  const keepScroll = hash === lastHash;
  const y = window.scrollY;
  main.innerHTML = "";
  document.title = route.view.meta?.title ? `${route.view.meta.title} · StageFlow` : "StageFlow";
  root.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === route.nav));
  const toggle = root.querySelector("[data-theme-toggle]");
  toggle.innerHTML = isDark() ? icon("sun") : icon("moon");
  route.view.render(main, ...params);
  window.scrollTo({ top: keepScroll ? y : 0 });
  lastHash = hash;
}

applyTheme();
shell();
renderView();
window.addEventListener("hashchange", renderView);
subscribe(() => { applyTheme(); renderView(); });
