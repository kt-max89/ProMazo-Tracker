# Run the tracker on your own computer

This gives you your own private copy of the ProMazo tracker with fake data, so you can click around, test a change and run the tests without touching the live tracker. Nothing you do here reaches the real tracker or its database.

## What you need

- **Node.js 22** (the LTS version) from nodejs.org. Check with `node -v`.
- **Git**, to get the code.
- No Docker and no database install. The database comes with `npm install`.

Works on Mac (Intel or Apple silicon), Windows and Linux.

## Steps

1. Get the code: `git clone https://github.com/kt-max89/ProMazo-Tracker.git` then `cd ProMazo-Tracker`.
2. Install: `npm install`. A warning about packages with "install scripts not yet covered by allowScripts" is normal; you can ignore it.
3. Start the app: `npm run demo`. The first time, it builds your local database with fake data, which takes about a minute.
4. When it says **ready**, open http://localhost:3000 and sign in with a demo login:
   - Admin: `admin@local.test` / `local-demo`
   - Fellow: `fellow@local.test` / `local-demo`
5. Stop everything with **Ctrl+C** in the same window.

Next time, only step 3 is needed. If you use an AI agent with computer or browser access (Claude Code, the Claude desktop app, Cursor, Codex), you can tell it "demo the tracker locally": it follows `AGENTS.md` and the walkthrough in `docs/DEMO.md`.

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
| `npm run demo` | Starts the database and the app together, building the database first if needed |
| `npm run local` | Same as `npm run demo` |
| `npm run local:stop` | Stops the app and database from any window |
| `npm run local:setup` | Creates or updates the database without starting the app |
| `npm run local:reset` | Deletes your local data and starts fresh with the fake data |
| `npm run local:test` | Runs the unit tests against your local database |
| `npm run test:local-setup` | Checks that a brand-new setup starts and the demo login works |

## If something goes wrong

- **"Already running"**: it's fine, the tracker is already up. Open the address it prints.
- **A port is in use, or "Could not start the local database"**: another copy is probably still running. `npm run local:stop` stops this folder's copy. To run beside another copy, add `PORT=3001` and `LOCAL_DB_PORT=5434` to `.env` and open http://localhost:3001.
- **Only one team, or the Team journey shows 0%**: your local data is from before the demo data changed. Stop the app, then run `npm run local:reset`.
- **Setup asks a question about renaming a table**: run `npm run local:reset`. Your local data is fake, so nothing is lost.
- **Login says invalid credentials**: check the password is `local-demo`. If it still fails, run `npm run local:reset`.

## How it's kept safe

- The data is all made up, in `scripts/local/seed.ts`. Don't add real Fellow, client or tracker data to it.
- The demo logins only exist in your local database. There is no login bypass in the app.
- The seed refuses to run unless the database is on your own computer, and never on Replit or a deployment.
- Your database lives in the `.local-db` folder, which git ignores.
