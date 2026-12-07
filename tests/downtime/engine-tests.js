(function () {
  var T = HP_TEST, test = T.test, eq = T.eq;
  function E() { if (!window.DowntimeEngine) throw new Error('engine not loaded'); return window.DowntimeEngine; }
  function R(n) { return Math.round(n); }
  function ex() { return E().exampleCase('2026-12-07'); }
  function calc(c) { return E().calcCase(c); }

  test('parseAmount: blank is 0, commas and pound signs are allowed', function () {
    eq(E().parseAmount(''), 0); eq(E().parseAmount('1,500'), 1500); eq(E().parseAmount('£2,400.50'), 2400.5);
  });
  test('parseAmount rejects negatives, text, three decimals and over a billion', function () {
    eq(E().parseAmount('-5'), null); eq(E().parseAmount('abc'), null); eq(E().parseAmount('1.234'), null); eq(E().parseAmount('1000000001'), null);
    eq(E().parseAmount('1000000000'), 1000000000);
  });
  test('parseTime handles units, blanks and the 365 day limit', function () {
    eq(E().parseTime('15', 'min'), { mins: 15, unit: 'min' });
    eq(E().parseTime('1.5', 'h').mins, 90);
    eq(E().parseTime('2', 'd').mins, 2880);
    eq(E().parseTime('', 'h').mins, 0);
    eq(E().parseTime('365', 'd').mins, 525600);
    eq(E().parseTime('366', 'd'), null); eq(E().parseTime('-1', 'h'), null); eq(E().parseTime('abc', 'h'), null); eq(E().parseTime('1', 'weeks'), null);
  });
  test('formatDuration', function () {
    var f = E().formatDuration;
    eq([f(0), f(1), f(15), f(60), f(90), f(120), f(2880), f(3840)], ['0 minutes', '1 minute', '15 minutes', '1 hour', '1.5 hours', '2 hours', '2 days', '2.7 days']);
  });
  test('formatMoney shows whole pounds with commas and a proper minus', function () {
    eq(E().formatMoney(1234.6), '£1,235'); eq(E().formatMoney(-50), '−£50'); eq(E().formatMoney(0), '£0');
  });
  test('RISK table has the four levels and their yearly likelihood', function () {
    var r = E().RISK;
    eq(Object.keys(r), ['low', 'medium', 'high', 'vhigh']);
    eq([r.low.perYear, r.high.perYear, r.vhigh.perYear], [0.1, 1, 2]);
    eq(Math.abs(r.medium.perYear - 1 / 3) < 1e-12, true);
  });

  test('calcCase works the example through, row by row', function () {
    var k = calc(ex()), r = k.rows;
    eq([k.hourlyTotal, k.oneOffTotal], [2616, 6500]);
    eq([r[0].lateMins, r[0].missCost, r[0].perOutage, R(r[0].annual), r[0].net], [3840, 74000, 277252, 92417, null]);
    eq([r[1].perOutage, R(r[1].annual), R(r[1].avoided), R(r[1].net)], [103684, 34561, 57856, 53856]);
    eq([r[2].perOutage, R(r[2].annual), R(r[2].net), r[2].meetsDeadline], [11819.5, 3940, 70478, true]);
    eq([r[0].meetsDeadline, r[1].meetsDeadline], [false, false]);
  });
  test('no deadline means no lateness, no extra cost and no flags', function () {
    var c = ex(); c.deadline = { mins: 0, unit: 'h' };
    var r = calc(c).rows;
    r.forEach(function (x) { eq([x.lateMins, x.missCost, x.meetsDeadline], [0, 0, null]); });
    eq(r[0].perOutage, 203252);
  });
  test('an RTO exactly at the deadline meets it, one minute over does not', function () {
    var c = ex(); c.options[1].rto = { mins: 480, unit: 'h' };
    var a = calc(c).rows[1]; eq([a.lateMins, a.missCost, a.meetsDeadline], [0, 0, true]);
    c.options[1].rto = { mins: 481, unit: 'h' };
    var b = calc(c).rows[1]; eq([b.lateMins, b.meetsDeadline], [1, false]);
    eq(Math.abs(b.missCost - (10000 + 1000 / 60)) < 1e-9, true);
  });
  test('an option slower than Today has a negative net benefit, and chosen is clamped', function () {
    var c = ex(); c.options[1].rto = { mins: 10000, unit: 'h' };
    eq(calc(c).rows[1].net < 0, true);
    c.chosen = 99; eq(calc(c).chosen, 2); c.chosen = -1; eq(calc(c).chosen, 0);
  });

  test('agreement: the chosen option meets the deadline', function () {
    var c = ex(), a = E().agreement(c, calc(c));
    eq(a.missed, false); eq(a.warning, null);
    eq([/2 hours/.test(a.recovery), /8 hours/.test(a.recovery), /15 minutes/.test(a.data), /£11,820/.test(a.remaining), /£3,940/.test(a.remaining), /£18,000/.test(a.heading)], [true, true, true, true, true, true]);
  });
  test('agreement: an option that misses the deadline says by how much', function () {
    var c = ex(); c.chosen = 1; var a = E().agreement(c, calc(c));
    eq(a.missed, true); eq(/16 hours later/.test(a.recovery), true);
  });
  test('agreement: Today has no warning, and an over-priced option does', function () {
    var c = ex(); c.chosen = 0; eq(E().agreement(c, calc(c)).warning, null);
    c.chosen = 2; c.options[2].spend = 100000; eq(/costs more/.test(E().agreement(c, calc(c)).warning), true);
  });
  test('toText holds the key figures and not the screen-only picker', function () {
    var c = ex(), t = E().toText(c, calc(c));
    eq([/Order processing system/.test(t), /£2,616/.test(t), /Replicated warm standby/.test(t), /Option being agreed/.test(t)], [true, true, true, false]);
  });
  test('blankCase and exampleCase have a Today option and a valid risk', function () {
    var b = E().blankCase('2026-12-07');
    eq([b.options.length, b.options[0].spend, b.date, !!E().RISK[b.risk]], [1, 0, '2026-12-07', true]);
    eq(ex().options.length, 3);
  });
})();
