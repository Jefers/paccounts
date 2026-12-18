/* PAccounts — calculation engine.
   Pure functions only (no DOM). Mirrors the PAccounts_v3 spreadsheet logic,
   plus recurring items expanded across a forecast horizon.
   Works in the browser as window.PC and in Node via require(). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PC = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FREQUENCIES = ['weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly'];
  var FREQ_LABEL = {
    weekly: 'Weekly', fortnightly: 'Fortnightly', monthly: 'Monthly',
    quarterly: 'Quarterly', yearly: 'Yearly'
  };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function isoStr(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }

  function parseISO(s) {
    if (typeof s !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
    return { y: y, m: mo, d: d };
  }

  function utc(isoV) { var p = parseISO(isoV); return p ? Date.UTC(p.y, p.m - 1, p.d) : NaN; }
  function fromUTC(ms) {
    var d = new Date(ms);
    return isoStr(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  function addDaysISO(isoV, n) { return fromUTC(utc(isoV) + n * 86400000); }

  /* Add n calendar months, keeping the anchor day where possible
     (31 Jan + 1 month -> 28 Feb; anchor retained so the next month is 31 Mar). */
  function addMonthsISO(isoV, n) {
    var p = parseISO(isoV);
    if (!p) return null;
    var idx = p.y * 12 + (p.m - 1) + n;
    var y = Math.floor(idx / 12);
    var m = idx - y * 12 + 1;
    return isoStr(y, m, Math.min(p.d, daysInMonth(y, m)));
  }
  function addYearsISO(isoV, n) {
    var p = parseISO(isoV);
    if (!p) return null;
    var y = p.y + n;
    return isoStr(y, p.m, Math.min(p.d, daysInMonth(y, p.m)));
  }
  function todayISO(now) {
    var d = (now instanceof Date) ? now : new Date();
    return isoStr(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  function cents(v) { return Math.round((Number(v) || 0) * 100); }
  function pounds(c) { return Math.round(c) / 100; }

  /* ---- recurring occurrences -------------------------------------------- */

  function occurrenceDate(rule, k) {
    switch (rule.frequency) {
      case 'weekly': return addDaysISO(rule.startDate, 7 * k);
      case 'fortnightly': return addDaysISO(rule.startDate, 14 * k);
      case 'monthly': return addMonthsISO(rule.startDate, k);
      case 'quarterly': return addMonthsISO(rule.startDate, 3 * k);
      case 'yearly': return addYearsISO(rule.startDate, k);
      default: return null;
    }
  }

  /* All occurrence dates from the rule start through upTo (inclusive),
     optionally only dates >= fromISO. Respects rule.endDate. */
  function generateOccurrences(rule, upTo, fromISO) {
    var out = [];
    if (!rule || !parseISO(rule.startDate) || FREQUENCIES.indexOf(rule.frequency) === -1) return out;
    var stop = upTo;
    if (rule.endDate && parseISO(rule.endDate) && rule.endDate < stop) stop = rule.endDate;
    if (!parseISO(stop)) return out;
    for (var k = 0; k < 20000; k++) {
      var d = occurrenceDate(rule, k);
      if (!d || d > stop) break;
      if (fromISO && d < fromISO) continue;
      out.push(d);
    }
    return out;
  }

  function nextOccurrence(rule, fromISO) {
    if (!rule || !parseISO(rule.startDate)) return null;
    for (var k = 0; k < 5000; k++) {
      var d = occurrenceDate(rule, k);
      if (!d) return null;
      if (rule.endDate && parseISO(rule.endDate) && d > rule.endDate) return null;
      if (d >= fromISO) return d;
    }
    return null;
  }

  /* ---- events & horizon -------------------------------------------------- */

  function horizonEnd(state, today) {
    var t = today || todayISO();
    var yrs = Math.round(Number(state.forecastYears) || 5);
    if (yrs < 1) yrs = 1;
    if (yrs > 50) yrs = 50;
    /* The horizon is counted from today. An as-at date further out, or a
       one-off item beyond it, extends the horizon so nothing is dropped. */
    var end = addYearsISO(t, yrs);
    (state.items || []).forEach(function (it) {
      if (it && parseISO(it.date) && it.date > end) end = it.date;
    });
    if (state.asAt && parseISO(state.asAt) && state.asAt > end) end = state.asAt;
    return end;
  }

  /* One-off items + every recurring occurrence up to `upTo`, sorted by date.
     Amounts are converted to integer pence on each event (event.amountC). */
  function buildEvents(state, upTo) {
    var ev = [];
    (state.items || []).forEach(function (it) {
      if (!it || !parseISO(it.date)) return;
      if (it.date > upTo) return;
      ev.push({
        date: it.date, description: it.description || '', type: it.type,
        from: it.from, to: it.to || null, amountC: cents(it.amount), recurring: false
      });
    });
    (state.recurrings || []).forEach(function (rule) {
      generateOccurrences(rule, upTo).forEach(function (d) {
        ev.push({
          date: d, description: rule.description || '', type: rule.type,
          from: rule.from, to: rule.to || null, amountC: cents(rule.amount), recurring: true
        });
      });
    });
    ev.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
    return ev;
  }

  /* ---- per-account analysis (mirrors the v3 Accounts table) ------------- */

  function analyseAccount(a, events, asAt, horizon) {
    var cur = cents(a.current);
    var hasMin = a.minOk !== null && a.minOk !== undefined && a.minOk !== '' && isFinite(Number(a.minOk));
    var minOk = hasMin ? cents(a.minOk) : null;

    /* date -> net change in pence for this account */
    var deltas = new Map();
    events.forEach(function (e) {
      var d = 0;
      if (e.from === a.id) d += (e.type === 'Credit' ? e.amountC : -e.amountC);
      if (e.type === 'Transfer' && e.to === a.id) d += e.amountC;
      if (d !== 0) deltas.set(e.date, (deltas.get(e.date) || 0) + d);
    });
    var dates = Array.from(deltas.keys()).sort();

    var changeAsAt = 0, balAsAt = cur, lowAsAt = cur;
    dates.forEach(function (dt) {
      if (dt <= asAt) {
        var d = deltas.get(dt);
        changeAsAt += d;
        balAsAt += d;
        if (balAsAt < lowAsAt) lowAsAt = balAsAt;
      }
    });

    var balHor = cur, lowHor = cur, lowHorDate = null, totalDelta = 0;
    dates.forEach(function (dt) {
      if (dt > horizon) return;
      var d = deltas.get(dt);
      totalDelta += d;
      balHor += d;
      if (balHor < lowHor) { lowHor = balHor; lowHorDate = dt; }
    });

    var status = null, headroom = null, forecastStatus = null;
    if (minOk !== null) {
      headroom = lowAsAt - minOk;
      status = lowAsAt < minOk ? 'RED' : 'OK';
      forecastStatus = lowHor < minOk ? 'RED' : 'OK';
    }

    return {
      id: a.id, name: a.name, type: a.type,
      current: pounds(cur),
      changeToAsAt: pounds(changeAsAt),
      balanceAtAsAt: pounds(balAsAt),
      lowestToAsAt: pounds(lowAsAt),
      minOk: hasMin ? pounds(minOk) : null,
      status: status,
      headroom: headroom === null ? null : pounds(headroom),
      forecast: pounds(cur + totalDelta),
      lowestToHorizon: pounds(lowHor),
      lowestToHorizonDate: lowHorDate,
      forecastStatus: forecastStatus
    };
  }

  /* Full analysis of a state as of `today`.
     opts.today lets tests pin the date. */
  function analyse(state, opts) {
    opts = opts || {};
    var today = opts.today || todayISO();
    var asAt = (state.asAt && parseISO(state.asAt)) ? state.asAt : today;
    var horizon = horizonEnd(state, today);
    var events = buildEvents(state, horizon);
    var accounts = (state.accounts || []).map(function (a) {
      return analyseAccount(a, events, asAt, horizon);
    });

    var totals = { current: 0, change: 0, atAsAt: 0, lowest: 0, minOk: 0, forecast: 0 };
    accounts.forEach(function (x) {
      totals.current += cents(x.current);
      totals.change += cents(x.changeToAsAt);
      totals.atAsAt += cents(x.balanceAtAsAt);
      totals.lowest += cents(x.lowestToAsAt);
      if (x.minOk !== null) totals.minOk += cents(x.minOk);
      totals.forecast += cents(x.forecast);
    });
    Object.keys(totals).forEach(function (k) { totals[k] = pounds(totals[k]); });

    /* Lowest projected total from today onward (transfers net to zero). */
    var lowVal = cents(totals.current), lowDate = today, v = lowVal;
    var netByDate = new Map();
    events.forEach(function (e) {
      if (e.date <= today || e.type === 'Transfer') return;
      var d = e.type === 'Credit' ? e.amountC : -e.amountC;
      netByDate.set(e.date, (netByDate.get(e.date) || 0) + d);
    });
    Array.from(netByDate.keys()).sort().forEach(function (dt) {
      v += netByDate.get(dt);
      if (v < lowVal) { lowVal = v; lowDate = dt; }
    });

    return {
      today: today,
      asAt: asAt,
      asAtIsToday: !(state.asAt && parseISO(state.asAt)),
      horizon: horizon,
      years: Math.round(Number(state.forecastYears) || 5),
      events: events,
      accounts: accounts,
      totals: totals,
      lowestTotal: { value: pounds(lowVal), date: lowDate }
    };
  }

  /* Sampled total-balance series for the chart: today's total, then every
     event date after today, then the horizon date. */
  function totalSeries(state, an) {
    var start = an.today, end = an.horizon;
    var map = new Map();
    an.events.forEach(function (e) {
      if (e.date <= start || e.date > end || e.type === 'Transfer') return;
      var d = e.type === 'Credit' ? e.amountC : -e.amountC;
      map.set(e.date, (map.get(e.date) || 0) + d);
    });
    var v = cents(an.totals.current);
    var pts = [{ date: start, value: pounds(v) }];
    Array.from(map.keys()).sort().forEach(function (dt) {
      v += map.get(dt);
      pts.push({ date: dt, value: pounds(v) });
    });
    if (pts[pts.length - 1].date !== end) pts.push({ date: end, value: pounds(v) });
    return pts;
  }

  /* Date-grouped movements for one account up to a date, with the running
     balance after each date (same idea as Balance after (From)/(To)). */
  function accountLedger(account, events, upTo) {
    var bal = cents(account.current);
    var groups = [], map = new Map();
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      if (e.date > upTo) break;
      var d = 0;
      if (e.from === account.id) d += (e.type === 'Credit' ? e.amountC : -e.amountC);
      if (e.type === 'Transfer' && e.to === account.id) d += e.amountC;
      if (d === 0) continue;
      bal += d;
      var g = map.get(e.date);
      if (!g) { g = { date: e.date, after: 0, rows: [] }; map.set(e.date, g); groups.push(g); }
      g.after = pounds(bal);
      g.rows.push({
        description: e.description, type: e.type, from: e.from, to: e.to,
        amount: pounds(e.amountC), delta: pounds(d), recurring: e.recurring
      });
    }
    return groups;
  }

  return {
    FREQUENCIES: FREQUENCIES,
    FREQ_LABEL: FREQ_LABEL,
    MONTHS: MONTHS,
    parseISO: parseISO,
    addDaysISO: addDaysISO,
    addMonthsISO: addMonthsISO,
    addYearsISO: addYearsISO,
    todayISO: todayISO,
    generateOccurrences: generateOccurrences,
    nextOccurrence: nextOccurrence,
    horizonEnd: horizonEnd,
    buildEvents: buildEvents,
    analyse: analyse,
    totalSeries: totalSeries,
    accountLedger: accountLedger
  };
});
