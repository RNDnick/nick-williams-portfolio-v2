// Drivers' hours planner state: drivers, shifts and "off" labels, kept in localStorage.
// State = { version: 1, drivers: [{id, name}], shifts: [{id, driver, date, start, end, drivingMins, note}], offs: ['driverId|YYYY-MM-DD'] }
(function () {
  'use strict';

  var KEY = 'nw-hours-planner-v1';
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

  function empty() { return { version: 1, drivers: [], shifts: [], offs: [] }; }

  function validDate(s) {
    if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
    var p = s.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    return d.getFullYear() === +p[0] && d.getMonth() === +p[1] - 1 && d.getDate() === +p[2];
  }

  // Length of a shift in minutes; an end at or before the start means it finishes the next day.
  function span(start, end) {
    var sm = +start.slice(0, 2) * 60 + +start.slice(3), em = +end.slice(0, 2) * 60 + +end.slice(3);
    return em > sm ? em - sm : em + 1440 - sm;
  }

  var seq = 0;
  function uid(prefix) { seq++; return prefix + '_' + Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 6); }

  // Parse and clean a state object. Throws a plain-English Error when the shape is wrong;
  // silently drops individual shifts and offs that are invalid or refer to unknown drivers.
  function clean(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('That file is not a rota backup.');
    if (data.version !== 1) throw new Error('That backup is from a different version of the planner, so it cannot be read.');
    if (!Array.isArray(data.drivers) || !Array.isArray(data.shifts)) throw new Error('That file is missing its drivers or shifts.');
    var out = empty(), known = {};
    data.drivers.forEach(function (d) {
      if (!d || typeof d.id !== 'string' || !d.id || typeof d.name !== 'string' || !d.name.trim()) throw new Error('That file has a driver without a name.');
      if (known[d.id]) return;
      known[d.id] = true;
      out.drivers.push({ id: d.id, name: d.name.trim().slice(0, 80) });
    });
    var seen = {}, days = {};
    data.shifts.forEach(function (s) {
      if (!s || typeof s.id !== 'string' || seen[s.id] || !known[s.driver] || !validDate(s.date)) return;
      if (!TIME_RE.test(s.start) || !TIME_RE.test(s.end)) return;
      if (typeof s.drivingMins !== 'number' || !isFinite(s.drivingMins) || s.drivingMins < 0 || s.drivingMins > 1440 || Math.round(s.drivingMins) !== s.drivingMins) return;
      if (s.drivingMins > span(s.start, s.end)) return;       // can't drive for longer than the shift lasts
      if (days[s.driver + '|' + s.date]) return;               // the planner holds one shift per driver per day: the first wins
      days[s.driver + '|' + s.date] = true;
      seen[s.id] = true;
      out.shifts.push({ id: s.id, driver: s.driver, date: s.date, start: s.start, end: s.end, drivingMins: s.drivingMins, note: typeof s.note === 'string' ? s.note.slice(0, 200) : '' });
    });
    (Array.isArray(data.offs) ? data.offs : []).forEach(function (o) {
      if (typeof o !== 'string') return;
      var i = o.indexOf('|');
      if (i > 0 && known[o.slice(0, i)] && validDate(o.slice(i + 1)) && out.offs.indexOf(o) === -1) out.offs.push(o);
    });
    return out;
  }

  function fromJSON(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('That is not a valid backup file (it is not valid JSON).'); }
    return clean(data);
  }

  function toJSON(state) { return JSON.stringify(state, null, 2); }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) return clean(JSON.parse(raw));
    } catch (e) { /* corrupt or unavailable storage: start empty */ }
    return empty();
  }

  function save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; }
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCSV(state, fromDate, toDate) {
    var names = {};
    state.drivers.forEach(function (d) { names[d.id] = d.name; });
    var rows = ['Driver,Date,Start,End,Driving hours,Note'];
    state.shifts
      .filter(function (s) { return s.date >= fromDate && s.date <= toDate; })
      .sort(function (a, b) { return (a.date + a.start) < (b.date + b.start) ? -1 : 1; })
      .forEach(function (s) {
        rows.push([names[s.driver], s.date, s.start, s.end, (s.drivingMins / 60).toFixed(2), s.note].map(csvCell).join(','));
      });
    return rows.join('\r\n');
  }

  // Demo rota built around `today`: four weeks of history, this week and next. Never saved to storage.
  function exampleState(today) {
    var E = window.HoursPlannerEngine, ws = E.weekStart(today);
    var st = empty(), n = 0;
    var people = [['d_ex1', 'Sam Hartley'], ['d_ex2', 'Priya Nair'], ['d_ex3', 'Tom Ellis'], ['d_ex4', 'Dee Okafor'], ['d_ex5', 'Mark Lewis'], ['d_ex6', 'Chris Bell']];
    people.forEach(function (p) { st.drivers.push({ id: p[0], name: p[1] }); });
    function put(driver, weekOffset, day, start, end, mins, note) {
      n++;
      st.shifts.push({ id: 's_ex' + n, driver: driver, date: E.addDays(ws, weekOffset * 7 + day), start: start, end: end, drivingMins: mins, note: note || '' });
    }
    var w;
    for (w = -4; w <= 1; w++) {
      [0, 1, 2, 3, 4].forEach(function (d) { put('d_ex1', w, d, '06:00', '15:00', 480); });                  // Sam: steady and clean
      [0, 1, 2, 3].forEach(function (d) { put('d_ex6', w, d, '07:00', '16:00', 480); });                     // Chris: four-day week
      [0, 1, 2, 3].forEach(function (d) { put('d_ex3', w, d, '06:00', '20:00', 480); });                     // Tom: long days, reduced rests
    }
    for (w = -4; w <= 0; w++) {
      [480, 600, 480, 600, 480].forEach(function (m, d) { put('d_ex2', w, d, '06:00', '17:00', m, d === 1 && w === 0 ? 'Depot 2' : ''); }); // Priya: two extended days a week
      [0, 1, 2, 3, 4].forEach(function (d) { put('d_ex5', w, d, '06:00', '14:00', 450); });                  // Mark: normal weeks
    }
    [600, 600, 540, 540, 420].forEach(function (m, d) { put('d_ex2', 1, d, '06:00', '17:00', m); });
    put('d_ex3', 1, 4, '06:00', '20:00', 480);                                                              // Tom: fourth reduced rest next week
    [0, 1, 2, 3, 4, 5, 6].forEach(function (d) { put('d_ex5', 1, d, '06:00', '15:00', 480); });             // Mark: seven days running next week
    [0, 1, 2, 3, 4].forEach(function (d) { put('d_ex4', 1, d, '06:00', '15:00', 480); });                   // Dee: new, nothing before next week
    st.offs.push('d_ex6|' + E.addDays(ws, 4), 'd_ex6|' + E.addDays(ws, 11));
    return st;
  }

  window.HoursPlannerStore = { KEY: KEY, uid: uid, load: load, save: save, toJSON: toJSON, fromJSON: fromJSON, toCSV: toCSV, exampleState: exampleState };
})();
