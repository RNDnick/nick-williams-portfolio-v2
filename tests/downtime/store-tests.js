(function () {
  var T = HP_TEST, test = T.test, eq = T.eq;
  function S() { if (!window.DowntimeStore) throw new Error('store not loaded'); return window.DowntimeStore; }
  function E() { return window.DowntimeEngine; }
  function ex() { return E().exampleCase('2026-12-07'); }
  function wrap(cases, current) { return { version: 1, current: current === undefined ? (cases[0] && cases[0].id) || '' : current, cases: cases }; }
  function back(raw) { return S().fromJSON(JSON.stringify(raw)); }
  function throws(fn) { try { fn(); } catch (e) { return !/not loaded/.test(e.message); } return false; }

  test('the example case round trips unchanged through toJSON and fromJSON', function () {
    var s = wrap([ex()]); eq(S().fromJSON(S().toJSON(s)), s);
  });
  test('fromJSON rejects non-JSON, a different version, an array and a missing cases list', function () {
    S();
    eq(throws(function () { S().fromJSON('not json'); }), true);
    eq(throws(function () { S().fromJSON('{"version":2,"current":"","cases":[]}'); }), true);
    eq(throws(function () { S().fromJSON('[]'); }), true);
    eq(throws(function () { S().fromJSON('{"version":1,"current":""}'); }), true);
  });
  test('cases that are not objects or have no id are dropped, and a duplicate id keeps the first', function () {
    var a = ex(), b = ex(); b.name = 'Second with the same id'; b.id = a.id;
    var noId = ex(); delete noId.id;
    var out = back({ version: 1, current: a.id, cases: [a, 'junk', null, noId, b] });
    eq(out.cases.length, 1); eq(out.cases[0].name, 'Order processing system');
  });
  test('lines with negative or non-numeric amounts are dropped and long lists are cut to 12', function () {
    var c = ex(); c.hourly = [{ label: 'ok', amount: 10 }, { label: 'neg', amount: -5 }, { label: 'text', amount: 'abc' }];
    var out = back(wrap([c])).cases[0];
    eq(out.hourly, [{ label: 'ok', amount: 10 }]);
    c.oneOff = []; for (var i = 0; i < 20; i++) c.oneOff.push({ label: 'l' + i, amount: i });
    eq(back(wrap([c])).cases[0].oneOff.length, 12);
  });
  test('more than 6 options are cut to 6, and names are trimmed and cut to 80 characters', function () {
    var c = ex(); c.options = []; for (var i = 0; i < 9; i++) c.options.push({ name: '  ' + new Array(100).join('x') + '  ', spend: 1, rto: { mins: 5, unit: 'min' }, rpo: { mins: 5, unit: 'min' } });
    var out = back(wrap([c])).cases[0];
    eq(out.options.length, 6); eq(out.options[0].name.length, 80);
  });
  test('a case with no options gets a Today option, and the first option always has no extra spend', function () {
    var c = ex(); c.options = []; var out = back(wrap([c])).cases[0];
    eq(out.options, [{ name: 'Today', spend: 0, rto: { mins: 0, unit: 'h' }, rpo: { mins: 0, unit: 'h' } }]);
    c = ex(); c.options[0].spend = 5000; eq(back(wrap([c])).cases[0].options[0].spend, 0);
  });
  test('an unknown risk, unit, chosen index or over-long time falls back safely', function () {
    var c = ex(); c.risk = 'extreme'; c.chosen = 42; c.options[1].rto = { mins: 99999999, unit: 'weeks' };
    var out = back(wrap([c])).cases[0];
    eq([out.risk, out.chosen, out.options[1].rto], ['medium', 0, { mins: 0, unit: 'h' }]);
  });
  test('current pointing at nothing becomes the first case, or empty when there are none', function () {
    var c = ex();
    eq(back(wrap([c], 'missing')).current, c.id);
    eq(back(wrap([], 'missing')).current, '');
  });
  test('text with markup survives a round trip unchanged', function () {
    var c = ex(); c.name = '<b>x</b> "q" <script>1</script>';
    eq(S().fromJSON(S().toJSON(wrap([c]))).cases[0].name, '<b>x</b> "q" <script>1</script>');
  });
  test('load gives an empty state for empty or corrupt storage, and save then load round trips', function () {
    var key = 'nw-downtime-v1', keep = localStorage.getItem(key), empty = { version: 1, current: '', cases: [] };
    try {
      localStorage.removeItem(key); eq(S().load(), empty);
      localStorage.setItem(key, '{oops'); eq(S().load(), empty);
      var s = wrap([ex()]); eq(S().save(s), true); eq(S().load(), s);
    } finally { if (keep === null) localStorage.removeItem(key); else localStorage.setItem(key, keep); }
  });
  test('save returns false when the browser refuses to store', function () {
    var orig = Storage.prototype.setItem, res;
    Storage.prototype.setItem = function () { throw new Error('full'); };
    try { res = S().save(wrap([ex()])); } finally { Storage.prototype.setItem = orig; }
    eq(res, false);
  });
  test('uid gives distinct ids with the prefix', function () {
    var a = S().uid('c'), b = S().uid('c'); eq(a !== b && a.indexOf('c_') === 0, true);
  });
})();
