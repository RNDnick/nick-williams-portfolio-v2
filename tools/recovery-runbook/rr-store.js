// Recovery Runbook storage: one plan, any run in progress and past runs, kept in localStorage. See rr-engine.js for the shapes.
// State = { version: 1, plan: { name, lead, creds, systems }, run: Run or null, history: [Run], copySig }.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rr-engine.js'));
  else root.RunbookStore = factory(root.RunbookEngine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';

  var L = E.LIMITS, KEY = 'nw-recovery-runbook-v1', DOWNTIME_KEY = 'nw-downtime-v1';
  var TYPES = ['fail', 'run', 'started', 'restored', 'proved', 'override', 'undo', 'check', 'note'];

  function empty() { return { version: 1, plan: { name: '', lead: '', creds: '', systems: [] }, run: null, history: [], copySig: '' }; }

  function text(v, max) { return typeof v === 'string' ? v.slice(0, max || L.text) : ''; }
  function time(v, unit) {
    var ok = v && typeof v.mins === 'number' && isFinite(v.mins) && v.mins >= 0 && v.mins <= L.maxMins;
    return { mins: ok ? Math.round(v.mins) : 0, unit: v && ['min', 'h', 'd'].indexOf(v.unit) >= 0 ? v.unit : unit };
  }
  function ms(v) { return typeof v === 'number' && isFinite(v) && v > 0 && v < 8.64e15 ? v : 0; }
  function okId(v) { return typeof v === 'string' && /^[a-z0-9-]{1,40}$/i.test(v) && !(v in {}); }
  function list(v) { return Array.isArray(v) ? v : []; }

  function cleanSystems(raw) {
    var out = [], ids = [];
    list(raw).forEach(function (s) {
      if (!s || typeof s !== 'object' || !okId(s.id) || ids.indexOf(s.id) >= 0 || out.length >= L.systems) return;
      ids.push(s.id);
      out.push({
        id: s.id, name: text(s.name), owner: text(s.owner), deps: list(s.deps), mins: time(s.mins, 'min'), rto: time(s.rto, 'h'),
        backup: text(s.backup, 200), steps: text(s.steps, L.long), proof: text(s.proof, 200)
      });
    });
    out.forEach(function (s) {
      s.deps = s.deps.filter(function (d, i, a) { return d !== s.id && ids.indexOf(d) >= 0 && a.indexOf(d) === i; });
    });
    return out;
  }

  function cleanRun(r) {
    if (!r || typeof r !== 'object' || !okId(r.id) || !Object.prototype.hasOwnProperty.call(E.KINDS, r.kind) || !ms(r.failedAt) || !ms(r.startedAt)) return null;
    var systems = cleanSystems(r.systems), marks = {}, src = r.marks && typeof r.marks === 'object' ? r.marks : {};
    if (!systems.length || E.order(systems).cycle) return null;
    systems.forEach(function (s) {
      var m = src[s.id] || {};
      marks[s.id] = { started: ms(m.started), restored: ms(m.restored), proved: ms(m.proved) };
    });
    return {
      id: r.id, kind: r.kind, rehearsal: !!r.rehearsal, failedId: E.find(systems, r.failedId) ? r.failedId : '',
      failedAt: r.failedAt, startedAt: r.startedAt, endedAt: ms(r.endedAt), systems: systems, marks: marks,
      checks: E.KINDS[r.kind].checks.map(function (c, i) { return ms(list(r.checks)[i]); }),
      log: list(r.log).filter(function (x) { return x && ms(x.at) && TYPES.indexOf(x.type) >= 0; }).slice(0, L.log)
        .map(function (x) { return { at: x.at, type: x.type, text: text(x.text, 500) }; }),
      dataLost: text(r.dataLost, L.long), actions: text(r.actions, L.long)
    };
  }

  function clean(d) {
    if (!d || typeof d !== 'object' || !d.plan || typeof d.plan !== 'object') throw new Error('That file is not a backup from this tool.');
    if (d.version !== 1) throw new Error('That backup is from a different version of the runbook, so it cannot be read.');
    var run = cleanRun(d.run);
    return {
      version: 1,
      plan: { name: text(d.plan.name), lead: text(d.plan.lead), creds: text(d.plan.creds, 200), systems: cleanSystems(d.plan.systems) },
      run: run && !run.endedAt ? run : null,
      history: list(d.history).map(cleanRun).filter(function (r) { return r && r.endedAt; }).slice(0, L.history),
      copySig: text(d.copySig)
    };
  }

  function fromJSON(t) {
    var d;
    try { d = JSON.parse(t); } catch (e) { throw new Error('That is not a valid backup file (it is not valid JSON).'); }
    return clean(d);
  }
  function toJSON(state) { return JSON.stringify(state, null, 2); }

  function load(key) {
    try { var raw = localStorage.getItem(key || KEY); return raw ? clean(JSON.parse(raw)) : null; } catch (e) { return null; }
  }
  function save(state, key) {
    try { localStorage.setItem(key || KEY, JSON.stringify(state)); return true; } catch (e) { return false; }
  }

  // Systems saved in the Downtime Calculator that are not in this plan yet, with the RTO of the option agreed there. Read only.
  function fromDowntime(raw, systems) {
    var d, have = systems.map(function (s) { return s.name.trim().toLowerCase(); }), out = [];
    try { d = JSON.parse(raw); } catch (e) { return out; }
    list(d && d.cases).forEach(function (c) {
      var name = c ? text(c.name).trim() : '', opt = c && list(c.options)[c.chosen || 0];
      if (!name || have.indexOf(name.toLowerCase()) >= 0) return;
      have.push(name.toLowerCase());
      out.push(E.blankSystem({ name: name, rto: time(opt && opt.rto, 'h') }));
    });
    return out;
  }

  // A short fingerprint of the plan, to tell whether an emergency copy is out of date.
  function signature(plan) {
    var t = JSON.stringify(plan), n = 5381;
    for (var i = 0; i < t.length; i++) n = (n * 33 ^ t.charCodeAt(i)) >>> 0;
    return n.toString(36) + '-' + t.length;
  }

  return { KEY: KEY, DOWNTIME_KEY: DOWNTIME_KEY, empty: empty, clean: clean, fromJSON: fromJSON, toJSON: toJSON, load: load, save: save, fromDowntime: fromDowntime, signature: signature };
});
