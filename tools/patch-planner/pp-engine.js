// Patch Planner rules. Pure functions, used by the page, the data collector and the tests.
// No scores: each flaw lands in a group by rule, and the worst flaw decides the whole update.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PatchEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EPSS_LIKELY = 0.1; // a 10% chance of exploitation in the next 30 days
  var STALE_HOURS = 36;
  var GROUPS = ['now', 'week', 'normal'];

  // `server: true` items can have roles; `net: true` items can be marked internet-facing.
  var PRODUCTS = [
    { id: 'win11', name: 'Windows 11', set: 'Computers' },
    { id: 'win10', name: 'Windows 10', set: 'Computers', note: '22H2 with Extended Security Updates' },
    { id: 'ws2025', name: 'Windows Server 2025', set: 'Servers', server: true, net: true },
    { id: 'ws2022', name: 'Windows Server 2022', set: 'Servers', server: true, net: true },
    { id: 'ws2019', name: 'Windows Server 2019', set: 'Servers', server: true, net: true },
    { id: 'ws2016', name: 'Windows Server 2016', set: 'Servers', server: true, net: true, note: 'with Extended Security Updates' },
    { id: 'exchange', name: 'Exchange Server', set: 'Business software', net: true, note: 'on your own servers' },
    { id: 'sharepoint', name: 'SharePoint Server', set: 'Business software', net: true, note: 'on your own servers' },
    { id: 'sql', name: 'SQL Server', set: 'Business software', net: true },
    { id: 'office', name: 'Office and Microsoft 365 apps', set: 'Business software', note: 'on Windows' },
    { id: 'entra', name: 'Entra Connect', set: 'Business software', note: 'links your own directory to Microsoft 365' }
  ];

  var ROLES = [
    { id: 'iis', name: 'Web server (IIS)' },
    { id: 'dc', name: 'Domain controller' },
    { id: 'rdgw', name: 'Remote Desktop Gateway' },
    { id: 'dns', name: 'DNS server' },
    { id: 'dhcp', name: 'DHCP server' },
    { id: 'adfs', name: 'AD FS sign-in server' },
    { id: 'wsus', name: 'WSUS update server' },
    { id: 'wds', name: 'Windows Deployment Services' }
  ];

  function byId(list, id) { return list.filter(function (x) { return x.id === id; })[0] || null; }

  function isActive(f) { return !!(f.exploited || f.kev); }
  function isLikely(f) { return !!(f.moreLikely || (f.epss || 0) >= EPSS_LIKELY); }

  // ctx = { net: is it reachable from the internet, roles: { iis: true, ... } }
  function classify(f, ctx) {
    var missingRole = f.role && !(ctx.roles && ctx.roles[f.role]);
    if (missingRole) return { group: isActive(f) ? 'week' : 'normal', why: isActive(f) ? 'role-active' : 'role' };
    if (isActive(f)) return { group: 'now', why: 'active' };
    if (isLikely(f) && f.remote && ctx.net) return { group: 'now', why: 'likely-net' };
    if (f.public) return { group: 'week', why: 'public' };
    if (isLikely(f)) return { group: 'week', why: 'likely' };
    if (f.critical) return { group: 'week', why: 'critical' };
    return { group: 'normal', why: 'routine' };
  }

  var WHY_ORDER = ['active', 'likely-net', 'role-active', 'public', 'likely', 'critical', 'role', 'routine'];

  function assess(update, ctx) {
    var best = { group: 'normal', why: 'routine', flaw: null }, others = [];
    (update.flaws || []).forEach(function (f) {
      var c = classify(f, ctx);
      if (c.why === 'active' || c.why === 'likely-net' || c.why === 'role-active') others.push({ flaw: f, why: c.why });
      var d = WHY_ORDER.indexOf(c.why) - WHY_ORDER.indexOf(best.why);
      if (d < 0 || (d === 0 && best.flaw && (f.epss || 0) > (best.flaw.epss || 0))) best = { group: c.group, why: c.why, flaw: f };
    });
    // The collector only lists notable flaws one by one; the rest arrive as counts.
    if (best.group === 'normal' && update.likely > 0) best = { group: 'week', why: 'likely', flaw: null };
    if (best.group === 'normal' && update.critical > 0) best = { group: 'week', why: 'critical', flaw: null };
    best.others = others.filter(function (o) { return o.flaw !== best.flaw; });
    return best;
  }

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function reason(a, update, product) {
    var r = a.flaw && a.flaw.role ? byId(ROLES, a.flaw.role) : null;
    switch (a.why) {
      case 'active':
        return 'Attackers are already using a vulnerability this fixes' + (r ? ', and it affects a job your servers do: ' + r.name + '.' : '.');
      case 'likely-net':
        return 'It fixes a vulnerability that is likely to be attacked soon. It can be reached over the network without signing in, and you said this faces the internet.';
      case 'role-active':
        if (product && !product.server) return 'Attackers are using a vulnerability this fixes, but only against machines working as: ' + r.name + '. Few ordinary computers do that job. If any of yours do, treat this as Now.';
        return 'Attackers are using a vulnerability this fixes, but only against machines working as: ' + r.name + '. You have not ticked that. If any of yours do that job, treat this as Now.';
      case 'public':
        return 'Details of a vulnerability this fixes were public before the update came out, which gives attackers a head start.';
      case 'likely':
        return update.likely > 1
          ? 'It fixes ' + update.likely + ' vulnerabilities that are more likely than most to be attacked, though none is known to be in use against the way you run it.'
          : 'It fixes a vulnerability that is more likely than most to be attacked, though it is not known to be in use yet.';
      case 'critical':
        return 'It fixes ' + plural(update.critical, 'vulnerability', 'vulnerabilities') + ' Microsoft rates critical. None is known to be under attack.';
      default:
        return 'Nothing this fixes is known to be under attack or rated critical. Test it on a few machines, then roll it out.';
    }
  }

  // One answer for the whole update: 'yes', 'some' (at least one of its KBs), 'maybe', 'no' or 'unstated'.
  function restartOf(update) {
    var r = (update.kbs || []).map(function (k) { return k.restart || ''; });
    function has(x) { return r.indexOf(x) !== -1; }
    if (has('yes')) return r.every(function (x) { return x === 'yes'; }) ? 'yes' : 'some';
    return has('maybe') ? 'maybe' : has('') || !r.length ? 'unstated' : 'no';
  }

  // "Done" belongs to these exact KBs in this month, so a newer update is never counted as done.
  // A newer out-of-band update only counts if it fixes security problems, not if it only fixes bugs.
  function updateKey(update, month) {
    return month + '|' + update.id + '|' + (update.kbs || []).map(function (k) { return (k.newer && k.newer.security ? k.newer.kb : k.kb) || (k.builds || []).join('+'); }).sort().join(',');
  }

  // Issues count as serious until somebody has reviewed them.
  function issueView(issue, review) {
    var r = review && review.approved && review.issues ? review.issues[issue.id] : null;
    var reviewed = !!(r && (r.level === 'minor' || r.level === 'serious'));
    return { title: issue.title, text: issue.text, fixed: issue.fixed || '', workaround: !!issue.workaround, reviewed: reviewed, level: reviewed ? r.level : 'serious', note: reviewed ? (r.note || '') : '' };
  }

  // These all run on IIS, so a flaw in IIS affects them even if nobody ticked "Web server".
  function effectiveRoles(choices) {
    var r = {}, have = choices.have || {}, ticked = choices.roles || {};
    Object.keys(ticked).forEach(function (k) { if (ticked[k]) r[k] = true; });
    if (iisBecause(have, r).length) r.iis = true;
    return r;
  }
  function iisBecause(have, roles) {
    return PRODUCTS.filter(function (p) { return (p.id === 'exchange' || p.id === 'sharepoint') && have[p.id]; })
      .concat(ROLES.filter(function (r) { return (r.id === 'wsus' || r.id === 'rdgw') && roles[r.id]; }))
      .map(function (x) { return x.name; });
  }

  // What changed between two plans: updates that moved, by where they went, and attack checks gained or lost.
  function planDiff(before, after) {
    var was = {}, moved = {};
    GROUPS.forEach(function (g) { before[g].forEach(function (i) { was[i.update.id] = g; }); });
    GROUPS.forEach(function (g) { after[g].forEach(function (i) { if (was[i.update.id] && was[i.update.id] !== g) moved[g] = (moved[g] || 0) + 1; }); });
    return { moved: moved, checks: after.checks.length - before.checks.length };
  }

  // For each server job: would ticking it alone change this person's plan, and is it already counted?
  function roleEffects(data, choices, review) {
    function only(roles) { return plan(data, { have: choices.have, net: choices.net, roles: roles }, review); }
    var none = only({});
    return ROLES.map(function (r) {
      var one = {}; one[r.id] = true;
      var d = planDiff(none, only(one));
      return { id: r.id, name: r.name, matters: !!(Object.keys(d.moved).length || d.checks), because: r.id === 'iis' ? iisBecause(choices.have || {}, choices.roles || {}) : [] };
    });
  }

  // choices = { have: { win11: true }, net: { ws2022: true }, roles: { iis: true }, done: { [updateKey]: true } }
  function plan(data, choices, review) {
    var out = { now: [], week: [], normal: [], done: [], jobs: [], checks: [], missing: [] };
    var have = choices.have || {}, net = choices.net || {}, done = choices.done || {}, roles = effectiveRoles(choices);
    var rev = review && review.month === data.month ? review : null;

    // Was it attacked before you patched? Kept even once an update is done: patching doesn't remove an attacker.
    function addCheck(f, name, ctxRoles) {
      if (!isActive(f) || !(f.triage || f.ransom) || (f.role && !ctxRoles[f.role])) return;
      var c = out.checks.filter(function (x) { return x.cve === f.cve; })[0];
      if (!c) {
        var n = (rev && rev.approved && rev.checks && rev.checks[f.cve]) || {};
        c = { cve: f.cve, title: n.name || f.title, url: f.url, triage: !!f.triage, ransom: !!f.ransom, products: [], signs: n.signs || [], then: n.then || '', links: n.links || [] };
        out.checks.push(c);
      }
      if (c.products.indexOf(name) === -1) c.products.push(name);
    }

    PRODUCTS.forEach(function (p, order) {
      if (!have[p.id]) return;
      var d = data.products[p.id];
      if (!d || !d.updates.length) out.missing.push(p);
      if (!d) return;
      d.updates.forEach(function (u) {
        var ctx = { net: !!(p.net && net[p.id]), roles: p.server ? roles : {} };
        var a = assess(u, ctx);
        (u.flaws || []).forEach(function (f) { addCheck(f, p.name, ctx.roles); });
        var key = updateKey(u, data.month), line = data.month + '|' + u.id + '|';
        out[done[key] ? 'done' : a.group].push({
          key: key, restart: restartOf(u),
          replaced: !done[key] && Object.keys(done).some(function (k) { return done[k] && k.indexOf(line) === 0; }),
          product: p, update: u, net: ctx.net, group: a.group, why: a.why, flaw: a.flaw, others: a.others, order: order,
          reason: reason(a, u, p),
          issues: (u.issues || []).map(function (i) { return issueView(i, rev); })
        });
      });
      (d.noFix || []).forEach(function (f) {
        if (f.role && !roles[f.role]) return;
        addCheck(f, p.name, roles);
        out.jobs.push({ auto: true, product: p.name, flaw: f, text: (isActive(f) ? 'Attackers are using' : 'Details are public for') + ' a vulnerability in ' + p.name + ' and Microsoft lists no update for it in its security feed. Follow Microsoft\u2019s guidance for a temporary fix.', url: f.url });
      });
    });

    if (rev && rev.approved) (rev.jobs || []).forEach(function (j) {
      var relevant = (j.products || []).some(function (id) { return have[id]; }) && (!j.role || roles[j.role]);
      if (!relevant) return;
      if (j.cve) out.jobs = out.jobs.filter(function (o) { return !(o.auto && o.flaw.cve === j.cve); });
      out.jobs.push({ auto: false, text: j.text, url: j.url || '' });
    });

    out.checks.sort(function (x, y) { return (y.ransom ? 1 : 0) - (x.ransom ? 1 : 0); });

    GROUPS.forEach(function (g) {
      out[g].sort(function (x, y) {
        return (WHY_ORDER.indexOf(x.why) - WHY_ORDER.indexOf(y.why)) || ((y.net ? 1 : 0) - (x.net ? 1 : 0)) || (x.order - y.order);
      });
    });
    return out;
  }

  function hoursSince(iso, now) { var t = Date.parse(iso); return isNaN(t) ? Infinity : (now - t) / 36e5; }
  function staleSources(data, now) {
    return Object.keys(data.sources).filter(function (k) { return hoursSince(data.sources[k].checked, now) > STALE_HOURS; });
  }

  return { PRODUCTS: PRODUCTS, ROLES: ROLES, GROUPS: GROUPS, EPSS_LIKELY: EPSS_LIKELY, STALE_HOURS: STALE_HOURS, isActive: isActive, isLikely: isLikely, classify: classify, assess: assess, reason: reason, restartOf: restartOf, updateKey: updateKey, plan: plan, planDiff: planDiff, roleEffects: roleEffects, effectiveRoles: effectiveRoles, hoursSince: hoursSince, staleSources: staleSources };
});
