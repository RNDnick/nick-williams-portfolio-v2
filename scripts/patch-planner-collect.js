#!/usr/bin/env node
/**
 * Collects the data behind tools/patch-planner/ and writes data.json.
 *
 * Sources (all free, no keys): Microsoft's security feed (MSRC CVRF), CISA's KEV list,
 * FIRST's EPSS scores, and each update's support page (known issues and newer out-of-band updates).
 *
 * Each source has its own "checked" time. If one fails, its last good data is kept with
 * its old time, so the page can say that it is out of date. Zero dependencies.
 *
 * Usage: node scripts/patch-planner-collect.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const E = require('../tools/patch-planner/pp-engine.js');

const OUT = path.join(__dirname, '..', 'tools', 'patch-planner', 'data.json');
const LIVE = 'https://builtbynick.co.uk/tools/patch-planner/data.json';
const MSRC = 'https://api.msrc.microsoft.com/cvrf/v3.0/';
const KEV = 'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json';
const EPSS = 'https://epss.empiricalsecurity.com/epss_scores-current.csv.gz';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Which Microsoft product names belong to which tick-box. `version` labels the update.
const MATCH = [
  { id: 'win11', re: /^Windows 11 version (24H2|25H2|26H1|26H2|27H1|27H2) for x64/i, version: (m) => m[1].toUpperCase() },
  { id: 'win10', re: /^Windows 10 Version 22H2 for x64/i },
  { id: 'ws2025', re: /^Windows Server 2025$/ },
  { id: 'ws2022', re: /^Windows Server 2022$/ },
  { id: 'ws2019', re: /^Windows Server 2019$/ },
  { id: 'ws2016', re: /^Windows Server 2016$/ },
  { id: 'exchange', re: /^Microsoft Exchange Server (.+)$/, version: (m) => m[1].replace('Subscription Edition', 'SE') },
  { id: 'sharepoint', re: /^Microsoft SharePoint Server (Subscription Edition|2019|2016)/, version: (m) => m[1] },
  { id: 'sql', re: /^Microsoft SQL Server (20\d\d) for x64-based Systems \((.+?)\)$/, version: (m) => `${m[1]} ${m[2]}` },
  { id: 'office', re: /^Microsoft 365 Apps for Enterprise for 64-bit/, version: () => 'Microsoft 365 Apps' },
  { id: 'office', re: /^Microsoft Office LTSC (20\d\d) for 64-bit/, version: (m) => `Office LTSC ${m[1]}` },
  { id: 'entra', re: /^Microsoft Entra Connect$/ },
];
const NETFX = [
  { id: 'win11', re: /\.NET Framework (.+) on Windows 11 version (24H2|25H2|26H1|26H2|27H1|27H2)/i },
  { id: 'win10', re: /\.NET Framework (.+) on Windows 10 version 22H2/i },
  { id: 'ws2025', re: /\.NET Framework (.+) on Windows Server 2025/ },
  { id: 'ws2022', re: /\.NET Framework (.+) on Windows Server 2022/ },
  { id: 'ws2019', re: /\.NET Framework (.+) on Windows Server 2019/ },
  { id: 'ws2016', re: /\.NET Framework (.+) on Windows Server 2016/ },
];
// Flaws that only matter on machines doing a particular job. Anything unclear gets no role,
// which keeps it at full urgency. HTTP.sys is left out on purpose: more than IIS uses it.
const ROLE_RULES = [
  ['iis', /Internet Information Services|\bIIS\b/i],
  ['rdgw', /Remote Desktop Gateway|RD Gateway/i],
  ['adfs', /Active Directory Federation/i],
  ['dc', /Active Directory Domain Services|Key Distribution Center/i],
  ['dns', /DNS Server/i],
  ['dhcp', /DHCP Server/i],
  ['wsus', /Server Update Services?/i],
  ['wds', /Deployment Services/i],
];

const RESTART = ['', 'no', 'maybe', 'yes'];
const val = (x) => (x && x.Description && x.Description.Value) || '';
const isKb = (s) => /^\d{6,8}$/.test(s);
const cveUrl = (cve) => `https://msrc.microsoft.com/update-guide/vulnerability/${cve}`;

function decode(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014', rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d' };
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, c) => {
    if (c[0] !== '#') return named[c.toLowerCase()] || all;
    const n = /^#x/i.test(c) ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
}
const plain = (html) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([.,;:)])/g, '$1').trim();

function cmpBuild(a, b) {
  const x = String(a || '').split('.').map(Number), y = String(b || '').split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d;
  }
  return 0;
}

function roleOf(title, faqs) {
  for (const [id, re] of ROLE_RULES) if (re.test(title)) return id;
  // .NET web flaws are titled just ".NET Framework"; the "how could an attacker" answer names ASP.NET.
  if (/\.NET Framework/i.test(title) && faqs.some((f) => /How could an attacker/i.test(f) && /ASP\.NET application/i.test(f))) return 'iis';
  return '';
}

/** CISA's two markers: check for earlier attacks, and known use by ransomware gangs. */
const kevInfo = (v) => ({ triage: v.forensicTriage === 'Yes', ransom: v.knownRansomwareCampaignUse === 'Known' });

function readFlaw(v, kev, epss) {
  const info = (kev.get && kev.get(v.CVE)) || {};
  const threats = v.Threats || [];
  const ex = threats.filter((t) => t.Type === 1).map(val).join(';');
  const vec = ((v.CVSSScoreSets || [])[0] || {}).Vector || '';
  const title = plain((v.Title && v.Title.Value) || v.CVE);
  const faqs = (v.Notes || []).filter((n) => n.Title === 'FAQ').map((n) => plain(n.Value || ''));
  return {
    cve: v.CVE,
    title: title.replace(/ Vulnerability$/, ''),
    exploited: /Exploited:Yes/i.test(ex),
    kev: kev.has(v.CVE),
    triage: !!info.triage,
    ransom: !!info.ransom,
    public: /Publicly Disclosed:Yes/i.test(ex),
    moreLikely: /Exploitation (More Likely|Detected)/i.test(ex),
    epss: Math.round((epss.get(v.CVE) || 0) * 1000) / 1000,
    remote: /AV:N/.test(vec) && /PR:N/.test(vec) && /UI:N/.test(vec),
    critical: threats.some((t) => t.Type === 3 && val(t) === 'Critical'),
    role: roleOf(title, faqs),
    url: cveUrl(v.CVE),
  };
}

// Only flags that are set are written out, to keep the file small.
const slim = (f) => Object.fromEntries(Object.entries(f).filter(([, x]) => x));

/** Turns Microsoft's monthly document into one entry per product. Pure: no network. */
function summarise(doc, kev, epss) {
  const names = new Map(doc.ProductTree.FullProductName.map((p) => [p.ProductID, p.Value]));
  const find = (table, name) => { for (const t of table) { const m = name.match(t.re); if (m) return { t, m }; } return null; };
  const targets = new Map();
  for (const [pid, name] of names) {
    let hit = find(MATCH, name);
    if (hit) { targets.set(pid, { id: hit.t.id, line: hit.t.id, version: hit.t.version ? hit.t.version(hit.m) : '' }); continue; }
    hit = find(NETFX, name);
    if (hit) targets.set(pid, { id: hit.t.id, line: 'netfx', version: hit.m[1].replace(/ AND /g, ' and ') });
  }

  const lines = new Map(), noFix = new Map(), replacedBy = new Map(), restarts = new Map();
  // Microsoft repeats the restart answer for every flaw, but leaves some blank. Keep the most cautious one.
  const restartKey = (t, kb, build) => kb || `${t.id}|${t.version}|${build}`;
  for (const v of doc.Vulnerability || []) {
    let flaw = null;
    const get = () => flaw || (flaw = readFlaw(v, kev, epss));
    const fixedPids = new Set();
    for (const r of v.Remediations || []) {
      if (r.Type !== 2) continue;
      for (const pid of r.ProductID || []) {
        const t = targets.get(pid);
        if (!t) continue;
        fixedPids.add(pid);
        const key = `${t.id}|${t.line}`;
        if (!lines.has(key)) lines.set(key, { id: t.id, line: t.line, flaws: new Map(), versions: new Map() });
        const L = lines.get(key);
        L.flaws.set(v.CVE, get());
        if (/Hotpatch|Servicing Stack/i.test(r.SubType || '')) continue;
        if (t.line !== 'netfx' && isKb(val(r)) && isKb(r.Supercedence || '')) replacedBy.set(`${t.id}|${r.Supercedence}`, val(r));
        // Windows updates are cumulative, so the highest build is the one to install,
        // including emergency updates that came out after Patch Tuesday.
        const kb = isKb(val(r)) ? val(r) : '';
        const build = /^[\d.]+$/.test(r.FixedBuild || '') ? r.FixedBuild : '';
        const ask = ((r.RestartRequired && r.RestartRequired.Value) || '').toLowerCase(), rk = restartKey(t, kb, build);
        if (RESTART.indexOf(ask) > RESTART.indexOf(restarts.get(rk) || '')) restarts.set(rk, ask);
        const cur = L.versions.get(t.version);
        if (!cur || cmpBuild(build, cur.build) > 0 || (!cur.build && Number(kb) > Number(cur.kb))) {
          L.versions.set(t.version, { version: t.version, kb, build, url: kb ? `https://support.microsoft.com/help/${kb}` : ([r.URL, r.FixedBuild].find((x) => /^https:/.test(x || '')) || cveUrl(v.CVE)) });
        }
      }
    }
    // Affected, but with no update listed for that product.
    for (const pid of new Set((v.ProductStatuses || []).flatMap((s) => s.ProductID || []))) {
      const t = targets.get(pid);
      if (!t || fixedPids.has(pid) || (v.Remediations || []).some((r) => r.Type === 2)) continue;
      const f = get();
      if (!E.isActive(f) && !f.public) continue;
      if (!noFix.has(t.id)) noFix.set(t.id, new Map());
      noFix.get(t.id).set(v.CVE, f);
    }
  }

  const products = {};
  for (const p of E.PRODUCTS) products[p.id] = { updates: [], noFix: [...((noFix.get(p.id) || new Map()).values())].map(slim) };
  for (const L of lines.values()) {
    const flaws = [...L.flaws.values()];
    const kbs = new Map();
    for (const x of L.versions.values()) {
      // On older Windows, .NET fixes arrive inside the Windows update, which may since have been replaced.
      if (L.line === 'netfx') {
        const seen = new Set();
        while (replacedBy.has(`${L.id}|${x.kb}`) && !seen.has(x.kb)) { seen.add(x.kb); x.kb = replacedBy.get(`${L.id}|${x.kb}`); }
        if (seen.size) x.url = `https://support.microsoft.com/help/${x.kb}`;
      }
      const key = x.kb || x.url;
      if (!kbs.has(key)) kbs.set(key, { kb: x.kb, url: x.url, versions: [], restart: restarts.get(restartKey({ id: L.id, version: x.version }, x.kb, x.build)) || '' });
      if (!x.kb && x.build) (kbs.get(key).builds = kbs.get(key).builds || []).push(x.build);
      if (x.version) kbs.get(key).versions.push(x.version);
    }
    products[L.id].updates.push({
      id: `${L.id}-${L.line}`,
      name: L.line === 'netfx' ? '.NET Framework update' : '',
      kbs: [...kbs.values()],
      total: flaws.length,
      critical: flaws.filter((f) => f.critical).length,
      likely: flaws.filter((f) => E.isLikely(f) && !f.role).length,
      flaws: flaws.filter((f) => E.isActive(f) || f.public || (E.isLikely(f) && (f.remote || f.role))).map(slim),
      issues: [],
      issueStatus: 'unknown',
    });
  }
  for (const p of Object.values(products)) p.updates.sort((a, b) => (a.name ? 1 : 0) - (b.name ? 1 : 0));
  return products;
}

/**
 * Reads the known-issues part of a support page.
 * status: 'listed' | 'none' (Microsoft says it knows of none) | 'unstated' (the page doesn't say)
 */
function parseKnownIssues(html) {
  const h = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
  const heads = [...h.matchAll(/<h([2-4])[^>]*>([\s\S]*?)<\/h\1>/gi)].filter((m) => /^known issues?( in this update| with this update)?$/i.test(plain(m[2])));
  const issues = [];
  for (const m of heads) {
    const rest = h.slice(m.index + m[0].length);
    const end = rest.search(new RegExp(`<h[1-${m[1]}][\\s>]`, 'i'));
    const part = end === -1 ? rest : rest.slice(0, end);
    for (const d of part.matchAll(/<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi)) {
      const title = plain(d[1]).replace(/\.$/, '');
      const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
      if (!id || issues.some((i) => i.id === id)) continue;
      const body = plain(d[2]);
      const firstPara = [...d[2].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((p) => plain(p[1])).find((t) => t.length > 40) || body;
      const fixed = body.match(/(?:resolved|addressed|fixed) (?:by|in) [^.]*?\(?(KB\d{6,8})/i);
      issues.push({ id, title, text: firstPara.length > 320 ? firstPara.slice(0, 317).replace(/\s+\S*$/, '') + '\u2026' : firstPara, fixed: fixed ? fixed[1] : '', workaround: /\bWorkaround\b/i.test(body) });
    }
  }
  if (issues.length) return { status: 'listed', issues };
  if (/not currently aware of any (known )?issues/i.test(plain(h))) return { status: 'none', issues: [] };
  // A known-issues heading we could not read must never look like "no issues".
  return { status: 'unstated', issues: [] };
}

/**
 * Reads the list of releases beside a Windows support page: when this update came out, whether
 * Microsoft calls it out-of-band, and any newer out-of-band update for the same versions.
 * Microsoft's security feed leaves out the ones that only fix bugs. Newest first.
 * `replaces` lists what this update took over from since Patch Tuesday (`since`).
 */
function parseHistory(html, kb, since) {
  const all = new Map();
  for (const a of html.matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi)) {
    const m = plain(a[1]).match(/^([A-Z][a-z]{2})[a-z]* (\d{1,2}), (\d{4})\s*[\u2013\u2014-]\s*KB(\d{6,8})\s*\(OS Builds? ([^)]+)\)\s*(Out-of-band|Preview)?/i);
    if (!m || MONTHS.indexOf(m[1]) < 0) continue;
    const date = `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    all.set(m[4], { kb: m[4], date, oob: /out/i.test(m[6] || ''), preview: /preview/i.test(m[6] || ''), builds: new Map([...m[5].matchAll(/(\d+)\.(\d+)/g)].map((b) => [b[1], +b[2]])) });
  }
  const own = all.get(kb);
  if (!own) return { date: '', oob: false, newer: [], replaces: [] };
  const newer = [...all.values()]
    .filter((x) => x.oob && [...x.builds].some(([branch, n]) => own.builds.has(branch) && n > own.builds.get(branch)))
    .sort((a, b) => b.date.localeCompare(a.date) || Number(b.kb) - Number(a.kb))
    .map((x) => ({ kb: x.kb, date: x.date, partial: [...own.builds.keys()].some((branch) => !x.builds.has(branch)) }));
  const replaces = [...all.values()]
    .filter((x) => since && !x.preview && x.date >= since && [...x.builds].some(([branch, n]) => n < own.builds.get(branch)))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((x) => ({ kb: x.kb, date: x.date }));
  return { date: own.date, oob: own.oob, newer, replaces };
}

/** What an out-of-band update is for. It counts as security unless Microsoft says it isn't. */
function parseRelease(html) {
  const fixes = [...html.matchAll(/<(strong|b)>\s*\[([^\]<]{2,80})\]/gi)].map((m) => plain(m[2]).replace(/\s*\(known issue\)/i, ''));
  return { security: !/\bThis (is a )?non-security\b/i.test(plain(html)), fixes: [...new Set(fixes)] };
}

function secondTuesday(year, month) {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return Date.UTC(year, month, 1 + ((2 - first + 7) % 7) + 7, 18);
}

/** Newest monthly document whose Patch Tuesday has happened (documents can appear early). */
function pickMonth(list, now) {
  return list
    .map((x) => { const m = /^(\d{4})-([A-Z][a-z]{2})$/.exec(x.ID); return m && { id: x.ID, year: +m[1], month: MONTHS.indexOf(m[2]) }; })
    .filter((x) => x && x.month >= 0 && secondTuesday(x.year, x.month) <= now)
    .sort((a, b) => b.year - a.year || b.month - a.month)[0] || null;
}

/**
 * Microsoft also publishes "early" lists (such as Dec-2026) for fixes that can't wait for Patch
 * Tuesday. Use this month's, and anything already out for later months.
 */
function earlyIds(list, pick) {
  return list.map((x) => x.ID).filter((id) => {
    const a = /^([A-Z][a-z]{2})-(\d{4})$/.exec(id), b = /^(\d{4})-([A-Z][a-z]{2})$/.exec(id);
    const month = MONTHS.indexOf(a ? a[1] : b ? b[2] : ''), year = +(a ? a[2] : b ? b[1] : 0);
    if (month < 0) return false;
    const ahead = (year - pick.year) * 12 + month - pick.month;
    return ahead > 0 || (ahead === 0 && !!a);
  });
}

/** Adds early lists to the main one. A CVE in both keeps its main entry and gains any extra fixes. */
function mergeDocs(main, extras) {
  const names = new Map(main.ProductTree.FullProductName.map((p) => [p.ProductID, p]));
  const vulns = new Map((main.Vulnerability || []).map((v) => [v.CVE, v]));
  for (const d of extras) {
    for (const p of (d.ProductTree && d.ProductTree.FullProductName) || []) if (!names.has(p.ProductID)) names.set(p.ProductID, p);
    for (const v of d.Vulnerability || []) {
      const known = vulns.get(v.CVE);
      const fixes = (v.Remediations || []).filter((r) => r.Type === 2);
      vulns.set(v.CVE, known ? { ...known, Remediations: [...(known.Remediations || []), ...fixes] } : v);
    }
  }
  return { ProductTree: { FullProductName: [...names.values()] }, Vulnerability: [...vulns.values()] };
}

async function get(url, type, tries = 3, wait = 3000) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: { Accept: type === 'json' ? 'application/json' : '*/*', 'User-Agent': 'Mozilla/5.0 (compatible; patch-planner)' }, signal: AbortSignal.timeout(180000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (type === 'json') return JSON.parse((await res.text()).replace(/^\uFEFF/, ''));
      return type === 'buffer' ? Buffer.from(await res.arrayBuffer()) : await res.text();
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await new Promise((r) => setTimeout(r, wait * i));
    }
  }
}

function parseEpss(gz) {
  const map = new Map();
  for (const line of zlib.gunzipSync(gz).toString('utf8').split('\n')) {
    if (line.startsWith('CVE-')) { const [cve, score] = line.split(','); map.set(cve, parseFloat(score)); }
  }
  if (map.size < 100000) throw new Error('EPSS file looks incomplete');
  return map;
}

const valid = (d) => !!(d && d.version === 1 && d.products && d.sources);

async function previous() {
  const found = [];
  try { found.push(await get(LIVE, 'json', 1)); } catch { /* not published yet, or the site is down */ }
  try { found.push(JSON.parse(fs.readFileSync(OUT, 'utf8'))); } catch { /* first run */ }
  return found.filter(valid).sort((a, b) => Date.parse(b.generated) - Date.parse(a.generated))[0] || null;
}

async function main() {
  const now = Date.now(), stamp = new Date(now).toISOString();
  const prev = await previous();
  const src = prev ? JSON.parse(JSON.stringify(prev.sources)) : {};

  let kev, epss, data;
  try {
    const [list, k, e] = await Promise.all([get(`${MSRC}updates`, 'json'), get(KEV, 'json'), get(EPSS, 'buffer')]);
    kev = new Map(k.vulnerabilities.map((v) => [v.cveID, kevInfo(v)]));
    epss = parseEpss(e);
    if (kev.size < 1000) throw new Error('KEV list looks incomplete');
    const pick = pickMonth(list.value, now);
    if (!pick) throw new Error('No monthly document found');
    const main = await get(`${MSRC}cvrf/${pick.id}`, 'json');
    const early = [];
    for (const id of earlyIds(list.value, pick)) early.push(await get(`${MSRC}cvrf/${id}`, 'json'));
    const doc = mergeDocs(main, early);
    const products = summarise(doc, kev, epss);
    if (!products.win11.updates.length || !products.ws2022.updates.length) throw new Error('Microsoft feed has no Windows updates in it');
    data = {
      version: 1,
      generated: stamp,
      month: `${pick.year}-${String(pick.month + 1).padStart(2, '0')}`,
      released: new Date(secondTuesday(pick.year, pick.month)).toISOString().slice(0, 10),
      sources: { ...src, msrc: { checked: stamp }, kev: { checked: stamp }, epss: { checked: stamp } },
      products,
    };
  } catch (err) {
    console.error(`Collection failed, keeping the last good data: ${err.message}`);
    if (!prev) throw err;
    fs.writeFileSync(OUT, JSON.stringify(prev, null, 1) + '\n');
    return;
  }

  // Known issues: read every support page we link to. Microsoft's feed has its own flag for
  // this, but it misses some updates, so it isn't used.
  const pages = new Map();
  const old = new Map();
  if (prev) for (const p of Object.values(prev.products)) for (const u of p.updates) for (const k of u.kbs) if (k.kb && k.read) old.set(k.kb, k.read);
  const kbs = [...new Set(Object.values(data.products).flatMap((p) => p.updates.flatMap((u) => u.kbs.map((k) => k.kb))).filter(Boolean))];
  let failed = 0;
  // Microsoft refuses requests for a short while after about 30 in quick succession, so go gently.
  const page = async (n) => {
    await new Promise((r) => setTimeout(r, 1500));
    return get(`https://support.microsoft.com/help/${n}`, 'text', 3, 15000);
  };
  for (const kb of kbs) {
    try {
      const html = await page(kb), read = parseKnownIssues(html), h = parseHistory(html, kb, data.released);
      Object.assign(read, { date: h.date, oob: h.oob });
      if (h.replaces.length) read.replaces = h.replaces;
      if (h.newer.length) {
        // Usually one. If there are several, the newest contains the rest, so show it with everything they fix.
        const releases = [];
        for (const n of h.newer) {
          const body = await page(n.kb);
          releases.push(parseRelease(body));
          for (const i of parseKnownIssues(body).issues) if (!read.issues.some((x) => x.id === i.id)) read.issues.push(i);
        }
        if (read.issues.length) read.status = 'listed';
        read.newer = { ...h.newer[0], url: `https://support.microsoft.com/help/${h.newer[0].kb}`, security: releases.some((r) => r.security), fixes: [...new Set(releases.flatMap((r) => r.fixes))] };
      }
      pages.set(kb, read);
    } catch (e) { failed++; console.error(e.message); pages.set(kb, old.get(kb) || { status: 'unread', issues: [] }); }
  }
  if (!failed) data.sources.issues = { checked: stamp };
  else if (!data.sources.issues) data.sources.issues = { checked: '' };
  for (const p of Object.values(data.products)) for (const u of p.updates) {
    const reads = u.kbs.map((k) => { if (k.kb) k.read = pages.get(k.kb); return k.kb ? k.read : { status: 'unstated', issues: [] }; });
    for (const r of reads) for (const i of r.issues) if (!u.issues.some((x) => x.id === i.id)) u.issues.push(i);
    for (const k of u.kbs) if (k.read) { k.date = k.read.date || ''; k.oob = !!k.read.oob; if (k.read.newer) k.newer = k.read.newer; if (k.read.replaces) k.replaces = k.read.replaces; }
    const has = (s) => reads.some((r) => r.status === s);
    u.issueStatus = u.issues.length ? 'listed' : has('unread') ? 'unread' : has('unstated') ? 'unstated' : 'none';
  }

  fs.writeFileSync(OUT, JSON.stringify(data, null, 1) + '\n');
  console.log(`Patch Planner data: ${data.month}, ${kbs.length} support pages read, ${failed} failed`);
}

module.exports = { kevInfo, summarise, parseKnownIssues, parseHistory, parseRelease, earlyIds, mergeDocs, pickMonth, secondTuesday, cmpBuild, roleOf, parseEpss };
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
