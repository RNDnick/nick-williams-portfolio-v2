// Run with: node --test tests/patch-planner/patch-planner.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../tools/patch-planner/pp-engine.js');
const C = require('../../scripts/patch-planner-collect.js');

const flaw = (x) => Object.assign({ cve: 'CVE-1', epss: 0 }, x);
const group = (f, ctx) => E.classify(flaw(f), Object.assign({ net: false, roles: {} }, ctx)).group;

test('exploited or KEV-listed flaws are Now, internet-facing or not', () => {
  assert.equal(group({ exploited: true }), 'now');
  assert.equal(group({ kev: true }), 'now');
});
test('likely flaws are Now only when reachable without sign-in and internet-facing', () => {
  assert.equal(group({ moreLikely: true, remote: true }, { net: true }), 'now');
  assert.equal(group({ epss: 0.1, remote: true }, { net: true }), 'now');
  assert.equal(group({ moreLikely: true, remote: true }), 'week');
  assert.equal(group({ moreLikely: true }, { net: true }), 'week');
  assert.equal(group({ epss: 0.099, remote: true }, { net: true }), 'normal');
});
test('public and critical flaws are This week; the rest are Normal', () => {
  assert.equal(group({ public: true }), 'week');
  assert.equal(group({ critical: true }), 'week');
  assert.equal(group({}), 'normal');
});
test('a flaw tied to a job is Now only if that job is ticked, but never hidden when attacked', () => {
  const f = { exploited: true, role: 'iis' };
  assert.equal(group(f, { roles: { iis: true } }), 'now');
  assert.equal(group(f, { roles: { dns: true } }), 'week');
  assert.equal(group({ moreLikely: true, remote: true, role: 'dhcp' }, { net: true }), 'normal');
});
test('the worst flaw decides, and counts alone can reach This week', () => {
  const u = { total: 700, critical: 3, likely: 2, flaws: [flaw({ public: true }), flaw({ cve: 'CVE-2', exploited: true })] };
  const a = E.assess(u, { net: false, roles: {} });
  assert.equal(a.group, 'now'); assert.equal(a.flaw.cve, 'CVE-2');
  assert.equal(E.assess({ critical: 1, likely: 0, flaws: [] }, { roles: {} }).why, 'critical');
  assert.equal(E.assess({ critical: 0, likely: 0, flaws: [] }, { roles: {} }).group, 'normal');
});

const issue = { id: 'x', title: 'Bluetooth', text: 't' };
const data = () => ({ month: '2026-12', sources: {}, products: {
  ws2022: { updates: [{ id: 'a', kbs: [], total: 1, critical: 0, likely: 0, flaws: [flaw({ exploited: true })], issues: [issue] }], noFix: [] },
  sql: { updates: [{ id: 'b', kbs: [], total: 1, critical: 0, likely: 0, flaws: [], issues: [] }], noFix: [] },
  exchange: { updates: [], noFix: [flaw({ cve: 'CVE-9', exploited: true, url: 'u' })] } } });

test('known issues warn but never change the group', () => {
  const withIssue = E.plan(data(), { have: { ws2022: true } }, null);
  const d = data(); d.products.ws2022.updates[0].issues = [];
  assert.equal(withIssue.now.length, 1);
  assert.equal(E.plan(d, { have: { ws2022: true } }, null).now.length, 1);
});
test('issues are serious until an approved review for the same month says otherwise', () => {
  const rev = (x) => Object.assign({ month: '2026-12', approved: true, issues: { x: { level: 'minor' } } }, x);
  const level = (r) => { const i = E.plan(data(), { have: { ws2022: true } }, r).now[0].issues[0]; return [i.level, i.reviewed]; };
  assert.deepEqual(level(null), ['serious', false]);
  assert.deepEqual(level(rev({})), ['minor', true]);
  assert.deepEqual(level(rev({ approved: false })), ['serious', false]);
  assert.deepEqual(level(rev({ month: '2026-11' })), ['serious', false]);
});
test('an attacked flaw with no update becomes a job, and a reviewed job replaces it', () => {
  const auto = E.plan(data(), { have: { exchange: true } }, null);
  assert.equal(auto.jobs.length, 1); assert.equal(auto.missing.length, 1);
  const rev = { month: '2026-12', approved: true, jobs: [{ text: 'Do this', products: ['exchange'], cve: 'CVE-9' }, { text: 'Not mine', products: ['sql'] }] };
  assert.deepEqual(E.plan(data(), { have: { exchange: true } }, rev).jobs.map((j) => j.text), ['Do this']);
});
test('products and jobs that run on IIS count as IIS', () => {
  assert.equal(E.effectiveRoles({ have: { exchange: true }, roles: {} }).iis, true);
  assert.equal(E.effectiveRoles({ have: {}, roles: { wsus: true } }).iis, true);
  assert.equal(E.effectiveRoles({ have: { sql: true }, roles: { dns: true } }).iis, undefined);
});
test('only ticked products are shown', () => {
  const p = E.plan(data(), { have: { sql: true } }, null);
  assert.deepEqual([p.now.length, p.week.length, p.normal.length, p.jobs.length], [0, 0, 1, 0]);
});
test('old or missing check times count as stale', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  assert.deepEqual(E.staleSources({ sources: { a: { checked: '2026-12-16T00:00:00Z' }, b: { checked: '2026-12-14T00:00:00Z' }, c: { checked: '' } } }, now), ['b', 'c']);
});

test('Patch Tuesday dates and month choice', () => {
  const day = (y, m) => new Date(C.secondTuesday(y, m)).toISOString().slice(0, 10);
  assert.equal(day(2026, 11), '2026-12-08');
  assert.equal(day(2027, 5), '2027-06-08');
  const list = [{ ID: '2026-Nov' }, { ID: '2026-Dec' }, { ID: 'Dec-2026' }, { ID: '2027-Jan' }];
  assert.equal(C.pickMonth(list, Date.parse('2026-12-16T00:00:00Z')).id, '2026-Dec');
  assert.equal(C.pickMonth(list, Date.parse('2027-01-05T00:00:00Z')).id, '2026-Dec');
  assert.equal(C.pickMonth(list, Date.parse('2027-01-13T00:00:00Z')).id, '2027-Jan');
});
test('builds compare as numbers, not text', () => {
  assert.ok(C.cmpBuild('10.0.26100.10251', '10.0.26100.9974') > 0);
});
test('known-issue pages: listed, none, and unreadable are told apart', () => {
  const listed = C.parseKnownIssues('<h2>Known issues in this update</h2><details><summary>Files &amp; folders break</summary><p><strong>Symptoms</strong></p><p>After installing this update, some files might not open at all.</p><p>This issue was resolved by Windows updates released December 11 (<a>KB5143899</a>)</p></details><h2>Next</h2><details><summary>Not an issue</summary></details>');
  assert.equal(listed.status, 'listed');
  assert.deepEqual(listed.issues.map((i) => [i.title, i.fixed]), [['Files & folders break', 'KB5143899']]);
  assert.equal(C.parseKnownIssues('<h2>Known issues in this update</h2><p>Microsoft is not currently aware of any issues with this update.</p>').status, 'none');
  assert.equal(C.parseKnownIssues('<h2>Known issues in this update</h2><p>A new layout</p>').status, 'unstated');
  assert.equal(C.parseKnownIssues('<p>Nothing here</p>').status, 'unstated');
});
test('the newest cumulative update wins, and hotpatches are ignored', () => {
  const fix = (kb, build, SubType = 'Security Update', Supercedence) => ({ Type: 2, Description: { Value: kb }, FixedBuild: build, SubType, Supercedence, ProductID: ['1'] });
  const vuln = (CVE, Remediations) => ({ CVE, Title: { Value: CVE }, Threats: [], Notes: [], ProductStatuses: [{ ProductID: ['1'] }], Remediations });
  const doc = { ProductTree: { FullProductName: [{ ProductID: '1', Value: 'Windows Server 2022' }, { ProductID: '2', Value: 'Microsoft .NET Framework 4.7 on Windows Server 2022' }] }, Vulnerability: [
    vuln('CVE-A', [fix('5133464', '10.0.20348.6016')]),
    vuln('CVE-B', [fix('5143584', '10.0.20348.6019', 'Security Update', '5133464'), fix('5199999', '10.0.20348.9999', 'Security Hotpatch Update')]),
    vuln('CVE-C', [Object.assign(fix('5133464', '4.7.1'), { ProductID: ['2'] })]),
  ] };
  const u = C.summarise(doc, new Set(), new Map()).ws2022.updates;
  assert.equal(u[0].kbs[0].kb, '5143584'); assert.equal(u[0].total, 2);
  assert.equal(u[1].kbs[0].kb, '5143584');
});
test('roles come from clear wording only', () => {
  assert.equal(C.roleOf('Microsoft Internet Information Services Remote Code Execution', []), 'iis');
  assert.equal(C.roleOf('HTTP.sys Information Disclosure', []), '');
  assert.equal(C.roleOf('.NET Framework Remote Code Execution', ['How could an attacker exploit this? Send a request to an affected ASP.NET application']), 'iis');
  assert.equal(C.roleOf('.NET Framework Remote Code Execution', ['Open a file']), '');
});

// ---------- restarts ----------
const fixFor = (kb, restart, extra) => Object.assign({ Type: 2, Description: { Value: kb }, FixedBuild: '10.0.1.1', SubType: 'Security Update', ProductID: ['1'] }, restart ? { RestartRequired: { Value: restart } } : {}, extra);
const collect = (name, ...fixes) => C.summarise({
  ProductTree: { FullProductName: [{ ProductID: '1', Value: name }] },
  Vulnerability: fixes.map((r, i) => ({ CVE: 'CVE-' + i, Title: { Value: 'T' }, Threats: [], Notes: [], ProductStatuses: [], Remediations: [r] })),
}, new Set(), new Map());

test('the restart answer is found even if only one flaw states it', () => {
  const restart = (...fixes) => collect('Windows Server 2022', ...fixes).ws2022.updates[0].kbs[0].restart;
  assert.equal(restart(fixFor('5143584'), fixFor('5143584', 'Yes')), 'yes');
  assert.equal(restart(fixFor('5143584', 'Yes'), fixFor('5143584')), 'yes');
  assert.equal(restart(fixFor('5143584', 'No'), fixFor('5143584', 'Maybe')), 'maybe');
  assert.equal(restart(fixFor('5143584')), '');
});
test('a replaced update does not lend its restart answer to the newer one', () => {
  const u = collect('Windows Server 2022', fixFor('5133464', 'Yes', { FixedBuild: '10.0.1.0' }), fixFor('5143584')).ws2022.updates[0];
  assert.deepEqual([u.kbs[0].kb, u.kbs[0].restart], ['5143584', '']);
});
test('products without KB numbers get a restart answer too', () => {
  assert.equal(collect('Microsoft Entra Connect', fixFor('Release Notes', 'No')).entra.updates[0].kbs[0].restart, 'no');
});
test('an update with several KBs never sounds safer than its worst one', () => {
  const r = (...list) => E.restartOf({ kbs: list.map((restart) => ({ restart })) });
  assert.equal(r('yes', 'yes'), 'yes');
  assert.equal(r('yes', 'maybe'), 'some');
  assert.equal(r('no', 'maybe'), 'maybe');
  assert.equal(r('no', ''), 'unstated');
  assert.equal(r('no'), 'no');
  assert.equal(E.restartOf({ kbs: [{}] }), 'unstated'); // data collected before restarts were added
});

// ---------- done ----------
const withKb = (kb) => { const d = data(); d.products.ws2022.updates[0].kbs = [{ kb, url: 'u' + kb, versions: [] }]; return d; };
const mine = (done) => ({ have: { ws2022: true, sql: true }, done });

test('a done update moves out of its group and keeps its details', () => {
  const d = withKb('100'), key = E.plan(d, mine({}), null).now[0].key;
  const p = E.plan(d, mine({ [key]: true }), null);
  assert.deepEqual([p.now.length, p.normal.length, p.done.length], [0, 1, 1]);
  assert.equal(p.done[0].group, 'now');
});
test('a newer KB brings a done update back, and says so', () => {
  const key = E.plan(withKb('100'), mine({}), null).now[0].key;
  const p = E.plan(withKb('200'), mine({ [key]: true }), null);
  assert.deepEqual([p.now.length, p.done.length, p.now[0].replaced], [1, 0, true]);
  assert.equal(E.plan(withKb('200'), mine({}), null).now[0].replaced, false);
});
test('done does not carry into the next month, even for the same link', () => {
  const d = withKb('100'), key = E.plan(d, mine({}), null).now[0].key;
  d.month = '2027-01';
  const p = E.plan(d, mine({ [key]: true }), null);
  assert.deepEqual([p.done.length, p.now[0].replaced], [0, false]);
});
test('KB order does not affect done', () => {
  const u = (...k) => ({ id: 'a', kbs: k.map((kb) => ({ kb })) });
  assert.equal(E.updateKey(u('1', '2'), '2026-12'), E.updateKey(u('2', '1'), '2026-12'));
});
test('a newer version of a product without KBs counts as a new update', () => {
  const key = (build) => E.updateKey(collect('Microsoft 365 Apps for Enterprise for 64-bit Systems', fixFor('Release Notes', '', { FixedBuild: build })).office.updates[0], '2026-12');
  assert.notEqual(key('16.0.20625.20014'), key('16.0.20625.20099'));
});
test('Microsoft 365 Apps links to the Office updates page, and a changed link never undoes done', () => {
  const k = collect('Microsoft 365 Apps for Enterprise for 64-bit Systems', fixFor('Release Notes', '', { FixedBuild: 'https://aka.ms/OfficeSecurityReleases' })).office.updates[0].kbs[0];
  assert.equal(k.url, 'https://aka.ms/OfficeSecurityReleases');
  const key = (url) => E.updateKey({ id: 'office', kbs: [{ kb: '', url }] }, '2026-12');
  assert.equal(key('https://a'), key('https://b'));
});

// ---------- out-of-band updates ----------
const nav = (...lines) => lines.map((l) => `<li><a href="x">${l}</a></li>`).join('');
const PAGE = nav(
  'December 11, 2026&#x2014;KB5143901 (OS Build 28000.3784) Out-of-band',
  'December 11, 2026—KB5143899 (OS Builds 26300.10253, 26200.10253 and 26100.10253) Out-of-band',
  'December 10, 2026—KB5143579 (OS Builds 26300.10251, 26200.10251 and 26100.10251) Out-of-band',
  'December 8, 2026—KB5135566 (OS Builds 26300.10248, 26200.10248 and 26100.10248)',
  'November 19, 2026—KB5132057 (OS Builds 26300.10075 and 26200.10075) Preview');

test('a newer out-of-band update for the same Windows version is found', () => {
  const h = C.parseHistory(PAGE, '5143579');
  assert.deepEqual([h.date, h.oob], ['2026-12-10', true]);
  assert.deepEqual(h.newer.map((n) => [n.kb, n.date, n.partial]), [['5143899', '2026-12-11', false]]);
});
test('the Patch Tuesday update is not called out-of-band, and previews are never suggested', () => {
  const h = C.parseHistory(PAGE, '5135566');
  assert.deepEqual([h.date, h.oob, h.newer[0].kb], ['2026-12-08', false, '5143899']);
  const p = C.parseHistory(nav('December 8, 2026—KB5000001 (OS Build 1.5)', 'December 18, 2026—KB5000002 (OS Build 1.9) Preview'), '5000001');
  assert.deepEqual(p.newer, []);
});
test('an out-of-band update covering only some versions is marked partial', () => {
  const h = C.parseHistory(nav('December 8, 2026—KB5000001 (OS Builds 1.5 and 2.5)', 'December 12, 2026—KB5000002 (OS Build 2.7) Out-of-band'), '5000001');
  assert.equal(h.newer[0].partial, true);
});
test('a page without an update history gives no date and no newer update', () => {
  assert.deepEqual(C.parseHistory('<p>SQL Server</p>', '5136063'), { date: '', oob: false, newer: [], replaces: [] });
});
test('only updates Microsoft calls non-security count as bug fixes', () => {
  const bug = C.parseRelease('<p>This is a non-security out-of-band (OOB) update for Windows 11.</p><li><strong>[Bluetooth calling (known issue)]</strong> Fixed: text</li><li><strong>[Bluetooth calling (known issue)]</strong> Fixed: text</li><p>[Group Policy name listed below]. For</p>');
  assert.deepEqual(bug, { security: false, fixes: ['Bluetooth calling'] });
  const sec = C.parseRelease('<p>It includes additional non-security improvements.</p><p>This security update contains fixes</p><li><strong>[IIS]</strong> Security: text</li>');
  assert.deepEqual(sec, { security: true, fixes: ['IIS'] });
});
test('a bug-fix update leaves done alone; a security one brings the update back', () => {
  const withNewer = (security) => { const d = withKb('100'); d.products.ws2022.updates[0].kbs[0].newer = { kb: '200', security }; return d; };
  const key = E.plan(withKb('100'), mine({}), null).now[0].key;
  assert.equal(E.plan(withNewer(false), mine({ [key]: true }), null).done.length, 1);
  assert.equal(E.plan(withNewer(null), mine({ [key]: true }), null).done.length, 1);
  const back = E.plan(withNewer(true), mine({ [key]: true }), null);
  assert.deepEqual([back.done.length, back.now[0].replaced], [0, true]);
  // once the security feed catches up and lists 200 itself, a tick on it still counts
  assert.equal(E.plan(withKb('200'), mine({ [back.now[0].key]: true }), null).done.length, 1);
});
test('early lists for this month and later ones are used, older ones are not', () => {
  const list = ['2026-Nov', 'Nov-2026', '2026-Dec', 'Dec-2026', 'Jan-2027', '2027-Jan', 'Odd'].map((ID) => ({ ID }));
  assert.deepEqual(C.earlyIds(list, C.pickMonth(list, Date.parse('2026-12-20T00:00:00Z'))), ['Dec-2026', 'Jan-2027', '2027-Jan']);
});
test('an early list adds new vulnerabilities and updates without repeating known ones', () => {
  const doc = (vulns) => ({ ProductTree: { FullProductName: [{ ProductID: '1', Value: 'Windows Server 2022' }] }, Vulnerability: vulns });
  const v = (CVE, ...r) => ({ CVE, Title: { Value: CVE }, Threats: [{ Type: 1, Description: { Value: 'Exploited:Yes' } }], Notes: [], ProductStatuses: [{ ProductID: ['1'] }], Remediations: r });
  const main = doc([v('CVE-A', fixFor('5000001', 'Yes', { FixedBuild: '10.0.1.5' }))]);
  const early = doc([v('CVE-A'), v('CVE-B', fixFor('5000002', 'Yes', { FixedBuild: '10.0.1.9' }))]);
  const p = C.summarise(C.mergeDocs(main, [early]), new Set(), new Map()).ws2022;
  assert.deepEqual([p.updates[0].kbs[0].kb, p.updates[0].total, p.noFix.length], ['5000002', 2, 0]);
});
test('updates replaced since Patch Tuesday are listed, but not earlier months or previews', () => {
  const r = (kb, since) => C.parseHistory(PAGE, kb, since).replaces;
  assert.deepEqual(r('5143579', '2026-12-08'), [{ kb: '5135566', date: '2026-12-08' }]);
  assert.deepEqual(r('5135566', '2026-12-08'), []);
  assert.deepEqual(r('5143579', '2026-11-10').map((x) => x.kb), ['5135566']); // the November preview is left out
  assert.deepEqual(C.parseHistory('<p>Exchange</p>', '5133456', '2026-12-08').replaces, []);
});

// ---------- already attacked? ----------
const hit = (x) => flaw(Object.assign({ cve: 'CVE-7', title: 'Web bug', kev: true, url: 'u7' }, x));
const attacked = (...flaws) => { const d = withKb('100'); d.products.ws2022.updates[0].flaws = flaws; return d; };
const checks = (d, choices, rev) => E.plan(d, Object.assign({ have: { ws2022: true } }, choices), rev || null).checks;

test('CISA markers for earlier attacks and ransomware are collected', () => {
  const kev = new Map([['CVE-0', { triage: true, ransom: false }]]);
  const doc = { ProductTree: { FullProductName: [{ ProductID: '1', Value: 'Windows Server 2022' }] }, Vulnerability: [{ CVE: 'CVE-0', Title: { Value: 'T' }, Threats: [], Notes: [], ProductStatuses: [], Remediations: [fixFor('5000001')] }] };
  const f = C.summarise(doc, kev, new Map()).ws2022.updates[0].flaws[0];
  assert.deepEqual([f.kev, f.triage, f.ransom], [true, true, undefined]);
  assert.deepEqual(C.kevInfo({ cveID: 'x', forensicTriage: 'Yes', knownRansomwareCampaignUse: 'Known' }), { triage: true, ransom: true });
  assert.deepEqual(C.kevInfo({ cveID: 'x', forensicTriage: 'No', knownRansomwareCampaignUse: 'Unknown' }), { triage: false, ransom: false });
});
test('a check appears when CISA asks for one or ransomware uses it, and not otherwise', () => {
  assert.equal(checks(attacked(hit({ triage: true })))[0].cve, 'CVE-7');
  assert.equal(checks(attacked(hit({ ransom: true }))).length, 1);
  assert.equal(checks(attacked(hit({}))).length, 0);
});
test('no check for a server job you have not ticked', () => {
  const d = attacked(hit({ triage: true, role: 'iis' }));
  assert.equal(checks(d).length, 0);
  assert.equal(checks(d, { roles: { iis: true } }).length, 1);
});
test('the check stays after the update is marked done, because patching does not remove an attacker', () => {
  const d = attacked(hit({ triage: true })), key = E.plan(d, { have: { ws2022: true } }, null).now[0].key;
  const p = E.plan(d, { have: { ws2022: true }, done: { [key]: true } }, null);
  assert.deepEqual([p.done.length, p.checks.length], [1, 1]);
});
test('one vulnerability in two products is one check naming both', () => {
  const d = attacked(hit({ triage: true }));
  d.products.sql.updates[0].flaws = [hit({ triage: true })];
  const c = checks(d, { have: { ws2022: true, sql: true } });
  assert.deepEqual(c.map((x) => x.products), [['Windows Server 2022', 'SQL Server']]);
});
test('an attacked vulnerability with no update still gets a check', () => {
  const d = data(); d.products.exchange.noFix = [hit({ triage: true })];
  assert.deepEqual(checks(d, { have: { exchange: true } })[0].products, ['Exchange Server']);
});
test('signs come only from an approved review for the same month', () => {
  const d = attacked(hit({ triage: true })), rev = (x) => Object.assign({ month: '2026-12', approved: true, checks: { 'CVE-7': { name: 'Nick', signs: ['s'], links: [{ text: 'g', url: 'https://g' }] } } }, x);
  assert.deepEqual(checks(d, {}, rev({}))[0].signs, ['s']);
  assert.deepEqual(checks(d, {}, rev({ approved: false }))[0].signs, []);
  assert.deepEqual(checks(d, {}, rev({ month: '2026-11' }))[0].signs, []);
});

// ---------- server job boxes ----------
const jobs = (d, have, roles) => Object.fromEntries(E.roleEffects(d, { have, roles: roles || {} }, null).map((r) => [r.id, r]));
const iisMonth = () => attacked(flaw({ exploited: true, role: 'iis' }));

test('a job box matters only if ticking it would change this plan', () => {
  const r = jobs(iisMonth(), { ws2022: true });
  assert.deepEqual([r.iis.matters, r.wsus.matters, r.rdgw.matters, r.dns.matters], [true, true, true, false]);
  // already Now for another reason, so the job cannot move it
  const busy = jobs(attacked(flaw({ exploited: true, role: 'iis' }), flaw({ cve: 'CVE-2', kev: true })), { ws2022: true });
  assert.equal(busy.iis.matters, false);
});
test('a box that only adds an attack check still matters', () => {
  const r = jobs(attacked(flaw({ cve: 'CVE-2', kev: true }), hit({ triage: true, role: 'dns' })), { ws2022: true });
  assert.equal(r.dns.matters, true);
});
test('IIS says what it is counted for', () => {
  assert.deepEqual(jobs(iisMonth(), { ws2022: true, exchange: true }).iis.because, ['Exchange Server']);
  assert.deepEqual(jobs(iisMonth(), { ws2022: true }, { wsus: true }).iis.because, ['WSUS update server']);
  assert.deepEqual(jobs(iisMonth(), { ws2022: true }).iis.because, []);
  assert.equal(jobs(iisMonth(), { ws2022: true, exchange: true }).iis.matters, false);
});
test('the difference between two plans lists moves and attack checks', () => {
  const d = attacked(hit({ triage: true, role: 'iis' })), p = (roles) => E.plan(d, { have: { ws2022: true }, roles }, null);
  assert.deepEqual(E.planDiff(p({}), p({ iis: true })), { moved: { now: 1 }, checks: 1 });
  assert.deepEqual(E.planDiff(p({ iis: true }), p({})), { moved: { week: 1 }, checks: -1 });
  assert.deepEqual(E.planDiff(p({}), p({ dns: true })), { moved: {}, checks: 0 });
});
test('a likely vulnerability tied to a server job is kept even if it needs local access', () => {
  const doc = { ProductTree: { FullProductName: [{ ProductID: '1', Value: 'Windows Server 2022' }] }, Vulnerability: [{ CVE: 'CVE-0', Title: { Value: 'Windows DNS Server Elevation' }, Threats: [{ Type: 1, Description: { Value: 'Exploitation More Likely' } }], Notes: [], ProductStatuses: [], Remediations: [fixFor('5000001')] }] };
  const u = C.summarise(doc, new Set(), new Map()).ws2022.updates[0];
  assert.equal(E.assess(u, { roles: { dns: true } }).group, 'week');
  assert.equal(E.assess(u, { roles: {} }).group, 'normal');
});
