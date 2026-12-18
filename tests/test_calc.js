/* Synthetic tests for the PAccounts calculation engine (no personal data). */
'use strict';
const PC = require('../calc.js');

let failed = 0, passed = 0;
function ok(cond, msg) {
  if (cond) { passed++; }
  else { failed++; console.error('FAIL:', msg); }
}
function eq(actual, expected, msg) {
  ok(actual === expected, msg + ' — got ' + JSON.stringify(actual) + ', expected ' + JSON.stringify(expected));
}
function arr(actual, expected, msg) {
  ok(JSON.stringify(actual) === JSON.stringify(expected), msg + ' — got ' + JSON.stringify(actual) + ', expected ' + JSON.stringify(expected));
}

/* ---------- date helpers ---------- */
eq(PC.addDaysISO('2026-12-31', 1), '2027-01-01', 'addDays across year end');
eq(PC.addMonthsISO('2026-01-31', 1), '2026-02-28', 'month clamp Feb');
eq(PC.addMonthsISO('2026-01-31', 2), '2026-03-31', 'anchor day returns in March');
eq(PC.addMonthsISO('2028-01-31', 1), '2028-02-29', 'leap-year Feb');
eq(PC.addMonthsISO('2026-03-31', -1), '2026-02-28', 'negative month clamp');
eq(PC.addYearsISO('2028-02-29', 1), '2029-02-28', 'leap day yearly clamps');
eq(PC.addYearsISO('2028-02-29', 4), '2032-02-29', 'leap day returns');
eq(PC.parseISO('2026-02-30'), null, 'reject impossible date');

/* ---------- occurrences ---------- */
const m = { frequency: 'monthly', startDate: '2026-01-31' };
arr(PC.generateOccurrences(m, '2026-04-30'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'], 'monthly clamped series');
arr(PC.generateOccurrences({ ...m, endDate: '2026-03-15' }, '2026-12-31'), ['2026-01-31', '2026-02-28'], 'endDate respected');
arr(PC.generateOccurrences({ frequency: 'weekly', startDate: '2026-12-21' }, '2027-01-04'), ['2026-12-21', '2026-12-28', '2027-01-04'], 'weekly series');
arr(PC.generateOccurrences({ frequency: 'fortnightly', startDate: '2027-01-01' }, '2027-02-01'), ['2027-01-01', '2027-01-15', '2027-01-29'], 'fortnightly series');
arr(PC.generateOccurrences({ frequency: 'quarterly', startDate: '2026-11-30' }, '2027-11-30'), ['2026-11-30', '2027-02-28', '2027-05-30', '2027-08-30', '2027-11-30'], 'quarterly clamp');
arr(PC.generateOccurrences({ frequency: 'yearly', startDate: '2028-02-29' }, '2032-12-31'), ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29'], 'yearly leap');
arr(PC.generateOccurrences(m, '2026-04-30', '2026-02-01'), ['2026-02-28', '2026-03-31', '2026-04-30'], 'from filter');
eq(PC.nextOccurrence(m, '2026-02-01'), '2026-02-28', 'nextOccurrence after start');
eq(PC.nextOccurrence({ ...m, endDate: '2026-02-28' }, '2026-03-01'), null, 'nextOccurrence after end');

/* ---------- fixture ---------- */
const fixture = {
  version: 1,
  asAt: '2027-01-31',
  forecastYears: 1,
  accounts: [
    { id: 'a', name: 'Everyday', type: 'Current', current: 1000, minOk: 0 },
    { id: 'b', name: 'Card', type: 'Credit Card', current: -200, minOk: -1000 },
    { id: 'c', name: 'Savings', type: 'Savings', current: 500, minOk: 100 }
  ],
  items: [
    { id: 'i1', date: '2027-01-05', description: 'Rent', type: 'Debit', from: 'a', to: null, amount: 100 },
    { id: 'i2', date: '2027-01-10', description: 'Salary', type: 'Credit', from: 'a', to: null, amount: 250 },
    { id: 'i3', date: '2027-01-12', description: 'Card payment', type: 'Transfer', from: 'a', to: 'b', amount: 150 }
  ],
  recurrings: [
    { id: 'r1', description: 'Phone', type: 'Debit', from: 'a', to: null, amount: 20, frequency: 'monthly', startDate: '2027-01-15', endDate: null }
  ]
};

const an = PC.analyse(fixture, { today: '2027-01-01' });
eq(an.horizon, '2028-01-01', 'horizon = today + 1 year');
eq(an.events.length, 15, '3 items + 12 monthly occurrences');

const A = an.accounts.find(x => x.id === 'a');
const B = an.accounts.find(x => x.id === 'b');
const C = an.accounts.find(x => x.id === 'c');

eq(A.changeToAsAt, -20, 'A change to as-at');
eq(A.balanceAtAsAt, 980, 'A balance at as-at');
eq(A.lowestToAsAt, 900, 'A lowest to as-at');
eq(A.status, 'OK', 'A status');
eq(A.headroom, 900, 'A headroom');
eq(A.forecast, 760, 'A forecast at horizon');
eq(A.lowestToHorizon, 760, 'A lowest to horizon');
eq(A.lowestToHorizonDate, '2027-12-15', 'A lowest date');

eq(B.changeToAsAt, 150, 'B change to as-at');
eq(B.balanceAtAsAt, -50, 'B balance at as-at');
eq(B.lowestToAsAt, -200, 'B lowest to as-at');
eq(B.headroom, 800, 'B headroom');
eq(B.forecast, -50, 'B forecast');
eq(B.lowestToHorizon, -200, 'B lowest to horizon (start)');
eq(B.lowestToHorizonDate, null, 'B no event low');
eq(B.status, 'OK', 'B status');

eq(C.balanceAtAsAt, 500, 'C unchanged');
eq(C.lowestToAsAt, 500, 'C lowest');
eq(C.headroom, 400, 'C headroom');

eq(an.totals.current, 1300, 'total current');
eq(an.totals.change, 130, 'total change (transfer counted on both sides)');
eq(an.totals.atAsAt, 1430, 'total at as-at');
eq(an.totals.lowest, 1200, 'total lowest');
eq(an.totals.minOk, -900, 'total min ok');
eq(an.totals.forecast, 1210, 'total forecast');
eq(an.lowestTotal.value, 1200, 'lowest projected total');
eq(an.lowestTotal.date, '2027-01-05', 'lowest projected date');

/* status red when below Min OK */
const red = JSON.parse(JSON.stringify(fixture));
red.accounts[0].minOk = 950;
const anRed = PC.analyse(red, { today: '2027-01-01' });
eq(anRed.accounts[0].status, 'RED', 'RED when lowest below Min OK');
eq(anRed.accounts[0].headroom, -50, 'negative headroom');
eq(anRed.accounts[0].forecastStatus, 'RED', 'forecast status red');

/* blank as-at uses today */
const blank = JSON.parse(JSON.stringify(fixture));
blank.asAt = null;
const anBlank = PC.analyse(blank, { today: '2027-01-01' });
eq(anBlank.asAt, '2027-01-01', 'blank as-at = today');
eq(anBlank.asAtIsToday, true, 'asAtIsToday flag');
eq(anBlank.accounts[0].balanceAtAsAt, 1000, 'no items counted before today');

/* transfer in + out nets to zero on the total; debit lowers, credit raises */
const early = JSON.parse(JSON.stringify(fixture));
early.asAt = '2027-01-11';
const anFuture = PC.analyse(early, { today: '2027-01-11' });
eq(anFuture.totals.atAsAt, 1450, 'total at 11 Jan before transfer');
eq(anFuture.accounts.find(x => x.id === 'a').balanceAtAsAt, 1150, 'A at 11 Jan');

/* series + ledger */
const series = PC.totalSeries(fixture, an);
eq(series[0].value, 1300, 'series starts at today total');
eq(series[series.length - 1].value, 1210, 'series ends at horizon total');
eq(series[series.length - 1].date, '2028-01-01', 'series ends at horizon date');
const led = PC.accountLedger(fixture.accounts[0], an.events, an.asAt);
eq(led.length, 4, 'A has 4 date groups to as-at');
eq(led[0].after, 900, 'A after 5 Jan');
eq(led[1].after, 1150, 'A after 10 Jan');
eq(led[2].after, 1000, 'A after 12 Jan');
eq(led[3].after, 980, 'A after 15 Jan');

/* forecastYears clamps and extends */
const an5 = PC.analyse({ ...fixture, forecastYears: 5 }, { today: '2027-01-01' });
eq(an5.horizon, '2032-01-01', '5 year horizon');
eq(an5.events.filter(e => e.recurring).length, 60, '60 monthly occurrences in 5 years');
eq(an5.accounts[0].forecast, 1000 - 100 + 250 - 150 - 20 * 60, '5y forecast includes 60 payments');

console.log(passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
