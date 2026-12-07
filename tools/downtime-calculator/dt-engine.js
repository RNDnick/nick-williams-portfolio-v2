// Downtime Cost and RTO/RPO Calculator: the sums. Pure functions, no DOM, no storage.
// A Case is { id, name, prepared, date, hourly:[{label,amount}], oneOff:[{label,amount}], dataHour, risk,
//   deadline:{mins,unit}, missOnce, missPerHour, options:[{name,spend,rto:{mins,unit},rpo:{mins,unit}}], chosen }.
// Option 0 is always "Today" (the current setup): its extra spend is 0 and it is the baseline the others are compared with.
// The figures are the user's own estimates. This is a planning aid, not a recovery plan.
(function () {
  'use strict';

  var LIMITS = { money: 1e9, maxMins: 525600, text: 80, lines: 12, options: 6 };

  var RISK = {
    low: { label: 'Low', perYear: 0.1, text: 'about once in 10 years' },
    medium: { label: 'Medium', perYear: 1 / 3, text: 'about once in 3 years' },
    high: { label: 'High', perYear: 1, text: 'about once a year' },
    vhigh: { label: 'Very high', perYear: 2, text: 'about twice a year' }
  };

  var FACTOR = { min: 1, h: 60, d: 1440 };
  var NUMBER_RE = /^\d+(\.\d{1,2})?$/;

  // ---------- parsing ----------
  // Money: blank is 0; allows £, spaces and thousands commas. Null when it is not a sensible amount.
  function parseAmount(text) {
    var t = String(text == null ? '' : text).replace(/[£\s,]/g, '');
    if (t === '') return 0;
    if (!NUMBER_RE.test(t)) return null;
    var n = parseFloat(t);
    return n > LIMITS.money ? null : n;
  }

  // A time typed as a number plus a unit ('min', 'h' or 'd'). Stored as whole minutes, remembering the unit for display.
  function parseTime(text, unit) {
    if (!FACTOR.hasOwnProperty(unit)) return null;
    var t = String(text == null ? '' : text).replace(/\s/g, '');
    if (t === '') return { mins: 0, unit: unit };
    if (!NUMBER_RE.test(t)) return null;
    var mins = Math.round(parseFloat(t) * FACTOR[unit]);
    return mins > LIMITS.maxMins ? null : { mins: mins, unit: unit };
  }

  // ---------- formatting ----------
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function formatDuration(mins) {
    mins = Math.max(0, Math.round(+mins || 0));
    if (mins < 60) return plural(mins, 'minute', 'minutes');
    if (mins < 48 * 60) return plural(Math.round(mins / 6) / 10, 'hour', 'hours');
    return plural(Math.round(mins / 144) / 10, 'day', 'days');
  }

  function formatMoney(n) {
    var r = Math.round(Math.abs(+n || 0));
    return (n < 0 && r > 0 ? '−' : '') + '£' + String(r).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // ---------- the sums ----------
  function total(lines) { return (lines || []).reduce(function (t, x) { return t + (+x.amount || 0); }, 0); }

  function calcCase(c) {
    var hourlyTotal = total(c.hourly), oneOffTotal = total(c.oneOff);
    var risk = RISK[c.risk] || RISK.medium, perYear = risk.perYear;
    var deadlineMins = c.deadline && c.deadline.mins > 0 ? c.deadline.mins : 0;
    var rows = c.options.map(function (o, i) {
      var rto = o.rto.mins, rpo = o.rpo.mins, spend = i === 0 ? 0 : (+o.spend || 0);
      var late = deadlineMins > 0 ? Math.max(0, rto - deadlineMins) : 0;
      var missCost = late > 0 ? (+c.missOnce || 0) + late / 60 * (+c.missPerHour || 0) : 0;
      var perOutage = rto / 60 * hourlyTotal + rpo / 60 * (+c.dataHour || 0) + oneOffTotal + missCost;
      return {
        index: i, name: o.name, spend: spend, rtoMins: rto, rpoMins: rpo, lateMins: late, missCost: missCost,
        meetsDeadline: deadlineMins > 0 ? late === 0 : null,
        perOutage: perOutage, annual: perOutage * perYear, avoided: null, net: null
      };
    });
    rows.forEach(function (r, i) {
      if (i === 0) return;
      r.avoided = rows[0].annual - r.annual;
      r.net = r.avoided - r.spend;
    });
    var chosen = Math.max(0, Math.min(rows.length - 1, Math.floor(+c.chosen) || 0));
    return { hourlyTotal: hourlyTotal, oneOffTotal: oneOffTotal, perYear: perYear, deadlineMins: deadlineMins, chosen: chosen, rows: rows };
  }

  // ---------- the closing panel ----------
  // What the person approving the budget is agreeing to by spending this much.
  function agreement(c, calc) {
    var ch = calc.rows[calc.chosen], today = calc.rows[0], risk = RISK[c.risk] || RISK.medium, dl = calc.deadlineMins;
    var recovery = c.name + ' is back within ' + formatDuration(ch.rtoMins) + ' of a serious outage';
    if (dl > 0) recovery += ch.lateMins > 0 ? ', which is ' + formatDuration(ch.lateMins) + ' later than the ' + formatDuration(dl) + ' the business needs' : ', inside the ' + formatDuration(dl) + ' the business needs';
    recovery += '.';
    var remaining = 'A serious outage would still cost about ' + formatMoney(ch.perOutage) +
      (calc.chosen > 0 ? ' (down from ' + formatMoney(today.perOutage) + ' today)' : '') + '. At ' + risk.label.toLowerCase() + ' risk (' + risk.text +
      ') that is about ' + formatMoney(ch.annual) + ' a year of exposure the business is accepting.';
    return {
      heading: 'What you are agreeing to by spending ' + formatMoney(ch.spend) + ' a year',
      recovery: recovery,
      data: 'Up to ' + formatDuration(ch.rpoMins) + ' of work could be lost and would have to be re-done.',
      remaining: remaining,
      warning: calc.chosen > 0 && ch.net < 0 ? 'This option costs more each year than the exposure it removes.' : null,
      missed: dl > 0 && ch.lateMins > 0
    };
  }

  // Plain text of the sheet, for pasting into an email or a ticket.
  function toText(c, calc) {
    var risk = RISK[c.risk] || RISK.medium, today = calc.rows[0], a = agreement(c, calc), out = [];
    out.push(c.name + ': downtime risk and agreed recovery');
    out.push('Prepared by ' + (c.prepared || 'n/a') + ', ' + c.date);
    out.push('');
    out.push('Cost of downtime: ' + formatMoney(calc.hourlyTotal) + ' an hour');
    out.push('A serious outage today (' + formatDuration(today.rtoMins) + ' to recover, ' + formatDuration(today.rpoMins) + ' of data lost): ' + formatMoney(today.perOutage));
    out.push('Risk: ' + risk.label.toLowerCase() + ' (' + risk.text + '), so about ' + formatMoney(today.annual) + ' a year');
    if (calc.deadlineMins > 0) out.push('Must be back within ' + formatDuration(calc.deadlineMins) + '. Missing it costs a further ' + formatMoney(c.missOnce) + ' plus ' + formatMoney(c.missPerHour) + ' for every hour late.');
    out.push('');
    out.push('Options:');
    calc.rows.forEach(function (r) {
      var line = '- ' + r.name + ': ' + formatMoney(r.spend) + ' a year, back in ' + formatDuration(r.rtoMins) + ', up to ' + formatDuration(r.rpoMins) + ' of data lost, exposure ' + formatMoney(r.annual) + ' a year';
      if (r.net !== null) line += ', net benefit ' + formatMoney(r.net);
      if (r.meetsDeadline === false) line += ' (misses the deadline by ' + formatDuration(r.lateMins) + ')';
      out.push(line);
    });
    out.push('');
    out.push(a.heading);
    out.push(a.recovery);
    out.push(a.data);
    out.push(a.remaining);
    if (a.warning) out.push(a.warning);
    out.push('');
    out.push('These are estimates, not a recovery plan. Targets are only met if the recovery is tested.');
    return out.join('\n');
  }

  // ---------- starting points ----------
  var seq = 0;
  function uid(prefix) { seq++; return prefix + '_' + Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 6); }

  function time(mins, unit) { return { mins: mins, unit: unit }; }

  function blankCase(today) {
    return {
      id: uid('c'), name: 'New system', prepared: '', date: today,
      hourly: [{ label: '', amount: 0 }], oneOff: [{ label: '', amount: 0 }], dataHour: 0, risk: 'medium',
      deadline: time(0, 'h'), missOnce: 0, missPerHour: 0,
      options: [{ name: 'Today', spend: 0, rto: time(0, 'h'), rpo: time(0, 'h') }], chosen: 0
    };
  }

  function exampleCase(today) {
    return {
      id: uid('c'), name: 'Order processing system', prepared: 'IT Manager', date: today,
      hourly: [{ label: 'Lost orders and sales', amount: 2400 }, { label: 'Idle staff (12 people at £18)', amount: 216 }],
      oneOff: [{ label: 'Recovery overtime and engineers', amount: 1500 }, { label: 'Customer service credits', amount: 5000 }],
      dataHour: 350, risk: 'medium', deadline: time(480, 'h'), missOnce: 10000, missPerHour: 1000,
      options: [
        { name: 'Today: nightly backup, same site', spend: 0, rto: time(4320, 'h'), rpo: time(1440, 'h') },
        { name: 'Offsite backup and a tested restore', spend: 4000, rto: time(1440, 'h'), rpo: time(1440, 'h') },
        { name: 'Replicated warm standby', spend: 18000, rto: time(120, 'h'), rpo: time(15, 'min') }
      ],
      chosen: 2
    };
  }

  window.DowntimeEngine = {
    LIMITS: LIMITS, RISK: RISK, parseAmount: parseAmount, parseTime: parseTime, formatDuration: formatDuration, formatMoney: formatMoney,
    calcCase: calcCase, agreement: agreement, toText: toText, blankCase: blankCase, exampleCase: exampleCase, uid: uid
  };
})();
