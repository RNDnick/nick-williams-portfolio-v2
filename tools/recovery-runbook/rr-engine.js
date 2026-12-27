// Recovery Runbook: the rules. Pure functions, no DOM, no storage. Works in the browser and in Node (for the tests).
// System = { id, name, owner, deps:[id], mins:{mins,unit}, rto:{mins,unit}, backup, steps, proof }. An rto of 0 means no target.
// Run = { id, kind, rehearsal, failedId, failedAt, startedAt, endedAt, systems:[System copies in scope], marks:{id:{started,restored,proved}},
//         checks:[time or 0], log:[{at,type,text}], dataLost, actions }. All times are milliseconds.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RunbookEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LIMITS = { systems: 40, text: 80, long: 1000, maxMins: 525600, history: 20, log: 500 };
  var FACTOR = { min: 1, h: 60, d: 1440 };
  var MIN = 60000, YEAR = 365 * 86400000;
  var STAGES = ['started', 'restored', 'proved'];

  var KINDS = {
    power: { label: 'Power failure', checks: [
      'Mains power is back and has stayed steady, or the generator is carrying the load',
      'The battery units (UPS) are healthy and charging',
      'Cooling is running in the server room',
      'There is no burning smell, water or visible damage',
      'You know which systems shut down cleanly and which stopped dead'
    ] },
    server: { label: 'Server failure', checks: [
      'It is the server, not its power feed or network connection',
      'Any error messages have been photographed before a restart clears them',
      'You know the date of the last good backup',
      'If this could be a cyber-attack: stop, isolate the server and get advice before wiping or restoring anything'
    ] },
    disk: { label: 'Disk failure', checks: [
      'The failed disk is identified by serial number, not only by its slot light',
      'The latest backup has been opened and is readable, before any rebuild starts',
      'The remaining disks are healthy: a rebuild works them hard',
      'You have the supplier\'s replacement steps for this model',
      'Nobody will initialise or recreate the disk array'
    ] }
  };

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function uid(p) { return (p || 's') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function find(list, id) { return list.filter(function (s) { return s.id === id; })[0] || null; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function parseTime(text, unit) {
    if (!has(FACTOR, unit)) return null;
    var t = String(text == null ? '' : text).replace(/\s/g, '');
    if (t === '') return { mins: 0, unit: unit };
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
    var mins = Math.round(parseFloat(t) * FACTOR[unit]);
    return mins > LIMITS.maxMins ? null : { mins: mins, unit: unit };
  }

  function duration(mins) {
    mins = Math.max(0, Math.round(mins));
    if (mins < 60) return plural(mins, 'minute', 'minutes');
    var d = Math.floor(mins / 1440), h = Math.floor(mins % 1440 / 60), m = mins % 60, out = [];
    if (d) out.push(plural(d, 'day', 'days'));
    if (h) out.push(plural(h, 'hour', 'hours'));
    if (m && !d) out.push(m + ' min');
    return out.join(' ');
  }

  function blankSystem(over) {
    var s = { id: uid('s'), name: '', owner: '', deps: [], mins: { mins: 0, unit: 'min' }, rto: { mins: 0, unit: 'h' }, backup: '', steps: '', proof: '' };
    Object.keys(over || {}).forEach(function (k) { s[k] = over[k]; });
    return s;
  }

  // ---------- restart order ----------
  // Dependencies that are not in the list are treated as already running.
  function order(systems) {
    var ids = systems.map(function (s) { return s.id; });
    var out = { waves: [], start: {}, finish: {}, wave: {}, via: {}, cycle: null, parallel: 0, serial: 0 };
    var left = systems.slice();
    while (left.length) {
      var ready = left.filter(function (s) { return s.deps.every(function (d) { return ids.indexOf(d) < 0 || has(out.finish, d); }); });
      if (!ready.length) { out.cycle = cycleNames(left); out.waves = []; return out; }
      ready.forEach(function (s) {
        var start = 0, via = null;
        s.deps.forEach(function (d) { if (has(out.finish, d) && out.finish[d] > start) { start = out.finish[d]; via = d; } });
        out.start[s.id] = start; out.via[s.id] = via; out.wave[s.id] = out.waves.length;
        out.serial += s.mins.mins;
      });
      // Set finish times after the pass, so a system never lands in the same wave as something it needs.
      ready.forEach(function (s) { out.finish[s.id] = out.start[s.id] + s.mins.mins; out.parallel = Math.max(out.parallel, out.finish[s.id]); });
      out.waves.push(ready.map(function (s) { return s.id; }));
      left = left.filter(function (s) { return ready.indexOf(s) < 0; });
    }
    return out;
  }

  // Follow unmet dependencies until one repeats: that loop is the problem to fix.
  function cycleNames(stuck) {
    var path = [], s = stuck[0];
    while (path.indexOf(s) < 0) {
      path.push(s);
      s = s.deps.map(function (d) { return find(stuck, d); }).filter(Boolean)[0];
    }
    return path.slice(path.indexOf(s)).map(function (x) { return x.name || 'Unnamed system'; });
  }

  function lateBy(s, o) {
    if (!s.rto.mins || !has(o.finish, s.id)) return 0;
    return Math.max(0, o.finish[s.id] - s.rto.mins);
  }

  // The chain of systems that decides when this one can finish, first to last.
  function chain(systems, o, id) {
    var out = [];
    while (id) { out.unshift(find(systems, id)); id = o.via[id]; }
    return out;
  }

  function scope(systems, kind, failedId) {
    if (kind === 'power') return systems.map(function (s) { return s.id; });
    if (!find(systems, failedId)) return [];
    var hit = [failedId], grew = true;
    while (grew) {
      grew = false;
      systems.forEach(function (s) {
        if (hit.indexOf(s.id) < 0 && s.deps.some(function (d) { return hit.indexOf(d) >= 0; })) { hit.push(s.id); grew = true; }
      });
    }
    return systems.map(function (s) { return s.id; }).filter(function (id) { return hit.indexOf(id) >= 0; });
  }

  // ---------- readiness ----------
  function lastProved(history, id) {
    return history.reduce(function (t, r) { return r.endedAt && r.marks[id] && r.marks[id].proved ? Math.max(t, r.marks[id].proved) : t; }, 0);
  }

  function readiness(systems, history, now) {
    var o = order(systems), gaps = [];
    function each(kind, test, text) {
      systems.forEach(function (s) { if (test(s)) gaps.push({ kind: kind, id: s.id, name: s.name || 'Unnamed system', text: text(s) }); });
    }
    each('rto', function (s) { return lateBy(s, o) > 0; }, function (s) {
      return 'Target is ' + duration(s.rto.mins) + ', but the plan needs at least ' + duration(o.finish[s.id]) + '.';
    });
    each('owner', function (s) { return !s.owner; }, function () { return 'Nobody is named to restore it.'; });
    each('proof', function (s) { return !s.proof; }, function () { return 'No check to prove it works for users.'; });
    each('backup', function (s) { return !s.backup; }, function () { return 'Where to restore it from isn\'t recorded.'; });
    each('rehearse', function (s) { return now - lastProved(history, s.id) > YEAR; }, function (s) {
      return lastProved(history, s.id) ? 'Last recovered over 12 months ago.' : 'Its recovery has never been rehearsed.';
    });
    return gaps;
  }

  // ---------- running it ----------
  function log(run, at, type, text) { if (run.log.length < LIMITS.log) run.log.push({ at: at, type: type, text: text }); }

  function newRun(systems, opt) {
    var ids = scope(systems, opt.kind, opt.failedId), marks = {};
    var copy = JSON.parse(JSON.stringify(systems.filter(function (s) { return ids.indexOf(s.id) >= 0; })));
    copy.forEach(function (s) { marks[s.id] = { started: 0, restored: 0, proved: 0 }; });
    var run = {
      id: uid('r'), kind: opt.kind, rehearsal: !!opt.rehearsal, failedId: opt.kind === 'power' ? '' : opt.failedId,
      failedAt: opt.failedAt, startedAt: opt.now, endedAt: 0, systems: copy, marks: marks,
      checks: KINDS[opt.kind].checks.map(function () { return 0; }), log: [], dataLost: '', actions: ''
    };
    log(run, opt.failedAt, 'fail', KINDS[opt.kind].label + (run.failedId ? ': ' + (find(copy, run.failedId).name || 'Unnamed system') : ''));
    log(run, opt.now, 'run', (run.rehearsal ? 'Rehearsal' : 'Recovery') + ' started');
    return run;
  }

  function stage(run, id) {
    var m = run.marks[id];
    return m.proved ? 'proved' : m.restored ? 'restored' : m.started ? 'started' : 'waiting';
  }

  function blockers(run, id) {
    return find(run.systems, id).deps.map(function (d) { return find(run.systems, d); }).filter(function (s) { return s && !run.marks[s.id].proved; });
  }

  // Move a system on by one stage. Starting out of order needs a reason.
  function advance(run, id, now, reason) {
    var s = find(run.systems, id), at = stage(run, id), next = STAGES[at === 'waiting' ? 0 : STAGES.indexOf(at) + 1];
    if (!next) return;
    if (next === 'started') {
      var b = blockers(run, id);
      if (b.length) {
        if (!reason || !reason.trim()) throw new Error('Give a reason for starting this before ' + b.map(function (x) { return x.name; }).join(' and ') + '.');
        log(run, now, 'override', s.name + ' started before ' + b.map(function (x) { return x.name; }).join(', ') + '. Reason: ' + reason.trim().slice(0, 200));
      }
    }
    run.marks[id][next] = now;
    log(run, now, next, s.name + { started: ': restore started', restored: ': restored, not yet proved', proved: ': proved working' }[next]);
  }

  function undo(run, id, now) {
    var at = stage(run, id);
    if (at === 'waiting') return;
    run.marks[id][at] = 0;
    log(run, now, 'undo', find(run.systems, id).name + ': "' + at + '" undone');
  }

  function tickCheck(run, i, on, now) {
    run.checks[i] = on ? now : 0;
    log(run, now, 'check', (on ? 'Checked: ' : 'Unticked: ') + KINDS[run.kind].checks[i]);
  }

  function finish(run, now) {
    run.endedAt = now;
    log(run, now, 'run', (run.rehearsal ? 'Rehearsal' : 'Recovery') + ' closed');
  }

  // ---------- the report ----------
  function minsBetween(a, b) { return Math.max(1, Math.round((b - a) / MIN)); }

  function report(run) {
    var o = order(run.systems);
    var rows = run.systems.map(function (s) {
      var m = run.marks[s.id], back = m.proved ? minsBetween(run.failedAt, m.proved) : null;
      return {
        id: s.id, name: s.name || 'Unnamed system', expected: s.mins.mins, rto: s.rto.mins,
        actual: m.proved && m.started ? minsBetween(m.started, m.proved) : null, back: back,
        met: s.rto.mins ? back !== null && back <= s.rto.mins : null, at: m.proved || Infinity, wave: o.wave[s.id] || 0
      };
    });
    rows.sort(function (a, b) { return a.at === b.at ? a.wave - b.wave : a.at - b.at; });
    var proved = rows.filter(function (r) { return r.back !== null; });
    return {
      rows: rows, proved: proved.length, planned: o.parallel,
      total: rows.length && proved.length === rows.length ? Math.max.apply(null, rows.map(function (r) { return r.back; })) : null,
      targets: rows.filter(function (r) { return r.met !== null; }).length,
      missed: rows.filter(function (r) { return r.met === false; }).length,
      overrides: run.log.filter(function (x) { return x.type === 'override'; }).length,
      unchecked: run.checks.filter(function (c) { return !c; }).length
    };
  }

  function stamp(ms) {
    return new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function reportText(run, plan) {
    var r = report(run), out = [];
    out.push((run.rehearsal ? 'REHEARSAL: ' : 'INCIDENT: ') + KINDS[run.kind].label.toLowerCase() + ', ' + (plan.name || 'recovery plan'));
    out.push('Failed at ' + stamp(run.failedAt) + '. Recovery began ' + stamp(run.startedAt) + '.');
    out.push(r.total === null ? r.proved + ' of ' + r.rows.length + ' systems proved working.' : 'Everything proved working after ' + duration(r.total) + '.');
    out.push('', 'SYSTEMS');
    r.rows.forEach(function (x) {
      out.push('- ' + x.name + ': ' + (x.back === null ? 'not proved' : 'back after ' + duration(x.back)) +
        (x.actual === null ? '' : ' (took ' + duration(x.actual) + ', planned ' + duration(x.expected) + ')') +
        (x.met === null ? '' : x.met ? ', target met' : ', target of ' + duration(x.rto) + ' missed'));
    });
    if (run.dataLost) out.push('', 'DATA LOST', run.dataLost);
    if (run.actions) out.push('', 'FOLLOW-UP ACTIONS', run.actions);
    out.push('', 'TIMELINE');
    timeline(run).forEach(function (x) { out.push(stamp(x.at) + '  ' + x.text); });
    return out.join('\n');
  }

  function timeline(run) {
    return run.log.map(function (x, i) { return { at: x.at, type: x.type, text: x.text, i: i }; })
      .sort(function (a, b) { return a.at - b.at || a.i - b.i; });
  }

  // Put the times from a run into the plan. Returns how many systems changed.
  function applyMeasured(systems, run) {
    var n = 0;
    report(run).rows.forEach(function (r) {
      var s = find(systems, r.id);
      if (!s || r.actual === null || s.mins.mins === r.actual) return;
      s.mins = { mins: r.actual, unit: 'min' }; n++;
    });
    return n;
  }

  // ---------- example ----------
  function exampleState(now) {
    function s(id, name, owner, deps, mins, rto, backup, steps, proof) {
      return blankSystem({ id: id, name: name, owner: owner, deps: deps, mins: { mins: mins, unit: 'min' }, rto: { mins: rto, unit: 'min' }, backup: backup, steps: steps, proof: proof });
    }
    var systems = [
      s('net', 'Core network', 'Network engineer', [], 15, 0, 'Switch configs in the offline documents folder', 'Power up the firewall, then the core switch, then the access switches.', 'A laptop on the office floor gets an address and reaches the internet.'),
      s('sto', 'Storage', 'Infrastructure lead', ['net'], 20, 0, 'Second array, copied nightly', 'Power on the shelves first, then the controllers. Wait for all disks to show healthy.', 'All volumes are online with no disk warnings.'),
      s('hst', 'Virtual hosts', 'Infrastructure lead', ['sto'], 15, 0, 'Host build notes and installer on the recovery USB', 'Start both hosts and check they can see the storage.', 'Both hosts are up and can start a test machine.'),
      s('dc', 'Sign-in and DNS', 'Infrastructure lead', ['hst'], 10, 60, 'System state backup, offsite', 'Start the first domain controller, wait for it to settle, then start the second.', 'A normal user can log in to a PC.'),
      s('eml', 'Email', 'Service desk lead', ['dc'], 10, 120, '', 'Start the mail server, then check the queue is moving.', 'A message sent from a phone arrives, and a reply gets back out.'),
      s('sql', 'Database server', 'Database administrator', ['dc'], 25, 0, 'Nightly full plus logs every 15 minutes, offsite', 'Start the server, let the databases recover, then run the integrity check.', 'The integrity check is clean and the latest order is there.'),
      s('ord', 'Order system', 'Applications lead', ['sql'], 15, 90, 'Rebuilt from the installer; its data is in the database', 'Start the application service, then the web front end.', 'The sales team can place and find a test order.')
    ];
    var at = now - 56 * 86400000, run = newRun(systems, { kind: 'power', rehearsal: true, failedAt: at, now: at + 5 * MIN });
    KINDS.power.checks.forEach(function (c, i) { tickCheck(run, i, true, at + (6 + i) * MIN); });
    [['net', 12, 14], ['sto', 27, 24], ['hst', 52, 13], ['dc', 66, 11], ['eml', 78, 9], ['sql', 78, 38], ['ord', 117, 16]].forEach(function (x) {
      STAGES.forEach(function (st, i) { advance(run, x[0], at + (x[1] + [0, x[2] - 2, x[2]][i]) * MIN); });
    });
    log(run, at + 95 * MIN, 'note', 'Database recovery slower than planned: the log drive was nearly full.');
    finish(run, at + 135 * MIN);
    run.dataLost = 'None. Up to 15 minutes would have been lost in a real failure, the gap between log backups.';
    run.actions = 'Move the database logs to a larger drive.\nAgree with sales whether 90 minutes for orders is still the right target.';
    return { version: 1, plan: { name: 'Head office recovery plan', lead: 'IT Manager', creds: 'Sealed envelope in the fire safe, and the offline password vault', systems: systems }, run: null, history: [run], copySig: '' };
  }

  return {
    LIMITS: LIMITS, FACTOR: FACTOR, KINDS: KINDS, STAGES: STAGES, uid: uid, find: find, parseTime: parseTime, duration: duration, plural: plural, stamp: stamp,
    blankSystem: blankSystem, order: order, lateBy: lateBy, chain: chain, scope: scope, lastProved: lastProved, readiness: readiness,
    newRun: newRun, stage: stage, blockers: blockers, advance: advance, undo: undo, tickCheck: tickCheck, log: log, finish: finish,
    report: report, reportText: reportText, timeline: timeline, applyMeasured: applyMeasured, exampleState: exampleState
  };
});
