// Drivers' Hours Rota Planner: UI. Rules live in hp-engine.js, storage in hp-store.js.
(function () {
  'use strict';

  var E = window.HoursPlannerEngine, S = window.HoursPlannerStore, L = E.LIMITS;
  var isExample = /[?&]example\b/.test(location.search);
  var today = ymd(new Date());
  var state = isExample ? S.exampleState(today) : S.load();
  var view = { start: E.weekStart(today), weeks: 1 };
  var editing = null; // { driver, date } while the cell editor is open
  var $ = function (id) { return document.getElementById(id); };

  // ---------- small helpers ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(dt) { return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()); }
  function toDate(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function dayLabel(s) { return toDate(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function shortDate(s) { return toDate(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
  function hm(mins) { var h = Math.floor(mins / 60), m = mins % 60; return h + 'h ' + pad(m) + 'm'; }
  function hrs(mins) { return (Math.round(mins / 6) / 10) + 'h'; }
  function h(tag, attrs, text) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function persist() {
    if (isExample) return;
    var ok = S.save(state), box = $('save-error');
    if (box) box.hidden = ok;
  }
  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function dates() { var out = []; for (var i = 0; i < view.weeks * 7; i++) out.push(E.addDays(view.start, i)); return out; }
  function shiftsOf(driverId) { return state.shifts.filter(function (s) { return s.driver === driverId; }); }
  function shiftOn(driverId, date) { return state.shifts.filter(function (s) { return s.driver === driverId && s.date === date; })[0] || null; }
  function isOff(driverId, date) { return state.offs.indexOf(driverId + '|' + date) !== -1; }
  function nameOf(driverId) { var d = state.drivers.filter(function (x) { return x.id === driverId; })[0]; return d ? d.name : ''; }

  // Analyse every driver once per render.
  function analyseAll() {
    var out = {};
    state.drivers.forEach(function (d) {
      var shifts = shiftsOf(d.id), res = E.analyse(shifts), byShift = {};
      res.flags.forEach(function (f) { (byShift[f.shiftId] = byShift[f.shiftId] || []).push(f); });
      out[d.id] = { shifts: shifts, res: res, byShift: byShift };
    });
    return out;
  }

  function severityOf(flags) {
    if (!flags || !flags.length) return '';
    return flags.some(function (f) { return f.severity === 'breach'; }) ? 'breach' : 'warn';
  }

  // ---------- grid ----------
  function renderGrid(info) {
    var wrap = $('grid-wrap');
    wrap.innerHTML = '';
    if (!state.drivers.length) {
      var p = h('p', { class: 'hp-empty' });
      p.appendChild(document.createTextNode('No drivers yet. Add your first driver below to start a rota, or '));
      p.appendChild(h('a', { href: '?example' }, 'look at an example'));
      p.appendChild(document.createTextNode('.'));
      wrap.appendChild(p);
      return;
    }
    var days = dates(), weekStarts = [];
    for (var w = 0; w < view.weeks; w++) weekStarts.push(E.addDays(view.start, w * 7));

    var table = h('table', { class: 'hp-grid' });
    var head = h('tr');
    head.appendChild(h('th', { class: 'hp-th-driver', scope: 'col' }, 'Driver'));
    days.forEach(function (d) {
      var th = h('th', { scope: 'col', class: 'hp-th-day' + (d === today ? ' hp-today' : '') }, dayLabel(d));
      head.appendChild(th);
    });
    weekStarts.forEach(function (ws, i) { head.appendChild(h('th', { scope: 'col', class: 'hp-th-total' }, (view.weeks > 1 ? 'Week ' + (i + 1) : 'Week') + ' / 56h')); });
    head.appendChild(h('th', { scope: 'col', class: 'hp-th-total' }, 'Fortnight / 90h'));
    var thead = h('thead'); thead.appendChild(head); table.appendChild(thead);

    var tbody = h('tbody');
    state.drivers.forEach(function (drv) {
      var inf = info[drv.id], tr = h('tr');
      var th = h('th', { scope: 'row', class: 'hp-td-driver' });
      th.appendChild(h('span', { class: 'hp-name' }, drv.name));
      var r = E.rolling(inf.shifts, today);
      th.appendChild(h('span', { class: 'hp-rolling', title: 'Driving in the 7, 14 and 28 days up to today. History only: no legal limit applies to these figures.' }, '7d ' + hrs(r.d7) + ' · 14d ' + hrs(r.d14) + ' · 28d ' + hrs(r.d28)));
      inf.res.runs.forEach(function (run) {
        if (run.firstDate > days[days.length - 1] || run.lastDate < days[0]) return;
        var due = new Date(run.dueMs);
        th.appendChild(h('span', { class: 'hp-due', title: 'A weekly rest of at least 24 hours has to start by this time, six days after the first shift of this run of work.' },
          'Weekly rest due by ' + dayLabel(ymd(due)) + ' ' + pad(due.getHours()) + ':' + pad(due.getMinutes())));
      });
      if (E.noHistory(inf.shifts, today)) th.appendChild(h('span', { class: 'hp-nohist' }, 'No hours entered in the last 14 days, so totals assume none worked.'));
      tr.appendChild(th);

      days.forEach(function (d) { tr.appendChild(cell(drv, d, inf)); });

      weekStarts.forEach(function (ws) {
        var v = E.weekView(inf.shifts, ws), cls = v.weekMins > L.week ? 'hp-breach' : (v.weekMins > L.week - L.headroom ? 'hp-warn' : '');
        var td = h('td', { class: 'hp-td-total ' + cls });
        td.appendChild(h('strong', null, hm(v.weekMins)));
        if (cls) td.appendChild(h('span', { class: 'hp-tag' }, cls === 'hp-breach' ? 'Over' : 'Near'));
        tr.appendChild(td);
      });
      var lastWs = weekStarts[weekStarts.length - 1], fv = E.weekView(inf.shifts, lastWs);
      var fcls = fv.fortnightMins > L.fortnight ? 'hp-breach' : (fv.fortnightMins > L.fortnight - L.headroom ? 'hp-warn' : '');
      var ftd = h('td', { class: 'hp-td-total ' + fcls });
      ftd.appendChild(h('strong', null, hm(fv.fortnightMins)));
      if (fcls) ftd.appendChild(h('span', { class: 'hp-tag' }, fcls === 'hp-breach' ? 'Over' : 'Near'));
      tr.appendChild(ftd);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function cell(drv, date, inf) {
    var td = h('td', { class: 'hp-td-day' + (date === today ? ' hp-today' : '') });
    var s = shiftOn(drv.id, date), btn = h('button', { type: 'button', class: 'hp-cell', 'data-driver': drv.id, 'data-date': date });
    var label = drv.name + ', ' + dayLabel(date) + ': ';
    if (s) {
      var flags = inf.byShift[s.id] || [], sev = severityOf(flags);
      var nextDay = s.end <= s.start;
      btn.className += ' hp-has' + (sev ? ' hp-' + sev : '');
      // The range never splits; in print the "+1" may drop to its own line so a two-week grid fits the page.
      var tm = h('span', { class: 'hp-time' });
      tm.appendChild(h('span', { class: 'hp-clock' }, s.start + '–' + s.end));
      if (nextDay) tm.appendChild(document.createTextNode(' +1'));
      btn.appendChild(tm);
      btn.appendChild(h('span', { class: 'hp-drive' }, hm(s.drivingMins) + ' driving'));
      if (sev) btn.appendChild(h('span', { class: 'hp-tag' }, sev === 'breach' ? 'Breach' : 'Check'));
      label += s.start + ' to ' + s.end + ', ' + hm(s.drivingMins) + ' driving' + (sev ? (sev === 'breach' ? '. Breaks a rule' : '. Warning') : '');
      if (flags.length) btn.title = flags.map(function (f) { return (f.severity === 'breach' ? 'Breach: ' : 'Warning: ') + f.message; }).join('\n');
      else if (s.note) btn.title = s.note;
    } else if (isOff(drv.id, date)) {
      btn.className += ' hp-offcell';
      btn.appendChild(h('span', { class: 'hp-time' }, 'OFF'));
      label += 'off';
    } else {
      btn.className += ' hp-blank';
      btn.appendChild(h('span', { class: 'hp-plus', 'aria-hidden': 'true' }, '+'));
      label += 'blank (counts as rest). Add a shift';
    }
    btn.setAttribute('aria-label', label);
    td.appendChild(btn);
    return td;
  }

  // ---------- problems ----------
  function renderProblems(info) {
    var box = $('problems'), days = dates(), first = days[0], last = days[days.length - 1], count = 0;
    box.innerHTML = '';
    state.drivers.forEach(function (drv) {
      var inf = info[drv.id], items = [];
      inf.res.flags.forEach(function (f) {
        var s = inf.shifts.filter(function (x) { return x.id === f.shiftId; })[0];
        if (s && s.date >= first && s.date <= last) items.push({ f: f, s: s });
      });
      if (!items.length) return;
      items.sort(function (a, b) { return (a.f.severity === b.f.severity ? (a.s.date < b.s.date ? -1 : 1) : (a.f.severity === 'breach' ? -1 : 1)); });
      var sec = h('div', { class: 'hp-prob-driver' });
      sec.appendChild(h('h3', null, drv.name));
      var ul = h('ul');
      items.forEach(function (it) {
        count++;
        var li = h('li', { class: 'hp-prob hp-prob-' + it.f.severity });
        li.appendChild(h('strong', null, (it.f.severity === 'breach' ? 'Breach' : 'Warning') + ' · ' + dayLabel(it.s.date) + ': '));
        li.appendChild(document.createTextNode(it.f.message));
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      box.appendChild(sec);
    });
    if (!count) box.appendChild(h('p', { class: 'hp-none' }, state.drivers.length ? 'No problems in this period.' : 'Add drivers and shifts to see checks here.'));
  }

  // ---------- drivers panel ----------
  function renderDrivers() {
    var ul = $('driver-list');
    ul.innerHTML = '';
    state.drivers.forEach(function (d, i) {
      var li = h('li');
      li.appendChild(h('span', { class: 'hp-driver-name' }, d.name));
      [['up', '↑', -1], ['down', '↓', 1]].forEach(function (mv) {
        var b = h('button', { type: 'button', class: 'btn btn-secondary btn-small', 'data-move': d.id + ':' + mv[0], 'aria-label': 'Move ' + d.name + ' ' + mv[0] }, mv[1]);
        var to = i + mv[2];
        if (to < 0 || to >= state.drivers.length) b.disabled = true;
        else b.addEventListener('click', function () {
          state.drivers.splice(i, 1); state.drivers.splice(to, 0, d);
          persist(); render();
          // The list was rebuilt, so put the keyboard focus back on the same driver's button.
          // (Compared in code rather than in a selector, because imported ids can hold any characters.)
          var btns = Array.prototype.slice.call(ul.querySelectorAll('[data-move]')).filter(function (x) { return !x.disabled; });
          var same = btns.filter(function (x) { return x.getAttribute('data-move') === d.id + ':' + mv[0]; })[0]
            || btns.filter(function (x) { return x.getAttribute('data-move').indexOf(d.id + ':') === 0; })[0];
          if (same) same.focus();
        });
        li.appendChild(b);
      });
      var rn =h('button', { type: 'button', class: 'btn btn-secondary btn-small' }, 'Rename');
      rn.setAttribute('aria-label', 'Rename ' + d.name);
      rn.addEventListener('click', function () {
        var v = window.prompt('New name for ' + d.name + ':', d.name);
        if (v && v.trim()) { d.name = v.trim().slice(0, 80); persist(); render(); }
      });
      var rm = h('button', { type: 'button', class: 'btn btn-secondary btn-small hp-danger' }, 'Remove');
      rm.setAttribute('aria-label', 'Remove ' + d.name);
      rm.addEventListener('click', function () {
        var n = shiftsOf(d.id).length;
        if (!window.confirm('Remove ' + d.name + ' and their ' + n + ' shift' + (n === 1 ? '' : 's') + '? This can\'t be undone.')) return;
        state.drivers = state.drivers.filter(function (x) { return x.id !== d.id; });
        state.shifts = state.shifts.filter(function (s) { return s.driver !== d.id; });
        state.offs = state.offs.filter(function (o) { return o.indexOf(d.id + '|') !== 0; });
        persist(); render();
      });
      li.appendChild(rn); li.appendChild(rm);
      ul.appendChild(li);
    });
  }

  // ---------- toolbar ----------
  function renderToolbar() {
    var days = dates();
    $('range-label').textContent = shortDate(days[0]) + ' – ' + shortDate(days[days.length - 1]) + ' ' + toDate(days[days.length - 1]).getFullYear();
    $('print-title').textContent = 'Driver rota: ' + $('range-label').textContent;
    document.querySelectorAll('.hp-seg-btn').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-weeks') === view.weeks)); });
    $('example-banner').hidden = !isExample;
  }

  function render() {
    var info = analyseAll();
    renderToolbar(); renderGrid(info); renderProblems(info); renderDrivers(); renderFree();
  }

  // ---------- cell editor ----------
  var dlg = $('cell-dialog');
  function showError(msg) { var e = $('cell-error'); e.textContent = msg || ''; e.hidden = !msg; }

  function openEditor(driverId, date) {
    editing = { driver: driverId, date: date };
    var s = shiftOn(driverId, date);
    $('cell-title').textContent = nameOf(driverId) + ' — ' + dayLabel(date);
    $('cell-start').value = s ? s.start : '06:00';
    $('cell-end').value = s ? s.end : '15:00';
    $('cell-hours').value = s ? Math.floor(s.drivingMins / 60) : 8;
    $('cell-mins').value = s ? s.drivingMins % 60 : 0;
    $('cell-note').value = s ? s.note : '';
    $('cell-remove').hidden = !(s || isOff(driverId, date));
    showError('');
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    $('cell-start').focus();
  }
  function closeEditor() {
    var was = editing;
    editing = null;
    if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open');
    if (was) focusCell(was.driver, was.date);
  }
  // The grid is rebuilt after every change, so put the keyboard focus back on the cell that was being edited.
  // (Compared in code rather than in a selector, because imported ids can hold any characters.)
  function focusCell(driverId, date) {
    var cells = Array.prototype.slice.call(document.querySelectorAll('.hp-cell'));
    var b = cells.filter(function (c) { return c.getAttribute('data-driver') === driverId && c.getAttribute('data-date') === date; })[0];
    if (b) b.focus();
  }

  function clearDay(driverId, date) {
    state.shifts = state.shifts.filter(function (s) { return !(s.driver === driverId && s.date === date); });
    state.offs = state.offs.filter(function (o) { return o !== driverId + '|' + date; });
  }

  // Shared check for the editor and the helper. Returns { ok, error, fields: { start, end, drivingMins } }.
  function checkFields(start, end, hoursVal, minsVal) {
    var mins = E.parseMinutes(hoursVal, minsVal);
    if (!start || !end) return { ok: false, error: 'Enter a start and an end time.' };
    if (mins === null) return { ok: false, error: 'Driving time must be whole hours (0 to 24) and whole minutes (0 to 59).' };
    if (start === end) return { ok: false, error: 'The start and end can\'t be the same time.' };
    var sm = +start.slice(0, 2) * 60 + +start.slice(3), em = +end.slice(0, 2) * 60 + +end.slice(3);
    var span = em > sm ? em - sm : em + 1440 - sm;
    if (mins > span) return { ok: false, error: 'Driving time can\'t be longer than the shift.' };
    return { ok: true, fields: { start: start, end: end, drivingMins: mins } };
  }

  function readEditor() {
    var r = checkFields($('cell-start').value, $('cell-end').value, $('cell-hours').value, $('cell-mins').value);
    if (!r.ok) return r;
    r.shift = { start: r.fields.start, end: r.fields.end, drivingMins: r.fields.drivingMins, note: $('cell-note').value.trim().slice(0, 200) };
    return r;
  }

  // ---------- who's free ----------
  var STATUS_TEXT = { ok: 'Can take it', warn: 'Can take it, with a warning', no: 'Can\'t take it' };

  function whoIsFree(date, start, end, mins) { return E.whoIsFree(state, today, date, start, end, mins); }

  function renderFree() {
    var list = $('free-results'), err = $('free-error');
    list.innerHTML = '';
    var date = $('free-date').value;
    var r = checkFields($('free-start').value, $('free-end').value, $('free-hours').value, $('free-mins').value);
    if (!date) r = { ok: false, error: 'Choose a date.' };
    err.textContent = r.ok ? '' : r.error; err.hidden = r.ok;
    if (!r.ok) return;
    if (!state.drivers.length) { list.appendChild(h('li', { class: 'hp-none' }, 'Add drivers first, then this shows who could take the shift.')); return; }
    whoIsFree(date, r.fields.start, r.fields.end, r.fields.drivingMins).forEach(function (res) {
      var li = h('li', { class: 'hp-free-row hp-free-' + res.status });
      var top = h('div', { class: 'hp-free-top' });
      top.appendChild(h('strong', { class: 'hp-free-name' }, nameOf(res.driverId)));
      top.appendChild(h('span', { class: 'hp-free-badge' }, STATUS_TEXT[res.status]));
      if (res.status !== 'no') {
        var btn = h('button', { type: 'button', class: 'btn btn-secondary btn-small' }, 'Assign');
        btn.setAttribute('aria-label', 'Assign this shift to ' + nameOf(res.driverId));
        btn.addEventListener('click', function () {
          if (res.hasShift && !window.confirm(nameOf(res.driverId) + ' already has a shift on ' + dayLabel(date) + '. Replace it?')) return;
          if (res.hasOff && !window.confirm(nameOf(res.driverId) + ' is marked OFF on ' + dayLabel(date) + '. Replace the OFF with this shift?')) return;
          view.start = E.weekStart(date) < view.start || E.weekStart(date) >= E.addDays(view.start, 7 * view.weeks) ? E.weekStart(date) : view.start;
          placeShift(res.driverId, date, { start: r.fields.start, end: r.fields.end, drivingMins: r.fields.drivingMins, note: '' });
        });
        top.appendChild(btn);
      }
      li.appendChild(top);
      res.details.forEach(function (d) {
        var about = d.onNewShift ? 'The shift you\'re planning' : 'Their existing shift on ' + dayLabel(d.date);
        li.appendChild(h('div', { class: 'hp-free-why' }, about + ': ' + d.message));
      });
      if (res.hasShift) li.appendChild(h('div', { class: 'hp-free-why' }, 'Already has a shift that day; assigning would replace it.'));
      if (res.hasOff) li.appendChild(h('div', { class: 'hp-free-why' }, 'Marked OFF that day; assigning would replace the OFF.'));
      if (res.noHistory) li.appendChild(h('div', { class: 'hp-nohist' }, 'No hours entered in the last 14 days, so this assumes none worked.'));
      list.appendChild(li);
    });
  }
  $('free-date').value = today;
  $('free-form').addEventListener('input', renderFree);
  $('free-form').addEventListener('submit', function (ev) { ev.preventDefault(); });

  // ---------- per-driver print sheets ----------
  function buildSheets() {
    var box = $('sheets'), days = dates();
    box.innerHTML = '';
    var period = $('range-label').textContent;
    state.drivers.forEach(function (d) {
      var sec = h('section', { class: 'hp-sheet' });
      sec.appendChild(h('h2', null, d.name));
      sec.appendChild(h('p', { class: 'hp-sheet-period' }, 'Rota for ' + period));
      var t = h('table', { class: 'hp-sheet-table' }), head = h('tr');
      ['Date', 'Start', 'End', 'Driving', 'Note'].forEach(function (c) { head.appendChild(h('th', { scope: 'col' }, c)); });
      t.appendChild(head);
      days.forEach(function (date) {
        var s = shiftOn(d.id, date), tr = h('tr');
        if (s) {
          [dayLabel(date), s.start, s.end + (s.end <= s.start ? ' (next day)' : ''), hm(s.drivingMins), s.note].forEach(function (c) { tr.appendChild(h('td', null, c)); });
        } else {
          tr.appendChild(h('td', null, dayLabel(date)));
          tr.appendChild(h('td', { colspan: '4', class: 'hp-sheet-rest' }, isOff(d.id, date) ? 'OFF' : 'Rest day'));
        }
        t.appendChild(tr);
      });
      sec.appendChild(t);
      sec.appendChild(h('p', { class: 'hp-sheet-foot' }, 'A planning aid, not a legal record. Always follow your tachograph, company guidance and the law.'));
      box.appendChild(sec);
    });
  }
  $('sheets-btn').addEventListener('click', function () {
    if (!state.drivers.length) { window.alert('Add a driver first.'); return; }
    buildSheets();
    document.body.classList.add('hp-printing-sheets');
    window.print();
  });
  window.addEventListener('afterprint', function () { document.body.classList.remove('hp-printing-sheets'); $('sheets').innerHTML = ''; });

  function placeShift(driverId, date, fields) {
    var old = shiftOn(driverId, date), id = old ? old.id : S.uid('s');
    clearDay(driverId, date);
    state.shifts.push({ id: id, driver: driverId, date: date, start: fields.start, end: fields.end, drivingMins: fields.drivingMins, note: fields.note || '' });
    persist(); render();
  }

  $('cell-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var r = readEditor();
    if (!r.ok) { showError(r.error); return; }
    placeShift(editing.driver, editing.date, r.shift);
    closeEditor();
  });
  $('cell-off').addEventListener('click', function () {
    clearDay(editing.driver, editing.date);
    state.offs.push(editing.driver + '|' + editing.date);
    persist(); render(); closeEditor();
  });
  $('cell-remove').addEventListener('click', function () { clearDay(editing.driver, editing.date); persist(); render(); closeEditor(); });
  $('cell-cancel').addEventListener('click', closeEditor);
  dlg.addEventListener('cancel', function () { var was = editing; editing = null; if (was) setTimeout(function () { focusCell(was.driver, was.date); }, 0); });

  $('grid-wrap').addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('.hp-cell') : null;
    if (b) openEditor(b.getAttribute('data-driver'), b.getAttribute('data-date'));
  });

  // ---------- toolbar actions ----------
  $('prev-btn').addEventListener('click', function () { view.start = E.addDays(view.start, -7 * view.weeks); render(); });
  $('next-btn').addEventListener('click', function () { view.start = E.addDays(view.start, 7 * view.weeks); render(); });
  $('today-btn').addEventListener('click', function () { view.start = E.weekStart(today); render(); });
  document.querySelectorAll('.hp-seg-btn').forEach(function (b) {
    b.addEventListener('click', function () { view.weeks = +b.getAttribute('data-weeks'); render(); });
  });

  $('copy-week-btn').addEventListener('click', function () {
    var src = view.start, dst = E.addDays(src, 7), srcDays = [], dstDays = [], i;
    for (i = 0; i < 7; i++) { srcDays.push(E.addDays(src, i)); dstDays.push(E.addDays(dst, i)); }
    var copy = state.shifts.filter(function (s) { return srcDays.indexOf(s.date) !== -1; });
    var copyOffs = state.offs.filter(function (o) { return srcDays.indexOf(o.slice(o.indexOf('|') + 1)) !== -1; });
    if (!copy.length && !copyOffs.length) { window.alert('There is nothing to copy: the first week on screen has no shifts.'); return; }
    var existing = state.shifts.filter(function (s) { return dstDays.indexOf(s.date) !== -1; }).length;
    var existingOffs = state.offs.filter(function (o) { return dstDays.indexOf(o.slice(o.indexOf('|') + 1)) !== -1; }).length;
    if (existing || existingOffs) {
      var have = [];
      if (existing) have.push(existing + ' shift' + (existing === 1 ? '' : 's'));
      if (existingOffs) have.push(existingOffs + ' OFF day' + (existingOffs === 1 ? '' : 's'));
      if (!window.confirm('The following week already has ' + have.join(' and ') + '. Replace ' + (existing + existingOffs === 1 ? 'it' : 'them') + ' with a copy of this week?')) return;
    }
    state.shifts = state.shifts.filter(function (s) { return dstDays.indexOf(s.date) === -1; });
    state.offs = state.offs.filter(function (o) { return dstDays.indexOf(o.slice(o.indexOf('|') + 1)) === -1; });
    copy.forEach(function (s) {
      state.shifts.push({ id: S.uid('s'), driver: s.driver, date: E.addDays(s.date, 7), start: s.start, end: s.end, drivingMins: s.drivingMins, note: s.note });
    });
    copyOffs.forEach(function (o) { var k = o.indexOf('|'); state.offs.push(o.slice(0, k) + '|' + E.addDays(o.slice(k + 1), 7)); });
    persist(); render();
  });

  $('print-btn').addEventListener('click', function () { document.body.classList.remove('hp-printing-sheets'); window.print(); });

  $('csv-btn').addEventListener('click', function () {
    var days = dates();
    download('rota-' + days[0] + '.csv', '﻿' + S.toCSV(state, days[0], days[days.length - 1]), 'text/csv;charset=utf-8');
  });
  $('backup-btn').addEventListener('click', function () { download('hours-planner-backup-' + today + '.json', S.toJSON(state), 'application/json'); });
  $('import-btn').addEventListener('click', function () { $('import-file').click(); });
  $('import-file').addEventListener('change', function (ev) {
    var f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      var next;
      try { next = S.fromJSON(String(reader.result)); } catch (e) { window.alert(e.message); return; }
      // In example mode the rota on screen is only a demo; what an import would overwrite is the rota saved in this browser.
      var existing = isExample ? S.load() : state;
      var incoming = next.drivers.length + ' driver' + (next.drivers.length === 1 ? '' : 's') + ' and ' + next.shifts.length + ' shift' + (next.shifts.length === 1 ? '' : 's') + ' in this file';
      if ((existing.drivers.length || existing.shifts.length) && !window.confirm(
        (isExample ? 'This replaces the rota saved in this browser (not the example on screen), which has ' + existing.drivers.length + ' driver' + (existing.drivers.length === 1 ? '' : 's') + ' and ' + existing.shifts.length + ' shift' + (existing.shifts.length === 1 ? '' : 's') + ', with the ' : 'Replace the current rota with the ') + incoming + '?')) return;
      state = next;
      if (isExample) { isExample = false; history.replaceState(null, '', location.pathname); }
      persist(); render();
    };
    reader.readAsText(f);
  });

  $('add-driver-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var input = $('new-driver'), name = input.value.trim();
    if (!name) return;
    state.drivers.push({ id: S.uid('d'), name: name.slice(0, 80) });
    input.value = '';
    persist(); render();
  });

  // Test hook, and the extension point the who's-free helper uses.
  window.HoursPlanner = {
    state: function () { return state; },
    setState: function (s) { state = s; render(); },
    render: render,
    whoIsFree: whoIsFree,
    _internal: { shiftsOf: shiftsOf, shiftOn: shiftOn, nameOf: nameOf, placeShift: placeShift, dayLabel: dayLabel, hm: hm, today: function () { return today; }, openEditor: openEditor }
  };

  render();
})();
