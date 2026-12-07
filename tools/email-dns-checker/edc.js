(function () {
  'use strict';

  var RECENT_KEY = 'nw-edc-recent-v1';
  var EXAMPLE = /[?&]example\b/.test(location.search);

  function $(id) { return document.getElementById(id); }

  function h(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (attrs[k] === true) node.setAttribute(k, '');
        else if (attrs[k] !== false && attrs[k] != null) node.setAttribute(k, attrs[k]);
      });
    }
    (kids || []).forEach(function (kid) {
      if (kid == null) return;
      node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    });
    return node;
  }

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  /* ------------------------------------------------------------------
     DNS access. Live lookups use DNS-over-HTTPS (Cloudflare, then Google).
     ?example swaps in a made-up zone so the page works offline and the
     homepage screenshot never depends on someone else's records.
     ------------------------------------------------------------------ */
  var PROVIDERS = [
    { name: 'Cloudflare', url: function (n, t) { return 'https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(n) + '&type=' + t; } },
    { name: 'Google', url: function (n, t) { return 'https://dns.google/resolve?name=' + encodeURIComponent(n) + '&type=' + t; } }
  ];

  function normalise(j) {
    return {
      status: j.Status,
      ad: !!j.AD,
      answers: (j.Answer || []).map(function (a) {
        return { name: String(a.name).replace(/\.$/, '').toLowerCase(), type: a.type, ttl: a.TTL, data: String(a.data) };
      })
    };
  }

  async function liveQuery(name, type) {
    for (var i = 0; i < PROVIDERS.length; i++) {
      var ctl = new AbortController();
      var timer = setTimeout(function () { ctl.abort(); }, 8000);
      try {
        var res = await fetch(PROVIDERS[i].url(name, type), { headers: { accept: 'application/dns-json' }, signal: ctl.signal });
        clearTimeout(timer);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return normalise(await res.json());
      } catch (e) {
        clearTimeout(timer);
      }
    }
    throw new Error('Could not reach a DNS resolver. Check your connection and try again.');
  }

  var EX = 'hartley-joinery.co.uk';
  var MOCK = {};
  MOCK[EX + '|NS'] = ['ns1.example-dns.net.', 'ns2.example-dns.net.'];
  MOCK[EX + '|MX'] = ['1 aspmx.l.google.com.', '5 alt1.aspmx.l.google.com.', '5 alt2.aspmx.l.google.com.', '10 alt3.aspmx.l.google.com.'];
  MOCK[EX + '|TXT'] = ['"v=spf1 include:_spf.google.com include:servers.mcsv.net include:sendgrid.net include:_spf.crm.example ~all"', '"google-site-verification=abc123"'];
  MOCK[EX + '|A'] = ['203.0.113.40'];
  MOCK['www.' + EX + '|A'] = ['203.0.113.40'];
  MOCK['_spf.google.com|TXT'] = ['"v=spf1 include:_netblocks.google.com include:_netblocks2.google.com include:_netblocks3.google.com ~all"'];
  MOCK['_netblocks.google.com|TXT'] = ['"v=spf1 ip4:35.190.247.0/24 ip4:64.233.160.0/19 ~all"'];
  MOCK['_netblocks2.google.com|TXT'] = ['"v=spf1 ip6:2001:4860:4000::/36 ~all"'];
  MOCK['_netblocks3.google.com|TXT'] = ['"v=spf1 ip4:172.217.0.0/19 ~all"'];
  MOCK['servers.mcsv.net|TXT'] = ['"v=spf1 ip4:205.201.128.0/20 ?all"'];
  MOCK['sendgrid.net|TXT'] = ['"v=spf1 ip4:167.89.0.0/17 ~all"'];
  MOCK['_spf.crm.example|TXT'] = ['"v=spf1 include:a.crm.example include:b.crm.example mx -all"'];
  MOCK['a.crm.example|TXT'] = ['"v=spf1 ip4:198.51.100.0/24 -all"'];
  MOCK['b.crm.example|TXT'] = ['"v=spf1 ip4:192.0.2.0/24 -all"'];
  MOCK['google._domainkey.' + EX + '|TXT'] = ['"v=DKIM1; k=rsa; p=' + new Array(393).join('A') + '"'];
  ['aspmx.l.google.com', 'alt1.aspmx.l.google.com', 'alt2.aspmx.l.google.com', 'alt3.aspmx.l.google.com'].forEach(function (host, i) {
    MOCK[host + '|A'] = ['142.250.15.' + (26 + i)];
    MOCK[host + '|AAAA'] = ['2a00:1450:4013:c16::1a'];
  });

  async function mockQuery(name, type) {
    var key = name + '|' + type;
    var typeNum = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28, DS: 43, CAA: 257 }[type];
    if (MOCK[key]) {
      return { status: 0, ad: false, answers: MOCK[key].map(function (d) { return { name: name, type: typeNum, ttl: 300, data: d }; }) };
    }
    var inZone = name === EX || name.slice(-EX.length - 1) === '.' + EX || Object.keys(MOCK).some(function (k) { return k.split('|')[0] === name; });
    return { status: inZone ? 0 : 3, ad: false, answers: [] };
  }

  var cache = {};
  function q(name, type) {
    var key = name.toLowerCase() + '|' + type;
    if (!cache[key]) cache[key] = (EXAMPLE ? mockQuery : liveQuery)(name.toLowerCase(), type);
    return cache[key];
  }
  function rr(res, type) {
    var n = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28, DS: 43, CAA: 257 }[type];
    return res.answers.filter(function (a) { return a.type === n; });
  }
  function txtValue(data) {
    var parts = data.match(/"((?:[^"\\]|\\.)*)"/g);
    if (!parts) return data;
    return parts.map(function (s) { return s.slice(1, -1).replace(/\\(.)/g, '$1'); }).join('');
  }
  function txtRecords(res) { return rr(res, 'TXT').map(function (a) { return txtValue(a.data); }); }

  /* ---------- helpers ---------- */
  var MULTI_SUFFIXES = ['co.uk', 'org.uk', 'me.uk', 'ltd.uk', 'plc.uk', 'gov.uk', 'ac.uk', 'sch.uk', 'net.uk', 'com.au', 'net.au', 'org.au', 'co.nz', 'co.za', 'com.br', 'co.jp', 'co.in', 'com.sg', 'com.hk', 'co.il'];
  function orgDomain(d) {
    var labels = d.split('.');
    for (var i = 0; i < MULTI_SUFFIXES.length; i++) {
      var s = MULTI_SUFFIXES[i];
      if (d === s) return d;
      if (d.slice(-s.length - 1) === '.' + s) return labels.slice(-(s.split('.').length + 1)).join('.');
    }
    return labels.slice(-2).join('.');
  }

  function cleanDomain(input) {
    var s = String(input || '').trim();
    if (!s) return null;
    if (s.indexOf('@') !== -1) s = s.slice(s.lastIndexOf('@') + 1);
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[\/?#]/)[0].replace(/:\d+$/, '').replace(/\.$/, '');
    try { s = new URL('http://' + s).hostname; } catch (e) { return null; }
    s = s.toLowerCase().replace(/\.$/, '');
    var labels = s.split('.');
    if (labels.length < 2 || s.length > 253) return null;
    for (var i = 0; i < labels.length; i++) {
      if (!/^[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?$/.test(labels[i])) return null;
    }
    if (/^\d+$/.test(labels[labels.length - 1])) return null;
    return s;
  }

  var PROVIDERS_MX = [
    { re: /(^|\.)(google\.com|googlemail\.com)$/, name: 'Google Workspace or Gmail', spf: '_spf.google.com', dkim: 'google' },
    { re: /(^|\.)mail\.protection\.outlook\.com$/, name: 'Microsoft 365', spf: 'spf.protection.outlook.com', dkim: 'selector1 and selector2' },
    { re: /(^|\.)zoho\.(com|eu|in|com\.au)$/, name: 'Zoho Mail', spf: null },
    { re: /(^|\.)protonmail\.ch$/, name: 'Proton Mail', spf: '_spf.protonmail.ch' },
    { re: /(^|\.)messagingengine\.com$/, name: 'Fastmail', spf: 'spf.messagingengine.com' },
    { re: /(^|\.)icloud\.com$/, name: 'iCloud Mail', spf: 'icloud.com' },
    { re: /(^|\.)secureserver\.net$/, name: 'GoDaddy email', spf: null },
    { re: /(^|\.)(ionos\.(com|co\.uk)|kundenserver\.de|1and1\.com)$/, name: 'IONOS email', spf: null, dkim: 's1-ionos' },
    { re: /(^|\.)mimecast\.com$/, name: 'Mimecast', spf: null },
    { re: /(^|\.)pphosted\.com$/, name: 'Proofpoint', spf: null },
    { re: /(^|\.)(privateemail\.com|registrar-servers\.com)$/, name: 'Namecheap email', spf: null },
    { re: /(^|\.)emailsrvr\.com$/, name: 'Rackspace email', spf: null },
    { re: /(^|\.)mx\.cloudflare\.net$/, name: 'Cloudflare Email Routing', spf: null },
    { re: /(^|\.)123-reg\.co\.uk$/, name: '123 Reg email', spf: null }
  ];
  function detectProvider(hosts) {
    for (var i = 0; i < hosts.length; i++) {
      for (var j = 0; j < PROVIDERS_MX.length; j++) {
        if (PROVIDERS_MX[j].re.test(hosts[i])) return PROVIDERS_MX[j];
      }
    }
    return null;
  }

  var RANK = { pass: 0, info: 1, warn: 2, fail: 3 };
  function worst(points, fallback) {
    var w = fallback || 'pass';
    points.forEach(function (p) { if (RANK[p.sev] > RANK[w]) w = p.sev; });
    return w;
  }

  /* ------------------------------------------------------------------
     The checks. Each returns a card: id, group, title, status, summary,
     why (what it is), points (findings), fix (what to do), records.
     ------------------------------------------------------------------ */
  async function checkMx(domain, ctx) {
    var res = await q(domain, 'MX');
    var mx = rr(res, 'MX').map(function (a) {
      var p = a.data.trim().split(/\s+/);
      return { pri: parseInt(p[0], 10), host: (p[1] || '').replace(/\.$/, '').toLowerCase() };
    }).sort(function (a, b) { return a.pri - b.pri; });
    var card = {
      id: 'mx', group: 'delivery', title: 'Mail servers (MX)',
      why: 'MX records say which servers receive email for your domain. If they are missing or wrong, mail sent to you bounces or goes astray.',
      records: mx.map(function (m) { return m.pri + ' ' + m.host; }), points: [], fix: []
    };
    ctx.mx = mx;
    if (!mx.length) {
      var a = await q(domain, 'A'), aaaa = await q(domain, 'AAAA');
      if (rr(a, 'A').length || rr(aaaa, 'AAAA').length) {
        card.points.push({ sev: 'warn', text: 'There are no MX records. Senders fall back to the address of your website, which is rarely where your email lives.' });
      } else {
        card.points.push({ sev: 'fail', text: 'There are no MX records and no website address either, so email sent to this domain will bounce.' });
      }
      card.fix.push('Add the MX records your email provider gave you. If this domain should never receive email, publish a "null MX" instead: priority 0 with the host set to a single dot.');
      card.summary = card.points[0].text;
      card.status = worst(card.points);
      return card;
    }
    if (mx.length === 1 && (mx[0].host === '' || mx[0].host === '.')) {
      card.points.push({ sev: 'info', text: 'This domain publishes a "null MX", which tells the world it does not accept email.' });
      card.summary = 'The domain says it does not receive email.';
      card.status = 'info';
      ctx.noMail = true;
      return card;
    }
    var provider = detectProvider(mx.map(function (m) { return m.host; }));
    ctx.provider = provider;
    var checked = mx.slice(0, 6);
    for (var i = 0; i < checked.length; i++) {
      var m = checked[i];
      var results = await Promise.all([q(m.host, 'A'), q(m.host, 'AAAA')]);
      var addrs = rr(results[0], 'A').length + rr(results[1], 'AAAA').length;
      var cname = results[0].answers.some(function (x) { return x.type === 5; });
      if (cname) card.points.push({ sev: 'warn', text: m.host + ' is an alias (CNAME). Mail servers should point straight at an address, and some senders refuse to deliver to an alias.' });
      if (!addrs) card.points.push({ sev: 'fail', text: m.host + ' does not resolve to any address, so mail sent to it will fail.' });
    }
    if (mx.length === 1) card.points.push({ sev: 'info', text: 'There is only one mail server listed. That is normal for services that run many servers behind one name, such as Microsoft 365, but a self-run server has no back-up.' });
    if (provider) card.points.push({ sev: 'info', text: 'Judging by the server names, mail is hosted with ' + provider.name + '.' });
    card.status = worst(card.points.filter(function (p) { return p.sev !== 'info'; }));
    card.summary = card.status === 'pass'
      ? plural(mx.length, 'mail server', 'mail servers') + ' found' + (provider ? ', hosted by ' + provider.name : '') + '.'
      : card.points.filter(function (p) { return p.sev === card.status; })[0].text;
    if (card.status !== 'pass') card.fix.push('Correct the MX records so every one points at a hostname that has an A or AAAA record. Your email provider\'s setup guide lists the exact values.');
    return card;
  }

  async function spfWalk(domain, st, depth) {
    var res = await q(domain, 'TXT');
    var recs = txtRecords(res).filter(function (t) { return /^v=spf1(\s|$)/i.test(t.trim()); });
    if (depth === 0) st.records = recs;
    if (!recs.length) {
      if (depth > 0) st.problems.push({ sev: 'fail', text: domain + ' is used in the SPF record but has no SPF record of its own. That makes the whole check fail with a permanent error.' });
      return null;
    }
    if (recs.length > 1) st.problems.push({ sev: 'fail', text: domain + ' has ' + recs.length + ' SPF records. Only one is allowed, and with more than one, receivers treat SPF as broken.' });
    var terms = recs[0].trim().split(/\s+/).slice(1);
    var allQual = null, redirect = null;
    for (var i = 0; i < terms.length; i++) {
      var m = /^([+\-~?])?([a-z0-9]+)(?:([:=])(.*))?(\/.*)?$/i.exec(terms[i]);
      if (!m) { st.problems.push({ sev: 'warn', text: 'The part "' + terms[i] + '" is not valid SPF.' }); continue; }
      var qual = m[1] || '+', name = m[2].toLowerCase(), arg = (m[4] || '').toLowerCase();
      if (name === 'all') { allQual = qual; }
      else if (name === 'include') {
        st.lookups++;
        if (!arg) { st.problems.push({ sev: 'warn', text: 'An include has no domain after it.' }); continue; }
        st.visited[arg] = true;
        if (st.lookups > 30 || depth >= 10) { st.truncated = true; continue; }
        await spfWalk(arg, st, depth + 1);
      }
      else if (name === 'redirect') { st.lookups++; redirect = arg; }
      else if (name === 'a' || name === 'mx' || name === 'exists') { st.lookups++; }
      else if (name === 'ptr') { st.lookups++; st.ptr = true; }
      else if (name === 'ip4' || name === 'ip6' || name === 'exp') { /* no lookup */ }
      else st.problems.push({ sev: 'warn', text: 'The part "' + terms[i] + '" is not one SPF understands.' });
    }
    if (!allQual && redirect && depth < 10 && st.lookups <= 30) {
      st.visited[redirect] = true;
      var r = await spfWalk(redirect, st, depth + 1);
      allQual = r ? r.allQual : null;
    }
    return { allQual: allQual };
  }

  async function checkSpf(domain, ctx) {
    var st = { lookups: 0, visited: {}, problems: [], records: [], ptr: false, truncated: false };
    var walked = await spfWalk(domain, st, 0);
    var card = {
      id: 'spf', group: 'delivery', title: 'SPF (who may send as you)',
      why: 'SPF is a list of the servers allowed to send email from your domain. Receivers use it to spot forgeries, and a missing or broken one pushes your real mail towards spam.',
      records: st.records, points: [], fix: []
    };
    if (!st.records.length) {
      if (ctx.noMail) {
        card.points.push({ sev: 'info', text: 'No SPF record. For a domain that sends no email, the best practice is a record that says so.' });
        card.fix.push('Publish a TXT record of "v=spf1 -all" to stop anyone forging mail from this domain.');
        card.status = 'info';
        card.summary = 'No SPF record on a domain that sends no mail.';
        return card;
      }
      var sug = ctx.provider && ctx.provider.spf ? 'v=spf1 include:' + ctx.provider.spf + ' ~all' : 'v=spf1 include:<your provider> ~all';
      card.points.push({ sev: 'fail', text: 'No SPF record was found, so receivers cannot tell your genuine mail from forgeries.' });
      card.fix.push('Add one TXT record at the root of the domain, listing every service that sends as you. Based on your mail servers it would look like: ' + sug);
      card.status = 'fail';
      card.summary = card.points[0].text;
      return card;
    }
    st.problems.forEach(function (p) { card.points.push(p); });
    var qual = walked ? walked.allQual : null;
    if (qual === '+') card.points.push({ sev: 'fail', text: 'The record ends in "+all", which tells receivers that anyone in the world may send as you.' });
    else if (qual === '?') card.points.push({ sev: 'warn', text: 'The record ends in "?all", which says nothing about mail from unlisted senders. It gives no protection.' });
    else if (qual === null) card.points.push({ sev: 'warn', text: 'The record has no "all" at the end, so unlisted senders are not dealt with at all.' });
    else if (qual === '~') card.points.push({ sev: 'pass', text: 'It ends in "~all" (soft fail): mail from unlisted senders is marked suspicious. That is a sensible choice, especially alongside DMARC.' });
    else card.points.push({ sev: 'pass', text: 'It ends in "-all" (hard fail): mail from unlisted senders should be rejected.' });
    if (st.lookups > 10) card.points.push({ sev: 'fail', text: 'It needs ' + st.lookups + ' DNS lookups to read, and the limit is 10. Over the limit, SPF fails outright for everyone.' });
    else if (st.lookups >= 9) card.points.push({ sev: 'warn', text: 'It uses ' + st.lookups + ' of the 10 DNS lookups allowed. Adding one more service could push it over the limit and break SPF.' });
    else card.points.push({ sev: 'pass', text: 'It uses ' + st.lookups + ' of the 10 DNS lookups allowed.' });
    if (st.truncated) card.points.push({ sev: 'warn', text: 'The record chain is very deep, so the checker stopped following it. That usually means too many includes.' });
    if (st.ptr) card.points.push({ sev: 'warn', text: 'It uses "ptr", which is slow, unreliable and discouraged. Replace it with ip4, ip6 or include entries.' });
    if (ctx.provider && ctx.provider.spf && !st.visited[ctx.provider.spf]) {
      card.points.push({ sev: 'warn', text: 'Your mail servers look like ' + ctx.provider.name + ', but the SPF record does not include "' + ctx.provider.spf + '". Mail sent through them may fail the check.' });
    }
    card.status = worst(card.points);
    var firstBad = card.points.filter(function (p) { return RANK[p.sev] >= 2; })[0];
    card.summary = firstBad ? firstBad.text : 'The record is valid and well formed.';
    if (card.status === 'fail' || card.status === 'warn') {
      card.fix.push('Keep a single SPF record that lists every service that sends as you and ends in "~all" or "-all". If you are near the lookup limit, remove services you no longer use.');
    }
    return card;
  }

  var SELECTORS = ['default', 'google', 'selector1', 'selector2', 'k1', 'k2', 'k3', 's1', 's2', 'mail', 'dkim', 'smtp', 'mandrill', 'mxvault', 'zoho', 'protonmail', 'protonmail2', 'protonmail3', 'fm1', 'fm2', 'fm3', 'sig1', 'cm', 'hs1', 'hs2', 'mailo', 'everlytickey1', 'pm', 'email', 'key1', 'key2', 's1-ionos', 's2-ionos', 'dkim1', 'mimecast20190104'];

  function keyInfo(rec) {
    var tags = {};
    rec.split(';').forEach(function (part) {
      var i = part.indexOf('=');
      if (i > 0) tags[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
    });
    var p = (tags.p || '').replace(/\s+/g, '');
    var out = { tags: tags, revoked: tags.p !== undefined && p === '', bits: null, ed: (tags.k || '').toLowerCase() === 'ed25519' };
    if (p && !out.ed) {
      try { out.bits = Math.round((atob(p).length - 37) * 8 / 256) * 256; } catch (e) { out.bits = null; }
    }
    return out;
  }

  async function checkDkim(domain, ctx, userSelector) {
    var list = userSelector ? [userSelector] : SELECTORS.slice();
    var found = [];
    for (var i = 0; i < list.length; i += 8) {
      var batch = list.slice(i, i + 8);
      var results = await Promise.all(batch.map(function (sel) { return q(sel + '._domainkey.' + domain, 'TXT'); }));
      results.forEach(function (res, k) {
        var recs = txtRecords(res).filter(function (t) { return /(^|;)\s*p=/i.test(t) || /v=DKIM1/i.test(t); });
        if (recs.length) found.push({ selector: batch[k], rec: recs[0], cname: res.answers.some(function (a) { return a.type === 5; }) });
      });
    }
    var card = {
      id: 'dkim', group: 'delivery', title: 'DKIM (signed mail)',
      why: 'DKIM adds a digital signature to each message you send, and the matching public key sits in your DNS. It proves the message really came from you and was not changed on the way.',
      records: found.map(function (f) { return f.selector + '._domainkey: ' + (f.cname ? '(alias) ' : '') + f.rec.slice(0, 90) + (f.rec.length > 90 ? '…' : ''); }),
      points: [], fix: []
    };
    if (!found.length) {
      if (userSelector) {
        card.points.push({ sev: 'fail', text: 'No DKIM key was found at the selector "' + userSelector + '". Either the selector is wrong or the key has not been published.' });
        card.fix.push('Check the selector in your mail provider\'s DKIM settings, and publish the key it gives you as a TXT (or CNAME) record at selector._domainkey.' + domain + '.');
        card.status = 'fail';
      } else {
        card.points.push({ sev: 'warn', text: 'No DKIM key was found under the ' + list.length + ' common selector names. That does not prove there is none, because providers can use any name.' });
        card.fix.push('Look in your mail provider\'s admin area for DKIM, note the selector' + (ctx.provider && ctx.provider.dkim ? ' (for ' + ctx.provider.name + ' it is usually "' + ctx.provider.dkim + '")' : '') + ', and enter it in the box above for an exact check. If DKIM is not switched on yet, turn it on.');
        card.status = 'warn';
      }
      card.summary = card.points[0].text;
      return card;
    }
    found.forEach(function (f) {
      var info = keyInfo(f.rec);
      if (info.revoked) card.points.push({ sev: 'warn', text: 'The key at "' + f.selector + '" is empty, which means it has been revoked.' });
      else if (info.bits !== null && info.bits < 1024) card.points.push({ sev: 'fail', text: 'The "' + f.selector + '" key is only about ' + info.bits + ' bits, which is far too weak to trust.' });
      else if (info.bits !== null && info.bits < 2048) card.points.push({ sev: 'warn', text: 'The "' + f.selector + '" key is about ' + info.bits + ' bits. It still works, but 2048 bits is the current recommendation.' });
      else card.points.push({ sev: 'pass', text: 'Found a DKIM key at "' + f.selector + '"' + (info.ed ? ' (Ed25519)' : info.bits ? ' of about ' + info.bits + ' bits' : '') + '.' });
      if (info.tags.t && /(^|:)y(:|$)/.test(info.tags.t)) card.points.push({ sev: 'warn', text: 'The "' + f.selector + '" key is in test mode (t=y), so receivers may ignore its result.' });
    });
    card.status = worst(card.points);
    var bad = card.points.filter(function (p) { return RANK[p.sev] >= 2; })[0];
    card.summary = bad ? bad.text : plural(found.length, 'DKIM key', 'DKIM keys') + ' found (' + found.map(function (f) { return f.selector; }).join(', ') + ').';
    if (bad) card.fix.push('Generate a new 2048-bit key in your mail provider\'s settings and publish it, then remove the old one once mail is signed with the new key.');
    card.note = 'This shows the key is published. It cannot show that your mail is actually being signed with it. Send a test message to a Gmail address and look at "Show original" for "DKIM: PASS".';
    return card;
  }

  async function checkDmarc(domain, ctx) {
    var org = orgDomain(domain);
    var where = '_dmarc.' + domain, inherited = false;
    var res = await q(where, 'TXT');
    var recs = txtRecords(res).filter(function (t) { return /^v=DMARC1(\s*;|\s*$)/i.test(t.trim()); });
    if (!recs.length && domain !== org) {
      var res2 = await q('_dmarc.' + org, 'TXT');
      var recs2 = txtRecords(res2).filter(function (t) { return /^v=DMARC1(\s*;|\s*$)/i.test(t.trim()); });
      if (recs2.length) { recs = recs2; inherited = true; where = '_dmarc.' + org; }
    }
    var card = {
      id: 'dmarc', group: 'delivery', title: 'DMARC (what to do with fakes)',
      why: 'DMARC tells receivers what to do with mail that claims to be from you but fails SPF and DKIM: nothing, quarantine it, or reject it. It is also what stops criminals sending convincing emails as your domain, and Gmail and Yahoo now expect it from anyone who sends in volume.',
      records: recs, points: [], fix: []
    };
    if (!recs.length) {
      card.points.push({ sev: 'fail', text: 'No DMARC record was found, so nothing tells receivers to block forged mail from your domain.' });
      card.fix.push('Start by publishing a TXT record at _dmarc.' + domain + ' of: v=DMARC1; p=none; rua=mailto:you@' + domain + '. That only collects reports, so it is safe. Once the reports look clean, move to p=quarantine and then p=reject.');
      card.status = 'fail';
      card.summary = card.points[0].text;
      return card;
    }
    if (recs.length > 1) card.points.push({ sev: 'fail', text: 'There are ' + recs.length + ' DMARC records. Only one is allowed, and receivers ignore all of them if there is more than one.' });
    if (inherited) card.points.push({ sev: 'info', text: 'This subdomain has no DMARC record of its own, so it uses the one on ' + org + '.' });
    var tags = {};
    recs[0].split(';').forEach(function (part) {
      var i = part.indexOf('=');
      if (i > 0) tags[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
    });
    var p = (tags.p || '').toLowerCase();
    if (p === 'reject') card.points.push({ sev: 'pass', text: 'The policy is "reject": forged mail should be refused outright. That is the strongest setting.' });
    else if (p === 'quarantine') card.points.push({ sev: 'pass', text: 'The policy is "quarantine": forged mail should go to spam. That is a good setting, and "reject" is the final step once you are confident.' });
    else if (p === 'none') card.points.push({ sev: 'warn', text: 'The policy is "none": it only monitors, so forged mail is still delivered. That is the right place to start, but not to stay.' });
    else card.points.push({ sev: 'fail', text: 'The policy (p=) is missing or not valid, so receivers will ignore the record.' });
    var pct = tags.pct !== undefined ? parseInt(tags.pct, 10) : 100;
    if (!isNaN(pct) && pct < 100 && p !== 'none') card.points.push({ sev: 'warn', text: 'The policy only applies to ' + pct + '% of failing mail (pct=' + pct + '). That is fine while rolling it out, but raise it to 100 afterwards.' });
    if (!tags.rua) card.points.push({ sev: 'info', text: 'There is no rua= address, so you will not receive the reports that show who is sending as your domain.' });
    card.status = worst(card.points);
    var bad = card.points.filter(function (x) { return RANK[x.sev] >= 2; })[0];
    card.summary = bad ? bad.text : 'DMARC is in place with a policy of "' + p + '".';
    if (card.status === 'warn' || card.status === 'fail') {
      if (p === 'none') card.fix.push('Read a week or two of DMARC reports (rua) to confirm all your genuine senders pass, then change p=none to p=quarantine, then to p=reject.');
      else card.fix.push('Correct the record so it has one valid DMARC TXT record at _dmarc.' + domain + ' with a p= policy.');
    }
    return card;
  }

  async function checkOptionalTxt(domain, name, prefixRe, id, title, why, missing, foundMsg, extra) {
    var res = await q(name + '.' + domain, 'TXT');
    var recs = txtRecords(res).filter(function (t) { return prefixRe.test(t.trim()); });
    var card = { id: id, group: 'extras', title: title, why: why, records: recs, points: [], fix: [] };
    if (recs.length) {
      card.status = 'pass';
      card.summary = foundMsg;
      if (extra) card.link = extra(domain);
    } else {
      card.status = 'info';
      card.summary = missing;
    }
    return card;
  }

  async function checkNs(domain) {
    var res = await q(domain, 'NS');
    var ns = rr(res, 'NS').map(function (a) { return a.data.replace(/\.$/, '').toLowerCase(); }).sort();
    var card = {
      id: 'ns', group: 'dns', title: 'Nameservers',
      why: 'Nameservers are the servers that answer questions about your domain. If they all fail, your website and email disappear together, so you want at least two.',
      records: ns, points: [], fix: []
    };
    if (!ns.length) {
      card.status = 'info';
      card.summary = 'No nameservers of its own were returned. This is normal for a subdomain, which is served by its parent domain.';
    } else if (ns.length === 1) {
      card.status = 'warn';
      card.summary = 'Only one nameserver is listed, so if it goes down nothing on this domain works.';
      card.fix.push('Ask your DNS host to add a second nameserver. Registries expect at least two.');
    } else {
      card.status = 'pass';
      card.summary = plural(ns.length, 'nameserver', 'nameservers') + ' found.';
    }
    return card;
  }

  async function checkDnssec(domain) {
    var res = await q(domain, 'DS');
    var ds = rr(res, 'DS').map(function (a) { return a.data; });
    var card = {
      id: 'dnssec', group: 'dns', title: 'DNSSEC',
      why: 'DNSSEC signs your DNS answers so nobody can tamper with them in transit. It is optional, and it needs support from both your DNS host and your registrar.',
      records: ds, points: [], fix: []
    };
    if (ds.length) { card.status = 'pass'; card.summary = 'DNSSEC is switched on for this domain.'; }
    else { card.status = 'info'; card.summary = 'DNSSEC is not enabled. That is common, and optional.'; }
    return card;
  }

  async function checkCaa(domain) {
    var res = await q(domain, 'CAA');
    var caa = rr(res, 'CAA').map(function (a) { return a.data; });
    var card = {
      id: 'caa', group: 'dns', title: 'Certificate authority rules (CAA)',
      why: 'CAA records say which companies are allowed to issue security certificates for your domain, which limits the damage if someone tries to get one fraudulently. They are optional.',
      records: caa, points: [], fix: []
    };
    if (caa.length) { card.status = 'pass'; card.summary = 'CAA records are set, restricting who can issue certificates.'; }
    else { card.status = 'info'; card.summary = 'No CAA records, so any certificate authority may issue certificates for the domain.'; }
    return card;
  }

  async function checkWeb(domain) {
    var res = await Promise.all([q(domain, 'A'), q(domain, 'AAAA'), q('www.' + domain, 'A')]);
    var a = rr(res[0], 'A').map(function (r) { return r.data; });
    var aaaa = rr(res[1], 'AAAA').map(function (r) { return r.data; });
    var www = res[2].answers.filter(function (r) { return r.type === 1 || r.type === 5; });
    var card = {
      id: 'web', group: 'dns', title: 'Website addresses',
      why: 'The A and AAAA records point your domain at the server that hosts your website. They do not affect email, so a mail-only domain does not need them.',
      records: a.concat(aaaa), points: [], fix: []
    };
    if (!a.length && !aaaa.length) {
      card.status = 'info';
      card.summary = 'The domain itself has no website address. That is fine if it is only used for email.';
    } else {
      card.status = www.length ? 'pass' : 'info';
      card.summary = 'The domain points at ' + plural(a.length + aaaa.length, 'address', 'addresses') + (aaaa.length ? ' (including IPv6)' : ' (IPv4 only)') + (www.length ? ', and www is set up too.' : ', but www has no record, so www.' + domain + ' will not load.');
    }
    return card;
  }

  /* ---------- run ---------- */
  var GROUPS = [
    { id: 'delivery', title: 'Email delivery', blurb: 'The four records that decide whether your mail arrives, and whether forgeries get through.' },
    { id: 'extras', title: 'Extra email protection', blurb: 'Optional extras. Missing ones are not a fault.' },
    { id: 'dns', title: 'DNS basics', blurb: 'The foundations under your website and email.' }
  ];

  var last = null; // the most recent report

  async function run(domain, selector) {
    cache = {};
    var ns = await q(domain, 'NS');
    if (ns.status === 3) return { domain: domain, fatal: 'This domain does not exist, or is not registered. Check the spelling and try again.' };
    if (ns.status === 2) return { domain: domain, fatal: 'The domain\'s DNS is returning errors (SERVFAIL). That usually means its nameservers are down or a DNSSEC setting is broken, so the other checks could not run.' };
    var ctx = {};
    var mx = await checkMx(domain, ctx);
    var rest = await Promise.all([
      checkSpf(domain, ctx),
      checkDkim(domain, ctx, selector),
      checkDmarc(domain, ctx),
      checkOptionalTxt(domain, '_mta-sts', /^v=STSv1/i, 'mtasts', 'MTA-STS',
        'MTA-STS makes other mail servers deliver to you over an encrypted connection and refuse to fall back to an unencrypted one. It is optional and mostly used by larger organisations.',
        'MTA-STS is not set up. It is optional.', 'An MTA-STS record is published.',
        function (d) { return { text: 'Open the policy file to confirm it loads', href: 'https://mta-sts.' + d + '/.well-known/mta-sts.txt' }; }),
      checkOptionalTxt(domain, '_smtp._tls', /^v=TLSRPTv1/i, 'tlsrpt', 'TLS reporting',
        'TLS-RPT asks other mail servers to send you daily reports about any problems delivering mail to you securely. It is optional.',
        'TLS reporting is not set up. It is optional.', 'TLS reporting is turned on.'),
      checkNs(domain), checkDnssec(domain), checkCaa(domain), checkWeb(domain)
    ]);
    var cards = [mx].concat(rest);
    return { domain: domain, provider: ctx.provider || null, cards: cards, selector: selector || '' };
  }

  /* ---------- render ---------- */
  var ICON = { pass: '✓', warn: '!', fail: '✕', info: 'i' };
  var LABEL = { pass: 'Good', warn: 'Improve', fail: 'Fix', info: 'Note' };

  function render(rep) {
    last = rep;
    var out = $('edc-groups'), sum = $('edc-summary');
    out.textContent = '';
    sum.textContent = '';
    $('edc-results').hidden = false;
    if (rep.fatal) {
      sum.appendChild(h('div', { class: 'edc-banner fail' }, [h('h2', { text: rep.domain }), h('p', { text: rep.fatal })]));
      $('edc-copy').hidden = true; $('edc-link').hidden = true; $('edc-print').hidden = true;
      return;
    }
    $('edc-copy').hidden = false; $('edc-link').hidden = false; $('edc-print').hidden = false;

    var counts = { pass: 0, info: 0, warn: 0, fail: 0 };
    rep.cards.forEach(function (c) { counts[c.status]++; });
    var firstFail = rep.cards.filter(function (c) { return c.status === 'fail'; })[0];
    var firstWarn = rep.cards.filter(function (c) { return c.status === 'warn'; })[0];
    var level = counts.fail ? 'fail' : counts.warn ? 'warn' : 'pass';
    var headline = counts.fail ? plural(counts.fail, 'problem', 'problems') + ' to fix'
      : counts.warn ? 'Mostly healthy, with ' + plural(counts.warn, 'thing', 'things') + ' to improve'
      : 'Looking healthy';
    var sub = firstFail ? 'Start with: ' + firstFail.title + '.' : firstWarn ? 'Start with: ' + firstWarn.title + '.' : 'Every check that matters passed.';
    sum.appendChild(h('div', { class: 'edc-banner ' + level }, [
      h('div', { class: 'edc-banner-main' }, [
        h('span', { class: 'edc-banner-domain', text: rep.domain }),
        h('h2', { text: headline }),
        h('p', { text: sub + (rep.provider ? ' Mail for this domain is hosted with ' + rep.provider.name + '.' : '') })
      ]),
      h('div', { class: 'edc-counts' }, [
        h('span', { class: 'edc-count fail' }, [h('b', { text: String(counts.fail) }), 'to fix']),
        h('span', { class: 'edc-count warn' }, [h('b', { text: String(counts.warn) }), 'to improve']),
        h('span', { class: 'edc-count pass' }, [h('b', { text: String(counts.pass) }), 'good'])
      ])
    ]));

    GROUPS.forEach(function (g) {
      var cards = rep.cards.filter(function (c) { return c.group === g.id; });
      if (!cards.length) return;
      var wrap = h('section', { class: 'edc-group' }, [h('h3', { text: g.title }), h('p', { class: 'edc-group-blurb', text: g.blurb })]);
      cards.forEach(function (c) { wrap.appendChild(cardEl(c)); });
      out.appendChild(wrap);
    });
  }

  function cardEl(c) {
    var body = h('div', { class: 'edc-card-body' });
    body.appendChild(h('p', { class: 'edc-why', text: c.why }));
    if (c.points && c.points.length) {
      var ul = h('ul', { class: 'edc-points' });
      c.points.forEach(function (p) { ul.appendChild(h('li', { class: p.sev }, [h('span', { class: 'edc-dot', 'aria-hidden': 'true', text: ICON[p.sev] }), h('span', { text: p.text })])); });
      body.appendChild(ul);
    }
    if (c.fix && c.fix.length) {
      body.appendChild(h('div', { class: 'edc-fix' }, [h('strong', { text: 'What to do' })].concat(c.fix.map(function (f) { return h('p', { text: f }); }))));
    }
    if (c.note) body.appendChild(h('p', { class: 'edc-note', text: c.note }));
    if (c.link) body.appendChild(h('p', { class: 'edc-note' }, [h('a', { href: c.link.href, target: '_blank', rel: 'noopener', text: c.link.text })]));
    if (c.records && c.records.length) {
      var rec = h('details', { class: 'edc-records' }, [h('summary', { text: 'Show the records (' + c.records.length + ')' })]);
      c.records.forEach(function (r) { rec.appendChild(h('code', { text: r })); });
      body.appendChild(rec);
    }
    return h('article', { class: 'edc-check ' + c.status }, [
      h('header', { class: 'edc-check-head' }, [
        h('span', { class: 'edc-badge ' + c.status, title: LABEL[c.status] }, [h('span', { 'aria-hidden': 'true', text: ICON[c.status] }), h('span', { class: 'edc-sr', text: LABEL[c.status] })]),
        h('div', null, [h('h4', { text: c.title }), h('p', { text: c.summary })])
      ]),
      body
    ]);
  }

  function reportText() {
    if (!last || last.fatal) return '';
    var lines = ['EMAIL AND DNS HEALTH CHECK: ' + last.domain, 'Checked ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), ''];
    last.cards.forEach(function (c) {
      lines.push('[' + LABEL[c.status].toUpperCase() + '] ' + c.title + ': ' + c.summary);
      (c.fix || []).forEach(function (f) { lines.push('    To do: ' + f); });
    });
    return lines.join('\n');
  }

  /* ---------- recent domains ---------- */
  function recent() { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch (e) { return []; } }
  function remember(d) {
    if (EXAMPLE) return;
    var list = recent().filter(function (x) { return x !== d; });
    list.unshift(d);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 5))); } catch (e) {}
    renderRecent();
  }
  function renderRecent() {
    var list = recent(), box = $('edc-recent-list');
    $('edc-recent').hidden = !list.length;
    box.textContent = '';
    list.forEach(function (d) {
      var b = h('button', { type: 'button', class: 'edc-chip', text: d });
      b.addEventListener('click', function () { $('edc-domain').value = d; $('edc-form').requestSubmit(); });
      box.appendChild(b);
    });
  }

  /* ---------- events ---------- */
  var busy = false;
  $('edc-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    if (busy) return;
    var domain = cleanDomain($('edc-domain').value);
    var status = $('edc-status');
    if (!domain) {
      status.hidden = false; status.className = 'edc-status bad';
      status.textContent = 'That does not look like a domain. Try something like example.co.uk.';
      return;
    }
    var note = '';
    if (/^www\./.test(domain) && domain.split('.').length > 2) { domain = domain.slice(4); note = 'Checking ' + domain + ' (email records live on the main domain, not www). '; }
    var selector = $('edc-selector').value.trim().toLowerCase().replace(/\._domainkey.*$/, '');
    busy = true;
    $('edc-go').disabled = true;
    $('edc-results').hidden = true;
    status.hidden = false; status.className = 'edc-status';
    status.textContent = note + 'Looking up ' + domain + '…';
    try {
      var rep = await run(domain, selector);
      status.hidden = true;
      render(rep);
      if (!rep.fatal) remember(domain);
      if (!EXAMPLE && history.replaceState) {
        history.replaceState(null, '', location.pathname + '?domain=' + encodeURIComponent(domain) + (selector ? '&selector=' + encodeURIComponent(selector) : ''));
      }
    } catch (err) {
      status.className = 'edc-status bad';
      status.textContent = err.message || 'Something went wrong with the lookup.';
    } finally {
      busy = false;
      $('edc-go').disabled = false;
    }
  });

  function flash(btn, text) {
    var original = btn.textContent;
    btn.textContent = text;
    setTimeout(function () { btn.textContent = original; }, 1500);
  }
  $('edc-copy').addEventListener('click', function () {
    if (navigator.clipboard) navigator.clipboard.writeText(reportText()).then(function () { flash($('edc-copy'), 'Copied'); }).catch(function () {});
  });
  $('edc-link').addEventListener('click', function () {
    if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function () { flash($('edc-link'), 'Copied'); }).catch(function () {});
  });
  $('edc-print').addEventListener('click', function () {
    document.querySelectorAll('.edc-records').forEach(function (d) { d.open = true; });
    window.print();
  });

  /* ---------- start ---------- */
  renderRecent();
  var params = new URLSearchParams(location.search);
  if (EXAMPLE) {
    document.body.classList.add('edc-example');
    $('edc-domain').value = EX;
    $('edc-form').requestSubmit();
  } else if (params.get('domain')) {
    $('edc-domain').value = params.get('domain');
    if (params.get('selector')) { $('edc-selector').value = params.get('selector'); $('edc-selector').closest('details').open = true; }
    $('edc-form').requestSubmit();
  }

  // Exposed for testing the parsers from the console; nothing in the page uses it.
  window.EmailDnsChecker = { cleanDomain: cleanDomain, orgDomain: orgDomain, keyInfo: keyInfo, txtValue: txtValue };
})();
