/* PAccounts — app UI, state and persistence.
   Calculation logic lives in calc.js (window.PC). */
(function () {
  'use strict';

  var PC = window.PC;
  var STORE_KEY = 'paccounts.v1';

  /* ------------------------------------------------------------------ */
  /* helpers                                                             */
  /* ------------------------------------------------------------------ */

  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid(prefix) { return (prefix || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function clampYears(v) {
    var n = Math.round(Number(v));
    if (!isFinite(n)) return 5;
    if (n < 1) n = 1;
    if (n > 50) n = 50;
    return n;
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }

  var MONTHS = PC.MONTHS;

  function fmtDate(iso, opts) {
    var p = PC.parseISO(iso); if (!p) return '';
    var s = p.d + ' ' + MONTHS[p.m - 1];
    if (opts && opts.short) return s;
    return s + ' ' + p.y;
  }
  function fmtDateSmart(iso) {
    var p = PC.parseISO(iso); if (!p) return '';
    var ty = PC.parseISO(PC.todayISO()).y;
    return p.d + ' ' + MONTHS[p.m - 1] + (p.y !== ty ? ' ' + p.y : '');
  }
  function fmtMY(iso) {
    var p = PC.parseISO(iso); return p ? MONTHS[p.m - 1] + ' ' + p.y : '';
  }
  function fmtMoney(p) {
    var c = Math.round((Number(p) || 0) * 100);
    var neg = c < 0, abs = Math.abs(c);
    var whole = Math.floor(abs / 100), frac = String(abs % 100).padStart(2, '0');
    var w = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '\u2212\u00a3' : '\u00a3') + w + '.' + frac;
  }
  function fmtSigned(type, amount) {
    return (type === 'Credit' ? '+' : '\u2212') + fmtMoney(amount);
  }
  function signedMoney(n) {
    return (n < 0 ? '\u2212' : '+') + fmtMoney(Math.abs(n));
  }
  function fmtPlain(n) { return (Math.round(n * 100) / 100).toFixed(2); }
  function parseAmount(str) {
    var t = String(str == null ? '' : str).trim().replace(/[\u00a3,\s]/g, '');
    if (!t) return NaN;
    var n = Number(t);
    return isFinite(n) ? n : NaN;
  }

  /* ------------------------------------------------------------------ */
  /* icons                                                               */
  /* ------------------------------------------------------------------ */

  var IC = {
    wallet: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><circle cx="17" cy="15" r="1.4" fill="currentColor" stroke="none"/></svg>',
    list: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="9" y1="6" x2="21" y2="6"/><line x1="9" y1="12" x2="21" y2="12"/><line x1="9" y1="18" x2="21" y2="18"/><circle cx="4.2" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.2" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.2" cy="18" r="1.2" fill="currentColor" stroke="none"/></svg>',
    chart: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 17 9 11 13 15 21 7"/></svg>',
    sliders: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="21" y1="6" x2="14" y2="6"/><line x1="10" y1="6" x2="3" y2="6"/><line x1="21" y1="12" x2="12" y2="12"/><line x1="8" y1="12" x2="3" y2="12"/><line x1="21" y1="18" x2="16" y2="18"/><line x1="12" y1="18" x2="3" y2="18"/><line x1="14" y1="3.5" x2="14" y2="8.5"/><line x1="8" y1="9.5" x2="8" y2="14.5"/><line x1="16" y1="15.5" x2="16" y2="20.5"/></svg>',
    cal: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    back: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    chev: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
    edit: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    repeat: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    down: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 20h16"/></svg>',
    up: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 20h16"/></svg>',
    copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
  };

  /* ------------------------------------------------------------------ */
  /* state + storage                                                     */
  /* ------------------------------------------------------------------ */

  function blankState() {
    return { version: 1, asAt: null, forecastYears: 5, accounts: [], items: [], recurrings: [] };
  }

  function normaliseState(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error('Not a PAccounts backup');
    if (!Array.isArray(s.accounts) && !Array.isArray(s.items) && !Array.isArray(s.recurrings)) {
      throw new Error('Not a PAccounts backup');
    }
    var out = blankState();
    out.asAt = (typeof s.asAt === 'string' && PC.parseISO(s.asAt)) ? s.asAt : null;
    out.forecastYears = clampYears(s.forecastYears == null ? 5 : s.forecastYears);

    var acctIds = {};
    out.accounts = (Array.isArray(s.accounts) ? s.accounts : []).filter(function (a) {
      return a && typeof a === 'object';
    }).map(function (a) {
      var id = (a.id != null && String(a.id)) ? String(a.id) : uid('acc_');
      while (acctIds[id]) id = uid('acc_');
      acctIds[id] = 1;
      var name = String(a.name == null ? 'Account' : a.name).trim();
      return {
        id: id,
        name: name || 'Account',
        type: (typeof a.type === 'string' && a.type) ? a.type : 'Current',
        current: num(a.current),
        minOk: (a.minOk === null || a.minOk === undefined || a.minOk === '') ? null : num(a.minOk)
      };
    });

    function fixAcct(id) {
      if (id != null && acctIds[String(id)]) return String(id);
      return out.accounts.length ? out.accounts[0].id : '';
    }

    out.items = (Array.isArray(s.items) ? s.items : []).filter(function (i) {
      return i && typeof i === 'object' && PC.parseISO(i.date);
    }).map(function (i) {
      var type = (i.type === 'Credit' || i.type === 'Transfer') ? i.type : 'Debit';
      return {
        id: i.id != null ? String(i.id) : uid('i_'),
        date: i.date,
        description: String(i.description == null ? '' : i.description).trim(),
        type: type,
        from: fixAcct(i.from),
        to: type === 'Transfer' ? fixAcct(i.to) : null,
        amount: Math.abs(num(i.amount))
      };
    });

    out.recurrings = (Array.isArray(s.recurrings) ? s.recurrings : []).filter(function (r) {
      return r && typeof r === 'object' && PC.parseISO(r.startDate) && PC.FREQUENCIES.indexOf(r.frequency) !== -1;
    }).map(function (r) {
      var type = (r.type === 'Credit' || r.type === 'Transfer') ? r.type : 'Debit';
      return {
        id: r.id != null ? String(r.id) : uid('r_'),
        description: String(r.description == null ? '' : r.description).trim(),
        type: type,
        from: fixAcct(r.from),
        to: type === 'Transfer' ? fixAcct(r.to) : null,
        amount: Math.abs(num(r.amount)),
        frequency: r.frequency,
        startDate: r.startDate,
        endDate: (typeof r.endDate === 'string' && PC.parseISO(r.endDate)) ? r.endDate : null
      };
    });

    return out;
  }

  var S;
  try {
    S = normaliseState(JSON.parse(localStorage.getItem(STORE_KEY) || 'null'));
  } catch (e) {
    S = blankState();
  }

  var ui = { tab: 'accounts', accountId: null, schedMode: 'items', schedFilter: 'all', settingsSub: null };

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }
    catch (e) { toast('Could not save — storage may be full'); }
  }

  function acctName(id) {
    for (var i = 0; i < S.accounts.length; i++) if (S.accounts[i].id === id) return S.accounts[i].name;
    return 'Unknown account';
  }
  function analysis() { return PC.analyse(S); }

  /* ------------------------------------------------------------------ */
  /* toast                                                               */
  /* ------------------------------------------------------------------ */

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2200);
  }

  /* ------------------------------------------------------------------ */
  /* views                                                               */
  /* ------------------------------------------------------------------ */

  function statBox(k, v, cls, ks) {
    return '<div class="stat"><div class="k">' + esc(k) + '</div><div class="v' + (cls ? ' ' + cls : '') + '">' + v + '</div>' +
      (ks ? '<div class="ks">' + esc(ks) + '</div>' : '') + '</div>';
  }

  function asAtChip(an) {
    var label = an.asAtIsToday ? ('As at today \u00b7 ' + fmtDate(an.today)) : ('As at ' + fmtDate(an.asAt));
    return '<div class="asatrow"><button class="asat" data-action="open-asat">' + IC.cal + ' ' + esc(label) +
      ' <span class="chev">\u203a</span></button></div>';
  }

  function viewAccounts() {
    var an = analysis();
    if (ui.accountId) {
      var exists = an.accounts.some(function (a) { return a.id === ui.accountId; });
      if (exists) return viewAccountDetail(an, ui.accountId);
      ui.accountId = null;
    }

    var h = '<header class="topbar"><h1>PAccounts</h1></header>';
    h += asAtChip(an);

    if (!S.accounts.length) {
      h += '<div class="empty">' +
        '<h2>No accounts yet</h2>' +
        '<p>Import your PAccounts backup to load everything in one go, or add an account by hand.</p>' +
        '<div class="emptybtns">' +
          '<button class="btn primary" data-action="open-import">Import backup</button>' +
          '<button class="btn" data-action="new-account">Add account</button>' +
        '</div>' +
        '<button class="linkbtn" data-action="load-demo" style="margin-top:10px">Try demo data</button>' +
      '</div>';
      return h;
    }

    var bad = an.accounts.filter(function (x) { return x.status === 'RED'; }).length;
    h += '<div class="hero">' +
      '<div class="lbl">Balance at as-at</div>' +
      '<div class="big">' + fmtMoney(an.totals.atAsAt) + '</div>' +
      '<div class="okrow' + (bad ? ' bad' : '') + '"><span class="pulse' + (bad ? ' bad' : '') + '"></span>' +
        (bad ? (bad + (bad === 1 ? ' account is' : ' accounts are') + ' below Min OK') : 'No accounts below Min OK') +
      '</div>' +
      '<div class="herofoot">' +
        '<span>Today <b>' + fmtMoney(an.totals.current) + '</b></span>' +
        '<span>Forecast <b>' + fmtMoney(an.totals.forecast) + '</b></span>' +
      '</div>' +
    '</div>';

    h += '<div class="seclabel"><span>Accounts</span><span>' + S.accounts.length + '</span></div>';
    an.accounts.forEach(function (a) {
      var sub = a.type + (a.headroom !== null ? ' \u00b7 headroom ' + fmtMoney(a.headroom) : '');
      var dot = a.status === 'RED' ? ' red' : (a.status === null ? ' none' : '');
      h += '<button class="acct" data-action="open-account" data-id="' + esc(a.id) + '">' +
        '<span class="adt' + dot + '"></span>' +
        '<div><div class="name">' + esc(a.name) + '</div><div class="sub">' + esc(sub) + '</div></div>' +
        '<div class="right"><div class="bal">' + fmtMoney(a.balanceAtAsAt) + '</div>' +
          (a.status ? '<span class="st' + (a.status === 'RED' ? ' bad' : '') + '">' + a.status + '</span>' : '') +
        '</div></button>';
    });
    h += '<button class="btn ghost" data-action="new-account">+ Add account</button>';
    return h;
  }

  function viewAccountDetail(an, id) {
    var a = an.accounts.filter(function (x) { return x.id === id; })[0];
    var acct = S.accounts.filter(function (x) { return x.id === id; })[0];
    if (!a || !acct) return viewAccounts();

    var h = '<div class="backrow">' +
      '<button class="bt" data-action="acct-back">' + IC.back + ' Accounts</button>' +
      '<span class="title">' + esc(a.name) + '</span>' +
      '<button class="iconbtn" data-action="edit-account" data-id="' + esc(a.id) + '">' + IC.edit + '</button>' +
    '</div>';

    h += '<div class="hero">' +
      '<div class="lbl">Balance at as-at</div>' +
      '<div class="big">' + fmtMoney(a.balanceAtAsAt) + '</div>' +
      '<div class="subline">Current <b>' + fmtMoney(a.current) + '</b> \u00b7 change to as-at <b>' + fmtMoney(a.changeToAsAt) + '</b></div>' +
    '</div>';

    h += '<div class="statgrid">' +
      statBox('Lowest to as-at', fmtMoney(a.lowestToAsAt)) +
      statBox('Min OK', a.minOk === null ? '\u2014' : fmtMoney(a.minOk), a.minOk !== null && a.minOk < 0 ? 'neg' : '') +
      statBox('Headroom', a.headroom === null ? '\u2014' : fmtMoney(a.headroom)) +
      statBox('Forecast \u00b7 ' + fmtMY(an.horizon), fmtMoney(a.forecast)) +
    '</div>';

    if (a.status === 'RED') {
      h += '<div class="okbanner bad">\u26a0 Goes below Min OK by ' + fmtDate(an.asAt) + '</div>';
    } else if (a.status === 'OK') {
      h += '<div class="okbanner"><span class="pulse"></span> OK \u2014 stays above Min OK right through ' + fmtDate(an.asAt) + '</div>';
    }

    if (a.forecastStatus === 'RED' && a.status !== 'RED') {
      h += '<div class="okbanner bad">\u26a0 Forecast goes below Min OK \u2014 lowest ' + fmtMoney(a.lowestToHorizon) +
        (a.lowestToHorizonDate ? ' on ' + fmtDate(a.lowestToHorizonDate) : '') + '</div>';
    }

    h += '<div class="sectitle pad" style="padding-left:20px">Forecast \u00b7 to ' + fmtDate(an.horizon) + '</div>' +
      '<div class="statgrid" style="padding-top:0">' +
        statBox('Balance at horizon', fmtMoney(a.forecast)) +
        statBox('Lowest in forecast', fmtMoney(a.lowestToHorizon), a.lowestToHorizon < 0 ? 'neg' : '',
          a.lowestToHorizonDate ? 'on ' + fmtDate(a.lowestToHorizonDate) : 'no changes') +
      '</div>';

    var groups = PC.accountLedger(acct, an.events, an.asAt);
    h += '<div class="seclabel"><span>Scheduled to as-at</span><span>' + groups.length + '</span></div>';
    if (!groups.length) {
      h += '<div class="hintline">Nothing scheduled on or before ' + fmtDate(an.asAt) + '.</div>';
    } else {
      var shown = groups.slice(0, 200);
      shown.forEach(function (g) {
        var p = PC.parseISO(g.date);
        h += '<div class="daygroup"><div class="dayhead"><span class="dd">' + fmtDate(g.date, { short: true }) + ' ' + p.y +
          '</span><span class="after">after <b>' + fmtMoney(g.after) + '</b></span></div>';
        g.rows.forEach(function (r) {
          var label = r.description || (r.type === 'Transfer' ? 'Transfer' : r.type);
          var extra = r.type === 'Transfer'
            ? (acctName(r.from) + ' \u2192 ' + acctName(r.to))
            : (r.recurring ? 'Recurring \u00b7 ' + r.type : r.type);
          h += '<div class="mrow"><span class="mn">' + esc(label) + ' <i>' + esc(extra) + '</i></span>' +
            '<span class="ma">' + signedMoney(r.delta) + '</span></div>';
        });
        h += '</div>';
      });
      if (groups.length > shown.length) {
        h += '<div class="hintline">\u2026 and ' + (groups.length - shown.length) + ' more dates</div>';
      }
    }
    return h;
  }

  function viewSchedule() {
    var h = '<header class="topbar"><h1>Schedule</h1><button class="iconbtn accent" data-action="sched-add">' + IC.plus + '</button></header>';
    h += '<div class="seg2">' +
      '<button class="' + (ui.schedMode === 'items' ? 'on' : '') + '" data-action="sched-mode" data-mode="items">Scheduled</button>' +
      '<button class="' + (ui.schedMode === 'recurring' ? 'on' : '') + '" data-action="sched-mode" data-mode="recurring">Recurring</button>' +
    '</div>';

    if (ui.schedMode === 'items') {
      var filters = [['all', 'All'], ['Debit', 'Debits'], ['Credit', 'Credits'], ['Transfer', 'Transfers']];
      h += '<div class="filters">' + filters.map(function (f) {
        return '<button class="fchip' + (ui.schedFilter === f[0] ? ' on' : '') + '" data-action="sched-filter" data-filter="' + f[0] + '">' + f[1] + '</button>';
      }).join('') + '</div>';

      var items = S.items.slice().sort(function (x, y) {
        return x.date < y.date ? -1 : (x.date > y.date ? 1 : 0);
      });
      if (ui.schedFilter !== 'all') items = items.filter(function (i) { return i.type === ui.schedFilter; });

      if (!items.length) {
        h += '<div class="hintline center">No ' + (ui.schedFilter === 'all' ? '' : ui.schedFilter.toLowerCase() + ' ') +
          'scheduled items yet \u2014 tap + to add one.</div>';
      } else {
        var lastMonth = '', lastDate = '';
        items.forEach(function (it) {
          var p = PC.parseISO(it.date);
          var mk = p.y + '-' + p.m;
          if (mk !== lastMonth) {
            h += '<div class="month">' + MONTHS[p.m - 1] + ' ' + p.y + '</div>';
            lastMonth = mk; lastDate = '';
          }
          var first = it.date !== lastDate;
          lastDate = it.date;
          var fromN = acctName(it.from), toN = it.to ? acctName(it.to) : '';
          var sub = it.type === 'Transfer' ? (fromN + ' \u2192 ' + toN + ' \u00b7 Transfer') : (fromN + ' \u00b7 ' + it.type);
          var amtCls = it.type === 'Transfer' ? ' xfer' : (it.type === 'Credit' ? ' credit' : ' debit');
          h += '<button class="srow" data-action="edit-item" data-id="' + esc(it.id) + '">' +
            '<div class="dchip' + (first ? '' : ' empty') + '"><b>' + p.d + '</b><span>' + MONTHS[p.m - 1].toUpperCase() + '</span></div>' +
            '<div class="sbody"><div style="min-width:0"><div class="sname">' + esc(it.description || '(no description)') + '</div>' +
            '<div class="ssub">' + esc(sub) + '</div></div>' +
            '<span class="amt' + amtCls + '">' + fmtSigned(it.type, it.amount) + '</span></div></button>';
        });
      }
    } else {
      var recs = S.recurrings.slice().sort(function (a, b) {
        return a.startDate < b.startDate ? -1 : (a.startDate > b.startDate ? 1 : 0);
      });
      if (!recs.length) {
        h += '<div class="hintline center">No recurring items yet \u2014 tap + to add rent, bills, salary or subscriptions.</div>';
      } else {
        recs.forEach(function (r) {
          var fromN = acctName(r.from);
          var who = r.type === 'Transfer' ? fromN + ' \u2192 ' + acctName(r.to) : fromN;
          var sub = PC.FREQ_LABEL[r.frequency] + ' \u00b7 ' + who + ' \u00b7 from ' + fmtDate(r.startDate) +
            (r.endDate ? ' to ' + fmtDate(r.endDate) : '');
          var nxt = PC.nextOccurrence(r, PC.todayISO());
          var nxtTxt = nxt ? ('Next ' + fmtDate(nxt)) : 'Ended';
          var amtCls = r.type === 'Transfer' ? ' xfer' : (r.type === 'Credit' ? ' credit' : ' debit');
          h += '<button class="rcard" data-action="edit-recurring" data-id="' + esc(r.id) + '">' +
            '<span class="ricon">' + IC.repeat + '</span>' +
            '<div style="min-width:0"><div class="rname">' + esc(r.description || '(no description)') + '</div>' +
            '<div class="rsub">' + esc(sub) + '</div></div>' +
            '<div class="right"><div class="ramt' + amtCls + '">' + fmtSigned(r.type, r.amount) + '</div>' +
            '<div class="rnext">' + esc(nxtTxt) + '</div></div></button>';
        });
        h += '<div class="hintline">Recurring items repeat through the forecast horizon \u2014 edit one to change its dates or amount.</div>';
      }
    }
    return h;
  }

  function buildChartSVG(pts) {
    var W = 320, H = 150, padL = 8, padR = 8, padT = 14, padB = 16;
    var vals = pts.map(function (p) { return p.value; });
    var min = Math.min.apply(null, vals.concat([0]));
    var max = Math.max.apply(null, vals.concat([0]));
    if (max === min) max = min + 1;
    var span = max - min;
    var n = pts.length;
    function X(i) { return padL + (W - padL - padR) * (n > 1 ? i / (n - 1) : 0); }
    function Y(v) { return padT + (H - padT - padB) * (1 - (v - min) / span); }

    var line = '';
    for (var i = 0; i < n; i++) {
      line += (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(pts[i].value).toFixed(1) + ' ';
    }
    var bottom = (H - padB).toFixed(1);
    var area = line + 'L' + X(n - 1).toFixed(1) + ' ' + bottom + ' L' + X(0).toFixed(1) + ' ' + bottom + ' Z';

    var lowIdx = -1, lowVal = pts[0].value;
    for (var j = 1; j < n; j++) {
      if (pts[j].value < lowVal) { lowVal = pts[j].value; lowIdx = j; }
    }

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Projected total balance">' +
      '<defs><linearGradient id="gf" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#37d99a" stop-opacity=".25"/><stop offset="1" stop-color="#37d99a" stop-opacity="0"/>' +
      '</linearGradient></defs>';
    if (min < 0 && max > 0) {
      svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) +
        '" stroke="rgba(255,255,255,.12)" stroke-dasharray="3 4"/>';
    }
    svg += '<path d="' + area + '" fill="url(#gf)"/>' +
      '<path d="' + line + '" fill="none" stroke="#37d99a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    if (lowIdx > 0 && lowIdx < n - 1) {
      svg += '<circle cx="' + X(lowIdx).toFixed(1) + '" cy="' + Y(pts[lowIdx].value).toFixed(1) + '" r="2.8" fill="#ffb454"/>';
    }
    svg += '<circle cx="' + X(n - 1).toFixed(1) + '" cy="' + Y(pts[n - 1].value).toFixed(1) + '" r="3.2" fill="#37d99a"/>' +
      '</svg>';
    return svg;
  }

  function viewForecast() {
    var an = analysis();
    var h = '<header class="topbar"><h1>Forecast</h1></header>';

    h += '<div class="fchips">' + [1, 2, 3, 5, 10].map(function (y) {
      return '<button class="fchip' + (S.forecastYears === y ? ' on' : '') + '" data-action="set-years" data-years="' + y + '">' +
        y + ' yr' + (y > 1 ? 's' : '') + '</button>';
    }).join('') + '</div>';

    if (!S.accounts.length) {
      h += '<div class="empty"><h2>Nothing to forecast yet</h2>' +
        '<p>Add your accounts and a few scheduled or recurring items first.</p>' +
        '<div class="emptybtns"><button class="btn primary" data-action="tab" data-tab="accounts">Go to Accounts</button></div></div>';
      return h;
    }

    h += '<div class="hintline" style="padding:0 20px 6px;margin:0">Projected to <b style="color:#cbd5e3">' + fmtDate(an.horizon) +
      '</b> \u00b7 ' + an.years + ' year' + (an.years > 1 ? 's' : '') + '</div>';

    var change = Math.round((an.totals.forecast - an.totals.current) * 100) / 100;
    h += '<div class="hero">' +
      '<div class="lbl">Projected balance \u00b7 ' + fmtMY(an.horizon) + '</div>' +
      '<div class="big">' + fmtMoney(an.totals.forecast) + '</div>' +
      '<div class="okrow"><span class="pulse"></span>Lowest projected ' + fmtMoney(an.lowestTotal.value) +
        (an.lowestTotal.date !== an.today ? ' on ' + fmtDate(an.lowestTotal.date, { short: true }) : ' (today)') + '</div>' +
      '<div class="herofoot">' +
        '<span>Today <b>' + fmtMoney(an.totals.current) + '</b></span>' +
        '<span>Change <b>' + signedMoney(change) + '</b></span>' +
      '</div>' +
    '</div>';

    var pts = PC.totalSeries(S, an);
    h += '<div class="chartcard">' + buildChartSVG(pts) +
      '<div class="chartlabels"><span>' + fmtDate(an.today, { short: true }) + ' ' + PC.parseISO(an.today).y + '</span>' +
      '<span>' + fmtDate(an.horizon, { short: true }) + ' ' + PC.parseISO(an.horizon).y + '</span></div>' +
      '<div class="chartlegend">Total balance across ' + S.accounts.length + ' account' + (S.accounts.length === 1 ? '' : 's') + '</div>' +
    '</div>';

    h += '<div class="seclabel"><span>Accounts at horizon</span><span>' + an.accounts.length + '</span></div>';
    an.accounts.forEach(function (a) {
      var warn = a.forecastStatus === 'RED';
      h += '<button class="acct" data-action="open-account" data-id="' + esc(a.id) + '">' +
        '<span class="adt' + (warn ? ' red' : (a.forecastStatus === null ? ' none' : '')) + '"></span>' +
        '<div><div class="name">' + esc(a.name) + '</div><div class="sub">lowest ' + fmtMoney(a.lowestToHorizon) +
          (a.lowestToHorizonDate ? ' \u00b7 ' + fmtDate(a.lowestToHorizonDate, { short: true }) + ' ' + PC.parseISO(a.lowestToHorizonDate).y : '') +
        '</div></div>' +
        '<div class="right"><div class="bal">' + fmtMoney(a.forecast) + '</div>' +
          (a.forecastStatus ? '<span class="st' + (warn ? ' bad' : '') + '">' + (warn ? 'BELOW' : 'OK') + '</span>' : '') +
        '</div></button>';
    });
    return h;
  }

  function yearChips() {
    return '<div class="fchips" style="padding:0">' + [1, 2, 3, 5, 10].map(function (y) {
      return '<button class="fchip' + (S.forecastYears === y ? ' on' : '') + '" data-action="set-years" data-years="' + y + '">' +
        y + ' yr' + (y > 1 ? 's' : '') + '</button>';
    }).join('') + '</div>';
  }

  function viewSettings() {
    if (ui.settingsSub === 'accounts') return viewAccountsManager();
    var an = analysis();
    var h = '<header class="topbar"><h1>As-at &amp; data</h1></header>';
    h += '<div class="settings">';

    h += '<div class="sectitle">As-at date</div>' +
      '<button class="scard" data-action="open-asat">' +
        '<div class="row1"><span class="bigdate">' + (an.asAtIsToday ? 'Today' : fmtDate(an.asAt)) + '</span><span class="change">Change</span></div>' +
        '<div class="kv"><span>Actual today</span><b>' + fmtDate(an.today) + '</b></div>' +
        '<div class="kv"><span>Using</span><b>' + fmtDate(an.asAt) + '</b></div>' +
        '<div class="miniline">Only items dated on or before this date count. Clear the date to use today.</div>' +
      '</button>';

    h += '<div class="sectitle">Forecast horizon</div>' +
      '<div class="scard">' + yearChips() +
        '<div class="miniline">Recurring items and the Forecast column look this far ahead from today. Now: to ' + fmtDate(an.horizon) + '.</div>' +
      '</div>';

    h += '<div class="sectitle">Accounts</div>' +
      '<button class="scard" data-action="settings-accounts">' +
        '<span class="rowitem" style="border:0;padding:2px 0">' +
          '<span class="ric">' + IC.wallet + '</span>' +
          '<div><div class="rt">' + S.accounts.length + ' account' + (S.accounts.length === 1 ? '' : 's') + '</div>' +
          '<div class="rs">Names, type, current balance, Min OK</div></div>' +
          '<span class="chev">' + IC.chev + '</span>' +
        '</span>' +
      '</button>';

    var bytes = 0;
    try { bytes = (localStorage.getItem(STORE_KEY) || '').length; } catch (e) {}

    h += '<div class="sectitle">Backup</div>' +
      '<div class="scard" style="padding-top:2px;padding-bottom:2px">' +
        '<button class="rowitem" data-action="export">' +
          '<span class="ric">' + IC.down + '</span><div><div class="rt">Export backup</div><div class="rs">Save a JSON copy to your phone</div></div>' +
          '<span class="chev">' + IC.chev + '</span></button>' +
        '<button class="rowitem" data-action="copy-json">' +
          '<span class="ric">' + IC.copy + '</span><div><div class="rt">Copy backup</div><div class="rs">Copy the JSON to the clipboard</div></div>' +
          '<span class="chev">' + IC.chev + '</span></button>' +
        '<button class="rowitem" data-action="open-import">' +
          '<span class="ric">' + IC.up + '</span><div><div class="rt">Import backup</div><div class="rs">Restore from a JSON file or text</div></div>' +
          '<span class="chev">' + IC.chev + '</span></button>' +
      '</div>';

    h += '<div class="sectitle">Storage</div>' +
      '<div class="scard">' +
        '<div class="storage"><span class="pulse"></span><div><div class="tl">Saved on this phone only</div>' +
        '<div class="ts">' + S.accounts.length + ' accounts \u00b7 ' + S.items.length + ' scheduled \u00b7 ' + S.recurrings.length + ' recurring' +
          (bytes ? ' \u00b7 ' + (bytes / 1024).toFixed(1) + ' KB' : '') + '</div></div></div>' +
        '<div class="miniline">Data lives in this browser\u2019s localStorage. Nothing is uploaded anywhere.</div>' +
        '<button class="dangerbtn" data-action="reset">Reset all data</button>' +
      '</div>';

    h += '<div class="about">PAccounts \u00b7 works offline \u00b7 v1.0</div>';
    h += '</div>';
    return h;
  }

  function viewAccountsManager() {
    var an = analysis();
    var h = '<div class="backrow">' +
      '<button class="bt" data-action="settings-back">' + IC.back + ' Settings</button>' +
      '<span class="title">Accounts</span>' +
      '<button class="iconbtn accent" data-action="new-account">' + IC.plus + '</button>' +
    '</div>';
    if (!S.accounts.length) {
      return h + '<div class="hintline center">No accounts yet \u2014 tap + to add one.</div>';
    }
    an.accounts.forEach(function (a) {
      h += '<button class="acct" data-action="edit-account" data-id="' + esc(a.id) + '">' +
        '<span class="adt' + (a.status === 'RED' ? ' red' : (a.status === null ? ' none' : '')) + '"></span>' +
        '<div><div class="name">' + esc(a.name) + '</div>' +
        '<div class="sub">' + esc(a.type) + ' \u00b7 current ' + fmtMoney(a.current) + ' \u00b7 Min OK ' +
          (a.minOk === null ? '\u2014' : fmtMoney(a.minOk)) + '</div></div>' +
        '<div class="right"><div class="bal">' + fmtMoney(a.balanceAtAsAt) + '</div>' +
          (a.status ? '<span class="st' + (a.status === 'RED' ? ' bad' : '') + '">' + a.status + '</span>' : '') +
        '</div></button>';
    });
    return h;
  }

  /* ------------------------------------------------------------------ */
  /* shell rendering                                                     */
  /* ------------------------------------------------------------------ */

  function renderTabbar() {
    var tabs = [
      { id: 'accounts', label: 'Accounts', icon: IC.wallet },
      { id: 'schedule', label: 'Schedule', icon: IC.list },
      { id: 'forecast', label: 'Forecast', icon: IC.chart },
      { id: 'settings', label: 'Settings', icon: IC.sliders }
    ];
    $('#tabbar').innerHTML = tabs.map(function (t) {
      return '<button class="tab' + (ui.tab === t.id ? ' on' : '') + '" data-action="tab" data-tab="' + t.id + '">' +
        t.icon + t.label + '</button>';
    }).join('');
  }

  function render() {
    var html;
    if (ui.tab === 'accounts') html = viewAccounts();
    else if (ui.tab === 'schedule') html = viewSchedule();
    else if (ui.tab === 'forecast') html = viewForecast();
    else html = viewSettings();
    $('#main').innerHTML = html;
    renderTabbar();
  }

  function switchTab(t) {
    if (['accounts', 'schedule', 'forecast', 'settings'].indexOf(t) === -1) return;
    ui.tab = t;
    ui.accountId = null;
    ui.settingsSub = null;
    render();
    $('#main').scrollTop = 0;
  }

  /* ------------------------------------------------------------------ */
  /* bottom sheet plumbing                                               */
  /* ------------------------------------------------------------------ */

  var pendingImportApply = null;

  function openSheet(html) {
    $('#sheetPanel').innerHTML = html;
    $('#sheetWrap').hidden = false;
    $('#sheetPanel').scrollTop = 0;
  }
  function closeSheet() {
    $('#sheetWrap').hidden = true;
    $('#sheetPanel').innerHTML = '';
    pendingImportApply = null;
  }
  function showErr(id, msg) {
    var el = $('#' + id);
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }

  function accountOptions(selected, includeBlank) {
    var html = includeBlank ? '<option value="">Select account</option>' : '';
    S.accounts.forEach(function (a) {
      html += '<option value="' + esc(a.id) + '"' + (a.id === selected ? ' selected' : '') + '>' + esc(a.name) + '</option>';
    });
    return html;
  }

  var TYPE_SEG = function (cur) {
    return ['Debit', 'Credit', 'Transfer'].map(function (t) {
      return '<button type="button" data-type="' + t + '" class="' + (cur === t ? 'on' : '') + '">' + t + '</button>';
    }).join('');
  };

  /* ------------------------------------------------------------------ */
  /* item sheet                                                          */
  /* ------------------------------------------------------------------ */

  function openItemSheet(id) {
    if (!S.accounts.length) { toast('Add an account first'); return; }
    var existing = id ? S.items.filter(function (x) { return x.id === id; })[0] : null;
    var it = existing
      ? { type: existing.type, date: existing.date, description: existing.description, from: existing.from, to: existing.to, amount: existing.amount }
      : { type: 'Debit', date: PC.todayISO(), description: '', from: S.accounts[0].id, to: '' };
    var toDefault = it.to || (S.accounts.length > 1 ? S.accounts[1].id : '');

    var html = '<form id="itemForm" novalidate>' +
      '<div class="grab"></div>' +
      '<div class="sheet-head"><b>' + (existing ? 'Edit item' : 'New item') + '</b>' +
        '<button type="button" class="linkbtn" data-action="close-sheet">Close</button></div>' +
      '<div class="seg" id="fTypeSeg">' + TYPE_SEG(it.type) + '</div>' +
      '<label class="amountfield"><span>\u00a3</span><input id="fAmount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="' +
        (existing ? fmtPlain(it.amount) : '') + '"></label>' +
      '<label class="rowfield"><span class="k">Description</span><input id="fDesc" autocomplete="off" placeholder="e.g. Rent" value="' + esc(it.description) + '"></label>' +
      '<label class="rowfield"><span class="k">Date</span><input id="fDate" type="date" value="' + esc(it.date) + '"></label>' +
      '<label class="rowfield"><span class="k" id="fFromLabel">Account</span><select id="fFrom">' + accountOptions(it.from, false) + '</select></label>' +
      '<label class="rowfield" id="fToRow" hidden><span class="k">To account</span><select id="fTo">' + accountOptions(toDefault, true) + '</select></label>' +
      '<div class="calcbox" id="fPreview"></div>' +
      '<div class="formerr" id="fErr" hidden></div>' +
      '<div class="sheet-btns">' +
        (existing ? '<button type="button" class="btn danger" id="fDelete">Delete</button>' : '') +
        '<button type="submit" class="btn primary grow">Save item</button>' +
      '</div>' +
    '</form>';

    openSheet(html);

    var form = $('#itemForm');
    var amtEl = $('#fAmount'), descEl = $('#fDesc'), dateEl = $('#fDate'), fromEl = $('#fFrom'), toEl = $('#fTo');
    var errEl = $('#fErr'), prevEl = $('#fPreview');
    var type = it.type;

    function candidate() {
      return {
        id: existing ? existing.id : '__new',
        date: dateEl.value,
        description: descEl.value.trim(),
        type: type,
        from: fromEl.value,
        to: type === 'Transfer' ? toEl.value : null,
        amount: parseAmount(amtEl.value)
      };
    }

    function updatePreview() {
      var c = candidate();
      if (!PC.parseISO(c.date) || !isFinite(c.amount) || c.amount <= 0 || !c.from || (c.type === 'Transfer' && !c.to)) {
        prevEl.innerHTML = '<div class="ct">After this item</div><div class="calcrow"><span>Fill in amount, date and account to preview</span></div>';
        return;
      }
      var tmpItems = S.items.filter(function (x) { return x.id !== c.id; }).concat([{
        id: c.id, date: c.date, description: c.description, type: c.type, from: c.from, to: c.to, amount: c.amount
      }]);
      var tmp = Object.assign({}, S, { asAt: c.date, items: tmpItems });
      var an = PC.analyse(tmp, { today: PC.todayISO() });
      var lines = '';
      var fa = an.accounts.filter(function (x) { return x.id === c.from; })[0];
      if (fa) lines += '<div class="calcrow"><span>' + esc(fa.name) + ' after ' + esc(fmtDate(c.date, { short: true })) + '</span><b>' + fmtMoney(fa.balanceAtAsAt) + '</b></div>';
      if (c.type === 'Transfer' && c.to && c.to !== c.from) {
        var ta = an.accounts.filter(function (x) { return x.id === c.to; })[0];
        if (ta) lines += '<div class="calcrow"><span>' + esc(ta.name) + ' after ' + esc(fmtDate(c.date, { short: true })) + '</span><b>' + fmtMoney(ta.balanceAtAsAt) + '</b></div>';
      }
      prevEl.innerHTML = '<div class="ct">After this item \u00b7 ' + fmtDate(c.date) + '</div>' + lines;
    }

    function refreshTypeUI() {
      $$('#fTypeSeg button', form).forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-type') === type);
      });
      $('#fFromLabel').textContent = type === 'Transfer' ? 'From account' : 'Account';
      $('#fToRow').hidden = type !== 'Transfer';
      updatePreview();
    }

    $$('#fTypeSeg button', form).forEach(function (b) {
      b.addEventListener('click', function () { type = b.getAttribute('data-type'); refreshTypeUI(); });
    });
    [amtEl, descEl, dateEl, fromEl, toEl].forEach(function (el) {
      el.addEventListener('input', updatePreview);
      el.addEventListener('change', updatePreview);
    });
    refreshTypeUI();

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var c = candidate();
      var err = '';
      if (!PC.parseISO(c.date)) err = 'Choose a date.';
      else if (!isFinite(c.amount) || c.amount <= 0) err = 'Enter an amount greater than zero.';
      else if (!c.from) err = 'Choose an account.';
      else if (c.type === 'Transfer' && (!c.to || c.to === c.from)) err = 'Choose a different To account.';
      if (err) { showErr('fErr', err); return; }

      if (existing) {
        existing.date = c.date; existing.description = c.description; existing.type = c.type;
        existing.from = c.from; existing.to = c.to; existing.amount = c.amount;
      } else {
        S.items.push({ id: uid('i_'), date: c.date, description: c.description, type: c.type, from: c.from, to: c.to, amount: c.amount });
      }
      save(); closeSheet(); render();
      toast(existing ? 'Item saved' : 'Item added');
    });

    var del = $('#fDelete');
    if (del) del.addEventListener('click', function () {
      S.items = S.items.filter(function (x) { return x.id !== existing.id; });
      save(); closeSheet(); render(); toast('Item deleted');
    });
  }

  /* ------------------------------------------------------------------ */
  /* recurring sheet                                                     */
  /* ------------------------------------------------------------------ */

  function openRecurringSheet(id) {
    if (!S.accounts.length) { toast('Add an account first'); return; }
    var existing = id ? S.recurrings.filter(function (x) { return x.id === id; })[0] : null;
    var r = existing
      ? { type: existing.type, description: existing.description, from: existing.from, to: existing.to, amount: existing.amount,
          frequency: existing.frequency, startDate: existing.startDate, endDate: existing.endDate }
      : { type: 'Debit', description: '', from: S.accounts[0].id, to: (S.accounts.length > 1 ? S.accounts[1].id : ''),
          amount: NaN, frequency: 'monthly', startDate: PC.todayISO(), endDate: null };
    var toDefault = r.to || (S.accounts.length > 1 ? S.accounts[1].id : '');

    var freqOpts = PC.FREQUENCIES.map(function (f) {
      return '<option value="' + f + '"' + (r.frequency === f ? ' selected' : '') + '>' + PC.FREQ_LABEL[f] + '</option>';
    }).join('');

    var html = '<form id="recForm" novalidate>' +
      '<div class="grab"></div>' +
      '<div class="sheet-head"><b>' + (existing ? 'Edit recurring item' : 'New recurring item') + '</b>' +
        '<button type="button" class="linkbtn" data-action="close-sheet">Close</button></div>' +
      '<div class="seg" id="fTypeSeg">' + TYPE_SEG(r.type) + '</div>' +
      '<label class="amountfield"><span>\u00a3</span><input id="fAmount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="' +
        (existing ? fmtPlain(r.amount) : '') + '"></label>' +
      '<label class="rowfield"><span class="k">Description</span><input id="fDesc" autocomplete="off" placeholder="e.g. Rent" value="' + esc(r.description) + '"></label>' +
      '<label class="rowfield"><span class="k" id="fFromLabel">Account</span><select id="fFrom">' + accountOptions(r.from, false) + '</select></label>' +
      '<label class="rowfield" id="fToRow" hidden><span class="k">To account</span><select id="fTo">' + accountOptions(toDefault, true) + '</select></label>' +
      '<label class="rowfield"><span class="k">Repeats</span><select id="fFreq">' + freqOpts + '</select></label>' +
      '<label class="rowfield"><span class="k">Starts</span><input id="fStart" type="date" value="' + esc(r.startDate) + '"></label>' +
      '<label class="rowfield"><span class="k">No end date</span><input id="fNoEnd" type="checkbox" class="chk"' + (r.endDate ? '' : ' checked') + '></label>' +
      '<label class="rowfield" id="fEndRow" hidden><span class="k">Ends</span><input id="fEnd" type="date" value="' + esc(r.endDate || '') + '"></label>' +
      '<div class="calcbox" id="fPreview"></div>' +
      '<div class="formerr" id="fErr" hidden></div>' +
      '<div class="sheet-btns">' +
        (existing ? '<button type="button" class="btn danger" id="fDelete">Delete</button>' : '') +
        '<button type="submit" class="btn primary grow">Save recurring</button>' +
      '</div>' +
    '</form>';

    openSheet(html);

    var form = $('#recForm');
    var amtEl = $('#fAmount'), descEl = $('#fDesc'), fromEl = $('#fFrom'), toEl = $('#fTo');
    var freqEl = $('#fFreq'), startEl = $('#fStart'), endEl = $('#fEnd'), noEndEl = $('#fNoEnd');
    var errEl = $('#fErr'), prevEl = $('#fPreview');
    var type = r.type;

    function syncEndRow() {
      $('#fEndRow').hidden = noEndEl.checked;
    }

    function candidate() {
      return {
        id: existing ? existing.id : '__new',
        description: descEl.value.trim(),
        type: type,
        from: fromEl.value,
        to: type === 'Transfer' ? toEl.value : null,
        amount: parseAmount(amtEl.value),
        frequency: freqEl.value,
        startDate: startEl.value,
        endDate: noEndEl.checked ? null : (endEl.value || null)
      };
    }

    function updatePreview() {
      var c = candidate();
      if (!PC.parseISO(c.startDate) || !isFinite(c.amount) || c.amount <= 0 || !c.from || (c.type === 'Transfer' && !c.to)) {
        prevEl.innerHTML = '<div class="ct">Occurrences</div><div class="calcrow"><span>Fill in amount, account and start date to preview</span></div>';
        return;
      }
      var tmp = Object.assign({}, S, {
        recurrings: S.recurrings.filter(function (x) { return x.id !== c.id; }).concat([c])
      });
      var today = PC.todayISO();
      var horizon = PC.horizonEnd(tmp, today);
      var occ = PC.generateOccurrences(c, horizon, today);
      var html = '<div class="ct">Occurrences \u00b7 ' + occ.length + ' by ' + fmtDate(horizon) + '</div>';
      if (!occ.length) {
        html += '<div class="calcrow"><span>No occurrences from today to the horizon</span></div>';
      } else {
        html += '<div class="calcrow"><span>Next</span><b>' + occ.slice(0, 3).map(function (d) { return esc(fmtDateSmart(d)); }).join(' \u00b7 ') + '</b></div>';
        if (occ.length > 3) html += '<div class="calcrow"><span>Last in horizon</span><b>' + fmtDate(occ[occ.length - 1]) + '</b></div>';
      }
      prevEl.innerHTML = html;
    }

    function refreshTypeUI() {
      $$('#fTypeSeg button', form).forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-type') === type);
      });
      $('#fFromLabel').textContent = type === 'Transfer' ? 'From account' : 'Account';
      $('#fToRow').hidden = type !== 'Transfer';
      updatePreview();
    }

    $$('#fTypeSeg button', form).forEach(function (b) {
      b.addEventListener('click', function () { type = b.getAttribute('data-type'); refreshTypeUI(); });
    });
    [amtEl, descEl, fromEl, toEl, freqEl, startEl, endEl].forEach(function (el) {
      el.addEventListener('input', updatePreview);
      el.addEventListener('change', updatePreview);
    });
    noEndEl.addEventListener('change', function () { syncEndRow(); updatePreview(); });
    syncEndRow();
    refreshTypeUI();

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var c = candidate();
      var err = '';
      if (!PC.parseISO(c.startDate)) err = 'Choose a start date.';
      else if (!isFinite(c.amount) || c.amount <= 0) err = 'Enter an amount greater than zero.';
      else if (!c.from) err = 'Choose an account.';
      else if (c.type === 'Transfer' && (!c.to || c.to === c.from)) err = 'Choose a different To account.';
      else if (c.endDate && c.endDate < c.startDate) err = 'The end date must be on or after the start date.';
      if (err) { showErr('fErr', err); return; }

      if (existing) {
        existing.description = c.description; existing.type = c.type; existing.from = c.from; existing.to = c.to;
        existing.amount = c.amount; existing.frequency = c.frequency; existing.startDate = c.startDate; existing.endDate = c.endDate;
      } else {
        S.recurrings.push({
          id: uid('r_'), description: c.description, type: c.type, from: c.from, to: c.to, amount: c.amount,
          frequency: c.frequency, startDate: c.startDate, endDate: c.endDate
        });
      }
      save(); closeSheet(); render();
      toast(existing ? 'Recurring item saved' : 'Recurring item added');
    });

    var del = $('#fDelete');
    if (del) del.addEventListener('click', function () {
      S.recurrings = S.recurrings.filter(function (x) { return x.id !== existing.id; });
      save(); closeSheet(); render(); toast('Recurring item deleted');
    });
  }

  /* ------------------------------------------------------------------ */
  /* account sheet                                                       */
  /* ------------------------------------------------------------------ */

  function openAccountSheet(id) {
    var existing = id ? S.accounts.filter(function (x) { return x.id === id; })[0] : null;
    var a = existing
      ? { name: existing.name, type: existing.type, current: existing.current, minOk: existing.minOk }
      : { name: '', type: 'Current', current: NaN, minOk: null };
    var types = ['Current', 'Credit Card', 'Savings', 'Other'];
    var typeOpts = types.map(function (t) {
      return '<option value="' + t + '"' + (a.type === t ? ' selected' : '') + '>' + t + '</option>';
    }).join('');

    var html = '<form id="acctForm" novalidate>' +
      '<div class="grab"></div>' +
      '<div class="sheet-head"><b>' + (existing ? 'Edit account' : 'New account') + '</b>' +
        '<button type="button" class="linkbtn" data-action="close-sheet">Close</button></div>' +
      '<label class="rowfield"><span class="k">Name</span><input id="fName" autocomplete="off" placeholder="Account name" value="' + esc(a.name) + '"></label>' +
      '<label class="rowfield"><span class="k">Type</span><select id="fType">' + typeOpts + '</select></label>' +
      '<label class="amountfield"><span>\u00a3</span><input id="fCurrent" inputmode="decimal" autocomplete="off" placeholder="0.00" value="' +
        (existing ? fmtPlain(a.current) : '') + '"></label>' +
      '<div class="miniline">Current balance \u2014 money you have is positive; money you owe is negative (a card you owe \u00a3450 = \u2212450).</div>' +
      '<label class="rowfield"><span class="k">Min OK</span><input id="fMinOk" inputmode="decimal" autocomplete="off" placeholder="optional" value="' +
        (a.minOk === null ? '' : fmtPlain(a.minOk)) + '"></label>' +
      '<div class="miniline">Lowest balance you\u2019ll accept: 0 for current accounts; for a card, minus your credit limit (e.g. \u22122000). Leave blank for no warning.</div>' +
      '<div class="formerr" id="fErr" hidden></div>' +
      '<div class="sheet-btns">' +
        (existing ? '<button type="button" class="btn danger" id="fDelete">Delete</button>' : '') +
        '<button type="submit" class="btn primary grow">Save account</button>' +
      '</div>' +
    '</form>';

    openSheet(html);

    var form = $('#acctForm');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var name = $('#fName').value.trim();
      var type = $('#fType').value;
      var cur = parseAmount($('#fCurrent').value);
      var minRaw = $('#fMinOk').value.trim();
      var minOk = minRaw === '' ? null : parseAmount(minRaw);
      var err = '';
      if (!name) err = 'Enter a name for the account.';
      else if (!isFinite(cur)) err = 'Enter the current balance (0 is fine).';
      else if (minRaw !== '' && !isFinite(minOk)) err = 'Min OK must be a number, or leave it blank.';
      if (err) { showErr('fErr', err); return; }

      if (existing) {
        existing.name = name; existing.type = type; existing.current = cur; existing.minOk = minOk;
      } else {
        S.accounts.push({ id: uid('acc_'), name: name, type: type, current: cur, minOk: minOk });
      }
      save(); closeSheet(); render();
      toast(existing ? 'Account saved' : 'Account added');
    });

    var del = $('#fDelete');
    if (del) del.addEventListener('click', function () {
      var usedItems = S.items.filter(function (i) { return i.from === existing.id || i.to === existing.id; }).length;
      var usedRecs = S.recurrings.filter(function (r) { return r.from === existing.id || r.to === existing.id; }).length;
      if (usedItems + usedRecs > 0) {
        showErr('fErr', 'In use by ' + usedItems + ' scheduled and ' + usedRecs + ' recurring item' +
          ((usedItems + usedRecs) === 1 ? '' : 's') + ' \u2014 delete or reassign those first.');
        return;
      }
      if (!confirm('Delete ' + existing.name + '?')) return;
      S.accounts = S.accounts.filter(function (x) { return x.id !== existing.id; });
      save(); closeSheet(); render(); toast('Account deleted');
    });
  }

  /* ------------------------------------------------------------------ */
  /* as-at sheet                                                         */
  /* ------------------------------------------------------------------ */

  function openAsAtSheet() {
    var val = S.asAt || '';
    openSheet(
      '<form id="asatForm" novalidate>' +
        '<div class="grab"></div>' +
        '<div class="sheet-head"><b>As-at date</b><button type="button" class="linkbtn" data-action="close-sheet">Close</button></div>' +
        '<p class="hint">Only items dated on or before this date count. Leave the date blank to use today.</p>' +
        '<label class="rowfield"><span class="k">Date</span><input id="fAsAt" type="date" value="' + esc(val) + '"></label>' +
        '<div class="kvline"><span>Actual today</span><b>' + fmtDate(PC.todayISO()) + '</b></div>' +
        '<div class="formerr" id="fErr" hidden></div>' +
        '<div class="sheet-btns">' +
          '<button type="button" class="btn" id="fToday">Use today</button>' +
          '<button type="submit" class="btn primary grow">Apply</button>' +
        '</div>' +
      '</form>'
    );
    $('#fToday').addEventListener('click', function () {
      S.asAt = null; save(); closeSheet(); render(); toast('Using today');
    });
    $('#asatForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = $('#fAsAt').value;
      if (v && !PC.parseISO(v)) { showErr('fErr', 'That date is not valid.'); return; }
      S.asAt = v || null;
      save(); closeSheet(); render();
      toast(v ? 'As-at date set' : 'Using today');
    });
  }

  /* ------------------------------------------------------------------ */
  /* import / export                                                     */
  /* ------------------------------------------------------------------ */

  function openImportSheet() {
    openSheet(
      '<form id="importForm" novalidate>' +
        '<div class="grab"></div>' +
        '<div class="sheet-head"><b>Import backup</b><button type="button" class="linkbtn" data-action="close-sheet">Close</button></div>' +
        '<p class="hint">Choose a PAccounts JSON backup, or paste its contents below. Importing replaces the data on this device.</p>' +
        '<button type="button" class="btn wide" id="fPick">Choose JSON file\u2026</button>' +
        '<textarea id="fImportText" placeholder="\u2026or paste backup JSON here" spellcheck="false"></textarea>' +
        '<div class="formerr" id="fErr" hidden></div>' +
        '<div class="sheet-btns">' +
          '<button type="button" class="btn" data-action="close-sheet">Cancel</button>' +
          '<button type="submit" class="btn primary grow">Import</button>' +
        '</div>' +
      '</form>'
    );

    function apply(text) {
      try {
        var obj = JSON.parse(text);
        var next = normaliseState(obj);
        if (!next.accounts.length && !next.items.length && !next.recurrings.length) {
          throw new Error('No accounts or items found in that backup');
        }
        if (S.accounts.length || S.items.length || S.recurrings.length) {
          if (!confirm('Replace the data on this device with this backup?')) return false;
        }
        S = next;
        save();
        ui.tab = 'accounts'; ui.accountId = null; ui.settingsSub = null;
        closeSheet(); render(); $('#main').scrollTop = 0;
        toast('Backup imported');
        return true;
      } catch (e) {
        showErr('fErr', 'Could not import: ' + (e && e.message ? e.message : 'invalid backup'));
        return false;
      }
    }

    pendingImportApply = apply;
    $('#fPick').addEventListener('click', function () { $('#fileInput').click(); });
    $('#importForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      apply($('#fImportText').value);
    });
  }

  function backupText() { return JSON.stringify(S, null, 2); }

  function exportBackup() {
    try {
      var blob = new Blob([backupText()], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'paccounts-backup-' + PC.todayISO() + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
      toast('Backup downloaded');
    } catch (e) {
      toast('Could not export \u2014 try Copy backup');
    }
  }

  function copyBackup() {
    var text = backupText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Backup copied'); }, function () {
        toast('Copy failed \u2014 try Export backup');
      });
    } else {
      toast('Copy not available \u2014 use Export backup');
    }
  }

  /* ------------------------------------------------------------------ */
  /* reset + demo                                                        */
  /* ------------------------------------------------------------------ */

  function resetAll() {
    if (!confirm('Delete all accounts, scheduled items and recurring items on this device? This cannot be undone.')) return;
    S = blankState();
    save();
    ui = { tab: 'accounts', accountId: null, schedMode: 'items', schedFilter: 'all', settingsSub: null };
    render(); $('#main').scrollTop = 0;
    toast('All data cleared');
  }

  function loadDemo() {
    var d = PC.todayISO();
    var plus = function (n) { return PC.addDaysISO(d, n); };
    S = normaliseState({
      version: 1,
      asAt: PC.addDaysISO(d, 30),
      forecastYears: 5,
      accounts: [
        { id: 'demo-everyday', name: 'Everyday', type: 'Current', current: 1200, minOk: 0 },
        { id: 'demo-savings', name: 'Savings', type: 'Savings', current: 4500, minOk: 500 },
        { id: 'demo-card', name: 'Card', type: 'Credit Card', current: -180, minOk: -1500 }
      ],
      items: [
        { id: 'demo-i1', date: plus(10), description: 'Dentist', type: 'Debit', from: 'demo-everyday', to: null, amount: 60 },
        { id: 'demo-i2', date: plus(18), description: 'Car insurance', type: 'Debit', from: 'demo-everyday', to: null, amount: 420 }
      ],
      recurrings: [
        { id: 'demo-r1', description: 'Salary', type: 'Credit', from: 'demo-everyday', to: null, amount: 2400, frequency: 'monthly', startDate: plus(3), endDate: null },
        { id: 'demo-r2', description: 'Rent', type: 'Debit', from: 'demo-everyday', to: null, amount: 950, frequency: 'monthly', startDate: plus(6), endDate: null },
        { id: 'demo-r3', description: 'Phone', type: 'Debit', from: 'demo-everyday', to: null, amount: 18, frequency: 'monthly', startDate: plus(9), endDate: null },
        { id: 'demo-r4', description: 'Streaming', type: 'Debit', from: 'demo-everyday', to: null, amount: 10.99, frequency: 'monthly', startDate: plus(12), endDate: null },
        { id: 'demo-r5', description: 'Savings top-up', type: 'Transfer', from: 'demo-everyday', to: 'demo-savings', amount: 200, frequency: 'monthly', startDate: plus(14), endDate: null },
        { id: 'demo-r6', description: 'Groceries', type: 'Debit', from: 'demo-everyday', to: null, amount: 120, frequency: 'weekly', startDate: plus(2), endDate: null }
      ]
    });
    save();
    ui.tab = 'accounts'; ui.accountId = null; ui.settingsSub = null;
    render(); $('#main').scrollTop = 0;
    toast('Demo data loaded \u2014 try the tabs');
  }

  /* ------------------------------------------------------------------ */
  /* event wiring                                                        */
  /* ------------------------------------------------------------------ */

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-action]') : null;
    if (!el) return;
    var action = el.getAttribute('data-action');

    if (action === 'tab') switchTab(el.getAttribute('data-tab'));
    else if (action === 'open-asat') openAsAtSheet();
    else if (action === 'acct-back') { ui.accountId = null; render(); $('#main').scrollTop = 0; }
    else if (action === 'open-account') {
      ui.tab = 'accounts'; ui.accountId = el.getAttribute('data-id'); ui.settingsSub = null;
      render(); $('#main').scrollTop = 0;
    }
    else if (action === 'settings-accounts') { ui.settingsSub = 'accounts'; render(); $('#main').scrollTop = 0; }
    else if (action === 'settings-back') { ui.settingsSub = null; render(); $('#main').scrollTop = 0; }
    else if (action === 'new-account') openAccountSheet(null);
    else if (action === 'edit-account') openAccountSheet(el.getAttribute('data-id'));
    else if (action === 'sched-mode') { ui.schedMode = el.getAttribute('data-mode'); render(); }
    else if (action === 'sched-filter') { ui.schedFilter = el.getAttribute('data-filter'); render(); }
    else if (action === 'sched-add') {
      if (ui.schedMode === 'recurring') openRecurringSheet(null); else openItemSheet(null);
    }
    else if (action === 'edit-item') openItemSheet(el.getAttribute('data-id'));
    else if (action === 'edit-recurring') openRecurringSheet(el.getAttribute('data-id'));
    else if (action === 'set-years') { S.forecastYears = clampYears(el.getAttribute('data-years')); save(); render(); }
    else if (action === 'open-import') openImportSheet();
    else if (action === 'export') exportBackup();
    else if (action === 'copy-json') copyBackup();
    else if (action === 'reset') resetAll();
    else if (action === 'load-demo') loadDemo();
    else if (action === 'close-sheet') closeSheet();
  });

  $('#fileInput').addEventListener('change', function (ev) {
    var f = ev.target.files && ev.target.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || '');
      var ta = $('#fImportText');
      if (ta) ta.value = text;
      if (pendingImportApply) pendingImportApply(text);
    };
    reader.readAsText(f);
    ev.target.value = '';
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !$('#sheetWrap').hidden) closeSheet();
  });

  /* ------------------------------------------------------------------ */
  /* boot                                                                */
  /* ------------------------------------------------------------------ */

  render();

  if ('serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
