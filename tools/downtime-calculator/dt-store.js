// Downtime calculator state: a list of saved cases, kept in localStorage.
// State = { version: 1, current: <case id or ''>, cases: [Case] }. See dt-engine.js for the Case shape.
(function () {
  'use strict';

  var E = window.DowntimeEngine, L = E.LIMITS;
  var KEY = 'nw-downtime-v1';
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function empty() { return { version: 1, current: '', cases: [] }; }

  function validDate(s) {
    if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
    var p = s.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    return d.getFullYear() === +p[0] && d.getMonth() === +p[1] - 1 && d.getDate() === +p[2];
  }

  function text(v, fallback) {
    var t = typeof v === 'string' ? v.trim().slice(0, L.text) : '';
    return t || fallback;
  }
  function money(v) { return typeof v === 'number' && isFinite(v) && v >= 0 && v <= L.money ? v : null; }
  function moneyOr0(v) { var m = money(v); return m === null ? 0 : m; }

  function lines(v) {
    var out = [];
    (Array.isArray(v) ? v : []).forEach(function (x) {
      if (!x || typeof x !== 'object' || out.length >= L.lines) return;
      var a = money(x.amount);
      if (a === null) return;
      out.push({ label: text(x.label, ''), amount: a });
    });
    return out;
  }

  function time(v) {
    var unit = v && (v.unit === 'min' || v.unit === 'h' || v.unit === 'd') ? v.unit : 'h';
    var mins = v && typeof v.mins === 'number' && isFinite(v.mins) && v.mins >= 0 && v.mins <= L.maxMins ? Math.round(v.mins) : 0;
    return { mins: mins, unit: unit };
  }

  function cleanCase(raw, today) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || typeof raw.id !== 'string' || !raw.id) return null;
    var options = [];
    (Array.isArray(raw.options) ? raw.options : []).forEach(function (o) {
      if (!o || typeof o !== 'object' || options.length >= L.options) return;
      options.push({ name: text(o.name, 'Option'), spend: moneyOr0(o.spend), rto: time(o.rto), rpo: time(o.rpo) });
    });
    if (!options.length) options.push({ name: 'Today', spend: 0, rto: time(null), rpo: time(null) });
    options[0].spend = 0; // option 0 is the current setup: it costs nothing extra
    var chosen = typeof raw.chosen === 'number' && raw.chosen % 1 === 0 && raw.chosen >= 0 && raw.chosen < options.length ? raw.chosen : 0;
    return {
      id: raw.id,
      name: text(raw.name, 'Untitled system'),
      prepared: text(raw.prepared, ''),
      date: validDate(raw.date) ? raw.date : (today || ''),
      hourly: lines(raw.hourly),
      oneOff: lines(raw.oneOff),
      dataHour: moneyOr0(raw.dataHour),
      risk: E.RISK.hasOwnProperty(raw.risk) ? raw.risk : 'medium',
      deadline: time(raw.deadline),
      missOnce: moneyOr0(raw.missOnce),
      missPerHour: moneyOr0(raw.missPerHour),
      options: options,
      chosen: chosen
    };
  }

  // Parse and clean a state object. Throws a plain-English Error when the shape is wrong;
  // silently drops or repairs individual cases and values.
  function clean(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('That file is not a backup from this tool.');
    if (data.version !== 1) throw new Error('That backup is from a different version of the calculator, so it cannot be read.');
    if (!Array.isArray(data.cases)) throw new Error('That file has no saved systems in it.');
    var out = empty(), seen = {};
    data.cases.forEach(function (raw) {
      var c = cleanCase(raw);
      if (!c || seen[c.id]) return;
      seen[c.id] = true;
      out.cases.push(c);
    });
    out.current = typeof data.current === 'string' && seen[data.current] ? data.current : (out.cases[0] ? out.cases[0].id : '');
    return out;
  }

  function fromJSON(textIn) {
    var data;
    try { data = JSON.parse(textIn); } catch (e) { throw new Error('That is not a valid backup file (it is not valid JSON).'); }
    return clean(data);
  }

  function toJSON(state) { return JSON.stringify(state, null, 2); }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) return clean(JSON.parse(raw));
    } catch (e) { /* corrupt or unavailable storage: start empty */ }
    return empty();
  }

  function save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; }
  }

  window.DowntimeStore = { KEY: KEY, uid: E.uid, empty: empty, cleanCase: cleanCase, fromJSON: fromJSON, toJSON: toJSON, load: load, save: save };
})();
