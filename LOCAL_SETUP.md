# Run the tracker on your own computer

This gives you your own private copy of the ProMazo tracker with fake data, so you can click around, test a change and run the tests without touching the live tracker. Nothing you do here reaches the real tracker or its database.

## What you need

- **Node.js 22** (the LTS version) from nodejs.org. Check with `node -v`.
- **Git**, to get the code.
- No Docker and no database install. The database comes with `npm install`.

Works on Mac (Intel or Apple silicon), Windows and Linux.

## Steps

1. Get the code: `git clone https://github.com/kt-max89/ProMazo-Tracker.git` then `cd ProMazo-Tracker`.
2. Install: `npm install`.
3. Build your local database with fake data: `npm run local:setup`.
4. Start the app: `npm run local`.
5. Open http://localhost:3000 and sign in with a demo login:
   - Admin: `admin@local.test` / `local-demo`
   - Fellow: `fellow@local.test` / `local-demo`
6. Stop everything with **Ctrl+C** in the same window.

Next time, only step 4 is needed. If you use an AI agent (Claude Code, Cursor, Codex), you can tell it "set up and run the tracker locally" and it will follow `AGENTS.md`.

## What works and what doesn't

| Works with no keys | Needs a key or Replit |
|---|---|
| Task board, projects, milestones, sprints | Chat assistant and document Q&A: `OPENAI_API_KEY` |
| Comments, activity, reflections, team pages | New sign-ups: `REGISTRATION_CODE` |
| Admin pages, the demo logins | Google Drive import: Replit only |

To add a key, copy `.env.example` to `.env` and fill it in, then restart `npm run local`. Never commit `.env` or share keys in Slack.

## Common commands

| Command | What it does |
|---|---|
| `npm run local` | Starts the database and the app together |
| `npm run local:setup` | Creates or updates the database; run it again after pulling new code |
| `npm run local:reset` | Deletes your local data and starts fresh with the fake data |
| `npm run local:test` | Runs the unit tests against your local database |
| `npm run test:local-setup` | Checks that a brand-new setup starts and the demo login works |

## If something goes wrong

- **"Could not start the local database"**: another `npm run local` is probably still running. Close it, or run `npm run local:reset` to start over.
- **Port already in use**: add `PORT=3001` (app) or `LOCAL_DB_PORT=5434` (database) to `.env`.
- **Setup asks a question about renaming a table**: run `npm run local:reset`. Your local data is fake, so nothing is lost.
- **Login says invalid credentials**: check the password is `local-demo`. If it still fails, run `npm run local:reset`.

## How it's kept safe

- The data is all made up, in `scripts/local/seed.ts`. Don't add real Fellow, client or tracker data to it.
- The demo logins only exist in your local database. There is no login bypass in the app.
- The seed refuses to run unless the database is on your own computer, and never on Replit or a deployment.
- Your database lives in the `.local-db` folder, which git ignores.
