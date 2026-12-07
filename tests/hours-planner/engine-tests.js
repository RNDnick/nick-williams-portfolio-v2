(function () {
  var T = HP_TEST, test = T.test, eq = T.eq, has = T.has, none = T.none;
  function E() { if (!window.HoursPlannerEngine) throw new Error('engine not loaded'); return window.HoursPlannerEngine; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  // d(id, date, drivingMins): a 06:00 start, ending driving time + 1 hour later (so rest is always ample).
  function d(id, date, mins) {
    var endMin = 6 * 60 + mins + 60;
    return { id: id, date: date, start: '06:00', end: pad(Math.floor(endMin / 60) % 24) + ':' + pad(endMin % 60), drivingMins: mins };
  }
  var W1 = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
  var W2 = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  function week(prefix, dates, mins) { return mins.map(function (m, i) { return d(prefix + i, dates[i], m); }); }
  function flagsOf(shifts) { return E().analyse(shifts).flags; }

  test('weekStart gives the Monday', function () {
    eq(E().weekStart('2026-12-09'), '2026-12-07');
    eq(E().weekStart('2026-12-13'), '2026-12-07');
    eq(E().weekStart('2026-12-07'), '2026-12-07');
  });
  test('addDays crosses month and year ends', function () {
    eq(E().addDays('2026-12-31', 1), '2027-01-01');
    eq(E().addDays('2026-12-07', -7), '2026-11-30');
  });
  test('analyse of no shifts is empty', function () { eq(flagsOf([]), []); });

  test('9h driving is clean', function () { eq(flagsOf([d('a', '2026-12-08', 540)]), []); });
  test('9h01 is an extended-day warning', function () { has(flagsOf([d('a', '2026-12-08', 541)]), 'extended-day', 'warn', 'a'); });
  test('10h is an extended-day warning, not a breach', function () {
    var f = flagsOf([d('a', '2026-12-08', 600)]); has(f, 'extended-day', 'warn', 'a'); none(f, 'daily-limit');
  });
  test('10h01 is a daily-limit breach', function () { has(flagsOf([d('a', '2026-12-08', 601)]), 'daily-limit', 'breach', 'a'); });
  test('third extended day in a week is a breach on the third', function () {
    var f = flagsOf([d('a', '2026-12-08', 541), d('b', '2026-12-09', 541), d('c', '2026-12-10', 541)]);
    has(f, 'extended-days', 'breach', 'c'); none(f, 'extended-days', 'b');
  });
  test('extended days are counted per fixed week', function () {
    var f = flagsOf([d('a', '2026-12-12', 541), d('b', '2026-12-14', 541), d('c', '2026-12-15', 541)]);
    none(f, 'extended-days');
  });

  test('a 56h week is not a weekly breach', function () {
    var f = flagsOf(week('w', W1, [480, 480, 480, 480, 480, 480, 480]));
    none(f, 'weekly-limit'); eq(E().analyse(week('w', W1, [480, 480, 480, 480, 480, 480, 480])).weeks['2026-12-07'].drivingMins, 3360);
  });
  test('56h01 breaches on the tipping shift', function () {
    var f = flagsOf(week('w', W1, [480, 480, 480, 480, 480, 480, 481]));
    has(f, 'weekly-limit', 'breach', 'w6'); none(f, 'weekly-limit', 'w5');
  });
  test('shifts after the tipping shift in the same week are breaches too', function () {
    var f = flagsOf(week('w', W1, [540, 540, 540, 600, 600, 600, 480]));
    has(f, 'weekly-limit', 'breach', 'w5'); has(f, 'weekly-limit', 'breach', 'w6'); none(f, 'weekly-limit', 'w4');
  });
  test('two consecutive weeks totalling 90h are clean, 90h01 breaches', function () {
    var a = week('a', W1, [540, 540, 540, 540, 540]), b = week('b', W2, [540, 540, 540, 540, 540]);
    none(flagsOf(a.concat(b)), 'fortnight-limit');
    b[4] = d('b4', '2026-12-18', 541);
    has(flagsOf(a.concat(b)), 'fortnight-limit', 'breach', 'b4');
  });
  test('weekly headroom warning when under 2h remain', function () {
    var base = week('w', W1, [540, 540, 540, 540, 540]);
    var ok = flagsOf(base.concat([d('s', '2026-12-12', 540)])); none(ok, 'headroom');
    has(flagsOf(base.concat([d('s', '2026-12-12', 541)])), 'headroom', 'warn', 's');
  });
  test('fortnight headroom warning when under 2h remain', function () {
    var a = week('a', W1, [540, 540, 540, 540, 600, 600]), b = week('b', W2, [540, 540, 540, 301]);
    var f = flagsOf(a.concat(b)); has(f, 'headroom', 'warn', 'b3'); none(f, 'fortnight-limit');
  });
  test('an overnight shift belongs to the day it starts', function () {
    var r = E().analyse([{ id: 'n1', date: '2026-12-13', start: '22:00', end: '06:00', drivingMins: 480 }]);
    eq(r.weeks['2026-12-07'].drivingMins, 480); eq(r.weeks['2026-12-14'], undefined);
  });
  test('extendedDays counts days over 9h', function () {
    eq(E().analyse([d('a', '2026-12-08', 541), d('b', '2026-12-09', 540)]).weeks['2026-12-07'].extendedDays, 1);
  });
})();

// ---- Task 2: rest rules ----
(function () {
  var T = HP_TEST, test = T.test, eq = T.eq, has = T.has, none = T.none;
  function E() { if (!window.HoursPlannerEngine) throw new Error('engine not loaded'); return window.HoursPlannerEngine; }
  function s(id, date, start, end, mins) { return { id: id, date: date, start: start, end: end, drivingMins: mins || 480 }; }
  function run(shifts) { return E().analyse(shifts); }
  function std(id, date) { return s(id, date, '06:00', '15:00', 480); }

  test('daily rest of exactly 11h is clean', function () {
    var f = run([std('a', '2026-12-08'), s('b', '2026-12-09', '02:00', '10:00')]).flags;
    none(f, 'daily-rest'); none(f, 'reduced-daily-rest');
  });
  test('10h59 rest is a reduced-daily-rest warning on the later shift', function () {
    has(run([std('a', '2026-12-08'), s('b', '2026-12-09', '01:59', '10:00')]).flags, 'reduced-daily-rest', 'warn', 'b');
  });
  test('exactly 9h rest is still only a warning', function () {
    var f = run([std('a', '2026-12-08'), s('b', '2026-12-09', '00:00', '08:00')]).flags;
    has(f, 'reduced-daily-rest', 'warn', 'b'); none(f, 'daily-rest');
  });
  test('8h59 rest is a daily-rest breach', function () {
    has(run([std('a', '2026-12-08'), s('b', '2026-12-08', '23:59', '07:00')]).flags, 'daily-rest', 'breach', 'b');
  });
  test('the 24-hour window counts: a 16h shift then an 08:00 start breaches', function () {
    has(run([s('a', '2026-12-08', '06:00', '22:00', 480), s('b', '2026-12-09', '08:00', '16:00')]).flags, 'daily-rest', 'breach', 'b');
  });
  test('the fourth reduced daily rest between weekly rests is a breach, not the third', function () {
    var shifts = ['07', '08', '09', '10', '11'].map(function (dd, i) { return s('r' + i, '2026-12-' + dd, '06:00', '20:00', 480); });
    var f = run(shifts).flags;
    has(f, 'reduced-daily-rest-count', 'breach', 'r4'); none(f, 'reduced-daily-rest-count', 'r3');
  });
  test('overlapping shifts breach on the earlier one', function () {
    has(run([s('n1', '2026-12-08', '22:00', '06:00'), s('n2', '2026-12-09', '05:00', '13:00')]).flags, 'overlap', 'breach', 'n1');
  });

  test('a gap of exactly 24h is a reduced weekly rest, 23h59 is not a weekly rest', function () {
    var a = run([std('a', '2026-12-13'), s('b', '2026-12-14', '15:00', '22:00')]).weeklyRests.filter(function (w) { return w.weekStart === '2026-12-07'; });
    eq(a.length, 1); eq(a[0].kind, 'reduced');
    var b = run([std('a', '2026-12-13'), s('b', '2026-12-14', '14:59', '22:00')]).weeklyRests.filter(function (w) { return w.weekStart === '2026-12-07'; });
    eq(b.length, 0);
  });
  test('a gap of exactly 45h is regular, 44h59 is reduced', function () {
    var r = function (start) { return run([std('a', '2026-12-13'), s('b', '2026-12-15', start, '20:00')]).weeklyRests.filter(function (w) { return w.weekStart === '2026-12-07'; })[0].kind; };
    eq(r('12:00'), 'regular'); eq(r('11:59'), 'reduced');
  });
  test('seven days in a row breaches the 144h run limit on the seventh day', function () {
    var shifts = ['07', '08', '09', '10', '11', '12', '13'].map(function (dd, i) { return std('d' + i, '2026-12-' + dd); });
    var f = run(shifts).flags;
    has(f, 'run-limit', 'breach', 'd6'); none(f, 'run-limit', 'd5');
  });
  test('six days then a rest is within the run limit', function () {
    none(run(['07', '08', '09', '10', '11', '12'].map(function (dd, i) { return std('d' + i, '2026-12-' + dd); })).flags, 'run-limit');
  });
  function twoWeeks(w2Sunday) {
    // Week 1: Mon-Fri + Sunday (39h rest Fri->Sun). Week 2: Mon-Fri, then (optionally) a Sunday shift. Week 3: a Monday shift.
    var out = [];
    ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'].forEach(function (dt, i) { out.push(std('w' + i, dt)); });
    if (w2Sunday) { out.push(std('s2', '2026-12-20')); out.push(std('m3', '2026-12-21')); }
    return out;
  }
  test('two reduced designated weekly rests in consecutive weeks breach the pair rule', function () {
    has(run(twoWeeks(true)).flags, 'weekly-rest-pair', 'breach', 'w10');
  });
  test('reduced then regular is legal, with a reduced-weekly-rest warning', function () {
    var f = run(twoWeeks(false)).flags;
    none(f, 'weekly-rest-pair'); has(f, 'reduced-weekly-rest', 'warn', 'w4');
  });
  test('a mid-week 39h gap beside a 63h weekend rest raises nothing', function () {
    var shifts = [std('a', '2026-12-07'), std('b', '2026-12-08'), std('c', '2026-12-10'), std('d', '2026-12-11'), std('e', '2026-12-14')];
    var r = run(shifts);
    none(r.flags, 'reduced-weekly-rest'); none(r.flags, 'weekly-rest-pair');
    eq(r.weeklyRests.filter(function (w) { return w.weekStart === '2026-12-07'; })[0].kind, 'regular');
  });
  test('time after the final shift counts as a regular weekly rest', function () {
    var w = run([std('a', '2026-12-08')]).weeklyRests;
    eq(w.length, 1); eq(w[0].kind, 'regular');
  });
  test('a shift added in the middle can turn a later shift red', function () {
    var base = [std('a', '2026-12-08'), std('b', '2026-12-09')];
    none(run(base).flags, 'daily-rest');
    var f = run(base.concat([s('x', '2026-12-08', '16:00', '02:00', 300)])).flags;
    has(f, 'daily-rest', 'breach', 'b');
  });
})();

// ---- Task 3: totals, candidate check, history note ----
(function () {
  var T = HP_TEST, test = T.test, eq = T.eq, has = T.has, none = T.none;
  function E() { if (!window.HoursPlannerEngine) throw new Error('engine not loaded'); return window.HoursPlannerEngine; }
  function s(id, date, start, end, mins) { return { id: id, date: date, start: start, end: end, drivingMins: mins === undefined ? 480 : mins }; }
  function std(id, date, mins) { return s(id, date, '06:00', '15:00', mins); }

  test('rolling totals cover 7, 14 and 28 days ending on asOf, inclusive', function () {
    var shifts = [std('a', '2026-12-30', 50), std('b', '2026-12-24', 100), std('c', '2026-12-17', 200), std('d', '2026-12-03', 300), std('e', '2026-12-02', 400)];
    eq(E().rolling(shifts, '2026-12-30'), { d7: 150, d14: 350, d28: 650 });
  });
  test('rolling ignores shifts after asOf', function () {
    eq(E().rolling([std('a', '2026-12-31', 500)], '2026-12-30'), { d7: 0, d14: 0, d28: 0 });
  });
  test('weekView adds the previous week to the fortnight figure and counts extended days', function () {
    var shifts = [std('a', '2026-12-01', 500), std('b', '2026-12-08', 541), std('c', '2026-12-09', 540)];
    eq(E().weekView(shifts, '2026-12-07'), { weekMins: 1081, fortnightMins: 1581, extendedDays: 1 });
  });
  test('check: a quiet extra day is ok', function () {
    var r = E().check([std('a', '2026-12-07'), std('b', '2026-12-08'), std('c', '2026-12-09')], std('x', '2026-12-10'));
    eq(r.status, 'ok'); eq(r.newFlags, []);
  });
  test('check: a second extended day is a warning', function () {
    var r = E().check([std('a', '2026-12-07', 541)], std('x', '2026-12-08', 541));
    eq(r.status, 'warn'); has(r.newFlags, 'extended-day', 'warn', 'x');
  });
  test('check: tipping the week past 56h is a no', function () {
    var base = ['07', '08', '09', '10', '11', '12'].map(function (dd, i) { return std('d' + i, '2026-12-' + dd, 540); });
    var r = E().check(base, std('x', '2026-12-13', 540));
    eq(r.status, 'no'); has(r.newFlags, 'weekly-limit', 'breach', 'x');
  });
  test('check: breaking the rest before an already-planned later shift is a no, flagged on the later shift', function () {
    var r = E().check([std('a', '2026-12-08'), std('b', '2026-12-09')], s('x', '2026-12-08', '16:00', '02:00', 300));
    eq(r.status, 'no'); has(r.newFlags, 'daily-rest', 'breach', 'b');
  });
  test('check: an empty driver is ok with no flags', function () {
    var r = E().check([], std('x', '2026-12-08')); eq(r.status, 'ok'); eq(r.newFlags, []);
  });
  test('check: flags that were already there are ignored', function () {
    var r = E().check([std('a', '2026-12-08', 601)], std('x', '2026-12-16'));
    eq(r.status, 'ok'); none(r.newFlags, 'daily-limit');
  });
  test('check: a candidate with an existing id replaces that shift', function () {
    var r = E().check([std('a', '2026-12-08', 601)], std('a', '2026-12-08', 480));
    eq(r.status, 'ok');
  });
  test('noHistory is true with no shifts, true at 15 days back, false at 14 days back', function () {
    eq(E().noHistory([], '2026-12-30'), true);
    eq(E().noHistory([std('a', '2026-12-15')], '2026-12-30'), true);
    eq(E().noHistory([std('a', '2026-12-16')], '2026-12-30'), false);
  });
})();

// ---- Task 6: who's free ----
(function () {
  var T = HP_TEST, test = T.test, eq = T.eq;
  function E() { if (!window.HoursPlannerEngine) throw new Error('engine not loaded'); return window.HoursPlannerEngine; }
  function s(id, driver, date, start, end, mins) { return { id: id, driver: driver, date: date, start: start, end: end, drivingMins: mins === undefined ? 480 : mins }; }
  var state = {
    version: 1,
    drivers: [{ id: 'c', name: 'Carl' }, { id: 'b', name: 'Bob' }, { id: 'a', name: 'Anna' }, { id: 'd', name: 'Dee' }, { id: 'e', name: 'Eve' }],
    shifts: [
      s('a1', 'a', '2026-12-07', '06:00', '15:00'), s('a2', 'a', '2026-12-08', '06:00', '15:00'), s('a3', 'a', '2026-12-09', '06:00', '15:00'),
      s('b1', 'b', '2026-12-11', '06:00', '20:00'),
      s('c1', 'c', '2026-12-11', '06:00', '23:00'),
      s('e1', 'e', '2026-12-12', '10:00', '12:00', 60)
    ],
    offs: []
  };
  var res = function () { return E().whoIsFree(state, '2026-12-12', '2026-12-12', '06:00', '15:00', 480); };

  test('whoIsFree ranks ok, then warn, then no, and names within a status alphabetically', function () {
    eq(res().map(function (r) { return r.driverId + ':' + r.status; }), ['a:ok', 'd:ok', 'e:ok', 'b:warn', 'c:no']);
  });
  test('whoIsFree gives plain-English reasons for warnings and refusals', function () {
    var r = res(); eq(r.filter(function (x) { return x.driverId === 'b'; })[0].reasons.length > 0, true);
    eq(r.filter(function (x) { return x.driverId === 'c'; })[0].reasons.length > 0, true);
    eq(r.filter(function (x) { return x.driverId === 'a'; })[0].reasons, []);
  });
  test('whoIsFree flags a driver with no history even when they are ok', function () {
    var r = res(); eq(r.filter(function (x) { return x.driverId === 'd'; })[0].noHistory, true);
    eq(r.filter(function (x) { return x.driverId === 'a'; })[0].noHistory, false);
  });
  test('whoIsFree replaces a shift the driver already has that day, and says so', function () {
    var e = res().filter(function (x) { return x.driverId === 'e'; })[0];
    eq(e.hasShift, true); eq(e.status, 'ok');
  });
  test('whoIsFree on a state with no drivers is empty', function () {
    eq(E().whoIsFree({ version: 1, drivers: [], shifts: [], offs: [] }, '2026-12-12', '2026-12-12', '06:00', '15:00', 480), []);
  });
})();

// ---- Task 6 fix: replacing a driver's existing shift on the same day ----
(function () {
  var T = HP_TEST, test = T.test, eq = T.eq;
  function E() { if (!window.HoursPlannerEngine) throw new Error('engine not loaded'); return window.HoursPlannerEngine; }
  function s(id, driver, date, start, end, mins) { return { id: id, driver: driver, date: date, start: start, end: end, drivingMins: mins }; }
  var state = { version: 1, drivers: [{ id: 'm', name: 'Mo' }, { id: 'n', name: 'Nia' }], offs: [],
    shifts: [s('m1', 'm', '2026-12-12', '06:00', '17:00', 601), s('n1', 'n', '2026-12-12', '06:00', '15:00', 480)] };
  function one(id, mins) { return E().whoIsFree(state, '2026-12-12', '2026-12-12', '06:00', '15:00', mins).filter(function (r) { return r.driverId === id; })[0]; }

  test('replacing a shift that is already over the limit with a legal one is ok and reports nothing old', function () {
    var r = one('m', 480); eq(r.status, 'ok'); eq(r.reasons, []); eq(r.hasShift, true);
  });
  test('replacing a legal shift with an extended day is a warning', function () {
    var r = one('n', 541); eq(r.status, 'warn'); eq(r.hasShift, true);
  });
  test('replacing a legal shift with the same shift is ok with no reasons', function () {
    var r = one('n', 480); eq(r.status, 'ok'); eq(r.reasons, []);
  });
})();

// ---- Final review fixes: unpaired weekly rests, strict hours parsing, "rest due by" ----
(function () {
  var T = HP_TEST, test = T.test, eq = T.eq, has = T.has, none = T.none;
  function E() { if (!window.HoursPlannerEngine) throw new Error('engine not loaded'); return window.HoursPlannerEngine; }
  function s(id, date, start, end, mins) { return { id: id, date: date, start: start, end: end, drivingMins: mins === undefined ? 480 : mins }; }
  function std(id, date) { return s(id, date, '06:00', '15:00', 480); }

  // Reduced rest Sun 13 22:00 -> Tue 15 06:00 (32h); the next rest starts Mon 21 05:00 (30h), so the week of 14 Dec has none;
  // the week of 21 Dec then has a reduced 32h rest too. No full 45h rest in 16 days.
  function chain() {
    var out = [];
    ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'].forEach(function (d) { out.push(std('a' + d.slice(8), d)); });
    out.push(s('sun13', '2026-12-13', '13:00', '22:00'));
    ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'].forEach(function (d) { out.push(std('b' + d.slice(8), d)); });
    out.push(s('sat19', '2026-12-19', '14:00', '23:00'));
    out.push(s('sun20', '2026-12-20', '20:00', '05:00'));
    out.push(s('tue22', '2026-12-22', '11:00', '20:00'));
    ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'].forEach(function (d) { out.push(std('c' + d.slice(8), d)); });
    out.push(s('sun27', '2026-12-27', '13:00', '22:00'));
    out.push(std('tue29', '2026-12-29'));
    return out;
  }
  test('reduced rests either side of a week with no weekly rest are a pair breach', function () {
    var f = E().analyse(chain()).flags.filter(function (x) { return x.code === 'weekly-rest-pair'; });
    eq(f.length > 0, true);
    eq(f.every(function (x) { return x.severity === 'breach'; }), true);
  });
  test('weeks off between two shifts are not read as weeks with no weekly rest', function () {
    var f = E().analyse([std('a', '2026-12-07'), std('b', '2027-01-04')]).flags;
    none(f, 'weekly-rest-pair');
  });
  test('a week with shifts and no weekly rest beside a regular rest is legal', function () {
    // regular 63h weekend rest, then a Tue-start run that ends Mon 05:00 next week, then a regular rest again
    var shifts = [std('a', '2026-12-07'), std('b', '2026-12-08'), std('c', '2026-12-09'), std('d', '2026-12-10'), std('e', '2026-12-11'),
      std('f', '2026-12-15'), std('g', '2026-12-16'), std('h', '2026-12-17'), std('i', '2026-12-18'), std('j', '2026-12-19'), s('k', '2026-12-20', '20:00', '05:00')];
    none(E().analyse(shifts).flags, 'weekly-rest-pair');
  });

  test('parseMinutes accepts whole hours and minutes, blank as zero', function () {
    eq(E().parseMinutes('8', '30'), 510); eq(E().parseMinutes('', ''), 0); eq(E().parseMinutes('0', '0'), 0); eq(E().parseMinutes(10, 0), 600);
  });
  test('parseMinutes rejects decimals, negatives, minutes over 59 and hours over 24', function () {
    eq(E().parseMinutes('10.5', '0'), null); eq(E().parseMinutes('-2', '0'), null); eq(E().parseMinutes('8', '75'), null);
    eq(E().parseMinutes('8', '-1'), null); eq(E().parseMinutes('25', '0'), null); eq(E().parseMinutes('abc', '0'), null);
  });

  test('analyse reports each run with the time its weekly rest is due by', function () {
    var r = E().analyse([std('a', '2026-12-07'), std('b', '2026-12-08'), std('c', '2026-12-14')]).runs;
    eq(r.length, 2);
    eq(r[0].firstDate, '2026-12-07'); eq(r[0].lastDate, '2026-12-08');
    eq(r[0].dueMs, new Date(2026, 11, 7, 6, 0).getTime() + 144 * 3600000);
    eq(r[1].firstDate, '2026-12-14');
  });
})();

// ---- Deferred-minor fixes: OFF days and named reasons in the who's-free helper ----
(function () {
  var T = HP_TEST, test = T.test, eq = T.eq;
  function E() { if (!window.HoursPlannerEngine) throw new Error('engine not loaded'); return window.HoursPlannerEngine; }
  function s(id, driver, date, start, end, mins) { return { id: id, driver: driver, date: date, start: start, end: end, drivingMins: mins }; }
  var state = { version: 1, drivers: [{ id: 'p', name: 'Pat' }, { id: 'q', name: 'Quin' }], offs: ['p|2026-12-12'],
    shifts: [s('q1', 'q', '2026-12-13', '06:00', '14:00', 420)] };
  function one(id, st, start, end) { return E().whoIsFree(st || state, '2026-12-12', '2026-12-12', start || '06:00', end || '15:00', 480).filter(function (r) { return r.driverId === id; })[0]; }

  test('whoIsFree reports a day the driver is marked OFF, and is false for a day that is not', function () {
    eq(one('p').hasOff, true); eq(one('q').hasOff, false);
  });
  test('whoIsFree names the new shift when a reason is about it', function () {
    var st = { version: 1, drivers: state.drivers, offs: [], shifts: [s('q1', 'q', '2026-12-13', '06:00', '14:00', 420)] };
    var r = one('q', st, '22:00', '08:00'); // runs into the shift the next morning
    eq(r.status, 'no');
    eq(r.details.some(function (d) { return d.onNewShift === true; }), true);
    eq(r.details.map(function (d) { return d.message; }), r.reasons);
  });
  test('whoIsFree names the existing shift (and its date) when a reason is about that one', function () {
    var st = { version: 1, drivers: state.drivers, offs: [], shifts: [s('q1', 'q', '2026-12-13', '06:00', '14:00', 420)] };
    var r = one('q', st, '12:00', '22:00'); // only 8h before the 06:00 start the next day
    var d = r.details.filter(function (x) { return !x.onNewShift; })[0];
    eq(r.status, 'no'); eq(d.date, '2026-12-13'); eq(d.onNewShift, false);
  });
})();
