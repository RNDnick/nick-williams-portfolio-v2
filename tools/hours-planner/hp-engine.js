// Drivers' hours rule engine. Pure functions, no DOM, no storage.
// A Shift is { id, date: 'YYYY-MM-DD', start: 'HH:MM', end: 'HH:MM', drivingMins, note? } for ONE driver.
// analyse() returns flags (breach = red, warn = amber) and per-week totals.
// This is a planning aid built on the retained EU drivers' hours rules (Reg. 561/2006), not a legal record.
(function () {
  'use strict';

  var LIMITS = {
    daily: 540,            // 9h
    dailyExtended: 600,    // 10h
    extendedPerWeek: 2,
    week: 3360,            // 56h
    fortnight: 5400,       // 90h
    headroom: 120,         // warn when fewer than 2h remain to the weekly or fortnight limit
    restRegular: 660,      // 11h
    restReduced: 540,      // 9h
    reducedPerRun: 3,
    weeklyRegular: 2700,   // 45h
    weeklyReduced: 1440,   // 24h
    runHours: 144          // a weekly rest must start within 144h of the first shift after the previous one
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function parts(date) { var p = date.split('-'); return [parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10)]; }
  function fmt(dt) { return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()); }

  function addDays(date, n) {
    var p = parts(date);
    return fmt(new Date(p[0], p[1] - 1, p[2] + n));
  }

  function weekStart(date) {
    var p = parts(date), dow = new Date(p[0], p[1] - 1, p[2]).getDay(); // 0 = Sunday
    return addDays(date, -((dow + 6) % 7));
  }

  function at(date, hhmm, plusDays) {
    var p = parts(date), t = hhmm.split(':');
    return new Date(p[0], p[1] - 1, p[2] + (plusDays || 0), parseInt(t[0], 10), parseInt(t[1], 10)).getTime();
  }

  function interval(shift) {
    var s = at(shift.date, shift.start, 0), e = at(shift.date, shift.end, 0);
    if (e <= s) e = at(shift.date, shift.end, 1);
    return { startMs: s, endMs: e };
  }

  function hm(mins) { return Math.floor(mins / 60) + 'h' + (mins % 60 ? ' ' + pad(mins % 60) + 'm' : ''); }

  function analyse(shifts) {
    var flags = [], weeks = {};
    var list = shifts.map(function (s) { var iv = interval(s); return { s: s, startMs: iv.startMs, endMs: iv.endMs }; })
      .sort(function (a, b) { return a.startMs - b.startMs; });

    function flag(item, severity, code, message) { flags.push({ shiftId: item.s.id, severity: severity, code: code, message: message, _t: item.startMs }); }

    // Fixed-week totals first, so the fortnight check can look back one week.
    list.forEach(function (it) {
      var wk = weekStart(it.s.date);
      weeks[wk] = weeks[wk] || { drivingMins: 0, extendedDays: 0 };
      weeks[wk].drivingMins += it.s.drivingMins;
      if (it.s.drivingMins > LIMITS.daily) weeks[wk].extendedDays++;
    });

    var cum = {}, ext = {};
    list.forEach(function (it) {
      var m = it.s.drivingMins, wk = weekStart(it.s.date);
      cum[wk] = (cum[wk] || 0) + m;
      ext[wk] = ext[wk] || 0;

      // Daily driving.
      if (m > LIMITS.dailyExtended) {
        flag(it, 'breach', 'daily-limit', 'Driving ' + hm(m) + ' is over the 10-hour daily maximum. Cut this shift to 10h or less of driving.');
      } else if (m > LIMITS.daily) {
        flag(it, 'warn', 'extended-day', 'Driving ' + hm(m) + ' is an extended day (over 9h, up to 10h). It is allowed twice a week.');
      }
      if (m > LIMITS.daily) {
        ext[wk]++;
        if (ext[wk] > LIMITS.extendedPerWeek) flag(it, 'breach', 'extended-days', 'This is extended day number ' + ext[wk] + ' this week; only two are allowed. Bring this day down to 9h or less of driving.');
      }

      // Weekly driving, tipping shift and every later shift that week.
      var headroomDone = false;
      if (cum[wk] > LIMITS.week) {
        flag(it, 'breach', 'weekly-limit', 'Driving this week reaches ' + hm(cum[wk]) + ', over the 56-hour limit. Move some driving to another week or another driver.');
      } else if (cum[wk] > LIMITS.week - LIMITS.headroom) {
        flag(it, 'warn', 'headroom', 'Only ' + hm(LIMITS.week - cum[wk]) + ' left of the 56-hour weekly limit after this shift.');
        headroomDone = true;
      }

      // Fortnight: this week plus the previous one (the next pair is checked when its own shifts come round).
      var prev = (weeks[addDays(wk, -7)] || { drivingMins: 0 }).drivingMins, pair = prev + cum[wk];
      if (pair > LIMITS.fortnight) {
        flag(it, 'breach', 'fortnight-limit', 'Driving over this and the previous week reaches ' + hm(pair) + ', over the 90-hour fortnight limit. Move some driving elsewhere.');
      } else if (!headroomDone && pair > LIMITS.fortnight - LIMITS.headroom) {
        flag(it, 'warn', 'headroom', 'Only ' + hm(LIMITS.fortnight - pair) + ' left of the 90-hour fortnight limit after this shift.');
      }
    });

    // ---- Rest rules ---------------------------------------------------------------------------
    // A gap of 24h or more splits the timeline into runs and is a weekly-rest candidate. Shorter gaps are
    // daily rests, judged on the rest inside the 24-hour window that opens at the earlier shift's start.
    // Blank days are rest, so time after the last shift counts as a regular weekly rest; before the first
    // shift a regular weekly rest is assumed to have just ended.
    var MIN = 60000, runs = [], cur = null, cands = [];
    function newRun() { cur = { items: [], reduced: 0 }; runs.push(cur); }
    list.forEach(function (it, i) {
      if (i === 0) newRun();
      cur.items.push(it);
      var next = list[i + 1];
      if (!next) return;
      var gap = (next.startMs - it.endMs) / MIN;
      if (gap < 0) {
        flag(it, 'breach', 'overlap', 'This shift overlaps the next one. Change the end time or the next start time.');
        return;
      }
      if (gap >= LIMITS.weeklyReduced) {
        cands.push({ it: it, startMs: it.endMs, endMs: next.startMs, mins: gap });
        newRun();
        return;
      }
      var rest = (Math.min(it.startMs + 24 * 60 * MIN, next.startMs) - it.endMs) / MIN;
      if (rest < LIMITS.restReduced) {
        flag(next, 'breach', 'daily-rest', 'Only ' + hm(Math.max(0, Math.round(rest))) + ' of rest in the 24 hours after the previous shift started; the minimum is 9h (11h normally). Start this shift later or shorten the one before.');
      } else if (rest < LIMITS.restRegular) {
        cur.reduced++;
        flag(next, 'warn', 'reduced-daily-rest', 'Reduced daily rest of ' + hm(Math.round(rest)) + ' (normal is 11h). Allowed up to three times between weekly rests.');
        if (cur.reduced > LIMITS.reducedPerRun) flag(next, 'breach', 'reduced-daily-rest-count', 'This is reduced daily rest number ' + cur.reduced + ' since the last weekly rest; only three are allowed. Give this driver 11h rest here.');
      }
    });
    runs.forEach(function (r) {
      var limit = r.items[0].startMs + LIMITS.runHours * 60 * MIN;
      for (var k = 0; k < r.items.length; k++) {
        if (r.items[k].endMs > limit) {
          flag(r.items[k], 'breach', 'run-limit', 'Working this far after the last weekly rest means the next one would start more than 144 hours (six days) after it. Give a weekly rest of at least 24h before this shift.');
          break;
        }
      }
    });
    if (list.length) cands.push({ it: list[list.length - 1], startMs: list[list.length - 1].endMs, endMs: null, mins: Infinity });

    // Each fixed week has one designated weekly rest: the longest candidate that starts in it.
    var designated = {};
    cands.forEach(function (c) {
      var wk = weekStart(fmt(new Date(c.startMs)));
      if (!designated[wk] || c.mins > designated[wk].mins) designated[wk] = c;
    });
    var weeklyRests = Object.keys(designated).sort().map(function (wk) {
      var c = designated[wk];
      return { weekStart: wk, startMs: c.startMs, endMs: c.endMs, kind: c.mins >= LIMITS.weeklyRegular ? 'regular' : 'reduced', _c: c };
    });
    weeklyRests.forEach(function (w) {
      if (w.kind !== 'reduced') return;
      flag(w._c.it, 'warn', 'reduced-weekly-rest', 'Reduced weekly rest (under 45h). The shortfall must be made up with an equal block of rest before the end of the third following week.');
    });
    // Pairs of consecutive weeks, from the first weekly rest to the last: at least one of the two must be a full 45h.
    // A week with shifts but no weekly rest starting in it counts as not regular; a week with no shifts is rest throughout.
    function kindOf(wk) {
      var w = designated[wk];
      if (w) return w.mins >= LIMITS.weeklyRegular ? 'regular' : 'reduced';
      return weeks[wk] ? 'none' : 'regular';
    }
    var wkKeys = Object.keys(designated).sort(), pairFlagged = {};
    for (var wk = wkKeys[0]; wk && wk < wkKeys[wkKeys.length - 1]; wk = addDays(wk, 7)) {
      var nextWk = addDays(wk, 7);
      if (kindOf(wk) === 'regular' || kindOf(nextWk) === 'regular') continue;
      var target = designated[nextWk] || designated[wk];
      if (!target || pairFlagged[target.it.s.id]) continue;
      pairFlagged[target.it.s.id] = true;
      flag(target.it, 'breach', 'weekly-rest-pair', 'No full 45-hour weekly rest in two consecutive weeks (a reduced rest, or none at all). At least one of every two weeks must have a full 45 hours. Extend one of them.');
    }
    weeklyRests.forEach(function (w) { delete w._c; });

    flags.sort(function (a, b) { return a._t - b._t; });
    flags.forEach(function (f) { delete f._t; });
    // Each run of shifts between weekly rests, with the time its next weekly rest must start by ("rest due by").
    var runInfo = runs.map(function (r) {
      return { firstDate: r.items[0].s.date, lastDate: r.items[r.items.length - 1].s.date, dueMs: r.items[0].startMs + LIMITS.runHours * 60 * MIN };
    });
    return { flags: flags, weeks: weeks, weeklyRests: weeklyRests, runs: runInfo };
  }

  // Driving time from two form values: whole hours (0-24) and whole minutes (0-59). Blank counts as 0.
  // Returns minutes, or null when either value is a decimal, negative, out of range or not a number.
  function parseMinutes(hoursVal, minsVal) {
    function whole(v, max) {
      var t = String(v == null ? '' : v).trim();
      if (t === '') return 0;
      if (!/^\d+$/.test(t)) return null;
      var n = parseInt(t, 10);
      return n > max ? null : n;
    }
    var h = whole(hoursVal, 24), m = whole(minsVal, 59);
    return h === null || m === null ? null : h * 60 + m;
  }

  // Driving minutes in the 7, 14 and 28 days ending on (and including) asOf. History only: no legal limit applies.
  function rolling(shifts, asOf) {
    var out = { d7: 0, d14: 0, d28: 0 };
    var from7 = addDays(asOf, -6), from14 = addDays(asOf, -13), from28 = addDays(asOf, -27);
    shifts.forEach(function (s) {
      if (s.date > asOf) return;
      if (s.date >= from7) out.d7 += s.drivingMins;
      if (s.date >= from14) out.d14 += s.drivingMins;
      if (s.date >= from28) out.d28 += s.drivingMins;
    });
    return out;
  }

  function weekView(shifts, weekStartDate) {
    var weeks = analyse(shifts).weeks;
    var cur = weeks[weekStartDate] || { drivingMins: 0, extendedDays: 0 };
    var prev = weeks[addDays(weekStartDate, -7)] || { drivingMins: 0 };
    return { weekMins: cur.drivingMins, fortnightMins: cur.drivingMins + prev.drivingMins, extendedDays: cur.extendedDays };
  }

  // Add (or replace) a candidate shift and report only the flags the candidate causes, anywhere on the timeline.
  function check(shifts, candidate) {
    function key(f) { return f.code + '|' + f.shiftId; }
    var before = {};
    analyse(shifts).flags.forEach(function (f) { before[key(f)] = true; });
    var withCandidate = shifts.filter(function (s) { return s.id !== candidate.id; }).concat([candidate]);
    var newFlags = analyse(withCandidate).flags.filter(function (f) { return !before[key(f)]; });
    var status = 'ok';
    newFlags.forEach(function (f) { if (f.severity === 'breach') status = 'no'; else if (status === 'ok') status = 'warn'; });
    return { status: status, newFlags: newFlags };
  }

  // True when the driver has no shifts in the 14 days up to and including asOf.
  function noHistory(shifts, asOf) {
    var from = addDays(asOf, -14);
    return !shifts.some(function (s) { return s.date >= from && s.date <= asOf; });
  }

  // Who could take a proposed shift? One result per driver: status ok / warn / no, the reasons (plain English),
  // whether they already have a shift that day (assigning would replace it) and whether they have no recent hours.
  // `state` is the store's { drivers, shifts }; `asOf` is today's date for the no-history note.
  var ORDER = { ok: 0, warn: 1, no: 2 };
  function whoIsFree(state, asOf, date, start, end, drivingMins) {
    var candidate = { id: 'candidate', date: date, start: start, end: end, drivingMins: drivingMins, note: '' };
    var out = state.drivers.map(function (d) {
      var mine = state.shifts.filter(function (s) { return s.driver === d.id; });
      var same = mine.filter(function (s) { return s.date === date; });
      var others = mine.filter(function (s) { return s.date !== date; });
      var r = check(others, candidate), dateOf = {};
      others.forEach(function (s) { dateOf[s.id] = s.date; });
      // `details` says which shift each reason is about: the new one, or an existing shift (with its date).
      var details = r.newFlags.map(function (f) {
        var onNew = f.shiftId === candidate.id;
        return { message: f.message, severity: f.severity, onNewShift: onNew, date: onNew ? date : dateOf[f.shiftId] };
      });
      return {
        driverId: d.id, name: d.name, status: r.status,
        reasons: details.map(function (x) { return x.message; }), details: details,
        hasShift: same.length > 0, hasOff: (state.offs || []).indexOf(d.id + '|' + date) !== -1,
        noHistory: noHistory(mine, asOf)
      };
    });
    out.sort(function (a, b) { return ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name); });
    return out.map(function (r) { delete r.name; return r; });
  }

  window.HoursPlannerEngine = { LIMITS: LIMITS, addDays: addDays, weekStart: weekStart, interval: interval, analyse: analyse, rolling: rolling, weekView: weekView, check: check, noHistory: noHistory, whoIsFree: whoIsFree, parseMinutes: parseMinutes };
})();
