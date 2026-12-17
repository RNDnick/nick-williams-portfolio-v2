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
