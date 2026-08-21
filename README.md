# Matchday XI — FPL Squad Builder

A weekly Fantasy Premier League squad builder. Pulls live prices, projected
points, and fixture difficulty straight from the official FPL API, then
builds a valid £100.0m squad (2 GK / 5 DEF / 5 MID / 3 FWD, max 3 per club),
picks the best starting XI + formation, and suggests a captain and
vice-captain.

The FPL API blocks direct calls from a browser (no CORS headers), so all
data fetching happens server-side in `app/api/fpl-data/route.ts` — this also
means no API key, no third-party proxy, and no rate-limit worries.

## Run it locally

Requires Node.js 18.17+ (Node 20 recommended).

```bash
npm install
npm run dev
```

Then open http://localhost:3000 and click **"Build my team"**.

## Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit: Matchday XI"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

## Deploy on Vercel

1. Go to https://vercel.com/new and import the GitHub repo you just pushed.
2. Vercel auto-detects Next.js — no configuration needed, no environment
   variables required.
3. Click **Deploy**. You'll get a live URL you can open from any device.

Every time you push to `main`, Vercel redeploys automatically.

## Using it week to week

- Open the deployed URL, pick a strategy, and click **Build my team**.
- **Fixture-proof**: leans on upcoming fixture difficulty — good for GW1
  when there's no in-season form yet.
- **Best form / value**: leans on FPL's projected points — gets more useful
  once players have a few real matches under their belt (roughly GW3-4+).
- **Balanced**: a mix of both.
- Data is cached for 5 minutes server-side; hit **Refresh data** to force a
  fresh pull (e.g. right after a price change or team news drops).

## Notes & limits

- This is a heuristic optimizer, not a perfect linear solver — it's very
  good, not mathematically optimal against every possible combination.
- It can't see last-minute news (a surprise injury, a rotation call, a
  price rise a minute before deadline). Always sanity-check the squad
  before you save your GW1 team.
- Built with Next.js 14 (App Router) + TypeScript, no external UI
  libraries.

## Project structure

```
app/
  api/fpl-data/route.ts   — server-side proxy to the FPL API
  layout.tsx               — fonts + page metadata
  page.tsx                 — renders the TeamBuilder component
  globals.css               — pitch/matchday visual theme
components/
  TeamBuilder.tsx           — main UI: fetch, build, render squad
lib/
  fpl.ts                    — types + squad-building logic (pure functions)
```
