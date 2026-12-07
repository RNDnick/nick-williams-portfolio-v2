(function () {
  var T = HP_TEST, test = T.test, eq = T.eq;
  function S() { if (!window.HoursPlannerStore) throw new Error('store not loaded'); return window.HoursPlannerStore; }
  var E = function () { return window.HoursPlannerEngine; };

  function sample() {
    return {
      version: 1,
      drivers: [{ id: 'd1', name: 'Sam Hartley' }, { id: 'd2', name: 'Priya Nair' }],
      shifts: [
        { id: 's1', driver: 'd1', date: '2026-12-07', start: '06:00', end: '15:00', drivingMins: 480, note: '' },
        { id: 's2', driver: 'd2', date: '2026-12-08', start: '22:00', end: '06:00', drivingMins: 450, note: 'Night, "Depot 2"' }
      ],
      offs: ['d1|2026-12-09']
    };
  }

  test('JSON round trip keeps everything', function () { eq(S().fromJSON(S().toJSON(sample())), sample()); });
  test('fromJSON rejects text that is not JSON', function () {
    var threw = false; try { S().fromJSON('not json'); } catch (e) { threw = /valid|JSON|backup/i.test(e.message); } eq(threw, true);
  });
  test('fromJSON rejects a different version', function () {
    var threw = false; try { S().fromJSON('{"version":2,"drivers":[],"shifts":[],"offs":[]}'); } catch (e) { threw = true; } eq(threw, true);
  });
  test('fromJSON rejects a driver with no name', function () {
    var threw = false; try { S().fromJSON('{"version":1,"drivers":[{"id":"d1"}],"shifts":[],"offs":[]}'); } catch (e) { threw = true; } eq(threw, true);
  });
  test('fromJSON drops shifts and offs for unknown drivers', function () {
    var st = sample(); st.shifts.push({ id: 's9', driver: 'nobody', date: '2026-12-10', start: '06:00', end: '15:00', drivingMins: 480 }); st.offs.push('nobody|2026-12-10');
    eq(S().fromJSON(JSON.stringify(st)), sample());
  });
  test('fromJSON drops shifts with negative driving time or bad times', function () {
    var st = sample();
    st.shifts.push({ id: 's8', driver: 'd1', date: '2026-12-10', start: '06:00', end: '15:00', drivingMins: -5 });
    st.shifts.push({ id: 's7', driver: 'd1', date: '2026-12-11', start: '25:00', end: '15:00', drivingMins: 60 });
    eq(S().fromJSON(JSON.stringify(st)).shifts.length, 2);
  });
  test('toCSV quotes commas and quotes, and defuses formulas', function () {
    var st = sample(); st.shifts[0].note = '=cmd|x';
    var csv = S().toCSV(st, '2026-12-07', '2026-12-13').split('\r\n');
    eq(csv[0], 'Driver,Date,Start,End,Driving hours,Note');
    eq(csv[1], "Sam Hartley,2026-12-07,06:00,15:00,8.00,'=cmd|x");
    eq(csv[2], 'Priya Nair,2026-12-08,22:00,06:00,7.50,"Night, ""Depot 2"""');
  });
  test('toCSV only includes the requested dates', function () {
    eq(S().toCSV(sample(), '2026-12-08', '2026-12-08').split('\r\n').length, 2);
  });
  test('load returns an empty state for empty or corrupt storage, and save then load round trips', function () {
    var key = 'nw-hours-planner-v1', keep = localStorage.getItem(key);
    try {
      localStorage.removeItem(key); eq(S().load(), { version: 1, drivers: [], shifts: [], offs: [] });
      localStorage.setItem(key, '{oops'); eq(S().load(), { version: 1, drivers: [], shifts: [], offs: [] });
      S().save(sample()); eq(S().load(), sample());
    } finally { if (keep === null) localStorage.removeItem(key); else localStorage.setItem(key, keep); }
  });
  test('uid gives distinct ids with the prefix', function () {
    var a = S().uid('s'), b = S().uid('s'); eq(a !== b && a.indexOf('s_') === 0, true);
  });
  test('exampleState has a breach, a warning and a driver with no history, and survives a round trip', function () {
    var today = '2026-12-09', st = S().exampleState(today), breach = false, warn = false, empty = false;
    st.drivers.forEach(function (d) {
      var mine = st.shifts.filter(function (s) { return s.driver === d.id; });
      E().analyse(mine).flags.forEach(function (f) { if (f.severity === 'breach') breach = true; else warn = true; });
      if (E().noHistory(mine, today)) empty = true;
    });
    eq([breach, warn, empty], [true, true, true]);
    eq(S().fromJSON(S().toJSON(st)), st);
    eq(st.drivers.length, 6);
  });
})();

// ---- Deferred-minor fixes: import cleaning and CSV formulas ----
(function () {
  var T = HP_TEST, test = T.test, eq = T.eq;
  function S() { return window.HoursPlannerStore; }
  function base() { return { version: 1, drivers: [{ id: 'd1', name: 'Sam' }], shifts: [], offs: [] }; }

  test('fromJSON keeps only the first shift when a driver has two on the same day', function () {
    var st = base();
    st.shifts.push({ id: 'a', driver: 'd1', date: '2026-12-10', start: '06:00', end: '10:00', drivingMins: 120 });
    st.shifts.push({ id: 'b', driver: 'd1', date: '2026-12-10', start: '12:00', end: '16:00', drivingMins: 120 });
    st.shifts.push({ id: 'c', driver: 'd1', date: '2026-12-11', start: '06:00', end: '10:00', drivingMins: 120 });
    eq(S().fromJSON(JSON.stringify(st)).shifts.map(function (x) { return x.id; }), ['a', 'c']);
  });
  test('fromJSON drops a shift whose driving time is longer than the shift itself', function () {
    var st = base();
    st.shifts.push({ id: 'a', driver: 'd1', date: '2026-12-10', start: '06:00', end: '07:00', drivingMins: 61 });
    st.shifts.push({ id: 'b', driver: 'd1', date: '2026-12-11', start: '06:00', end: '07:00', drivingMins: 60 });
    st.shifts.push({ id: 'c', driver: 'd1', date: '2026-12-12', start: '22:00', end: '06:00', drivingMins: 480 });
    eq(S().fromJSON(JSON.stringify(st)).shifts.map(function (x) { return x.id; }), ['b', 'c']);
  });
  test('toCSV defuses a note that starts with a tab or a carriage return', function () {
    var st = { version: 1, drivers: [{ id: 'd1', name: 'Sam' }], offs: [], shifts: [
      { id: 'a', driver: 'd1', date: '2026-12-10', start: '06:00', end: '10:00', drivingMins: 60, note: '\t=1+1' },
      { id: 'b', driver: 'd1', date: '2026-12-11', start: '06:00', end: '10:00', drivingMins: 60, note: '\r=1+1' }] };
    var csv = S().toCSV(st, '2026-12-10', '2026-12-11');
    eq(csv.indexOf(",'\t=1+1") !== -1, true);
    eq(csv.indexOf(',"\'\r=1+1"') !== -1, true);
  });
})();
