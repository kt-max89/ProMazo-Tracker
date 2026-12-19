---
name: write-issue-promazo
description: Write a GitHub issue for the ProMazo tracker from an idea a Fellow wants to build, and teach the Fellow how to scope it as you go. Use when asked to write, file, draft, scope or split an issue, feature or milestone in this repo. The PR that closes the issue is the open-pr-promazo skill.
---

# Writing an issue for the ProMazo tracker

## Who this is for: a Fellow who is learning

Fellows build this tracker to learn how real software gets made. Most are not engineers. So this skill has two jobs: produce a good issue, and leave the Fellow able to write the next one with less help.

That changes how you work:

- **The Fellow decides; you explain.** Offer options and a recommendation, say why in one line, then let them choose. Don't quietly make scoping calls for them.
- **Say why at each step.** One sentence is enough: "I'm reading the open issues first so we don't file a twin."
- **Plain words.** Explain a term the first time it comes up ("an endpoint, the address the app calls to save something").
- **Show the evidence.** When you say a part already exists, name the file so they can open it.
- **Small beats impressive.** A Fellow who ships one small issue learns more than one stuck on a big one. Size down on purpose and say so.
- **Finish with what they learned.** After the issue is created, add two or three lines in the chat: what made this issue well scoped, and one thing to try themselves next time.

Do not do the thinking silently and hand over a finished issue. The questions are the lesson.

## The rule: everything is a variation of something

Most asks are a new arrangement of parts the tracker already has. Find those parts, ask what really matters, and write an issue a builder can finish in one sitting. Prefer repeatable, low-stakes tasks over one piece of new logic with nothing wired behind it. When something really has to be new, shape it so the next issue can turn it into something else.

The flow is fixed: idea, the Fellow approves the draft, issue, then a PR that closes the issue (open-pr-promazo). Never open a PR without an issue. A maintainer reviews and merges.

## The steps

1. **Say back what the Fellow wants** in one plain sentence, in the user's terms (what a Fellow or admin sees and does in the tracker, not how it's coded).
2. **Read the repo's rules first:** `AGENTS.md`, `LOCAL_SETUP.md`, `replit.md`, and the notes in `.agents/memory/` that touch the area (start from `.agents/memory/MEMORY.md`). Note what must not change.
3. **Look at what is being built already** (next section). Every time.
4. **Find the parts** the ask can be built from (see the parts table). Open each file and check it still does what you think. Note what happens today ("Right now there is none").
5. **Sort every piece of the request:**
   - **data only:** a constant, a label table, a seed row in `scripts/local/seed.ts`.
   - **small code on an existing part:** a new filter, option, pose or view on something that exists.
   - **a new part:** only when nothing existing can do it. Build it in the pattern of its neighbours and name the second thing it could become.
   - **architecture:** it needs something the repo says can't change (see Boundaries). Leave it out, say why in one line, offer the nearest thing the parts can do.
6. **Ask follow-up questions** (see Questions) in the chat, before drafting, even when the request looks complete.
7. **Draft the issue** in the format below and show it to the Fellow.
8. **Create it** only once the Fellow okays it, with labels. If it is big, split it into a few issues, each valuable on its own.

You only write the issue. Do not start building it.

## Look at what is being built already

Read the open issues and the last few weeks of PRs:

```bash
gh issue list --state open --limit 50
gh pr list --state all --limit 30
gh issue list --state all --search "<keyword>"
```

- **Same thing already open:** add to it or split from it (`Part of #N`, `Follows #N`); never open a twin.
- **A neighbour landed recently:** read its PR body. Its parts and its test are the pattern.
- **Something in flight overlaps:** say the new issue waits on it, or scope around it.

Tell the Fellow what you found. Knowing who else is building nearby is part of the lesson.

## The parts of this app

| Area | Where it lives |
|---|---|
| Pages and routes | `client/src/pages/`, routes in `client/src/App.tsx`, sidebar links in `client/src/components/app-sidebar.tsx` |
| UI building blocks | `client/src/components/ui/` (shadcn), editorial brutalist tokens and fonts already set up |
| Tasks, projects, sprints, teams | `server/taskService.ts`, `projectService.ts`, `sprintService.ts`, `teamService.ts`, exposed in `server/routes.ts` |
| Data shapes shared by client and server | `shared/` (`schema.ts`, `teamMembership.ts`, `taskEdits.ts`) |
| Database tables | `server/schema.ts` (Drizzle), startup migrations in `server/migrations.ts` |
| Team mascots and the Team journey | `shared/mascots.ts`, `shared/teamJourney.ts`, `client/src/components/mascots/` |
| Chat assistant and its lookups | `server/chatOrchestrator.ts`, `chatLookupLoop.ts`, `lookupTools.ts`, the `see*Tool.ts` files |
| Reflections, team posts, sprint plans | `server/reflectionService.ts`, `teamPostService.ts`, `sprintPlanService.ts` |
| Live updates and presence | `shared/live.ts`, `server/live.ts`, `client/src/lib/live.tsx` |
| Local demo setup and fake data | `scripts/local/` (`seed.ts` holds the demo data) |
| Tests | `tests/*.test.ts` (unit), `tests/*.browser.ts` (need Chromium and a running app) |

Pure logic goes in `shared/` with a unit test beside it in `tests/`; the page only wires it up. Recent features follow this pattern, and it is the easiest kind of code for a Fellow to test.

## Boundaries: what an issue here must not ask for

- **Fake data only.** No real Fellow, client or tracker data in code, seeds, tests or screenshots. The repo is public.
- **No secrets in git.** Keys live in `.env`.
- **No login bypass.** Use the seeded demo accounts.
- **Never point local commands at a real database.**
- **Database changes are a big deal.** A new table or column needs a migration and a maintainer to run it on the real database. Call it out in the issue's first lines, and prefer a version that needs none. Ask the Fellow: "does this need to follow you to another device, or other people to see it?" If not, it may not need the database at all.
- **The boundary notes in `.agents/memory/` hold.** For example: team membership personalizes work but does not restrict access; reflections are append-only; chat task proposals keep their shape and approval step.
- **Don't clutter shared views.** Something personal to one Fellow should not appear on team boards or in other people's lists.

When a request crosses one of these, don't just refuse: explain the rule in a line and offer the nearest version that stays inside it.

## The three questions every issue answers

Write the answers into "Built from" and "What this leaves behind".

1. **Potential.** What else could this become?
2. **Future builders.** What does it leave behind for the next Fellow: a constant, a reusable component, a pattern to copy? If "nothing reusable", it's probably the wrong shape.
3. **Efficiency.** Which existing pieces do the work, and which one line of data or code is the only new thing? Fewer new files is better.

A request without good answers to all three is sized down, split, or turned into a variation of something that has them. Walk the Fellow through the answers; don't just fill them in.

## Questions

Ask until you know the **must-haves** and **could-haves**. Two or three rounds of up to four questions is normal.

- **Must have:** fails without it. Goes in "Done looks like".
- **Could have:** wanted, ships without it. Goes in "Could have", built only if cheap.
- **Nice to have:** leave out unless it's data only or falls out of a part already in use.

Ask about what the user experiences, with options drawn from parts that already exist. Put the recommended option first, marked "(Recommended)", usually the one that reuses a part, and say why in a few words so the Fellow learns the reasoning. When a request needs architecture, ask it as a choice between the nearest buildable options and say in one line why the original can't be done.

Questions worth asking for almost any tracker feature:

- Who sees it: just me, my team, or everyone?
- Does it change tracker data, or only read it?
- Does it need to be there on another device?
- What does it look like with nothing in it, and with fifty things in it?
- Does it work on a phone and in dark mode, or is desktop enough for now?

## Issue format

Match good issues already in the repo (#10 is a good model). Plain English, short sentences, the user's view first.

**Every issue comes down to what the asker wanted.** The body opens with their words: a quote from the chat with their name, or a one-sentence paraphrase marked as a paraphrase.

```markdown
<Title: Thing: what the user sees, in a few words>

> "<the asker's words>"   (Name, or: paraphrased from the chat)

Part of #N. / Follows #N. / Split out of #N.   (when it has one)

# What and why
Two or three sentences: what the user gets and why it matters.
What happens today, if it helps ("Right now there is none").
If it needs a database change, say so here.

# Done looks like
* **Bold lead-in:** one behaviour the user can see or do.
* Tunable numbers live in a constant in `shared/`, not in a component.
* **Test:** a concrete scenario and its outcome, with the test file (`tests/<name>.test.ts`).

# Could have
* Wanted, but the issue ships without it.

# Built from
The parts and files it rides on.

# What this leaves behind
One line: what the next Fellow can reuse.

# Not in this issue
* Deferred nice-to-haves and where they belong.

# Still open
* Only questions the Fellow chose to leave for later.
```

Rules: must-haves in "Done looks like", could-haves in "Could have", nothing else slips in. Every behaviour is something checkable. Link related issues by number.

**Labels:** the repo has `enhancement`, `bug`, `accessibility`, `documentation`, `good first issue`, `help wanted`, `question`. Use one type (`enhancement` or `bug`), add `accessibility` or `documentation` when they fit, and add `good first issue` when a Fellow new to the codebase could finish it in one sitting. There are no size labels: put the size in the body's first lines if it matters ("Small: one focused PR").

**Assigning:** assign the Fellow who will build it. Only assign someone else when the asker names them.
