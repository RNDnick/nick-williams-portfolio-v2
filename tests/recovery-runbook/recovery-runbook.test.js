// Run with: node --test tests/recovery-runbook/recovery-runbook.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../tools/recovery-runbook/rr-engine.js');
const S = require('../../tools/recovery-runbook/rr-store.js');

const MIN = 60000, T0 = Date.UTC(2026, 11, 27, 9, 0);
const ex = () => E.exampleState(T0);
const byName = (plan, name) => plan.systems.find((s) => s.name === name);
const sys = (id, deps, mins, rto) => E.blankSystem({ id, name: id, deps: deps || [], mins: { mins: mins || 10, unit: 'min' }, rto: { mins: rto || 0, unit: 'min' } });

test('worked example: longest chain 100 minutes, one person 110', () => {
  const o = E.order(ex().plan.systems);
  assert.equal(o.parallel, 100);
  assert.equal(o.serial, 110);
  assert.equal(o.waves.length, 6);
});
test('worked example: the order system misses its 90 minute RTO by 10', () => {
  const p = ex().plan, o = E.order(p.systems), s = byName(p, 'Order system');
  assert.equal(o.finish[s.id], 100);
  assert.equal(E.lateBy(s, o), 10);
  assert.equal(E.lateBy(byName(p, 'Email'), o), 0);
});
test('order: a system waits for its slowest dependency', () => {
  const o = E.order([sys('c', ['a', 'b'], 5), sys('a', [], 10), sys('b', [], 30)]);
  assert.equal(o.start.c, 30); assert.equal(o.finish.c, 35);
  assert.deepEqual(o.waves, [['a', 'b'], ['c']]);
});
test('order: circular dependencies are named, not just anything stuck behind them', () => {
  const o = E.order([sys('a', ['b']), sys('b', ['a']), sys('c', ['a']), sys('d')]);
  assert.deepEqual(o.cycle.slice().sort(), ['a', 'b']);
  assert.equal(o.waves.length, 0);
});
test('order: dependencies outside the list are treated as already up', () => {
  assert.equal(E.order([sys('b', ['a'], 10)]).finish.b, 10);
});
test('order: an empty plan is not an error', () => {
  const o = E.order([]);
  assert.equal(o.cycle, null); assert.equal(o.parallel, 0);
});
test('scope: the failed system plus everything that depends on it', () => {
  const list = [sys('a'), sys('b', ['a']), sys('c', ['b']), sys('d')];
  assert.deepEqual(E.scope(list, 'power'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(E.scope(list, 'server', 'b'), ['b', 'c']);
  assert.deepEqual(E.scope(list, 'disk', 'nope'), []);
});
test('parseTime rejects nonsense and handles units', () => {
  assert.equal(E.parseTime('1.5', 'h').mins, 90);
  assert.equal(E.parseTime('', 'min').mins, 0);
  assert.equal(E.parseTime('-1', 'h'), null);
  assert.equal(E.parseTime('ten', 'h'), null);
  assert.equal(E.parseTime('366', 'd'), null);
});
test('run: a system cannot start until what it needs is proved', () => {
  const r = E.newRun([sys('a'), sys('b', ['a'])], { kind: 'power', rehearsal: true, failedAt: T0, now: T0 });
  assert.deepEqual(E.blockers(r, 'b').map((s) => s.id), ['a']);
  assert.throws(() => E.advance(r, 'b', T0 + MIN));
  E.advance(r, 'a', T0 + MIN); E.advance(r, 'a', T0 + 2 * MIN);
  assert.equal(E.stage(r, 'a'), 'restored');
  assert.equal(E.blockers(r, 'b').length, 1);
  E.advance(r, 'a', T0 + 3 * MIN);
  assert.equal(E.blockers(r, 'b').length, 0);
  E.advance(r, 'b', T0 + 4 * MIN);
  assert.equal(E.stage(r, 'b'), 'started');
});
test('run: an override needs a reason and is logged', () => {
  const r = E.newRun([sys('a'), sys('b', ['a'])], { kind: 'power', rehearsal: false, failedAt: T0, now: T0 });
  assert.throws(() => E.advance(r, 'b', T0, '  '));
  E.advance(r, 'b', T0 + MIN, 'Runs without it for now');
  assert.ok(r.log.some((x) => x.type === 'override' && /Runs without it for now/.test(x.text)));
});
test('run: undo steps back one stage', () => {
  const r = E.newRun([sys('a')], { kind: 'power', rehearsal: true, failedAt: T0, now: T0 });
  E.advance(r, 'a', T0 + MIN); E.advance(r, 'a', T0 + 2 * MIN);
  E.undo(r, 'a', T0 + 3 * MIN);
  assert.equal(E.stage(r, 'a'), 'started');
  E.undo(r, 'a', T0 + 3 * MIN); E.undo(r, 'a', T0 + 3 * MIN);
  assert.equal(E.stage(r, 'a'), 'waiting');
});
test('run: later plan edits do not change a run in progress', () => {
  const list = [sys('a', [], 10)], r = E.newRun(list, { kind: 'power', rehearsal: true, failedAt: T0, now: T0 });
  list[0].name = 'changed';
  assert.equal(r.systems[0].name, 'a');
});
test('report: the RTO is measured from the failure, not from pressing start', () => {
  const r = E.newRun([sys('a', [], 10, 30)], { kind: 'power', rehearsal: false, failedAt: T0, now: T0 + 25 * MIN });
  E.advance(r, 'a', T0 + 25 * MIN); E.advance(r, 'a', T0 + 34 * MIN); E.advance(r, 'a', T0 + 35 * MIN);
  E.finish(r, T0 + 36 * MIN);
  const rep = E.report(r);
  assert.equal(rep.rows[0].actual, 10); assert.equal(rep.rows[0].back, 35);
  assert.equal(rep.rows[0].met, false); assert.equal(rep.total, 35); assert.equal(rep.missed, 1);
});
test('report: an unfinished system gives no total and an RTO that is not met', () => {
  const r = E.newRun([sys('a', [], 10, 30), sys('b')], { kind: 'power', rehearsal: false, failedAt: T0, now: T0 });
  ['a', 'a', 'a'].forEach((id, i) => E.advance(r, id, T0 + (i + 1) * MIN));
  E.finish(r, T0 + 60 * MIN);
  const rep = E.report(r);
  assert.equal(rep.total, null); assert.equal(rep.proved, 1);
  assert.equal(rep.rows.find((x) => x.name === 'b').met, null);
});
test('report text says when it was only a rehearsal', () => {
  const st = ex();
  assert.match(E.reportText(st.history[0], st.plan), /REHEARSAL/);
});
test('measured times go into the plan only for systems that were proved', () => {
  const list = [sys('a', [], 10), sys('b', [], 10)];
  const r = E.newRun(list, { kind: 'power', rehearsal: true, failedAt: T0, now: T0 });
  E.advance(r, 'a', T0); E.advance(r, 'a', T0 + 20 * MIN); E.advance(r, 'a', T0 + 21 * MIN);
  E.finish(r, T0 + 22 * MIN);
  assert.equal(E.applyMeasured(list, r), 1);
  assert.equal(list[0].mins.mins, 21); assert.equal(list[1].mins.mins, 10);
});
test('readiness: flags missing details, late RTOs and old or missing rehearsals', () => {
  const s = E.blankSystem({ id: 'x', name: 'X', mins: { mins: 60, unit: 'min' }, rto: { mins: 30, unit: 'min' } });
  const kinds = E.readiness([s], [], T0).map((g) => g.kind);
  assert.deepEqual(kinds, ['rto', 'owner', 'proof', 'backup', 'rehearse']);
});
test('readiness: a rehearsal counts for 12 months, and only for systems proved in a finished run', () => {
  const list = [Object.assign(sys('a'), { owner: 'o', proof: 'p', backup: 'b' })];
  const r = E.newRun(list, { kind: 'power', rehearsal: true, failedAt: T0, now: T0 });
  [1, 2, 3].forEach((i) => E.advance(r, 'a', T0 + i * MIN));
  assert.equal(E.readiness(list, [r], T0).length, 1);
  E.finish(r, T0 + 4 * MIN);
  assert.equal(E.readiness(list, [r], T0 + 30 * 86400000).length, 0);
  assert.equal(E.readiness(list, [r], T0 + 370 * 86400000)[0].kind, 'rehearse');
});
test('example shows two gaps: the late order system and a missing backup note', () => {
  const st = ex();
  assert.deepEqual(E.readiness(st.plan.systems, st.history, T0).map((g) => g.kind), ['rto', 'backup']);
});
test('store: round trip keeps the plan, history and a run in progress', () => {
  const st = ex();
  st.run = E.newRun(st.plan.systems, { kind: 'power', rehearsal: true, failedAt: T0, now: T0 });
  E.advance(st.run, st.run.systems[0].id, T0 + MIN);
  assert.deepEqual(S.fromJSON(S.toJSON(st)), st);
});
test('store: rejects the wrong file and repairs bad values', () => {
  assert.throws(() => S.fromJSON('nope'), /not a valid backup/);
  assert.throws(() => S.fromJSON('{"version":1,"cases":[]}'), /not a backup from this tool/);
  assert.throws(() => S.fromJSON('{"version":9,"plan":{}}'), /different version/);
  const st = S.fromJSON(JSON.stringify({ version: 1, plan: { name: 5, systems: [
    { id: 'a', name: 'A', deps: ['a', 'zz', 'b', 'b'], mins: { mins: -4, unit: 'weeks' } }, { id: 'b' }, { id: 'a' }, null] }, run: { id: 'r' }, history: 'x' }));
  assert.deepEqual(st.plan.systems.map((s) => s.id), ['a', 'b']);
  assert.deepEqual(st.plan.systems[0].deps, ['b']);
  assert.equal(st.plan.systems[0].mins.mins, 0);
  assert.equal(st.run, null); assert.deepEqual(st.history, []);
});
test('store: a dangerous id in a file is dropped', () => {
  const st = S.fromJSON('{"version":1,"plan":{"systems":[{"id":"__proto__","name":"x"},{"id":"ok","name":"y"}]}}');
  assert.deepEqual(st.plan.systems.map((s) => s.id), ['ok']);
});
test('store: reads systems and RTOs from the downtime calculator', () => {
  const raw = JSON.stringify({ version: 1, cases: [
    { id: '1', name: 'Payroll', chosen: 1, options: [{ rto: { mins: 4320, unit: 'h' } }, { rto: { mins: 120, unit: 'h' } }] },
    { id: '2', name: 'email', options: [{ rto: { mins: 60, unit: 'h' } }] }, { id: '3' }] });
  const got = S.fromDowntime(raw, [sys('Email')]);
  assert.deepEqual(got.map((s) => [s.name, s.rto.mins]), [['Payroll', 120]]);
  assert.deepEqual(S.fromDowntime('rubbish', []), []);
});
