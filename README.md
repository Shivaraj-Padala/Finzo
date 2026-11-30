# Finzo — personal finance, offline-first

A mobile-first Progressive Web App for tracking income, expenses, budgets, bills, loans, credit cards and savings goals.
All data lives on the device (IndexedDB) and the app works fully offline.

**Live app:** https://shivaraj-padala.github.io/Finzo/ — open it on your phone and use *Add to Home Screen* / *Install*.

## Getting started

```bash
pnpm install
pnpm dev          # development server
pnpm build        # type-check + production build (generates the service worker)
pnpm preview      # serve the production build (needed to test install/offline)
pnpm lint
pnpm test         # business-logic tests (Node's built-in test runner, no extra dependencies)
```

New installs open on a welcome screen. **Explore with sample data** generates a realistic household (accounts, ~4 months
of transactions, recurring bills and income, loans, budgets, goals) as real stored data; erase it any time from
**More → Your data**.

## Stack

React 19 + TypeScript · Vite (Rolldown) · TanStack Router (code-based, lazy routes, Zod-validated search params) ·
TanStack Form + Zod · shadcn/ui-style components on Radix · Tailwind CSS v4 · Lucide · Dexie (IndexedDB) ·
Recharts · vite-plugin-pwa (Workbox).

## Project structure

```
src/
  app/            shell: layout, sidebar/bottom nav, PWA updater, reminders, splash
  components/
    ui/           shadcn-style primitives (button, sheet, select, chart, …)
    form/         TanStack Form hook with pre-bound field components
    shared/       page chrome, icon registry, stat tiles, colour picker
  db/             Zod schemas (source of truth), Dexie database, defaults
  features/
    transactions/ quick-entry sheet, list/filters, detail
    recurring/    schedules (bills & recurring income), occurrence logic
    loans/        EMI maths, amortisation, loan pages
    plans/        commitments engine, payment confirmation, Plans hub
    accounts/     balances, credit-card statements, account pages
    insights/     aggregation, insight engine, charts
    budgets/ goals/ income/ categories/ dashboard/ settings/ theme/
  lib/            dates, money formatting, errors, utilities
tests/            node:test suites for schedules, loans, balances, budgets, backups, entry defaults
scripts/          test-runner hooks (resolve the `@/` alias for Node)
```

## Design decisions worth knowing

- **Nothing is assumed paid.** Recurring bills, expected income and loan EMIs generate *due dates*; a payment only
  exists once you confirm it (which records a real transaction). Dues can also be skipped or marked missed; missed EMIs
  stay outstanding until paid.
- **Schedules never drift.** Every due date is computed from the original anchor date (a bill on the 31st lands on
  Feb 28, then Mar 31). Pausing and resuming skips the paused window instead of creating phantom overdue items.
- **Credit cards are liabilities.** Card spending counts as expenses; paying the bill is a *transfer* from a bank
  account, so spending is never double-counted. Statement balance, amount due and due status are derived from the
  statement/due days.
- **Loans** use reducing-balance amortisation. Outstanding principal is replayed from confirmed EMIs and prepayments,
  which also move the estimated closure date. Fully repaid, closed or past-term loans move to *Completed* with history
  kept (unconfirmed EMIs on a past-term loan are flagged, not assumed paid).
- **Fair comparisons.** Current-month figures are compared with the *same days* of last month, not the full month.
- **Insights** are computed from stored data only (`features/insights/engine.ts`).
- **Charts** use colour pairs validated for colour-vision deficiency in both themes; every chart has a readable
  list/table alongside it.
- **Theme**: System (follows OS changes live), Light or Dark; applied before first paint to avoid flashes.

## Deployment

Every push to `main` runs [.github/workflows/deploy.yml](.github/workflows/deploy.yml): install (frozen lockfile) → lint →
type-check & build → publish to GitHub Pages. The site is served from `/<repo>/`, so the workflow passes that path as
`BASE_PATH`; Vite's `base`, the router basepath, the PWA manifest scope and the service worker all follow it
(local dev stays at `/`). A copy of `index.html` is published as `404.html` so deep links work on first visit.

## Data & privacy

No accounts, no servers, no analytics. Export a JSON backup from **More → Your data** and restore it on any device.
The app requests persistent storage so the browser doesn't evict your data under storage pressure.

- **Backups are validated before anything is written** (same Zod schemas as the app, unknown fields dropped, newer
  backup versions and duplicate ids rejected) and restored in a single transaction, so a bad file never leaves partial data.
- **Data is not encrypted at rest.** IndexedDB and exported backups are plain data protected only by the device/browser
  profile. Anyone with access to the unlocked device or the backup file can read them.
- **Content-Security-Policy**: production builds ship a strict CSP (`script-src`/`connect-src` limited to the app's own
  origin) so injected script couldn't run or send data elsewhere. `frame-ancestors` needs a response header, which
  GitHub Pages can't set.
- Reminder notifications include payee names and amounts and may appear on the lock screen.
