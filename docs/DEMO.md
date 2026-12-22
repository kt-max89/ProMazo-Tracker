# Demo the tracker locally (guide for agents)

A ProMazo Fellow can ask an AI agent with browser or computer access (Claude Code, the Claude desktop app's built-in browser, Cursor, Codex) to "demo the tracker locally". This page is the script for that agent. Everything runs on the Fellow's own computer with fake data; nothing touches the live tracker.

Talk to the Fellow in plain words, and don't ask them to edit config files. If something fails, the command prints what to do next.

## 1. Start it

From the project folder:

1. `node -v` must be 20.12 or newer (22 LTS recommended). If it isn't, ask the Fellow to install Node 22 LTS from nodejs.org.
2. `npm ci` (or `npm install`). A warning that some packages "have install scripts not yet covered by allowScripts" is expected and harmless: don't approve or run those scripts.
3. Start the app. It is a long-running server, so run it in the background:
   - **Claude desktop app:** start the `tracker-demo` configuration from `.claude/launch.json` in the browser pane (it runs `npm run demo` on port 3000).
   - **Anything else:** run `npm run demo` in the background or a separate terminal.

`npm run demo` builds the local database with fake data the first time (or after the schema changes), starts the database and the app, and prints this once the app answers:

```
  ProMazo tracker (local) is ready.
    Open:      http://localhost:3000
    Admin:     admin@local.test  /  local-demo
    Fellow:    fellow@local.test  /  local-demo
```

The first run takes about a minute. Running `npm run demo` again while it's running is safe: it prints the same details and exits.

If it says a port is taken, it explains what to do. If another copy of the tracker from a different folder is running, either stop that one or start this one beside it with `PORT=3001 LOCAL_DB_PORT=5434 npm run demo` (or put those two lines in a `.env` file) and use http://localhost:3001 instead. The `.claude/launch.json` configuration always uses port 3000.

## 2. Sign in

Open http://localhost:3000. It shows the sign-in page. Sign in with `admin@local.test` / `local-demo`. This demo account exists only in the local database; there is no login bypass.

Skip the chat assistant on the home page: it needs an OpenAI key and won't answer without one.

## 3. Walk through

IDs below are for a freshly built demo database. If they don't match, find the item by name.

**a. Team journey (`/team-overview`).** The "Team journey" section shows each team's mascot running toward a finish line; it moves forward as the team completes tasks. There are two fake teams, Demo Team and Insights Crew, and they share the Survey Insights Dashboard project. Switch between the **Sprint 69** button (current sprint) and **All tasks**. The "n/m done" button under each percentage lists that team's tasks.

**b. Complete a task and see the celebration (`/tasks/23`, "Decide survey refresh cadence").** This task is on the shared project, so both teams' mascots celebrate and both move forward.
1. Open the **Status** dropdown (it shows "Needs review") and choose **Done**, the last option. It is a custom dropdown: click it, then click the option. In the accessibility tree the options may have no names.
2. Click **Save** (top right).
3. A "Task complete / Nice work!" card appears in the top-right corner (bottom-right on phones) with the team mascots dancing, for a few seconds. Take the screenshot quickly.
4. Go back to `/team-overview`: both mascots have moved forward in the Sprint 69 view.

Use the status dropdown and Save. Dragging cards between columns on the board does the same thing for a person, but automated drags don't work there. If Save shows "Milestone is required when a project is selected", pick a milestone first (every seeded task already has one).

**c. Customize a team mascot (`/teams/1`, Demo Team).** In the "Team mascot" box, click **Customize**. Change the name (1 to 24 letters), the character, the outfit or colors (normal dropdowns and color pickers), then click **Save mascot**. A "Team mascot saved" message appears. Reload the page: the new mascot stays, and it also shows in the Team journey. **Reset to default** puts the original back. Only a team's own members can customize its mascot, so the demo admin can't change Insights Crew's (`/teams/2`).

**d. Board and My tasks.** `/tasks` is the task board: columns for Not started, In progress, Needs review and Done, filtered to "My teams" and "Current sprint" by default (both filters can be changed). `/my-tasks` is the signed-in person's own queue; the admin has only a couple of tasks, so sign out and in as `fellow@local.test` / `local-demo` to show a fuller one.

## 4. Stop and reset

- **Stop:** Ctrl+C where `npm run demo` runs, `npm run local:stop` from the project folder, or stop the `tracker-demo` server in the browser pane. Each also stops the database.
- **Reset:** after stopping, `npm run local:reset` deletes the local data and rebuilds the fake demo data, so the next demo starts fresh (mascots back to default, task 23 back to Needs review).
