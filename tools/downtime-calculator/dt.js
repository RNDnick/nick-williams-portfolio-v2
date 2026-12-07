// Downtime Cost and RTO/RPO Calculator: the page. Sums live in dt-engine.js, storage in dt-store.js.
// Everything a user types is put on the page with textContent or as an element value, never as HTML.
(function () {
  'use strict';

  var E = window.DowntimeEngine, S = window.DowntimeStore, L = E.LIMITS;
  var $ = function (id) { return document.getElementById(id); };
  var FACTOR = { min: 1, h: 60, d: 1440 };
  var UNITS = [['min', 'minutes'], ['h', 'hours'], ['d', 'days']];
  var seq = 0;

  // ---------- small helpers ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(dt) { return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()); }
  var today = ymd(new Date());
  var state = S.load();

  function h(tag, attrs, text) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function numText(n) { return String(Math.round(n * 100) / 100); }
  function longDate(s) {
    var p = String(s).split('-');
    if (p.length !== 3) return s;
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function current() { return state.cases.filter(function (c) { return c.id === state.current; })[0] || null; }
  function persist() {
    var ok = S.save(state), box = $('save-error');
    if (box) box.hidden = ok;
  }
  function changed() {
    persist(); renderSheet();
    var c = current(), sel = $('case-select');
    if (c && sel && sel.selectedIndex >= 0) sel.options[sel.selectedIndex].textContent = c.name || 'Untitled system';
  }

  // ---------- fields ----------
  function labelFor(id, text, srOnly) { return h('label', { for: id, class: srOnly ? 'dt-sr' : false }, text); }
  function errorBox(id) { return h('p', { class: 'dt-error', id: id, role: 'alert', hidden: true }); }
  function setError(inp, err, msg) {
    err.textContent = msg || ''; err.hidden = !msg;
    if (msg) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid');
  }

  function textField(labelText, value, onGood, opts) {
    opts = opts || {};
    var id = 'dt-f' + (++seq), wrap = h('div', { class: 'dt-field' });
    var inp = h('input', { type: 'text', id: id, maxlength: String(L.text), autocomplete: 'off', placeholder: opts.placeholder || false, 'data-fk': opts.fk || false });
    inp.value = value || '';
    inp.addEventListener('input', function () { onGood(inp.value.slice(0, L.text)); });
    wrap.appendChild(labelFor(id, labelText, opts.srOnly)); wrap.appendChild(inp);
    return wrap;
  }

  function moneyField(labelText, value, onGood, opts) {
    opts = opts || {};
    var id = 'dt-f' + (++seq), eid = id + '-e', wrap = h('div', { class: 'dt-field' });
    var inp = h('input', { type: 'text', id: id, inputmode: 'decimal', autocomplete: 'off', placeholder: '0', 'aria-describedby': eid, disabled: !!opts.disabled, 'data-fk': opts.fk || false });
    inp.value = value ? numText(value) : '';
    var err = errorBox(eid);
    inp.addEventListener('input', function () {
      var v = E.parseAmount(inp.value);
      if (v === null) { setError(inp, err, 'Enter an amount in pounds, such as 1500 or 1,500.50: no negatives and no more than two decimal places.'); return; }
      setError(inp, err, ''); onGood(v);
    });
    wrap.appendChild(labelFor(id, labelText, opts.srOnly)); wrap.appendChild(inp); wrap.appendChild(err);
    return wrap;
  }

  function timeField(labelText, t, onGood) {
    var id = 'dt-f' + (++seq), eid = id + '-e', wrap = h('div', { class: 'dt-field' }), row = h('div', { class: 'dt-time' });
    var inp = h('input', { type: 'text', id: id, inputmode: 'decimal', autocomplete: 'off', 'aria-describedby': eid });
    inp.value = numText(t.mins / FACTOR[t.unit]);
    var sel = h('select', { 'aria-label': labelText + ' unit' });
    UNITS.forEach(function (u) { var o = h('option', { value: u[0] }, u[1]); if (u[0] === t.unit) o.selected = true; sel.appendChild(o); });
    var err = errorBox(eid);
    function update() {
      var v = E.parseTime(inp.value, sel.value);
      if (v === null) { setError(inp, err, 'Enter a number of ' + sel.options[sel.selectedIndex].text + ', no negatives, up to two decimal places and no more than 365 days.'); return; }
      setError(inp, err, ''); onGood(v);
    }
    inp.addEventListener('input', update); sel.addEventListener('change', update);
    row.appendChild(inp); row.appendChild(sel);
    wrap.appendChild(labelFor(id, labelText)); wrap.appendChild(row); wrap.appendChild(err);
    return wrap;
  }

  function dateField(labelText, value, onGood) {
    var id = 'dt-f' + (++seq), wrap = h('div', { class: 'dt-field' });
    var inp = h('input', { type: 'date', id: id });
    inp.value = value || '';
    inp.addEventListener('input', function () { if (/^\d{4}-\d{2}-\d{2}$/.test(inp.value)) onGood(inp.value); });
    wrap.appendChild(labelFor(id, labelText)); wrap.appendChild(inp);
    return wrap;
  }

  function selectField(labelText, choices, value, onGood) {
    var id = 'dt-f' + (++seq), wrap = h('div', { class: 'dt-field' }), sel = h('select', { id: id });
    choices.forEach(function (ch) { var o = h('option', { value: ch[0] }, ch[1]); if (ch[0] === value) o.selected = true; sel.appendChild(o); });
    sel.addEventListener('change', function () { onGood(sel.value); });
    wrap.appendChild(labelFor(id, labelText)); wrap.appendChild(sel);
    return wrap;
  }

  function card(title, hint) {
    var s = h('section', { class: 'dt-card' });
    s.appendChild(h('h2', null, title));
    if (hint) s.appendChild(h('p', { class: 'dt-hint' }, hint));
    return s;
  }
  function focusKey(key) {
    if (!key) return;
    var els = Array.prototype.slice.call(document.querySelectorAll('#inputs [data-fk]'));
    var el = els.filter(function (x) { return x.getAttribute('data-fk') === key; })[0];
    if (el) el.focus();
  }

  // ---------- inputs ----------
  function linesCard(c, key, title, hint, noun) {
    var sec = card(title, hint);
    c[key].forEach(function (line, i) {
      var row = h('div', { class: 'dt-row' }), name = noun + ' ' + (i + 1);
      row.appendChild(textField(name + ' description', line.label, function (v) { line.label = v; changed(); }, { srOnly: true, placeholder: 'What is lost', fk: key + ':' + i }));
      row.appendChild(moneyField(name + ' amount in pounds', line.amount, function (v) { line.amount = v; changed(); }, { srOnly: true }));
      var rm = h('button', { type: 'button', class: 'dt-x', 'aria-label': 'Remove ' + name }, '×');
      rm.addEventListener('click', function () { c[key].splice(i, 1); persist(); buildInputs(key + ':add'); renderSheet(); });
      row.appendChild(rm);
      sec.appendChild(row);
    });
    var add = h('button', { type: 'button', class: 'btn btn-secondary btn-small', 'data-fk': key + ':add' }, 'Add a line');
    if (c[key].length >= L.lines) { add.disabled = true; add.title = 'Up to ' + L.lines + ' lines'; }
    add.addEventListener('click', function () { c[key].push({ label: '', amount: 0 }); persist(); buildInputs(key + ':' + (c[key].length - 1)); renderSheet(); });
    sec.appendChild(add);
    return sec;
  }

  function optionsCard(c) {
    var sec = card('Options', 'What the spend buys. The first is today, with no extra spend. Add the options you are weighing up, each with what it costs a year and the recovery it would deliver.');
    c.options.forEach(function (o, i) {
      var box = h('div', { class: 'dt-opt' }), head = h('div', { class: 'dt-opt-head' });
      head.appendChild(textField(i === 0 ? 'Today (the current setup)' : 'Option ' + (i + 1) + ' name', o.name, function (v) { o.name = v; changed(); }, { fk: 'options:' + i }));
      if (i > 0) {
        var rm = h('button', { type: 'button', class: 'dt-x', 'aria-label': 'Remove option ' + (i + 1) }, '×');
        rm.addEventListener('click', function () {
          c.options.splice(i, 1);
          if (i < c.chosen) c.chosen--; else if (i === c.chosen) c.chosen = 0;
          persist(); buildInputs('options:add'); renderSheet();
        });
        head.appendChild(rm);
      } else head.appendChild(h('span'));
      box.appendChild(head);
      box.appendChild(h('div', { style: 'margin-top:8px' }));
      box.lastChild.appendChild(i === 0
        ? moneyField('Extra spend a year (none: this is today)', 0, function () {}, { disabled: true })
        : moneyField('Extra spend a year (£)', o.spend, function (v) { o.spend = v; changed(); }));
      var pair = h('div', { class: 'dt-pair' });
      pair.appendChild(timeField('Back in (RTO)', o.rto, function (v) { o.rto = v; changed(); }));
      pair.appendChild(timeField('Data lost (RPO)', o.rpo, function (v) { o.rpo = v; changed(); }));
      box.appendChild(pair);
      sec.appendChild(box);
    });
    var add = h('button', { type: 'button', class: 'btn btn-secondary btn-small', 'data-fk': 'options:add', style: 'margin-top:14px' }, 'Add an option');
    if (c.options.length >= L.options) { add.disabled = true; add.title = 'Up to ' + L.options + ' options'; }
    add.addEventListener('click', function () {
      c.options.push({ name: 'New option', spend: 0, rto: { mins: c.options[0].rto.mins, unit: c.options[0].rto.unit }, rpo: { mins: c.options[0].rpo.mins, unit: c.options[0].rpo.unit } });
      persist(); buildInputs('options:' + (c.options.length - 1)); renderSheet();
    });
    sec.appendChild(add);
    return sec;
  }

  function buildInputs(focus) {
    var c = current(), box = $('inputs');
    box.innerHTML = '';
    if (!c) return;

    var sys = card('The system');
    sys.appendChild(textField('System', c.name, function (v) { c.name = v; changed(); }, { fk: 'name' }));
    var pair = h('div', { class: 'dt-pair' });
    pair.appendChild(textField('Prepared by', c.prepared, function (v) { c.prepared = v; changed(); }));
    pair.appendChild(dateField('Date', c.date, function (v) { c.date = v; changed(); }));
    sys.appendChild(pair);
    box.appendChild(sys);

    box.appendChild(linesCard(c, 'hourly', 'What an hour of downtime costs', 'Things lost for every hour the system is down, in pounds per hour: lost sales, staff who can\'t work, and so on.', 'Hourly cost'));
    box.appendChild(linesCard(c, 'oneOff', 'Costs that hit once per outage', 'Recovery effort, penalties, credits: they land however long it lasts, in pounds.', 'One-off cost'));

    var risk = card('Data and risk');
    var rp = h('div', { class: 'dt-pair' });
    rp.appendChild(moneyField('Cost of each hour of data lost (£)', c.dataHour, function (v) { c.dataHour = v; changed(); }));
    rp.appendChild(selectField('Risk of a serious outage', Object.keys(E.RISK).map(function (k) { return [k, E.RISK[k].label + ' (' + E.RISK[k].text + ')']; }), c.risk, function (v) { c.risk = v; changed(); }));
    risk.appendChild(rp);
    risk.appendChild(h('p', { class: 'dt-hint', style: 'margin-top:8px' }, 'Data lost is the re-keying and rework. The rating becomes a yearly likelihood so the sheet can show a cost per year.'));
    box.appendChild(risk);

    var dl = card('Must be back by', 'The longest the business can live without it. Leave it at 0 for no deadline. Missing it costs more.');
    dl.appendChild(timeField('Back within', c.deadline, function (v) { c.deadline = v; changed(); }));
    var dp = h('div', { class: 'dt-pair' });
    dp.appendChild(moneyField('Extra cost if missed (£)', c.missOnce, function (v) { c.missOnce = v; changed(); }));
    dp.appendChild(moneyField('Plus each hour late (£)', c.missPerHour, function (v) { c.missPerHour = v; changed(); }));
    dl.appendChild(dp);
    dl.appendChild(h('p', { class: 'dt-hint', style: 'margin-top:8px' }, 'Think contract penalties, a regulator, a customer walking away.'));
    box.appendChild(dl);

    box.appendChild(optionsCard(c));
    focusKey(focus);
  }

  // ---------- the sheet ----------
  function stat(big, small) {
    var s = h('div', { class: 'dt-stat' });
    s.appendChild(h('b', null, big)); s.appendChild(h('span', null, small));
    return s;
  }
  function li(lead, text, cls) {
    var n = h('li', cls ? { class: cls } : null);
    n.appendChild(h('strong', null, lead + ' '));
    n.appendChild(document.createTextNode(text));
    return n;
  }

  function renderSheet() {
    var c = current(), box = $('sheet');
    box.innerHTML = '';
    if (!c) return;
    var calc = E.calcCase(c), t = calc.rows[0], risk = E.RISK[c.risk] || E.RISK.medium, a = E.agreement(c, calc);

    box.appendChild(h('h2', null, c.name + ': downtime risk and agreed recovery'));
    box.appendChild(h('p', { class: 'dt-sub' }, (c.prepared ? 'Prepared by ' + c.prepared + ', ' : 'Prepared ') + longDate(c.date)));

    var big = h('div', { class: 'dt-big' });
    big.appendChild(stat(E.formatMoney(calc.hourlyTotal), 'every hour it is down'));
    big.appendChild(stat(E.formatMoney(t.perOutage), 'per serious outage today (' + E.formatDuration(t.rtoMins) + ' to recover, ' + E.formatDuration(t.rpoMins) + ' of data lost' + (t.missCost ? ', ' + E.formatMoney(t.missCost) + ' of it for missing the deadline' : '') + ')'));
    big.appendChild(stat(E.formatMoney(t.annual), 'expected cost a year at ' + risk.label.toLowerCase() + ' risk (' + risk.text + ')'));
    box.appendChild(big);

    if (calc.deadlineMins > 0) {
      var p = h('p', { class: 'dt-deadline' });
      p.appendChild(h('strong', null, 'Must be back within ' + E.formatDuration(calc.deadlineMins) + '.'));
      if (c.missOnce || c.missPerHour) p.appendChild(document.createTextNode(' Missing that costs a further ' + E.formatMoney(c.missOnce) + ', plus ' + E.formatMoney(c.missPerHour) + ' for every hour late.'));
      box.appendChild(p);
    }

    var max = Math.max.apply(null, calc.rows.map(function (r) { return r.annual; })) || 1;
    var table = h('table', { class: 'dt-t' });
    table.appendChild(h('caption', { class: 'dt-sr' }, 'Recovery options compared'));
    var head = h('tr');
    [['Option', ''], ['Extra spend a year', 'n'], ['Back in (RTO)', 'n'], ['Data lost (RPO)', 'n'], ['Exposure a year', 'n'], ['Net benefit', 'n']].forEach(function (col) {
      head.appendChild(h('th', { scope: 'col', class: col[1] || false }, col[0]));
    });
    var thead = h('thead'); thead.appendChild(head); table.appendChild(thead);
    var tbody = h('tbody');
    calc.rows.forEach(function (r) {
      var tr = h('tr', { class: r.index === calc.chosen ? 'dt-chosen' : false });
      var name = h('td'); name.appendChild(h('div', null, r.name));
      if (r.index === calc.chosen) name.appendChild(h('div', { class: 'dt-agreedtag' }, 'Agreed option'));
      var bar = h('div', { class: 'dt-bar' }); bar.appendChild(h('i', { style: 'width:' + Math.round(r.annual / max * 100) + '%' })); name.appendChild(bar);
      tr.appendChild(name);
      tr.appendChild(h('td', { class: 'n' }, E.formatMoney(r.spend)));
      var rto = h('td', { class: 'n' }); rto.appendChild(h('div', null, E.formatDuration(r.rtoMins)));
      if (r.meetsDeadline !== null) rto.appendChild(h('div', { class: 'dt-flag ' + (r.meetsDeadline ? 'dt-good' : 'dt-bad') }, r.meetsDeadline ? '✓ meets deadline' : '✗ ' + E.formatDuration(r.lateMins) + ' late'));
      tr.appendChild(rto);
      tr.appendChild(h('td', { class: 'n' }, E.formatDuration(r.rpoMins)));
      tr.appendChild(h('td', { class: 'n' }, E.formatMoney(r.annual)));
      tr.appendChild(r.net === null ? h('td', { class: 'n' }, 'baseline') : h('td', { class: 'n ' + (r.net >= 0 ? 'dt-good' : 'dt-bad') }, (r.net >= 0 ? '+' : '') + E.formatMoney(r.net)));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    var tw = h('div', { class: 'dt-tablewrap' }); tw.appendChild(table); box.appendChild(tw);
    box.appendChild(h('p', { class: 'dt-sub' }, 'Net benefit is the exposure avoided compared with today, minus the extra spend. The red bars compare yearly exposure.'));

    var pick = h('div', { class: 'dt-pick no-print' }), pid = 'dt-pick';
    pick.appendChild(labelFor(pid, 'Option being agreed'));
    var sel = h('select', { id: pid });
    calc.rows.forEach(function (r) { var o = h('option', { value: String(r.index) }, r.name); if (r.index === calc.chosen) o.selected = true; sel.appendChild(o); });
    sel.addEventListener('change', function () { c.chosen = +sel.value; changed(); var again = $(pid); if (again) again.focus(); });
    pick.appendChild(sel); box.appendChild(pick);

    var panel = h('div', { class: 'dt-agree' });
    panel.appendChild(h('h3', null, a.heading));
    var ul = h('ul');
    ul.appendChild(li('Recovery:', a.recovery, a.missed ? 'dt-bad' : ''));
    ul.appendChild(li('Data:', a.data));
    ul.appendChild(li('What still hurts:', a.remaining));
    if (a.warning) ul.appendChild(li('Note:', a.warning, 'dt-bad'));
    panel.appendChild(ul);
    panel.appendChild(h('p', { class: 'dt-agree-note' }, 'To get more cover than this, the spend has to go up. To spend less, accept slower recovery or more lost data.'));
    var sign = h('div', { class: 'dt-sign' });
    sign.appendChild(h('div', null, 'Agreed by (name and role)')); sign.appendChild(h('div', null, 'Date'));
    panel.appendChild(sign);
    box.appendChild(panel);

    box.appendChild(h('p', { class: 'dt-foot' }, 'Figures are estimates supplied when this page was prepared. Recovery times and data-loss limits are only met if the recovery is tested.'));
  }

  // ---------- saved systems, backup and copy ----------
  var statusTimer = null;
  function say(msg) {
    var s = $('dt-status');
    if (!s) return;
    s.textContent = msg;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () { s.textContent = ''; }, 4000);
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function download(name, content, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: type }));
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  var bar = { select: null, btns: {} };
  function barButton(key, label, handler, primary) {
    var b = h('button', { type: 'button', class: 'btn btn-small ' + (primary ? 'btn-primary' : 'btn-secondary'), id: 'bar-' + key }, label);
    b.addEventListener('click', handler);
    bar.btns[key] = b;
    return b;
  }
  function buildBar() {
    var box = $('case-bar'), pick = h('div', { class: 'dt-casepick' });
    pick.appendChild(h('label', { for: 'case-select' }, 'Saved system'));
    bar.select = h('select', { id: 'case-select' });
    bar.select.addEventListener('change', function () { state.current = bar.select.value; persist(); renderAll(); });
    pick.appendChild(bar.select);
    box.appendChild(pick);
    var acts = h('div', { class: 'dt-caseacts' });
    acts.appendChild(barButton('new', 'New', newSystem));
    acts.appendChild(barButton('dup', 'Duplicate', duplicateSystem));
    acts.appendChild(barButton('rename', 'Rename', renameSystem));
    acts.appendChild(barButton('delete', 'Delete', deleteSystem));
    acts.appendChild(barButton('backup', 'Back up', backUp));
    acts.appendChild(barButton('import', 'Import', function () { $('import-file').click(); }));
    acts.appendChild(barButton('copy', 'Copy as text', copyText));
    acts.appendChild(barButton('print', 'Print the business case', function () { window.print(); }, true));
    var file = h('input', { type: 'file', id: 'import-file', accept: '.json,application/json', hidden: true, 'aria-label': 'Choose a backup file to import' });
    file.addEventListener('change', importFile);
    acts.appendChild(file);
    box.appendChild(acts);
    box.appendChild(h('p', { class: 'dt-status', id: 'dt-status', role: 'status', 'aria-live': 'polite' }));
  }
  function renderBar() {
    var sel = bar.select, c = current();
    sel.innerHTML = '';
    state.cases.forEach(function (x) { var o = h('option', { value: x.id }, x.name || 'Untitled system'); if (c && x.id === c.id) o.selected = true; sel.appendChild(o); });
    sel.disabled = !c;
    ['dup', 'rename', 'delete', 'backup', 'copy', 'print'].forEach(function (k) { bar.btns[k].disabled = !c; });
    bar.btns.backup.disabled = !state.cases.length;
  }

  function renderAll() {
    renderBar();
    var c = current();
    $('workspace').hidden = !c;
    $('empty').hidden = !!c;
    if (c) { buildInputs(); renderSheet(); }
  }
  function add(c, focus) {
    state.cases.push(c); state.current = c.id; persist(); renderAll();
    if (focus === 'name') focusKey('name'); else if (bar.select && !bar.select.disabled) bar.select.focus();
  }
  function newSystem() { add(E.blankCase(today), 'name'); }
  function openExample() { add(E.exampleCase(today), 'name'); }
  function duplicateSystem() {
    var c = current(); if (!c) return;
    var raw = JSON.parse(JSON.stringify(c));
    raw.id = S.uid('c'); raw.name = (c.name + ' (copy)').slice(0, L.text);
    add(S.cleanCase(raw, today), 'bar');
  }
  function renameSystem() {
    var c = current(); if (!c) return;
    var v = window.prompt('New name for ' + c.name + ':', c.name);
    if (v && v.trim()) { c.name = v.trim().slice(0, L.text); persist(); renderAll(); bar.select.focus(); }
  }
  function deleteSystem() {
    var c = current(); if (!c) return;
    if (!window.confirm('Delete ' + c.name + '? This can\'t be undone.')) return;
    var i = state.cases.indexOf(c);
    state.cases.splice(i, 1);
    state.current = state.cases.length ? state.cases[Math.min(i, state.cases.length - 1)].id : '';
    persist(); renderAll();
    if (state.cases.length) bar.select.focus(); else $('empty-new').focus();
  }
  function backUp() { download('downtime-backup-' + today + '.json', S.toJSON(state), 'application/json'); say('Backup downloaded.'); }
  function importFile(ev) {
    var f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      var next;
      try { next = S.fromJSON(String(reader.result)); } catch (e) { window.alert(e.message); return; }
      if (state.cases.length && !window.confirm('Replace the ' + plural(state.cases.length, 'saved system', 'saved systems') + ' with the ' + plural(next.cases.length, 'system', 'systems') + ' in this file?')) return;
      state = next; persist(); renderAll(); say('Imported ' + plural(next.cases.length, 'system', 'systems') + '.');
    };
    reader.readAsText(f);
  }
  function copyText() {
    var c = current(); if (!c) return;
    var text = E.toText(c, E.calcCase(c));
    function fallback() {
      var ta = h('textarea', { 'aria-hidden': 'true', style: 'position:fixed;left:-9999px;top:0' });
      ta.value = text; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      say(ok ? 'Copied to the clipboard.' : 'Could not copy. Select the figures on the sheet instead.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { say('Copied to the clipboard.'); }, fallback);
    else fallback();
  }
  $('empty-new').addEventListener('click', newSystem);
  $('empty-example').addEventListener('click', openExample);

  // Test hook.
  window.DowntimePage = {
    state: function () { return state; },
    setState: function (s) { state = s; renderAll(); },
    render: renderAll
  };

  buildBar();
  renderAll();
})();
