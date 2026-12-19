---
name: roadmapping
description: Run a roadmap check-in for the ProMazo tracker and update its roadmap (docs/roadmap.md, then its page docs/roadmap.html). Use when someone wants to plan the tracker's work, see where the build is, check upcoming deadlines, log whether a human step happened (Fellow feedback, demos, decisions), move or drop a date, record a decision, or answer roadmap open questions. For brainstorming ideas or long-horizon planning use vision-board; for writing the issue itself use write-issue-promazo.
---

# The ProMazo tracker roadmap

The roadmap is the tracker's calendar and goal sheet: the build and the people work around it.

> "The roadmap is defined goals while the vision board is ideas." (Will)

> "The vision board is for ideation and long horizon venture style planning while the roadmap is for the next few months at a time." (Will)

**Roadmap or vision board?** The roadmap covers the next few months at a time: goals with an owner, a date and a way to check they're done. Ideas, bets and the long view live on the vision board (`docs/vision-board.md` and `docs/vision-board.html`), run with the [vision-board skill](../vision-board/SKILL.md). If a session drifts into brainstorming or where the tracker could be in a year, say so and switch skills.

It has two files:

* **`docs/roadmap.md`, the doc.** The source of truth and the running changelog: every person, goal, owner and date, every open question, and a log of who moved what, when and why. It stays minimal: tables, a question list and the log. No essays.
* **`docs/roadmap.html`, the page.** The same timeline drawn for people: at the top, **Done this week** and **Up next** side by side (small cards with a few words, the person's icon and name; the person filter applies to them and everything below), then a Gantt chart with a swim lane for each person in the People table (in the table's order, then Team), Now / Next / Later with action-needed flags, a month calendar, and the open questions at the bottom. It only shows what the doc says. Its data lives in the `DATA` block at the top of its script.

**Doc first, page second, always.** Never change the page without changing the doc first. If they disagree, the doc wins.

**Starting from blank.** The roadmap starts empty. On the first check-in, fill the People table first (name, one emoji icon, GitHub handle), agree the check-in day, then seed goals from open issues and milestones, all as `draft`. Add each person to the page's `people` in `DATA` with a lane color from `--p1` to `--p5`.

## Hard rules

1. **The changelog is for big decisions.** A new, moved, finished or dropped goal, a change of owner, a decision made, or an answered question gets one line at the top of the Changelog: date, who made the change, what changed (old to new), and why, in their words. Housekeeping doesn't get a line: editing an issue's text, adding links, fixing wording. Once merged, the log is append-only: never edit or delete an old line.
2. **Owners move their own dates.** Only a goal's owner, or the team together, can agree or move its date. You can suggest a change, labeled *Suggestion (Claude)*, but it stays a suggestion until the owner says yes. A date someone agrees goes from `draft` to `agreed`, and the log says who agreed it.
3. **Nothing goes quietly late.** If a goal's due date has passed and it isn't `done`, it must leave the session re-dated, marked `at risk` with a new date, or dropped, with the reason logged.
4. **Dropped, never deleted.** A dropped goal moves to Dropped goals with who dropped it, when and why.
5. **Goals, not ideas, and only the next few months.** Ideas and the long view live on the vision board. An idea becomes a roadmap goal only once a maintainer has approved it and it's due within the next few months; say which approval in the log line. Anything further out stays on the vision board until it comes into range. Don't copy vision board brainstorming onto the roadmap.
6. **Every goal is checkable and says what to do.** One owner (a person from the People table, or Team for a shared milestone), a due date, a "Done when" anyone could check, and a "What to do": one or two plain sentences saying what the work is and why, so anyone clicking through the page understands it without opening the issue. Take it from the first lines of the issue, or for a human goal, say what should happen in the real world. "#91 is closed" is a fine "Done when" but never a "What to do". Human steps count as goals: "get feedback from 5 Fellows" is a goal with a date, just like a build.
7. **People's words stay theirs.** Quote exactly and name who said it. Your own additions are labeled *Suggestion (Claude)*.
8. **Link every issue and PR, and link generously.** Every issue or PR number is a clickable GitHub link, never bare text: in the doc write `[#91](https://github.com/kt-max89/promazo-tracker/issues/91)` (a PR number works with the same `/issues/` link). The page turns any `#91` in its `DATA` text into a link by itself, so just keep the numbers there. Put the issue, the PR that closed it and its epic in a goal's Links, and name the numbers in actions, questions and changelog lines whenever they apply.
9. **Ask before you write.** Read back the exact rows and log line you'd change and get the person's okay first.
10. **The repo is public.** No real client names, Fellow details or tracker data in the doc or the page; describe them in general terms (see `AGENTS.md`).

## How a check-in goes

Go one step at a time and keep it moving. The person should leave with fewer open questions than they came with.

1. **Read the roadmap.** All of `docs/roadmap.md`, then the `DATA` block in `docs/roadmap.html`. If they don't match, say so and fix the page from the doc before anything else (after the person agrees).
2. **Check GitHub and the build.** In `kt-max89/promazo-tracker`:
   * issues and PRs closed or merged since the newest Changelog date (`gh issue list --state closed --search "closed:>=YYYY-MM-DD"`, `gh pr list --state merged --search "merged:>=YYYY-MM-DD"`);
   * open epics (`gh issue list --search "Epic in:title"`) and the checklists inside them;
   * open issues that no goal links to, and goals whose issues are all closed;
   * anything that contradicts a decision, like an open issue for an idea the vision board says was dropped;
   * the build: the newest commits on `main`, and whether `AGENTS.md`, `LOCAL_SETUP.md` or `replit.md` asks for setup or schema steps that the live app may still need.
   * **Verify, don't ask, what GitHub can show.** Check each goal's "Done when" against its issues: if they're closed by merged PRs, the goal is done. A setup or schema step counts as done once the PR that asked for it is merged. Only human, in-person steps get a question, asked in plain English about what should have happened. ("check the repo everything should be verifiable", Will)
3. **Render the page and show it.** Once the check is done, and before any suggestions or questions, show the person the roadmap as a rendered page, not as code. In the desktop app, open `docs/roadmap.html` in the browser pane by its `file://` path, bring the pane forward, and take a screenshot to make sure it drew. With no browser pane, send the file to render. Then give a three-line read that uses what the check found: what's late, what's due in the next 14 days, and who has an action waiting. Name anything the check found that the page doesn't show yet.
4. **Suggest updates.** List what you'd change and why, each labeled *Suggestion (Claude)*: goals to mark `done`, dates that look like they'll slip, new issues or epics that belong under a goal, goals with no issue yet, and issues that don't fit any goal. Let the person accept, change or skip each one.
5. **Ask about upcoming deadlines.** For every goal due in the next 14 days, ask its owner (or the person on their behalf): on track, at risk, or moving? If moving, to when and why?
6. **Ask about the human steps.** For each `human` goal that's due or in progress, ask whether it happened: feedback gathered, demos given, decisions made. Record what happened in the log (counts, not private details about people), and mark it `done` or re-date it.
7. **Push the open questions.** Start with the oldest. Ask the owner for an answer in a sentence. If the answer is someone else's call, it's a proposal, not an answer: keep the question open with that person as owner, give them a goal with an action flag, and log the hand-off. When one is answered, remove it from Open questions and log the answer in the owner's words. Name any new questions the check-in raised and add them with an owner and today's date.
8. **Suggest new issues or an epic.** After the check-in and the questions, offer to write the work they turned up with the **write-issue-promazo** skill: an issue for each goal with no issue yet and each answer that created work, or one epic when several issues serve one goal. Offer, don't file: each one waits on the person's yes, and anything from the vision board still needs a maintainer's approval first. Link each new issue or epic from its goal and log it.
9. **Propose the edit, then write it** once the person agrees, in this order:
   1. `docs/roadmap.md`: the People and Timeline rows, Open questions, Dropped goals, a new Changelog line at the top, and the "Last changed" date.
   2. `docs/roadmap.html`: the `DATA` block to match, field for field (people, goals, questions, the newest changelog lines, `asOf`, `checkin`). Change content, not style, unless asked.
   3. Read both side by side and fix anything that doesn't match, including any issue or PR number in the doc that isn't a link yet.
10. **Ship it** as one small docs PR titled `Roadmap: <what changed>`, with the Changelog lines in the description. Tag the owner of every goal whose date moved, by the GitHub handle in the People table.

## Fields

* **Status:** `draft` (proposed, not agreed), `agreed`, `at risk`, `done`, `dropped`. The page also shows a goal as late when its due date has passed and it isn't done; the doc should catch up in the next check-in.
* **Short:** a few words for the small cards at the top of the page, written as what happened once it's done ("Shipped sprint filters") and as the work while it's open ("Get Fellow feedback"). One per roadmap goal, not per PR. Update it to past tense when the goal is marked done.
* **Done on:** the date a goal was finished, set when it's marked `done` (the day its issue closed or the person says it happened). "Done this week" shows goals with a Done on in the last 7 days. `doneOn` in the page's `DATA`.
* **What to do:** one or two plain sentences: the work and why, at a high level. The page shows it on every card and at the top of the popup when a card or bar is clicked. Rewrite it when the issue's scope changes.
* **Kind:** `build` (code and app work), `human` (people work and decisions), `milestone` (a shared date, Team-owned, drawn as a diamond).
* **Horizon:** `now` (this sprint, roughly the next two weeks), `next` (the next month or so), `later` (after that). Move goals between horizons as time passes.
* **Action needed:** one line, "Who: what they need to do," for anything blocked on a person. Clear it when it's done.
* **Links:** issue and PR numbers, plus a repo file such as `AGENTS.md` or `docs/mcp.md` when that's the source. In the doc each one is a markdown link; in the page's `DATA` they stay plain (`"#91"`, `"AGENTS.md"`) and render as link chips.
* **Dates:** written as "Dec 16, 2026" in the doc and as `2026-12-16` in the page's `DATA`.
* **People:** in the page's `DATA`, `people` has one entry per row of the People table, keyed by a short lowercase name: `{name, icon, gh, c}`, where `c` is a lane color from `--p1` to `--p5`. `team` stays last. A goal's `owner` is that key.

## What good looks like

* Every issue and PR on the roadmap is one click away.
* Anyone can open the page and know, in a minute, what's late, what's next and what they owe.
* The Changelog tells the story of every slip and decision without anyone having to remember it.
* Open questions get answered or turned into issues, not left to age.
* The doc and the page say the same thing, and the doc is never behind.
