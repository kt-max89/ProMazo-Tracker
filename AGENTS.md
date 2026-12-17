# Agent guide: ProMazo tracker

Read this before running or changing the app. People using this repo are often not technical; explain what you do in plain words and don't ask them to edit config by hand when a command does it.

## Run the app locally

Full human guide: `LOCAL_SETUP.md`. Steps for an agent:

1. Check `node -v` is 22 or newer (20.12 minimum). If not, ask the person to install Node 22 LTS from nodejs.org; don't install it yourself without asking.
2. `npm install`
3. `npm run local:setup`: starts a private Postgres from `.local-db/` (embedded-postgres, no Docker), creates every table, runs the startup migrations and loads fake demo data. Safe to re-run.
4. `npm run local` (long-running): starts that database and the app on http://localhost:3000. Run it in the background or a separate terminal, then wait for `serving on port 3000`.
5. Demo logins (local database only): `admin@local.test` / `local-demo` (admin), `fellow@local.test` / `local-demo` (Fellow).
6. Stop with Ctrl+C (SIGINT). That also stops the database.

Check it works: `npm run test:local-setup` builds a fresh database in a temporary folder, signs in as the demo admin and lists the 25 seeded tasks.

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

- Database won't start: another `npm run local` is running, or the port is taken (`LOCAL_DB_PORT` in `.env`). Last resort: `npm run local:reset` (deletes `.local-db`, rebuilds fake data).
- `drizzle-kit push` asks an interactive rename question: run `npm run local:reset` instead of answering.
- After pulling new code that changes the schema: `npm run local:setup`.

## Tests

- `npm run local:test`: unit tests (`npm test`) against the local database. Tests use their own throwaway schemas.
- `*.browser.ts` tests need Chromium (`npx playwright install chromium`) and a running app; ask before installing browsers.

## Project notes

Architecture and history: `replit.md`. Lessons from earlier agent work: `.agents/memory/MEMORY.md`.
