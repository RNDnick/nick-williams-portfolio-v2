// Recovery Runbook: the page. Rules live in rr-engine.js, storage in rr-store.js.
// Everything a user types is put on the page with textContent or as an element value, never as HTML.
(function () {
  'use strict';

  var E = window.RunbookEngine, S = window.RunbookStore, L = E.LIMITS;
  var $ = function (id) { return document.getElementById(id); };
  var UNITS = [['min', 'minutes'], ['h', 'hours'], ['d', 'days']];
  var seq = 0, view = 'plan', openSys = {}, overriding = '', reportId = '', confirming = '';

  // Three ways to arrive: the normal page, the example (never saved), or an emergency copy carrying its own plan.
  var embedded = $('rr-embedded'), isExample = !embedded && /[?&]example\b/.test(location.search);
  var key = S.KEY, state;
  if (embedded) {
    var pack = JSON.parse(embedded.textContent);
    key = S.KEY + '-copy-' + pack.id;
    state = S.load(key) || S.clean(pack.state);
  } else state = isExample ? E.exampleState(Date.now()) : S.load() || S.empty();
  if (state.run) view = 'run';

  // ---------- helpers ----------
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'on') Object.keys(attrs.on).forEach(function (e) { n.addEventListener(e, attrs.on[e]); });
      else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (Array.isArray(kids) ? kids : kids == null ? [] : [kids]).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function button(label, fn, opt) {
    opt = opt || {};
    return h('button', { type: 'button', id: opt.id, class: 'btn btn-small ' + (opt.primary ? 'btn-primary' : 'btn-secondary'), 'aria-label': opt.aria, on: { click: fn } }, label);
  }
  // A button that asks once more before it does something that can't be undone.
  function confirmButton(id, label, sure, fn) {
    return button(confirming === id ? sure : label, function () {
      if (confirming === id) { confirming = ''; fn(); return; }
      confirming = id; render('b-' + id);
    }, { id: 'b-' + id });
  }
  function acts(kids) { return h('div', { class: 'rr-acts' }, kids); }
  function name(s) { return s.name || 'Unnamed system'; }
  function persist() { if (!isExample) $('save-error').hidden = S.save(state, key); }
  var timer;
  function say(msg) { $('status').textContent = msg; clearTimeout(timer); timer = setTimeout(function () { $('status').textContent = ''; }, 8000); }
  function download(file, content, type) {
    var a = h('a', { href: URL.createObjectURL(new Blob([content], { type: type })), download: file });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(ms) { var d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function localStamp(ms) { var d = new Date(ms); return ymd(ms) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function clock(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 3600) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60); }

  function field(label, control) {
    var id = 'rr-f' + (++seq);
    control.id = control.id || id;
    return h('div', { class: 'rr-field' }, [h('label', { for: control.id }, label), control]);
  }
  function textBox(label, value, set, opt) {
    opt = opt || {};
    var el = h(opt.area ? 'textarea' : 'input', { type: opt.area ? false : 'text', id: opt.id, maxlength: String(opt.max || L.text), placeholder: opt.hint, autocomplete: 'off', on: { input: function () { set(el.value); } } });
    el.value = value;
    return field(label, el);
  }
  function timeBox(label, t, set) {
    var id = 'rr-f' + (++seq), err = h('p', { class: 'rr-error', id: id + '-e', hidden: true }, 'Enter a number, no more than 365 days.');
    var inp = h('input', { type: 'text', id: id, inputmode: 'decimal', autocomplete: 'off', placeholder: '0', 'aria-describedby': id + '-e', on: { input: update } });
    var sel = h('select', { 'aria-label': label + ' unit', on: { change: update } }, UNITS.map(function (u) { return h('option', { value: u[0], selected: u[0] === t.unit }, u[1]); }));
    inp.value = t.mins ? String(Math.round(t.mins / E.FACTOR[t.unit] * 100) / 100) : '';
    function update() {
      var v = E.parseTime(inp.value, sel.value);
      err.hidden = !!v;
      if (v) { inp.removeAttribute('aria-invalid'); set(v); } else inp.setAttribute('aria-invalid', 'true');
    }
    return h('div', { class: 'rr-field' }, [h('label', { for: id }, label), h('div', { class: 'rr-time' }, [inp, sel]), err]);
  }

  // ---------- plan ----------
  function planEdited() { persist(); drawOrder(); }

  function systemEditor(s) {
    var time = h('span', { class: 't' }, s.mins.mins ? E.duration(s.mins.mins) : 'no time set'), title = h('span', { class: 'n' }, name(s));
    var others = state.plan.systems.filter(function (x) { return x !== s; });
    var needs = h('div', { class: 'rr-field', role: 'group', 'aria-label': 'What it needs first' }, [
      h('span', { class: 'rr-lbl' }, 'What it needs first'),
      others.length ? h('div', { class: 'rr-checks' }, others.map(function (o) {
        var c = h('input', { type: 'checkbox', checked: s.deps.indexOf(o.id) >= 0, on: { change: function () {
          s.deps = c.checked ? s.deps.concat(o.id) : s.deps.filter(function (d) { return d !== o.id; }); planEdited();
        } } });
        return h('label', { class: 'rr-check' }, [c, name(o)]);
      })) : h('p', { class: 'rr-hint' }, 'Add another system to link them.')
    ]);
    function put(k) { return function (v) { s[k] = v; planEdited(); }; }
    var d = h('details', { class: 'rr-sys', open: !!openSys[s.id], on: { toggle: function () { openSys[s.id] = d.open; } } }, [
      h('summary', { id: 'sys-' + s.id }, [title, time]),
      h('div', { class: 'in' }, [
        textBox('System', s.name, function (v) { s.name = v; title.textContent = name(s); planEdited(); }, { id: 'name-' + s.id, hint: 'e.g. Email' }),
        textBox('Who restores it (a role is fine)', s.owner, put('owner')),
        needs,
        h('div', { class: 'rr-pair' }, [
          timeBox('Time to restore', s.mins, function (v) { s.mins = v; time.textContent = v.mins ? E.duration(v.mins) : 'no time set'; planEdited(); }),
          timeBox('Target (RTO), if any', s.rto, put('rto'))
        ]),
        textBox('Where it is restored from', s.backup, put('backup'), { max: 200, hint: 'Backup, spare or installer, and where it is' }),
        textBox('Restart steps', s.steps, put('steps'), { area: true, max: L.long }),
        textBox('Proof it works, from a user\'s side', s.proof, put('proof'), { max: 200, hint: 'e.g. A test email arrives and a reply gets out' }),
        acts([
          confirmButton('del-' + s.id, 'Remove', 'Yes, remove ' + name(s), function () {
            state.plan.systems = state.plan.systems.filter(function (x) { return x !== s; });
            state.plan.systems.forEach(function (x) { x.deps = x.deps.filter(function (y) { return y !== s.id; }); });
            persist(); render('add-system');
          })
        ])
      ])
    ]);
    return d;
  }

  function addSystem() {
    if (state.plan.systems.length >= L.systems) { say('A plan can hold up to ' + L.systems + ' systems.'); return; }
    var s = E.blankSystem();
    state.plan.systems.push(s); openSys[s.id] = true; persist(); render('name-' + s.id);
  }

  function downtimeSystems() {
    try { return embedded || isExample ? [] : S.fromDowntime(localStorage.getItem(S.DOWNTIME_KEY), state.plan.systems); } catch (e) { return []; }
  }

  function planView() {
    var p = state.plan, found = downtimeSystems();
    if (!p.systems.length) {
      return h('div', { class: 'rr-card rr-empty' }, [
        h('h2', null, 'Start with what everything else relies on'),
        h('p', null, 'Usually that\'s the network, then storage, then the servers that sit on them. Add each system, say what it needs first, and the restart order works itself out.'),
        acts([
          button('Add the first system', addSystem, { primary: true, id: 'add-system' }),
          embedded ? null : h('a', { class: 'btn btn-secondary btn-small', href: '?example' }, 'See an example'),
          found.length ? button('Bring in ' + E.plural(found.length, 'system', 'systems') + ' from the Downtime Calculator', bringIn) : null,
          button('Import a backup', importFile)
        ])
      ]);
    }
    function bringIn() {
      var add = downtimeSystems().slice(0, L.systems - state.plan.systems.length);
      state.plan.systems = state.plan.systems.concat(add); persist(); render('add-system');
      say('Added ' + E.plural(add.length, 'system', 'systems') + ' with the recovery targets you agreed there.');
    }
    var left = h('div', null, [
      h('section', { class: 'rr-card' }, [
        h('h2', null, 'Systems'),
        h('p', { class: 'rr-hint' }, 'Open a system to say what it needs, how long it takes and how you know it works.'),
        h('div', null, p.systems.map(systemEditor)),
        acts([
          button('Add a system', addSystem, { primary: true, id: 'add-system' }),
          found.length ? button('Bring in ' + found.length + ' from the Downtime Calculator', bringIn) : null
        ])
      ]),
      h('section', { class: 'rr-card' }, [
        h('h2', null, 'About this plan'),
        textBox('Plan name', p.name, function (v) { p.name = v; persist(); }, { hint: 'e.g. Head office recovery plan' }),
        textBox('Who leads a recovery', p.lead, function (v) { p.lead = v; persist(); }),
        textBox('Where the passwords are kept (never the passwords)', p.creds, function (v) { p.creds = v; persist(); }, { max: 200 })
      ])
    ]);
    return h('div', { class: 'rr-grid' }, [left, h('div', { id: 'order' })]);
  }

  function drawOrder() {
    var box = $('order'), p = state.plan;
    if (!box) return;
    var o = E.order(p.systems), card = h('section', { class: 'rr-card' }, h('h2', null, 'Restart order'));
    box.textContent = '';
    if (o.cycle) {
      card.appendChild(h('p', { class: 'rr-bad', role: 'alert' }, 'These systems each wait for the other, so there is no order that works: ' + o.cycle.join(' → ') + ' → ' + o.cycle[0] + '. Untick one of those links.'));
    } else {
      card.appendChild(h('div', { class: 'rr-stats' }, [
        h('div', null, [h('b', null, E.duration(o.parallel)), 'at best, with enough people']),
        h('div', null, [h('b', null, E.duration(o.serial)), 'with one person'])
      ]));
      var scale = p.systems.reduce(function (m, s) { return s.rto.mins <= o.parallel * 1.5 ? Math.max(m, s.rto.mins) : m; }, o.parallel) || 1;
      o.waves.forEach(function (ids, w) {
        ids.forEach(function (id) {
          var s = E.find(p.systems, id), late = E.lateBy(s, o), pct = function (n) { return (n / scale * 100).toFixed(2) + '%'; };
          card.appendChild(h('div', { class: 'rr-step' }, [
            h('div', { class: 'nm' }, [name(s), h('small', null, 'Step ' + (w + 1) + (s.owner ? ', ' + s.owner : ''))]),
            h('div', { class: 'rr-track', 'aria-hidden': 'true' }, [
              h('i', { class: late ? 'late' : false, style: 'left:' + pct(o.start[id]) + ';width:' + pct(s.mins.mins) }),
              s.rto.mins && s.rto.mins <= scale ? h('u', { style: 'left:' + pct(s.rto.mins) }) : null
            ]),
            h('div', { class: 'end' }, [
              'Back in ' + E.duration(o.finish[id]),
              s.rto.mins ? h('div', { class: late ? 'rr-bad' : 'rr-good' }, late ? E.duration(late) + ' over target' : 'Within target') : null
            ])
          ]));
        });
      });
      card.appendChild(h('p', { class: 'rr-key' }, 'Bars show when each restore can start and finish. The black line is its target (RTO).'));
      var worst = p.systems.filter(function (s) { return E.lateBy(s, o); }).sort(function (a, b) { return E.lateBy(b, o) - E.lateBy(a, o); })[0];
      if (worst) {
        var path = E.chain(p.systems, o, worst.id), slow = path.slice().sort(function (a, b) { return b.mins.mins - a.mins.mins; })[0];
        card.appendChild(h('p', { style: 'margin-top:12px;font-size:14.5px' }, [
          h('strong', null, name(worst) + ' can\'t meet its target. '),
          'It waits for ' + (path.length > 1 ? path.slice(0, -1).map(name).join(', then ') : 'nothing, but takes too long itself') + '. The longest single step is ' + name(slow) + ' at ' + E.duration(slow.mins.mins) + ', so start there, or agree a target you can keep.'
        ]));
      }
    }
    box.appendChild(card);

    var gaps = E.readiness(p.systems, state.history, Date.now());
    box.appendChild(h('section', { class: 'rr-card' }, [
      h('h2', null, gaps.length ? E.plural(gaps.length, 'gap', 'gaps') + ' to close' : 'No gaps found in the plan'),
      gaps.length ? h('ul', { class: 'rr-gaps' }, gaps.map(function (g) { return h('li', null, [h('strong', null, g.name + '. '), g.text]); }))
        : h('p', { class: 'rr-hint' }, 'Every system has an owner, a source, a proof check and a recovery in the past 12 months. Keep it that way: rehearse again when something changes.')
    ]));

    var stale = state.copySig && state.copySig !== S.signature(p);
    box.appendChild(h('section', { class: 'rr-card' }, [
      h('h2', null, 'Keep a copy the outage can\'t reach'),
      h('p', { class: 'rr-hint' }, 'If this plan is only on the systems it recovers, you won\'t have it when you need it.'),
      stale ? h('p', { class: 'rr-bad', style: 'font-size:14px' }, 'The plan has changed since you last saved an emergency copy.') : null,
      acts([
        button('Print the pack', function () { window.print(); }, { primary: true }),
        embedded ? null : button('Save an emergency copy', saveCopy),
        button('Back up', backUp), button('Import', importFile)
      ])
    ]));
  }

  // ---------- backup and the emergency copy ----------
  function backUp() { download('recovery-runbook-' + ymd(Date.now()) + '.json', S.toJSON(state), 'application/json'); say('Backup saved to your downloads.'); }

  function importFile() {
    var inp = h('input', { type: 'file', accept: '.json,application/json', on: { change: function () {
      if (!inp.files[0]) return;
      inp.files[0].text().then(function (t) {
        var next = S.fromJSON(t);
        if (state.plan.systems.length && !window.confirm('Replace the plan and past runs here with the ones in that file?')) return;
        state = next; openSys = {}; persist(); view = state.run ? 'run' : 'plan'; render(); say('Backup imported.');
      }).catch(function (e) { say(e.message); });
    } } });
    inp.click();
  }

  // One HTML file with the styles, scripts and plan inside it, so it opens from a USB stick with no connection.
  function saveCopy() {
    function get(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.text(); }); }
    Promise.all(['./', '../shared/style.css', 'rr.css', '../shared/main.js', 'rr-engine.js', 'rr-store.js', 'rr.js'].map(get)).then(function (f) {
      var doc = new DOMParser().parseFromString(f[0], 'text/html');
      doc.querySelectorAll('script, link').forEach(function (n) { n.remove(); });
      doc.querySelectorAll('a[href]').forEach(function (a) { a.setAttribute('href', new URL(a.getAttribute('href'), location.href).href); });
      var robots = doc.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex'; doc.head.appendChild(robots);
      f.slice(1, 3).forEach(function (css) { var s = doc.createElement('style'); s.textContent = css; doc.head.appendChild(s); });
      var data = doc.createElement('script');
      data.type = 'application/json'; data.id = 'rr-embedded';
      data.textContent = JSON.stringify({ id: E.uid('c'), savedAt: Date.now(), state: { version: 1, plan: state.plan, run: null, history: state.history, copySig: '' } }).replace(/</g, '\\u003c');
      doc.body.appendChild(data);
      f.slice(3).forEach(function (js) { var s = doc.createElement('script'); s.textContent = js; doc.body.appendChild(s); });
      download('recovery-runbook-emergency-copy-' + ymd(Date.now()) + '.html', '<!doctype html>\n' + doc.documentElement.outerHTML, 'text/html');
      state.copySig = S.signature(state.plan); persist(); drawOrder();
      say('Emergency copy saved to your downloads. Move it to a laptop or USB stick, and open it once to check it.');
    }).catch(function () { say('The emergency copy could not be made. Check your connection and try again.'); });
  }

  // ---------- run ----------
  var setup = { rehearsal: true, kind: 'power', failedId: '', failedAt: '' };

  function setupView() {
    var p = state.plan, o = E.order(p.systems);
    if (!p.systems.length || o.cycle) {
      return h('div', { class: 'rr-card rr-empty' }, [
        h('h2', null, o.cycle ? 'Fix the restart order first' : 'Add your systems first'),
        h('p', null, o.cycle ? 'Two or more systems are waiting for each other.' : 'There\'s nothing to recover until the plan has at least one system in it.'),
        acts([button('Go to the plan', function () { go('plan'); }, { primary: true })])
      ]);
    }
    if (!E.find(p.systems, setup.failedId)) setup.failedId = p.systems[0].id;
    function pick(label, group, value, on) {
      return h('label', { class: 'rr-check' }, [h('input', { type: 'radio', name: group, id: 'pick-' + group + '-' + value, checked: on, on: { change: function () {
        if (group === 'mode') setup.rehearsal = value === 'rehearsal'; else setup.kind = value;
        render('pick-' + group + '-' + value);
      } } }), label]);
    }
    var when = h('input', { type: 'datetime-local', max: localStamp(Date.now()), on: { input: function () { setup.failedAt = when.value; } } });
    when.value = setup.failedAt || localStamp(Date.now());
    var ids = E.scope(p.systems, setup.kind, setup.failedId), err = h('p', { class: 'rr-error', role: 'alert', hidden: true });
    return h('section', { class: 'rr-card', style: 'max-width:680px' }, [
      h('h2', null, 'Start a run'),
      h('p', { class: 'rr-hint' }, 'A rehearsal works exactly like the real thing. It\'s marked as a rehearsal throughout, and its times can go back into the plan.'),
      h('div', { class: 'rr-field', role: 'radiogroup', 'aria-label': 'Rehearsal or real' }, [
        pick('Rehearsal', 'mode', 'rehearsal', setup.rehearsal), pick('Real incident', 'mode', 'real', !setup.rehearsal)
      ]),
      h('div', { class: 'rr-field', role: 'radiogroup', 'aria-label': 'What failed' }, [h('span', { class: 'rr-lbl' }, 'What failed')].concat(Object.keys(E.KINDS).map(function (k) {
        return pick(E.KINDS[k].label, 'kind', k, setup.kind === k);
      }))),
      setup.kind === 'power' ? null : field('Which system', h('select', { id: 'pick-failed', on: { change: function () { setup.failedId = this.value; render('pick-failed'); } } }, p.systems.map(function (s) {
        return h('option', { value: s.id, selected: s.id === setup.failedId }, name(s));
      }))),
      field('When it failed (recovery targets count from here)', when),
      h('p', { style: 'margin-top:14px;font-size:14.5px' }, [h('strong', null, E.plural(ids.length, 'system', 'systems') + ' to bring back: '), p.systems.filter(function (s) { return ids.indexOf(s.id) >= 0; }).map(name).join(', ') + '.']),
      err,
      acts([button(setup.rehearsal ? 'Start the rehearsal' : 'Start the recovery', function () {
        var now = Date.now(), at = when.value ? new Date(when.value).getTime() : NaN;
        if (!(at > 0) || at > now) { err.textContent = 'Enter when it failed. It can\'t be in the future.'; err.hidden = false; when.focus(); return; }
        state.run = E.newRun(p.systems, { kind: setup.kind, rehearsal: setup.rehearsal, failedId: setup.failedId, failedAt: at, now: now });
        setup.failedAt = ''; persist(); render('run-title');
      }, { primary: true })])
    ]);
  }

  function runRow(run, s) {
    var st = E.stage(run, s.id), wait = E.blockers(run, s.id), waiting = st === 'waiting' && wait.length > 0;
    var label = { waiting: 'Start restore', started: 'Restored', restored: 'Proved working' }[st];
    var words = { waiting: waiting ? 'Waiting for ' + wait.map(name).join(', ') : 'Ready to start', started: 'Restoring since ' + E.stamp(run.marks[s.id].started), restored: 'Restored. Now prove it works', proved: 'Proved working at ' + E.stamp(run.marks[s.id].proved) }[st];
    function move(reason) {
      try { E.advance(run, s.id, Date.now(), reason); } catch (e) { say(e.message); return; }
      overriding = ''; persist();
      var next = run.systems.filter(function (x) { return E.stage(run, x.id) !== 'proved'; })[0];
      render(E.stage(run, s.id) === 'proved' ? (next ? 'go-' + next.id : 'finish') : 'go-' + s.id);
    }
    var info = [h('h3', null, name(s)), h('p', null, words + (s.rto.mins && st !== 'proved' ? '. ' : ''))];
    if (s.rto.mins && st !== 'proved') info[1].appendChild(h('span', { 'data-rto': String(run.failedAt + s.rto.mins * 60000) }));
    if (st !== 'proved' && !waiting) {
      if (s.owner) info.push(h('p', null, [h('strong', null, 'Who: '), s.owner]));
      if (st !== 'restored') {
        if (s.backup) info.push(h('p', null, [h('strong', null, 'Restore from: '), s.backup]));
        if (s.steps) info.push(h('p', null, [h('strong', null, 'Steps: '), s.steps]));
      }
      if (s.proof) info.push(h('p', null, [h('strong', null, 'Proof: '), s.proof]));
    }
    var row = h('div', { class: 'rr-runrow ' + st }, [
      h('div', null, info),
      acts([
        st === 'waiting' ? null : button('Undo', function () { E.undo(run, s.id, Date.now()); persist(); render('go-' + s.id); }, { aria: 'Undo the last step for ' + name(s), id: st === 'proved' ? 'go-' + s.id : null }),
        st === 'proved' ? null : waiting ? button('Start early', function () { overriding = s.id; render('why'); }, { aria: 'Start ' + name(s) + ' early', id: 'go-' + s.id })
          : button(label, function () { move(); }, { primary: true, aria: label + ': ' + name(s), id: 'go-' + s.id })
      ])
    ]);
    if (waiting && overriding === s.id) {
      var why = h('input', { type: 'text', id: 'why', maxlength: '200' });
      row.appendChild(h('div', { class: 'why' }, [
        field('Why start before ' + wait.map(name).join(' and ') + '? This goes in the report.', why),
        button('Start anyway', function () { move(why.value || ' '); }, { primary: true }),
        button('Cancel', function () { overriding = ''; render('go-' + s.id); })
      ]));
    }
    return row;
  }

  function logList(run, limit) {
    var items = E.timeline(run);
    if (limit) items = items.reverse().slice(0, limit);
    return h('ol', { class: 'rr-log' }, items.map(function (x) {
      return h('li', { class: x.type }, [h('time', null, new Date(x.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })), h('span', null, x.text)]);
    }));
  }

  function runView() {
    var run = state.run;
    if (!run) return setupView();
    var o = E.order(run.systems), rep = E.report(run), all = rep.proved === run.systems.length;
    var left = run.checks.filter(function (c) { return !c; }).length;
    var sorted = run.systems.slice().sort(function (a, b) { return o.wave[a.id] - o.wave[b.id]; });
    var note = h('input', { type: 'text', id: 'note', maxlength: '400', placeholder: 'e.g. Supplier called, engineer due at 11:00', on: { keydown: function (e) { if (e.key === 'Enter') addNote(); } } });
    function addNote() { if (!note.value.trim()) return; E.log(run, Date.now(), 'note', note.value.trim()); persist(); render('note'); }
    function close() { E.finish(run, Date.now()); state.history.unshift(run); state.history = state.history.slice(0, L.history); reportId = run.id; state.run = null; persist(); go('reports'); }
    return h('div', null, [
      h('div', { class: 'rr-banner' + (run.rehearsal ? ' rehearsal' : '') }, [
        h('div', null, [
          h('h2', { id: 'run-title', tabindex: '-1' }, (run.rehearsal ? 'Rehearsal: ' : '') + E.KINDS[run.kind].label.toLowerCase().replace(/^./, function (c) { return run.rehearsal ? c : c.toUpperCase(); })),
          h('p', null, rep.proved + ' of ' + run.systems.length + ' proved working. Failed ' + E.stamp(run.failedAt) + '.')
        ]),
        h('div', null, [h('div', { class: 'clock', id: 'clock' }), h('p', null, 'since it failed')])
      ]),
      h('section', { class: 'rr-card' }, [
        h('h2', null, 'Before you touch anything'),
        left ? h('p', { class: 'rr-bad', style: 'font-size:14px' }, E.plural(left, 'check', 'checks') + ' still to make.') : h('p', { class: 'rr-good', style: 'font-size:14px' }, 'All checked.'),
        h('div', null, E.KINDS[run.kind].checks.map(function (c, i) {
          var b = h('input', { type: 'checkbox', id: 'check-' + i, checked: !!run.checks[i], on: { change: function () { E.tickCheck(run, i, b.checked, Date.now()); persist(); render('check-' + i); } } });
          return h('label', { class: 'rr-check' }, [b, c]);
        }))
      ]),
      h('section', { class: 'rr-card' }, [h('h2', null, 'Bring them back in this order')].concat(sorted.map(function (s) { return runRow(run, s); }))),
      h('section', { class: 'rr-card' }, [
        h('h2', null, 'Timeline'),
        h('div', { style: 'display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end' }, [field('Add a note', note), button('Add', addNote)]),
        logList(run, 12)
      ]),
      acts([
        all ? button('Close and write the report', close, { primary: true, id: 'finish' })
          : confirmButton('close', 'Close early', 'Yes, close with ' + (run.systems.length - rep.proved) + ' not proved', close),
        confirmButton('drop', 'Discard this run', 'Yes, discard it with no report', function () { state.run = null; persist(); render('pick-mode-rehearsal'); })
      ])
    ]);
  }

  function tick() {
    var c = $('clock'), run = state.run;
    if (!c || !run) return;
    var now = Date.now();
    c.textContent = clock(now - run.failedAt);
    document.querySelectorAll('[data-rto]').forEach(function (n) {
      var ms = +n.getAttribute('data-rto') - now;
      n.className = ms < 0 ? 'rr-bad' : '';
      n.textContent = ms < 0 ? 'Target missed by ' + E.duration(Math.max(1, -ms / 60000)) : E.duration(ms / 60000) + ' left to its target';
    });
  }

  // ---------- reports ----------
  function reportBody(run) {
    var r = E.report(run), planned = E.duration(r.planned);
    return [
      h('p', null, E.KINDS[run.kind].label + (run.failedId ? ' on ' + name(E.find(run.systems, run.failedId)) : '') + ', ' + E.stamp(run.failedAt) + '. Recovery began ' + E.stamp(run.startedAt) + '.'),
      h('div', { class: 'rr-stats' }, [
        h('div', null, [h('b', null, r.total === null ? r.proved + ' of ' + r.rows.length : E.duration(r.total)), r.total === null ? 'systems proved working' : 'to get everything working (planned: ' + planned + ' at best)']),
        r.targets ? h('div', null, [h('b', null, (r.targets - r.missed) + ' of ' + r.targets), 'recovery targets met']) : null,
        r.overrides ? h('div', null, [h('b', null, String(r.overrides)), 'started out of order']) : null,
        r.unchecked ? h('div', null, [h('b', null, String(r.unchecked)), 'safety checks not ticked']) : null
      ]),
      h('div', { class: 'rr-tablewrap' }, h('table', { class: 'rr-t' }, [
        h('thead', null, h('tr', null, ['System', 'Planned', 'Took', 'Back after', 'Target'].map(function (t) { return h('th', { scope: 'col' }, t); }))),
        h('tbody', null, r.rows.map(function (x) {
          return h('tr', null, [
            h('td', null, x.name), h('td', null, E.duration(x.expected)),
            h('td', { class: x.actual > x.expected ? 'rr-bad' : false }, x.actual === null ? 'Not finished' : E.duration(x.actual)),
            h('td', null, x.back === null ? 'Not proved' : E.duration(x.back)),
            h('td', { class: x.met === null ? false : x.met ? 'rr-good' : 'rr-bad' }, x.met === null ? 'None set' : E.duration(x.rto) + (x.met ? ', met' : ', missed'))
          ]);
        }))
      ]))
    ];
  }

  function reportsView() {
    var list = state.history, run = list.filter(function (r) { return r.id === reportId; })[0] || list[0];
    if (!run) {
      return h('div', { class: 'rr-card rr-empty' }, [
        h('h2', null, 'No reports yet'),
        h('p', null, 'Every rehearsal and real recovery leaves one here, with the timings and the timeline already written up.'),
        acts([button('Start a rehearsal', function () { go('run'); }, { primary: true })])
      ]);
    }
    reportId = run.id;
    return h('div', null, [
      list.length > 1 ? h('div', { style: 'max-width:420px;margin-bottom:16px' }, field('Report', h('select', { id: 'report-pick', on: { change: function () { reportId = this.value; render('report-pick'); } } }, list.map(function (r) {
        return h('option', { value: r.id, selected: r === run }, (r.rehearsal ? 'Rehearsal' : 'Incident') + ', ' + E.KINDS[r.kind].label.toLowerCase() + ', ' + E.stamp(r.failedAt));
      })))) : null,
      h('section', { class: 'rr-card' }, [h('h2', null, run.rehearsal ? 'Rehearsal report' : 'Incident report')].concat(reportBody(run), [
        textBox('Data lost', run.dataLost, function (v) { run.dataLost = v; persist(); }, { area: true, max: L.long, hint: 'What was lost, from when to when' }),
        textBox('What we\'ll change (follow-up actions, with a name against each)', run.actions, function (v) { run.actions = v; persist(); }, { area: true, max: L.long }),
        acts([
          button('Print', function () { window.print(); }, { primary: true }),
          button('Copy as text', function () {
            navigator.clipboard.writeText(E.reportText(run, state.plan)).then(function () { say('Report copied.'); }, function () { say('This browser would not copy it. Use Print instead.'); });
          }),
          button('Use these times in the plan', function () {
            var n = E.applyMeasured(state.plan.systems, run); persist();
            say(n ? 'Updated the restore time for ' + E.plural(n, 'system', 'systems') + '. Check the restart order.' : 'The plan already uses these times.');
          }),
          confirmButton('delrep', 'Delete', 'Yes, delete this report', function () { state.history = list.filter(function (r) { return r !== run; }); persist(); render(); })
        ])
      ])),
      h('section', { class: 'rr-card' }, [h('h2', null, 'Timeline'), logList(run)])
    ]);
  }

  // ---------- paper ----------
  function drawPack() {
    var p = state.plan, o = E.order(p.systems), box = $('print');
    box.textContent = '';
    box.appendChild(h('h1', null, p.name || 'Recovery plan'));
    box.appendChild(h('p', null, 'Printed ' + E.stamp(Date.now()) + (p.lead ? '. Led by: ' + p.lead : '') + (p.creds ? '\nPasswords are kept: ' + p.creds : '')));
    if (o.cycle) { box.appendChild(h('p', null, 'No restart order yet: ' + o.cycle.join(', ') + ' depend on each other.')); return; }
    box.appendChild(h('p', null, 'At best ' + E.duration(o.parallel) + ' with enough people, ' + E.duration(o.serial) + ' with one.'));
    Object.keys(E.KINDS).forEach(function (k) {
      box.appendChild(h('h2', null, E.KINDS[k].label + ': before you touch anything'));
      box.appendChild(h('ul', { class: 'box' }, E.KINDS[k].checks.map(function (c) { return h('li', null, c); })));
    });
    box.appendChild(h('h2', null, 'Bring systems back in this order'));
    o.waves.forEach(function (ids, w) {
      ids.forEach(function (id) {
        var s = E.find(p.systems, id);
        function line(label, v) { return v ? h('p', null, [h('strong', null, label + ': '), v]) : null; }
        box.appendChild(h('div', { class: 'sys' }, [
          h('h3', null, 'Step ' + (w + 1) + ': ' + name(s)),
          h('p', null, 'Restore time ' + E.duration(s.mins.mins) + (s.rto.mins ? '. Target ' + E.duration(s.rto.mins) + ' from the failure' : '') + '.'),
          line('Who', s.owner), line('Needs first', s.deps.map(function (d) { return name(E.find(p.systems, d)); }).join(', ')),
          line('Restore from', s.backup), line('Steps', s.steps), line('Proof', s.proof),
          h('div', { class: 'times' }, ['Started', 'Restored', 'Proved'].map(function (t) { return h('span', null, t); }))
        ]));
      });
    });
  }

  function drawReport(run) {
    var box = $('print');
    box.textContent = '';
    [h('h1', null, (run.rehearsal ? 'Rehearsal report' : 'Incident report') + (state.plan.name ? ': ' + state.plan.name : ''))].concat(reportBody(run), [
      h('h2', null, 'Data lost'), h('p', null, run.dataLost || 'Not recorded.'),
      h('h2', null, 'Follow-up actions'), h('p', null, run.actions || 'None recorded.'),
      h('h2', null, 'Timeline'), logList(run)
    ]).forEach(function (n) { box.appendChild(n); });
  }

  // ---------- drawing ----------
  function go(v) { view = v; confirming = ''; overriding = ''; render('tab-' + v); }

  function render(focus) {
    if (confirming && focus !== 'b-' + confirming) confirming = '';
    var tabs = $('tabs'), box = $('view');
    tabs.textContent = ''; box.textContent = '';
    [['plan', 'Plan'], ['run', state.run ? 'Run (in progress)' : 'Run'], ['reports', 'Reports' + (state.history.length ? ' (' + state.history.length + ')' : '')]].forEach(function (t) {
      tabs.appendChild(h('button', { type: 'button', id: 'tab-' + t[0], 'aria-current': view === t[0] ? 'page' : false, on: { click: function () { go(t[0]); } } }, t[1]));
    });
    box.appendChild({ plan: planView, run: runView, reports: reportsView }[view]());
    if (view === 'plan') drawOrder();
    tick();
    var el = focus && $(focus);
    if (el) el.focus();
  }

  var noteBox = $('mode-note');
  if (isExample) {
    noteBox.hidden = false;
    noteBox.appendChild(document.createTextNode('This is an example with made-up systems. Change anything you like: nothing here is saved. '));
    noteBox.appendChild(h('a', { href: './' }, 'Start your own plan'));
  } else if (embedded) {
    noteBox.hidden = false;
    noteBox.textContent = 'Emergency copy saved ' + E.stamp(pack.savedAt) + '. It works with no connection. To move a run back to your main plan, use Back up here and Import there.';
  }
  render();
  setInterval(tick, 1000);
  // Drawn just before printing, so Ctrl+P works as well as the buttons: the report being viewed, otherwise the plan.
  window.addEventListener('beforeprint', function () {
    var run = view === 'reports' && state.history.filter(function (r) { return r.id === reportId; })[0];
    if (run) drawReport(run); else drawPack();
  });
})();
