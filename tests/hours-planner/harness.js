// Tiny test harness: test(name, fn), eq(actual, expected), has(...), none(...).
(function () {
  var results = { pass: 0, fail: 0, lines: [] };
  function test(name, fn) {
    try { fn(); results.pass++; results.lines.push('<div class="pass">PASS ' + esc(name) + '</div>'); }
    catch (e) { results.fail++; results.lines.push('<pre class="fail">FAIL ' + esc(name) + '\n    ' + esc(e && e.message ? e.message : String(e)) + '</pre>'); }
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function eq(actual, expected, label) {
    var a = JSON.stringify(actual), b = JSON.stringify(expected);
    if (a !== b) throw new Error((label ? label + ': ' : '') + 'expected ' + b + ' but got ' + a);
  }
  function has(flags, code, severity, shiftId) {
    var f = flags.filter(function (x) { return x.code === code && (!severity || x.severity === severity) && (!shiftId || x.shiftId === shiftId); });
    if (!f.length) throw new Error('expected a ' + (severity || '') + ' "' + code + '" flag on ' + (shiftId || 'any shift') + ' in ' + JSON.stringify(flags.map(function (x) { return x.code + ':' + x.severity + ':' + x.shiftId; })));
  }
  function none(flags, code, shiftId) {
    var f = flags.filter(function (x) { return x.code === code && (!shiftId || x.shiftId === shiftId); });
    if (f.length) throw new Error('did not expect a "' + code + '" flag, got ' + JSON.stringify(f.map(function (x) { return x.code + ':' + x.shiftId; })));
  }
  function finish() {
    document.getElementById('summary').textContent = results.pass + ' passed, ' + results.fail + ' failed';
    document.getElementById('out').innerHTML = results.lines.join('');
  }
  window.HP_TEST = { test: test, eq: eq, has: has, none: none, finish: finish };
})();
