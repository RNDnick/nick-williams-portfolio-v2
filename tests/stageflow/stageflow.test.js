// Saved and imported StageFlow data must never reach the page as HTML.
// Poisons every saved field, one at a time, renders every screen and looks for the injected tag.
// Run: node tests/stageflow/stageflow.test.js

const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

const PAYLOAD = '"\'><xss>';
const APP = path.join(__dirname, '..', '..', 'tools', 'stageflow', 'js');

/* ---------- Just enough of a browser for the views to render into ---------- */
function element() {
  const kids = [];
  return {
    innerHTML: '', listeners: {}, kids,
    append(child) { kids.push(child); },
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    querySelector() { const child = element(); kids.push(child); return child; },
  };
}
const htmlOf = (el) => el.innerHTML + el.kids.map(htmlOf).join('');

const store = {};
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
});
globalThis.document = { createElement: element, title: '' };

const load = (file) => import(pathToFileURL(path.join(APP, file)).href);

/* ---------- Every path to a saved value ---------- */
function leaves(value, trail = []) {
  if (value === null || typeof value !== 'object') return [trail];
  return Object.entries(value).flatMap(([k, v]) => leaves(v, [...trail, k]));
}

(async () => {
  const { getState } = await load('store.js');
  const { seedData } = await load('data.js');
  const portfolio = await load('views/portfolio.js');
  const project = await load('views/project.js');

  // Click something inside a view, as the person would, to reach a second layout
  const click = (el, selector, dataset) => {
    for (const fn of el.listeners.click || []) fn({ target: { closest: (s) => (s === selector ? { dataset } : null) } });
    el.kids.forEach((kid) => click(kid, selector, dataset));
  };

  const TABS = ['overview', 'pid', 'stages', 'products', 'work', 'risks', 'issues', 'lessons', 'log', 'reports', 'settings'];

  function renderEverything(p) {
    const screens = [];
    const draw = (name, render) => {
      const host = element();
      render(host);
      screens.push([name, htmlOf(host)]);
      return host;
    };
    draw('portfolio', (host) => portfolio.render(host));
    for (const tab of TABS) {
      const host = draw(tab, (h) => project.render(h, p.id, tab));
      // Work has a second "by category" layout and Reports a second report type
      if (tab === 'work') { click(host, '[data-mode]', { mode: 'list' }); draw('work list', (h) => project.render(h, p.id, tab)); click(host, '[data-mode]', { mode: 'board' }); }
      if (tab === 'reports') { click(host, '[data-kind]', { kind: 'stage' }); draw('end stage report', (h) => project.render(h, p.id, tab)); click(host, '[data-kind]', { kind: 'highlight' }); }
    }
    return screens;
  }

  const leaks = new Map();
  let checked = 0;
  for (const original of seedData().projects) {
    for (const trail of leaves(original)) {
      const field = trail.join('.');
      if (field === 'type') continue; // import rejects any type other than the two real ones
      const p = structuredClone(original);
      const parent = trail.slice(0, -1).reduce((o, k) => o[k], p);
      parent[trail.at(-1)] = PAYLOAD;
      getState().projects = [p];
      checked++;
      for (const [screen, html] of renderEverything(p)) {
        if (html.includes('<xss>')) leaks.set(`${screen}: ${field.replace(/\.\d+/g, '[]')}`, true);
      }
    }
  }

  assert.ok(checked > 300, `only ${checked} fields checked`);
  assert.deepStrictEqual([...leaks.keys()].sort(), [], 'saved data reached the page as HTML');
  console.log(`PASS  ${checked} saved fields, none can inject HTML`);
})().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
