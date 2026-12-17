// Patch Planner page: tick list, results, refresh, copy and print.
(function () {
  'use strict';

  var E = window.PatchEngine, KEY = 'nw-patch-planner-v1';
  var $ = function (id) { return document.getElementById(id); };
  var data = null, review = null, choices = load();

  var GROUP_TEXT = {
    now: ['Now', 'Do these first, today if you can.'],
    week: ['This week', 'Test on one or two machines, then finish within the week.'],
    normal: ['Normal rollout', 'Test on a few machines, then do the rest on your usual schedule.']
  };

  var RESTART_TEXT = {
    yes: 'Restart needed. The vulnerabilities aren’t patched until the restart has completed successfully.',
    some: 'Restart needed for at least one of these. Those vulnerabilities aren’t patched until the restart has completed successfully.',
    maybe: 'May need a restart. If it asks for one, the vulnerabilities aren’t patched until the restart has completed successfully.',
    no: 'Microsoft says no restart is needed.',
    unstated: 'Microsoft’s list doesn’t say if a restart is needed. Check the update page.'
  };
  // One sentence per newer out-of-band update. `done` changes the advice, not the facts.
  function newerText(n, done) {
    var fixes = n.fixes && n.fixes.length ? ' It fixes: ' + n.fixes.join(', ') + '.' : '';
    var some = n.partial ? ' It only covers some of the versions listed.' : '';
    if (n.security) return ' is a newer out-of-band security update, released ' + dayName(n.date) + '.' + fixes + some + ' It replaces KB' + n.old + '. If you installed that one, you still need this one.';
    return ' is a newer out-of-band update, released ' + dayName(n.date) + '.' + fixes + some + ' Microsoft says it isn’t a security update, but it includes the earlier security fixes. ' +
      (done ? '' : 'If you haven’t updated yet, install it instead of KB' + n.old + '. ') +
      'If you already have KB' + n.old + ', you only need this one if you have a problem it fixes.';
  }
  function newerOnes(u) {
    return u.kbs.filter(function (k) { return k.newer; }).map(function (k) { return Object.assign({ old: k.kb }, k.newer); });
  }
  function drawNewer(box, u, done) {
    newerOnes(u).forEach(function (n) {
      var p = el('p', 'pp-newer');
      p.appendChild(link('KB' + n.kb, n.url));
      p.appendChild(document.createTextNode(newerText(n, done)));
      box.appendChild(p);
    });
  }
  // The case people miss: they installed on Patch Tuesday, and it has been replaced since.
  function replacesLines(u) {
    return u.kbs.filter(function (k) { return k.replaces && k.replaces.length; }).map(function (k) {
      var many = k.replaces.length > 1;
      return 'KB' + k.kb + ' replaces ' + k.replaces.map(function (r) { return 'KB' + r.kb + ' (' + dayName(r.date) + ')'; }).join(' and ') + '. If you installed ' + (many ? 'one of those' : 'that one') + ', you still need KB' + k.kb + '.';
    });
  }
  function oobText(k) { return k.oob ? 'Out-of-band, ' + dayName(k.date) : ''; }

  var REPLACED_TEXT = 'You marked this as done, but Microsoft’s list has changed since. Check you have the version below.';
  var DONE_TEXT = 'Done on every machine, restarts included';

  // ---------- saved choices ----------
  function pick(raw, ids) {
    var out = {};
    ids.forEach(function (id) { if (raw && raw[id] === true) out[id] = true; });
    return out;
  }
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* storage blocked or corrupt */ }
    raw = raw || {};
    var ids = E.PRODUCTS.map(function (p) { return p.id; });
    var done = pick(raw.done, Object.keys(raw.done || {}).filter(function (k) { return /^\d{4}-\d{2}\|/.test(k); }));
    return { done: done, have: pick(raw.have, ids), net: pick(raw.net, ids), roles: pick(raw.roles, E.ROLES.map(function (r) { return r.id; })) };
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(choices)); }
    catch (e) { say('This browser would not save your choices, so you will need to tick them again next time.'); }
  }

  // ---------- helpers ----------
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function link(text, url) {
    var a = el('a', '', text);
    a.href = /^https:\/\//.test(url) ? url : '#';
    a.target = '_blank'; a.rel = 'noopener noreferrer';
    return a;
  }
  function say(t) { $('message').textContent = t; }
  function ago(iso) {
    var h = E.hoursSince(iso, Date.now());
    if (!isFinite(h)) return 'never';
    if (h < 1) return 'less than an hour ago';
    if (h < 48) { h = Math.round(h); return h + (h === 1 ? ' hour ago' : ' hours ago'); }
    return Math.round(h / 24) + ' days ago';
  }
  function monthName(m) { return new Date(m + '-01T12:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }); }
  function dayName(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }); }
  function oldest() {
    return Object.keys(data.sources).map(function (k) { return data.sources[k].checked || ''; }).sort()[0];
  }

  // ---------- tick list ----------
  function check(label, note, on, change, cls) {
    var l = el('label', 'pp-check' + (cls ? ' ' + cls : '')), i = el('input'), s = el('span', '', label);
    i.type = 'checkbox'; i.checked = !!on;
    if (note) s.appendChild(el('small', '', note));
    i.addEventListener('change', function () { change(i.checked); save(); drawRoles(); drawPlan(); });
    l.appendChild(i); l.appendChild(s);
    return l;
  }
  function set(map, id, on) { if (on) map[id] = true; else delete map[id]; }

  function drawForm() {
    var form = $('form');
    form.textContent = '';
    ['Computers', 'Servers', 'Business software'].forEach(function (name) {
      var fs = el('fieldset');
      fs.appendChild(el('legend', '', name));
      E.PRODUCTS.filter(function (p) { return p.set === name; }).forEach(function (p) {
        var net = p.net ? check('Can be reached from the internet', '', choices.net[p.id], function (on) { set(choices.net, p.id, on); }, 'pp-net') : null;
        fs.appendChild(check(p.name, p.note, choices.have[p.id], function (on) {
          set(choices.have, p.id, on);
          roleNote = ''; say('');
          if (net) net.hidden = !on;
          roles.hidden = !anyServer();
        }));
        if (net) { net.hidden = !choices.have[p.id]; fs.appendChild(net); }
      });
      form.appendChild(fs);
      if (name === 'Servers') form.appendChild(roles);
    });
    var act = el('div', 'pp-form-actions'), clear = el('button', 'btn btn-secondary btn-small', 'Clear all');
    clear.type = 'button';
    clear.addEventListener('click', function () { 
      if (Object.keys(choices.done).length && !window.confirm('This also clears the updates you marked as done. Clear everything?')) return;
      choices = { have: {}, net: {}, roles: {}, done: {} }; roleNote = ''; save(); redraw();
    });
    act.appendChild(clear);
    form.appendChild(act);
  }
  function anyServer() { return E.PRODUCTS.some(function (p) { return p.server && choices.have[p.id]; }); }
  var roles = el('fieldset'), roleNote = '';
  function count(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function describeChange(d) {
    var parts = E.GROUPS.filter(function (g) { return d.moved[g]; }).map(function (g) { return count(d.moved[g], 'update', 'updates') + ' moved to ' + GROUP_TEXT[g][0]; });
    if (d.checks) parts.push(count(Math.abs(d.checks), 'attack check', 'attack checks') + (d.checks > 0 ? ' added' : ' removed'));
    return parts.length ? parts.join(', ') + '.' : 'No change to your plan this month.';
  }
  function tickRole(r, on) {
    var before = data && current();
    set(choices.roles, r.id, on);
    if (!before) return;
    roleNote = r.name + (on ? ' ticked: ' : ' unticked: ') + describeChange(E.planDiff(before, current()));
    say(roleNote);
  }
  function roleBox(r) {
    var locked = r.because.length > 0;
    var l = check(r.name, locked ? 'Counted because you ticked ' + r.because.join(' and ') : '', locked || choices.roles[r.id], function (on) { tickRole(r, on); });
    var i = l.querySelector('input');
    i.id = 'role-' + r.id; i.disabled = locked;
    if (locked) l.className += ' pp-locked';
    return l;
  }
  function drawRoles() {
    var focused = document.activeElement && roles.contains(document.activeElement) ? document.activeElement.id : '';
    roles.textContent = '';
    roles.appendChild(el('legend', '', 'What do your servers do?'));
    roles.appendChild(el('p', 'pp-hint', 'Some vulnerabilities only matter on servers doing a certain job. If you are unsure, tick it.'));
    var all = data ? E.roleEffects(data, choices, review) : E.ROLES.map(function (r) { return { id: r.id, name: r.name, because: [], matters: true }; });
    function list(title, items) {
      if (!items.length) return;
      if (title && data) roles.appendChild(el('p', 'pp-rolehead', title));
      items.forEach(function (r) { roles.appendChild(roleBox(r)); });
    }
    list('', all.filter(function (r) { return r.because.length; }));
    list('Matters this month', all.filter(function (r) { return !r.because.length && r.matters; }));
    list('No effect this month, but worth ticking for later', all.filter(function (r) { return !r.because.length && !r.matters; }));
    if (roleNote) roles.appendChild(el('p', 'pp-rolenote', roleNote));
    if (focused && $(focused)) $(focused).focus({ preventScroll: true });
    roles.hidden = !anyServer();
  }

  // ---------- results ----------
  function title(item) { return item.product.name + (item.update.name ? ': ' + item.update.name : ''); }
  function updateName(k, item) { return k.kb ? 'KB' + k.kb : 'newest version of ' + (k.versions.join(' or ') || item.product.name); }
  function issuesNote(u) {
    return { none: 'Microsoft says it knows of no problems with this update so far.', unstated: 'Microsoft’s update page doesn’t clearly say whether there are known problems. Check it before you install.', unread: 'We couldn’t read Microsoft’s list of known problems. Check the update page before you install.' }[u.issueStatus] || '';
  }
  function levelText(i) {
    if (i.fixed) return 'Microsoft says fixed in ' + i.fixed;
    if (!i.reviewed) return 'Not reviewed yet, so treat as serious';
    return i.level === 'serious' ? 'Serious: test on one machine first and have a way to undo it' : 'Minor';
  }

  function markDone(item, on) {
    if (on) {
      // Earlier months can never match again, so drop them.
      Object.keys(choices.done).forEach(function (k) { if (k.slice(0, 7) < data.month) delete choices.done[k]; });
    }
    set(choices.done, item.key, on);
    say(on ? title(item) + ' moved to Done, at the bottom of your plan.' : title(item) + ' is back in your plan.');
    save(); drawPlan();
    $('plan').focus({ preventScroll: true });
  }
  function doneTick(item, on) {
    var l = el('label', 'pp-check pp-done-tick'), i = el('input');
    i.type = 'checkbox'; i.checked = on;
    i.setAttribute('aria-label', title(item) + ': ' + DONE_TEXT);
    i.addEventListener('change', function () { markDone(item, i.checked); });
    l.appendChild(i); l.appendChild(el('span', '', DONE_TEXT));
    return l;
  }
  function installLine(item, label) {
    var kb = el('p', 'pp-kbs');
    kb.appendChild(document.createTextNode(label + ': '));
    item.update.kbs.forEach(function (k, n) {
      if (n) kb.appendChild(document.createTextNode(', '));
      kb.appendChild(link(updateName(k, item), k.url));
      if (k.kb && k.versions.length) kb.appendChild(document.createTextNode(' (' + k.versions.join(', ') + ')'));
      if (k.oob) { kb.appendChild(document.createTextNode(' ')); kb.appendChild(el('span', 'pp-oob', oobText(k))); }
    });
    return kb;
  }
  function drawDone(item) {
    var box = el('article', 'pp-item');
    box.appendChild(el('h4', '', title(item)));
    box.appendChild(installLine(item, 'Installed'));
    drawNewer(box, item.update, true);
    box.appendChild(doneTick(item, true));
    return box;
  }

  function drawItem(item) {
    var u = item.update, box = el('article', 'pp-item'), head = el('div', 'pp-item-head');
    head.appendChild(el('h4', '', title(item)));
    head.appendChild(el('span', 'pp-tag', (item.net ? 'Internet-facing, fixes ' : 'Fixes ') + u.total.toLocaleString('en-GB') + (u.total === 1 ? ' vulnerability' : ' vulnerabilities')));
    box.appendChild(head);
    if (item.replaced) box.appendChild(el('p', 'pp-replaced', REPLACED_TEXT));
    box.appendChild(el('p', 'pp-reason', item.reason));
    box.appendChild(installLine(item, 'Install'));
    replacesLines(u).forEach(function (t) { box.appendChild(el('p', 'pp-replaces', t)); });
    drawNewer(box, u, false);
    box.appendChild(el('p', 'pp-restart', RESTART_TEXT[item.restart]));

    if (item.issues.length) {
      var w = el('div', 'pp-issues'), ul = el('ul');
      w.appendChild(el('strong', '', 'Watch out for'));
      item.issues.forEach(function (i) {
        var li = el('li');
        li.appendChild(el('b', '', i.title + '. '));
        li.appendChild(el('span', 'pp-level ' + (i.fixed ? 'minor' : i.level), levelText(i) + '.'));
        li.appendChild(document.createTextNode(' ' + (i.note || i.text) + (i.workaround && !i.fixed ? ' Microsoft lists a workaround.' : '')));
        ul.appendChild(li);
      });
      w.appendChild(ul);
      box.appendChild(w);
    } else if (issuesNote(u)) box.appendChild(el('p', 'pp-none', issuesNote(u)));

    var flaws = (item.flaw ? [item.flaw] : []).concat(item.others.map(function (o) { return o.flaw; }));
    if (flaws.length) {
      var d = el('details'), list = el('ul');
      d.appendChild(el('summary', '', 'The vulnerabilities behind this'));
      flaws.forEach(function (f) {
        var li = el('li');
        li.appendChild(link(f.cve, f.url));
        var bits = [];
        if (E.isActive(f)) bits.push('being exploited');
        if (f.public) bits.push('public before the fix');
        if (f.critical) bits.push('critical');
        if (f.epss) bits.push('EPSS ' + (f.epss * 100).toFixed(f.epss < 0.1 ? 1 : 0) + '%');
        li.appendChild(document.createTextNode(' ' + f.title + (bits.length ? ' (' + bits.join(', ') + ')' : '')));
        list.appendChild(li);
      });
      d.appendChild(list);
      box.appendChild(d);
    }
    box.appendChild(doneTick(item, false));
    return box;
  }

  function current() { return E.plan(data, choices, review); }

  function drawPlan() {
    if (!data) return;
    var out = $('plan'), any = Object.keys(choices.have).length;
    out.textContent = '';
    $('copy').disabled = $('print').disabled = !any;
    if (!any) {
      var empty = el('div', 'pp-empty'), b = el('button', 'btn btn-primary', 'Show me an example');
      empty.appendChild(el('h3', '', 'Tick what you run to see your plan'));
      empty.appendChild(el('p', '', 'Or load a typical small office: Windows 11 laptops, Office, a Server 2022 domain controller and an Exchange server.'));
      b.type = 'button';
      b.addEventListener('click', function () {
        choices = { done: choices.done, have: { win11: true, office: true, ws2022: true, exchange: true }, net: { exchange: true }, roles: { dc: true, dns: true } };
        save(); redraw();
      });
      empty.appendChild(b);
      out.appendChild(empty);
      return;
    }
    var p = current();
    if (p.done.length) out.appendChild(el('p', 'pp-progress', progress(p)));
    if (p.jobs.length) {
      var j = el('section', 'pp-jobs'), ul = el('ul');
      j.appendChild(el('h3', '', 'Also do this'));
      p.jobs.forEach(function (x) {
        var li = el('li', '', x.text + ' ');
        if (x.url) li.appendChild(link('Microsoft’s guidance', x.url));
        ul.appendChild(li);
      });
      j.appendChild(ul);
      out.appendChild(j);
    }
    if (p.checks.length) out.appendChild(drawChecks(p.checks));
    E.GROUPS.forEach(function (g) {
      var s = el('section', 'pp-group ' + g);
      s.appendChild(el('h3', '', GROUP_TEXT[g][0]));
      s.appendChild(el('p', '', p[g].length ? GROUP_TEXT[g][1] : p.done.some(function (i) { return i.group === g; }) ? 'Nothing left to do here.' : 'Nothing here for what you ticked.'));
      p[g].forEach(function (i) { s.appendChild(drawItem(i)); });
      out.appendChild(s);
    });
    if (p.done.length) {
      var ds = el('section', 'pp-group done');
      ds.appendChild(el('h3', '', 'Done'));
      ds.appendChild(el('p', '', 'Your own record. This tool can’t check your machines. Untick one to put it back.'));
      p.done.forEach(function (i) { ds.appendChild(drawDone(i)); });
      out.appendChild(ds);
    }
    if (p.missing.length) out.appendChild(el('p', 'pp-none', 'No update listed this month for: ' + p.missing.map(function (x) { return x.name; }).join(', ') + '.'));
  }

  var CHECK_INTRO = 'Updating doesn’t remove an attacker who is already in. If you can do it quickly, save your logs before you update, because updating can destroy evidence.';
  var CHECK_END = 'Finding none of these doesn’t prove you are safe. If you do find something, treat it as a break-in: take the machine off the network, don’t wipe it, and get specialist help.';
  function checkWhy(c) {
    return (c.ransom ? 'Known to be used in ransomware attacks. ' : '') + (c.triage ? 'CISA tells US government agencies to check for earlier attacks. ' : '') + 'Affects: ' + c.products.join(', ') + '.';
  }
  function checkLinks(c) { return c.links.length ? c.links : [{ text: 'Microsoft’s page', url: c.url }]; }
  var NO_SIGNS = 'We haven’t listed any signs for this one yet. Check the link for guidance.';
  function drawChecks(list) {
    var s = el('section', 'pp-checks');
    s.appendChild(el('h3', '', 'Check if you’ve already been attacked'));
    s.appendChild(el('p', '', CHECK_INTRO));
    list.forEach(function (c) {
      var d = el('details'), ul = el('ul');
      d.appendChild(el('summary', '', c.title + ' (' + c.cve + ')'));
      d.appendChild(el('p', '', checkWhy(c)));
      if (c.signs.length) {
        c.signs.forEach(function (x) { ul.appendChild(el('li', '', x)); });
        d.appendChild(ul);
      } else d.appendChild(el('p', '', NO_SIGNS));
      if (c.then) d.appendChild(el('p', 'pp-then', c.then));
      var l = el('p', '', 'Read more: ');
      checkLinks(c).forEach(function (x, n) { if (n) l.appendChild(document.createTextNode(', ')); l.appendChild(link(x.text, x.url)); });
      d.appendChild(l);
      s.appendChild(d);
    });
    s.appendChild(el('p', '', CHECK_END));
    return s;
  }

  function progress(p) {
    var all = p.done.length + p.now.length + p.week.length + p.normal.length;
    return p.done.length + ' of ' + all + ' updates marked as done.';
  }

  function drawStatus() {
    $('month').textContent = monthName(data.month) + ' updates';
    $('checked').textContent = 'Released ' + dayName(data.released) + ', plus any later fixes. Sources last checked ' + ago(oldest()) + '.';
    var names = { msrc: 'Microsoft’s update list', kev: 'the exploited vulnerabilities list', epss: 'the EPSS scores', issues: 'the known problems' };
    var stale = E.staleSources(data, Date.now());
    $('stale').hidden = !stale.length;
    $('stale').textContent = stale.length ? 'Some of this is out of date: ' + stale.map(function (k) { return (names[k] || k) + ' (last checked ' + ago(data.sources[k].checked) + ')'; }).join(', ') + '. Check Microsoft’s site before relying on it.' : '';
  }

  function textLine(i) {
    return '- ' + title(i) + ': ' + i.update.kbs.map(function (k) { return updateName(k, i) + (k.kb && k.versions.length ? ' (' + k.versions.join(', ') + ')' : '') + (k.oob ? ' [' + oobText(k) + ']' : ''); }).join(', ') +
      (choices.done[i.key] ? [] : replacesLines(i.update)).map(function (t) { return '\n  ' + t; }).join('') +
      newerOnes(i.update).map(function (n) { return '\n  KB' + n.kb + newerText(n, !!choices.done[i.key]); }).join('');
  }
  function asText() {
    var p = current(), L = ['Patch plan: ' + monthName(data.month) + ' Microsoft updates', $('checked').textContent, ''];
    if (!$('stale').hidden) L.push($('stale').textContent, '');
    if (p.done.length) L.push(progress(p), '');
    if (p.jobs.length) { L.push('ALSO DO THIS'); p.jobs.forEach(function (j) { L.push('- ' + j.text + (j.url ? ' ' + j.url : '')); }); L.push(''); }
    if (p.checks.length) {
      L.push('CHECK IF YOU’VE ALREADY BEEN ATTACKED', CHECK_INTRO);
      p.checks.forEach(function (c) {
        L.push('- ' + c.title + ' (' + c.cve + '). ' + checkWhy(c));
        (c.signs.length ? c.signs : [NO_SIGNS]).forEach(function (x) { L.push('  * ' + x); });
        if (c.then) L.push('  ' + c.then);
        checkLinks(c).forEach(function (x) { L.push('  ' + x.text + ': ' + x.url); });
      });
      L.push(CHECK_END, '');
    }
    E.GROUPS.forEach(function (g) {
      if (!p[g].length) return;
      L.push(GROUP_TEXT[g][0].toUpperCase());
      p[g].forEach(function (i) {
        L.push(textLine(i));
        if (i.replaced) L.push('  ' + REPLACED_TEXT);
        L.push('  Why: ' + i.reason);
        L.push('  ' + RESTART_TEXT[i.restart]);
        i.issues.forEach(function (x) { L.push('  Watch out: ' + x.title + '. ' + levelText(x) + '.'); });
        if (!i.issues.length && issuesNote(i.update)) L.push('  ' + issuesNote(i.update));
      });
      L.push('');
    });
    if (p.done.length) { L.push('DONE (as ticked by you)'); p.done.forEach(function (i) { L.push(textLine(i)); }); L.push(''); }
    L.push('Covers Microsoft products only. Made with https://builtbynick.co.uk/tools/patch-planner/');
    return L.join('\n');
  }

  function redraw() { drawRoles(); drawForm(); drawPlan(); }

  // ---------- data ----------
  function fetchJson(name) {
    return fetch(name + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function refresh(byHand) {
    $('refresh').disabled = true;
    if (byHand) say('Checking for newer data…');
    return Promise.all([fetchJson('data.json'), fetchJson('review.json').catch(function () { return null; })]).then(function (got) {
      if (!got[0] || got[0].version !== 1 || !got[0].products) throw new Error('bad data');
      var before = data && data.generated;
      data = got[0]; review = got[1];
      roleNote = '';
      drawStatus(); drawRoles(); drawPlan();
      if (byHand) say(before === data.generated ? 'You already have the newest copy.' : 'Updated to the newest copy.');
    }).catch(function () {
      if (data) { say('Couldn’t get newer data, so this is the copy you already had.'); return; }
      $('month').textContent = 'The update list didn’t load';
      $('checked').textContent = 'Check your connection, then press Refresh.';
    }).then(function () { $('refresh').disabled = false; });
  }

  $('refresh').addEventListener('click', function () { refresh(true); });
  // Folded sections print as headings only, so open the attack signs while printing.
  var opened = [];
  window.addEventListener('beforeprint', function () {
    opened = [].slice.call(document.querySelectorAll('.pp-checks details:not([open])'));
    opened.forEach(function (d) { d.open = true; });
  });
  window.addEventListener('afterprint', function () { opened.forEach(function (d) { d.open = false; }); opened = []; });
  $('print').addEventListener('click', function () { window.print(); });
  $('copy').addEventListener('click', function () {
    var ok = function () { say('Copied. Paste it into an email or a ticket.'); }, no = function () { say('This browser blocked copying. Use Print instead.'); };
    if (navigator.clipboard) navigator.clipboard.writeText(asText()).then(ok, no); else no();
  });

  $('copy').disabled = $('print').disabled = true;
  redraw();
  refresh(false);
})();
