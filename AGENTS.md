# Agent guide: ProMazo tracker

Read this before running or changing the app. People using this repo are often not technical; explain what you do in plain words and don't ask them to edit config by hand when a command does it.

## Run the app locally

Full human guide: `LOCAL_SETUP.md`. Asked to "demo the tracker"? Follow `docs/DEMO.md`: it covers starting the app and a browser walkthrough. Steps for an agent:

1. Check `node -v` is 22 or newer (20.12 minimum). If not, ask the person to install Node 22 LTS from nodejs.org; don't install it yourself without asking.
2. `npm ci` (or `npm install`). npm 11 warns that some packages "have install scripts not yet covered by allowScripts". That's expected: nothing here needs them (the local scripts restore what embedded-postgres's script would). Don't approve or run them.
3. `npm run demo` (long-running; same as `npm run local`): builds the local database with fake data if it's new or the schema changed, starts a private Postgres from `.local-db/` (embedded-postgres, no Docker) and the app on http://localhost:3000. Run it in the background or a separate terminal and wait for `is ready`, which comes with the address and logins. In the Claude desktop app, start the `tracker-demo` configuration in `.claude/launch.json` instead.
4. Demo logins (local database only): `admin@local.test` / `local-demo` (admin), `fellow@local.test` / `local-demo` (Fellow).
5. Stop with Ctrl+C (SIGINT), or `npm run local:stop` from any window. Both also stop the database.

Running `npm run demo` again while it runs is safe: it prints the address and exits. If a port is taken, it says what to do. `npm run local:setup` only builds or updates the database, without starting the app.

Check it works: `npm run test:local-setup` builds a fresh database in a temporary folder with `npm run demo`, signs in as the demo admin, lists the 29 seeded tasks and 2 teams, then checks a second run and `npm run local:stop`.

## Rules

- **Never point local commands at a real database.** `npm run local*` always uses the local `DATABASE_URL`; don't override it. The seed refuses anything that isn't `localhost`.
- **Fake data only.** `scripts/local/seed.ts` must never contain real Fellow, client (Schwab, PPG or others) or tracker data. The repo is public.
- **No secrets in git.** Keys go in `.env` (gitignored), copied from `.env.example`.
- **Don't add a login bypass.** Use the seeded demo accounts.
- Don't use `npm run dev` or `npm run db:*` locally; they expect Replit's environment.

## Optional features

- `OPENAI_API_KEY` in `.env`: chat assistant, document upload and Q&A. Without it, the server logs a warning and those features fail; everything else works.
- `REGISTRATION_CODE` in `.env`: enables the sign-up page.
- Google Drive import only works on Replit (Replit connectors).

## Troubleshooting

- Port taken or database won't start: `npm run demo` explains which. Usually another copy is running: `npm run local:stop` stops this folder's copy, including leftovers from a run that was killed. To run beside a copy from another folder: `PORT=3001 LOCAL_DB_PORT=5434 npm run demo`. Last resort: `npm run local:reset` (deletes `.local-db`, rebuilds fake data).
- Demo data looks old (one team, journey at 0%): the database was built before the seed changed. Stop the app, then `npm run local:reset`.
- `drizzle-kit push` asks an interactive rename question: run `npm run local:reset` instead of answering.
- After pulling new code that changes the schema: `npm run local:setup`.

## Tests

- `npm run local:test`: unit tests (`npm test`) against the local database. Tests use their own throwaway schemas.
- `*.browser.ts` tests need Chromium (`npx playwright install chromium`) and a running app; ask before installing browsers.

## Project notes

Architecture and history: `replit.md`. Lessons from earlier agent work: `.agents/memory/MEMORY.md`.
