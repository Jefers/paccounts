# PAccounts

A small, self-contained mobile web app: an as-at snapshot of your accounts, a
dated schedule, recurring items, and a multi-year forecast. Everything is
stored in your phone browser's `localStorage` — there is no server, no login,
and nothing is uploaded.

**Live:** https://jefers.github.io/paccounts/

## Features

- **Accounts** — current balance, type, Min OK; balance at as-at, lowest point,
  status (OK / red if it dips below Min OK), headroom, forecast.
- **Schedule** — one-off Debit / Credit / Transfer items, dated and filterable.
- **Recurring** — weekly, fortnightly, monthly, quarterly or yearly items with
  optional end dates, expanded across the forecast horizon.
- **Forecast** — 1 / 2 / 3 / 5 / 10-year horizon, a projected total chart, the
  lowest projected balance, and each account's position at the horizon.
- **As-at date** — see the position on any date (blank = today), just like the
  spreadsheet.
- **Backup** — Export a JSON file, copy it, or import a file or pasted text.
  Data lives only on the device, so a backup is the safety net.
- Installable PWA — add to your Home Screen; works offline after the first load.

The maths mirror the PAccounts_v3 spreadsheet: same-day items net together,
transfers move money from one account to another, balances at a date are
date-based (not row-order), and totals are the sum of the accounts.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Markup + styles (no external dependencies) |
| `app.js` | UI, state and `localStorage` persistence |
| `calc.js` | Pure calculation engine (also runnable in Node) |
| `sw.js` | Service worker — offline app shell |
| `manifest.webmanifest` | PWA manifest |
| `icons/` | App icons |
| `tests/test_calc.js` | Synthetic engine tests (`node tests/test_calc.js`) |

## Privacy

This repository contains **no personal data**. The app starts empty; data is
entered (or imported from a private backup) on your own device and stays in
that browser's `localStorage`.

## Run locally

```sh
python3 -m http.server 8080
# open http://localhost:8080/
```

Tests: `node tests/test_calc.js`
