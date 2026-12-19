---
name: open-pr-promazo
description: Open the pull request that closes a ProMazo tracker issue, and teach the Fellow what a reviewable PR looks like as you go. Use when asked to open, write, draft or update a PR in this repo. The issue itself comes first and is the write-issue-promazo skill.
---

# Opening a PR for the ProMazo tracker

## Who this is for: a Fellow who is learning

Fellows build this tracker to learn how real software gets made. Most are not engineers. A PR is where they learn to show their work: what changed, how they know it works, and what they did not check. So this skill has two jobs: open a PR a maintainer can review quickly, and leave the Fellow understanding each part of it.

That changes how you work:

- **Explain each step in a sentence** before you do it: "I'm running the tests first so the PR can say exactly what passed."
- **Plain words.** Explain a term the first time ("a draft PR, one that's visible but marked not ready to merge").
- **The Fellow reads the PR body before it goes up.** Show it to them and ask whether it matches what they built. They are the author.
- **Honest beats polished.** "Not run" and "known issue" are normal, useful lines. Teach that naming a gap is a strength in a PR, not a weakness.
- **Finish with what they learned.** After the PR is open, add two or three lines in the chat: what a reviewer will look at first, and one thing to do themselves next time.

## The rule

One issue per PR. Never open a PR without an issue: if there is none, stop and use write-issue-promazo first. Anything found along the way goes in a new issue, not into this PR.

## Before opening

1. **Find the issue** this closes and re-read its "Done looks like". That list is the PR's checklist.
2. **Check the branch.** One feature per branch, named `feature/...`, `fix/...` or `ui/...`, cut from the latest `main`. If the work is sitting on `main`, move it to a branch first.
3. **Run it locally and look at it.** Follow `AGENTS.md`: `npm run local:setup`, then `npm run local`, and sign in with a seeded demo account. Click through every behaviour in "Done looks like". Don't use `npm run dev` or `npm run db:*` locally.
4. **Run the checks** and write down the counts:
   - `npm run local:test`: unit tests. If a test fails, check whether it also fails on a clean `main`, and say which is which.
   - `npm run check`: type check. `main` already has known errors in server files; the PR should add none. Give the count before and after.
   - `*.browser.ts` tests need Chromium and a running app. Ask before installing a browser; if they weren't run, list them under "Not run".
5. **Check the repo's rules against the diff:**
   - Fake data only, in code, seeds, tests and screenshots. The repo is public.
   - No secrets, no `.env`, no login bypass.
   - No real database touched.
   - Nothing personal to one Fellow showing up on shared team views.
6. **Take screenshots** of anything visual, signed in as a demo account, in light and dark mode if the change has colour. Attach them to the PR rather than committing image files to the repo.
7. **Database changes get their own heading.** If the PR adds or changes a table or column, say what, which migration does it, and that a maintainer must run it. If it changes nothing in the database, say that in one line: reviewers always want to know.

## PR format

Open it as a **draft**. A maintainer reviews and merges; the Fellow does not merge their own PR.

**Every PR comes down to what the asker wanted.** The body opens with their words, quoted or paraphrased from the issue and marked so.

```markdown
<Title: Thing: what changed, in the user's terms>

> "<the asker's words>"   (Name, or: paraphrased from #N)

Closes #N.

## What changed
* **Bold lead-in:** one change the user can see, and the part it rides on.
* Keep to the issue's "Done looks like"; say what from "Could have" came along.
* If a behaviour in "Done looks like" isn't in this PR, say so here.

## What's real and what's demo
Only when something is a placeholder, canned or local-only. A short table works well.

## Data
* Database: no changes. / Adds <column> to <table>; migration: <name>; a maintainer needs to run it.
* Where new data is stored and who can see it.

## Screenshots
Before and after, for anything visual. Demo accounts and fake data only.

## Checked
* `npm run local:test`: N of M pass. Failures that also fail on `main`: <names>.
* `npm run check`: no new errors (N before, N after).
* Clicked through locally as <demo account>: <what you tried>.
* Not run: the rest, by name.

## Known issues
What you know is rough or missing, so the reviewer doesn't have to find it.

## Leaves behind
One line: what the next Fellow can reuse.
```

## After it's open

- Tell the Fellow the PR link and what happens next: a maintainer reviews, comments arrive on the PR, and each comment is either a fix in this PR or a new issue.
- When review comments come in, help the Fellow sort them: small fixes go in this PR; new ideas or bigger changes become issues with write-issue-promazo and a `Follows #N` line.
- Don't mark the PR ready for review, and don't merge it, unless the Fellow asks and a maintainer has said so.
