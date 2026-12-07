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
