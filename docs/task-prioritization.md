# ProMazo task prioritization: decision proposal

**Status:** Proposed for human review; not approved for implementation.  
**Prepared:** November 24, 2026.  
**Audience:** Product owner, Will, and the future implementation team.  
**Deliverable boundary:** Discovery and design only. No application code, database, task order, status, or sprint assignment was changed.

## 1. Decision in brief

Recommend an **opt-in Priority board view using explainable rule tiers**, with a small human-set importance field. Rank visible, unfinished tasks **within their existing Kanban status columns only**.

Proposed precedence:

1. Explicit **Critical** importance.
2. Overdue tasks.
3. Tasks due today through the next three calendar days.
4. Tasks assigned to the shared current sprint.
5. Other **High** importance tasks.
6. Remaining tasks.

Within a tier, apply the deterministic tie rules in section 5. Keep blocked work visible at its attention rank, with a clear “Unblock first” message. Age breaks otherwise similar ties; size does not change rank in this first release.

This answers “what deserves attention within this stage?” It does **not** mean “start the top card immediately,” authorize interrupting work in progress, or define an execution schedule. Needs review remains a review queue; Done remains completed work.

**Why this version:** People can explain the first differing rule without interpreting arbitrary points. It acknowledges deadlines and sprint commitments without letting old or small tasks automatically outrank them. A human importance signal provides an explicit exception for critical work rather than trying to infer value from titles or effort.

**Approval required:** All thresholds and precedence here are recommendations, not established ProMazo or Atlas policy. In particular, approve Critical overriding overdue work, overdue work overriding current-sprint work, the three-day window, blocked-work visibility, and the date policy before coding.

## 2. Evidence and Atlas boundary

### What is known

- The user described Atlas as an external tool used for a client.
- No Atlas access, screenshots, approved documentation, ranking examples, or reference materials were supplied for this task.
- The current ProMazo findings below come from reading repository source, not querying live task records.

### What is not known

Atlas's factors, weights, tie rules, default order, urgency windows, effort scale, treatment of blockers, sprint semantics, permissions, manual overrides, and workflow behavior are **unverified**. Even whether its ordering is automatic is unknown. This document makes no claim that the proposal matches Atlas.

Do not infer client requirements from the name Atlas or from general task-management conventions. The algorithm in this document is a general recommendation for ProMazo, not reverse-engineered client-tool behavior.

### Questions requiring client-approved references or review with Will

1. Which Atlas product/version is meant, and what specific user problem should ProMazo solve similarly?
2. Can the client approve redacted screenshots or synthetic input/output examples for comparison?
3. Is the desired similarity visual ordering, a team planning practice, or a specific ranking rule?
4. Which differences are acceptable, and who can approve them?
5. Does client policy allow sharing even redacted material?

Until approved material is provided, label any Atlas comparison **“Unverified—reference not supplied.”** No external account, client dataset, credential, GitHub connection, or Atlas endpoint was accessed or requested. Sharing this document with Will and notifying the team remain human actions for a later review gate.

## 3. Current app: verified source constraints

These are source-level observations as of the preparation date, not a guarantee about production data or deployed versions. File references are relative to the repository root.

| Area | Existing behavior/data | Consequence for prioritization |
| --- | --- | --- |
| Shared task contract | `shared/schema.ts`: `Task`, `InsertTask`, `UpdateTask`, `insertTaskSchema`, `updateTaskSchema`. Tasks include `createdAt`, `updatedAt`, optional `dueDate`, `size`, `sprintId`, `isBlocked`, `blockedReason`, project/milestone links, assignees, and archive metadata. | Most proposed signals already exist. Explicit importance and manual rank do not. |
| Persistence | `server/schema.ts`: `tasksTable` stores timestamp creation/update fields, a date-only due date, nullable text size, nullable sprint link, independent status and blocked flag. | Do not invent a numeric effort estimate from the size labels. A new persistent importance field would require a migration. |
| Status | `shared/schema.ts` and `client/src/lib/task-status-meta.ts`: `not_started`, `in_progress`, `needs_review`, `done`. | Priority is not another status. There is no separate Blocked status; blocking is an independent flag. |
| Task retrieval | `server/taskService.ts`: `listTasks` delegates to `queryTasks`; the task SQL query has no `orderBy`. `mapTasksWithAssignees` preserves returned row order. | The API currently offers **no guaranteed task ordering**. Do not describe it as creation order, manual order, or FIFO. |
| Board filtering/grouping | `client/src/pages/tasks-page.tsx`: team scope → project filter → `taskMatchesSprint` → case-insensitive title search → `byStatus`. `byStatus` filters without sorting. | Sort a copied array after the existing filters and status grouping. Preserve membership and counts; sorting must neither add nor remove tasks. |
| Team scope | Board personalization supports all teams, the user's teams, a selected team, and unassigned work. | Preserve multi-team union and de-duplication. Scope is not a new access-control rule or a priority multiplier. |
| Sprint context | `client/src/lib/sprints.ts`: current, all, backlog (`sprintId == null`), and specific-sprint filtering. The board defaults to Current. `trackerSettingsTable.currentSprintId` is shared tracker-wide. | Priority must use the shared current sprint, **not** the selected filter or the highest sprint number. In Current view, sprint preference is normally equal for every visible task. |
| Sprint data | `server/schema.ts`: sprints have ID, number, and creation time; no sprint start/end dates or importance weight. Project sprint plans contain free-text content. | Cannot calculate days remaining in a sprint or a numeric sprint importance score. Do not parse plans into priority without separate approval. |
| Creation defaults | `server/taskService.ts`: omitted `sprintId` defaults to the shared current sprint; explicit null remains backlog. `task-form-dialog.tsx` also defaults new tasks to current when available. | Current-sprint membership is a useful but imperfect commitment proxy: default assignment is not proof a person committed the task. Keep this limitation visible in review. |
| Milestones | Milestone sprint availability and task sprint assignment are distinct concepts. | Do not infer a task's sprint or rank from a milestone's available sprints, or reschedule tasks to match them. |
| Task editing | `client/src/components/task-form-dialog.tsx`: create/edit controls include status, blocking/reason, date, optional size XXS–XXL, and sprint/backlog selection. `tasks-page.tsx` also opens `task-detail-panel.tsx`. | Future importance editing must work in the actual board create/edit/detail paths, not just a backend schema. Audit detail-panel save/refresh paths before implementation. |
| Card display/dates | `client/src/components/task-card.tsx`: shows size, sprint when resolved, due date, assignees, blocked styling/reason. `isTaskOverdue` compares date-only values to browser-local today and excludes Done. | A shared-date priority policy needs matching card/date semantics; otherwise two people could see inconsistent urgency labels. No existing age or priority explanation is supplied by this card. |
| Drag/drop | `tasks-page.tsx`: dropping into a different column patches `status`; dropping into the same status does nothing. | There is no persistent manual order today. Do not reinterpret cross-column drag as priority, nor imply within-column dragging saves a rank. |
| Archives | Board switches to an archived list with restore actions, still subject to filters. | Leave archive ordering and restore semantics outside v1 priority changes. Restoring must not rewrite age or sprint. |

The source does not provide business value, dependency graphs, blocked-since time, service-level commitments, time estimates in hours, or a human commitment-confirmation flag. Descriptions, assignee count, project size, and edit recency are not defensible substitutes for these.

## 4. Candidate signals and intended effects

| Signal | Proposed use | Missing/edge behavior | Tradeoff |
| --- | --- | --- | --- |
| Explicit importance | New human-set `critical`, `high`, `normal`, `low`. Critical is a deliberate top-tier override. High beats routine backlog; within other equal tiers, High beats Normal beats Low. | Existing tasks and new tasks default to Normal. Omitted PATCH preserves the saved value; null/unknown values are rejected for new writes. Legacy missing values read as Normal during rollout. | Makes business judgment explicit but can be overused. Low is a preference, not permission to ignore a real deadline. |
| Due date | Overdue before near-due before ordinary sprint work. Earliest due date first within each deadline tier. | Null means no known deadline, not “due now.” Invalid legacy date means unknown with a data-quality indication, never an accidental urgent task. | Due dates can be stale or soft; review them rather than silently removing urgency after a cap. |
| Sprint relevance / importance | Membership in the shared current sprint boosts work without urgent deadlines over other routine work. Also breaks ties after deadline date. | No configured current sprint means no task receives a sprint boost. Null sprint means backlog; other sprint IDs receive no boost. No inference from numbers or milestone choices. | Respects a planning signal, but defaults make membership weaker evidence than an explicit commitment. No separate sprint weight exists. |
| Age | Oldest creation timestamp first after stronger rules are equal. Use `createdAt`, not `updatedAt`. Show age for review. | Invalid/missing timestamp sorts after valid timestamps at this key; future timestamps are treated as unknown until corrected. Never rewrite stored data just to rank it. | Prevents newest-first churn among peers, but cannot guarantee old backlog work will outrank continuously urgent work. Review aging backlog weekly. |
| Size / effort | Display XXS, XS, S, M, L, XL, XXL as effort context; **no rank effect in v1**. Suggest splitting very large work during planning, not automatic movement. | Null is “Unestimated,” not zero effort or maximum effort. Sizes have no agreed hour conversion. | Smaller-first ties could offer quick wins, but also reward underestimation and starve large valuable tasks. Larger-first would confuse effort with value. Both are rejected for v1. |
| Blocked state | Retain priority tier/rank, add prominent “Unblock first” explanation and existing reason. Priority is an attention queue, so unblocking can deserve attention. | Use `isBlocked`, not presence of reason text. A legacy missing reason displays “Reason missing”; the existing service requires a reason for new blocked writes. | Demoting all blocked work would make critical blockers disappear; ranking it normally requires clear messaging that it is not executable work. No automatic dependency traversal exists. |
| Workflow status | Defines which column a task belongs to, not its importance. Sort unfinished columns independently. Done uses Recent ordering, not urgency tiers. | Do not create a new status or repair unexpected statuses as a sorting side effect. | A high-priority Not started task is not compared globally with an In progress or Needs review task. |
| Edit recency, people, project/milestone | No priority effect. Keep these as context and filters. | Unassigned/unlinked tasks remain eligible under existing scope rules. | Prevents minor edits resetting age and avoids assigning implicit business value to a person or project. |

**Not included:** automatic AI importance, inferred client value, numeric sprint weights, aging promotions across tiers, effort-adjusted deadlines, dependency critical-path analysis, manual pinning, and capacity scheduling. These need separate design and approval.

## 5. Exact proposed first-release ordering contract

### Scope and controls

- Add a clearly labeled **Priority** sort option; it is opt-in, not an automatic replacement of today's order.
- Retain **Existing order** as the initial/default option, preserving the incoming API sequence and explicitly not promising stability.
- Offer **Recent** as a deterministic alternative: valid `createdAt` descending, unknown/future timestamps last, ID ascending for ties.
- Keep sort preference local to this browser/user (for example a user-scoped preference key); it must not change teammates' sort preferences. Do not add a shared persisted rank.
- Apply Priority only to visible, non-archived tasks in `not_started`, `in_progress`, and `needs_review`, separately per column. Under Priority, Done uses Recent; explain that in the control help. Archives keep their existing behavior and do not use these new sorts.
- Sorting is a read-only projection: no PATCH, save, activity event, or timestamp update merely from switching modes, filtering, refreshing, or crossing midnight.

### Clock and due-date policy

Propose **UTC calendar dates** so all viewers get the same urgency on the same day. This is an explicit new policy requiring approval, not the current browser-local policy.

- `today` is one validated UTC date injected into the comparator context for the entire board render.
- A due date must be a real ISO calendar date (`YYYY-MM-DD`), not a permissively normalized impossible date.
- Let `d` be due date minus today in whole UTC calendar days, not elapsed local hours. `d < 0` is overdue; `0 <= d <= 3` is near-due; `d >= 4` is not yet urgent.
- Due today is near-due, not overdue. Include weekends; this is not a business-day calendar.
- Re-evaluate on UTC day rollover and on return to a long-backgrounded tab, without writing tasks. Recompute on task or shared-current-sprint updates. Pass the clock explicitly for tests.
- Update the board's due/overdue labels to this same policy in a later implementation, and audit other callers of the existing helper before changing shared semantics. Label the timezone in help.
- If the team instead selects a business timezone, amend this document, examples, labels, and test boundaries together **before** implementation. Do not silently mix UTC ranking with browser-local badges.

### Tier selection

Take the first matching row:

| Tier key (lower wins) | Condition | Explanation |
| --- | --- | --- |
| 0 | Importance is Critical | “Critical · human-set override” |
| 1 | Valid due date is before today | “Overdue by N calendar days” |
| 2 | Valid due date is today through today + 3 days, inclusive | “Due today” / “Due in N days” |
| 3 | Non-null task sprint equals configured shared current sprint | “Current sprint” |
| 4 | Importance is High | “High importance” |
| 5 | Everything else | “Routine work” |

### Lexicographic tie rules

Compare these keys in order; stop at the first difference:

1. Tier ascending.
2. **For tiers 1 and 2 only:** due date ascending (earliest deadline first). In every other tier this key is equal, even if dates are present.
3. Current-sprint membership first. A missing current sprint makes this equal for all tasks.
4. Importance: Critical, High, Normal, Low (Critical tasks already share tier 0).
5. Valid `createdAt` ascending (oldest first); unknown/future timestamps last.
6. Numeric task ID ascending.

This yields a total, deterministic order for unique task IDs independent of API return order. Sort a copy, never mutate a shared query-cache array. Use no size or blocked-state key.

**Consequences worth approving explicitly:**

- Any Critical task outranks any non-Critical task in the same column, even an overdue task.
- A Low overdue task outranks High current-sprint work. The deadline tier wins.
- Older overdue deadlines win before sprint membership or High versus Normal importance.
- Two Critical tasks are ordered by sprint, then age/ID; a due date does not break that tie in v1. People must review excessive Critical usage rather than expecting a hidden score.
- A due date four days away has no deadline effect yet. A future-sprint task due soon can nevertheless rank above a current-sprint task in All view.
- Older tasks can wait indefinitely beneath stronger tiers. A weekly aging review is a human process, not an implied starvation-proof algorithm.

### Explainability

Each card in Priority mode should expose a short reason in text (not color alone), with accessible detail showing due date/day delta, current-sprint match, importance, creation age, and size. Say “Size does not affect order” and “Blocked—unblock first” where applicable. For a tie explanation, name the first differing key, such as “Same deadline; current sprint wins” or “Same tier and importance; older task first.”

Do not show a fabricated priority score. Separate “Importance: High” from the calculated reason “Current sprint.” Critical is not an automatic status change or a separate lane.

## 6. Alternatives considered

| Approach | Strengths | Costs and failure modes | Decision |
| --- | --- | --- | --- |
| Explainable rule tiers | Clear precedence, deterministic tests, reasons fit on cards; no calibration dataset needed. | Sharp cutoffs; one-day boundary can move a task; stronger tiers can starve backlog. Rules require explicit human agreement. | **Recommend v1**, plus limited human importance input. |
| Weighted score | Can combine continuous urgency, age, and estimated value; useful for later calibrated optimization. | Weights create hidden exchange rates: how many age-days equal a deadline? Missing effort/value can distort results; additive age may overwhelm actual commitments; dividing by effort favors small tasks. Needs calibration, versioning, reasons, and monitoring. | Defer. If evaluated later, use synthetic/approved cases and compare outcomes before rollout. No weights are claimed to come from Atlas. |
| Entirely human-set priority/manual order | Directly reflects judgment; works when data is poor and a small group maintains the queue. | Becomes stale, needs clear ownership and conflict handling; manual drag ranking does not exist; maintaining ranks across filters/multiple editors is extra work. | Importance is a useful input, but do not add manual rank/pinning in v1. |

A hypothetical weighted formula might add deadline, sprint, and value points plus bounded aging. It is **not** a proposed production formula: without agreed units and example outcomes, numeric precision would be misleading. Comparing methods is about their tradeoffs, not pretending an arbitrary score is validated.

## 7. Worked examples

All tasks below are **synthetic**. Reference day is **2026-11-24 UTC**, shared current sprint ID is **100**, importance defaults to Normal, no dates means no due date, and all tasks are in **Not started** unless stated otherwise. Ages describe creation times before the reference day. Size and blocking never secretly break a tie.

| Case | Inputs | Expected order and factor-by-factor reason |
| --- | --- | --- |
| Old large task vs small sprint commitment | A: 90 days old, XXL, backlog, no due date. B: 2 days old, XS, sprint 100, no due date. | **B → A.** B is tier 3, A tier 5. Sprint beats age; B does not win because it is small. Swapping sizes leaves the order unchanged. |
| Deadline vs sprint | C: sprint 100, High, 30 days old, due Nov 30. D: backlog, Normal, 1 day old, due Nov 23. | **D → C.** D is overdue tier 1; C tier 3. Neither C's importance nor age beats an overdue deadline. |
| Near-due vs current sprint | E: sprint 101, due Nov 27, age 1 day. F: sprint 100, due Nov 28, age 40 days. | **E → F.** E is tier 2 at +3 days; F is tier 3 at +4 days. The three-day window is inclusive. No sprint assignment changes. Visible together in All, not Current. |
| Explicit exception | G: Critical, backlog, no date, 1 day old. H: High, sprint 100, due Nov 20, 60 days old. | **G → H.** Critical tier 0 beats overdue tier 1. This override is human judgment, not effort inference; if unacceptable, change the policy before building. |
| Deadline order before commitment | I: Low, backlog, due Nov 20, age 2 days. J: High, sprint 100, due Nov 23, age 20 days. | **I → J.** Both tier 1; Nov 20 is earlier. Current sprint and importance are later keys. Review a stale I deadline rather than silently downgrading it. |
| Same deadline | K: backlog, High, due Nov 25, 30 days old. L: sprint 100, Normal, due Nov 25, 1 day old. | **L → K.** Both tier 2, identical due date; current sprint wins before importance and age. |
| High vs old routine backlog | M: backlog, High, age 1 day, XXL. N: backlog, Normal, age 120 days, XXS. | **M → N.** Tier 4 beats tier 5. No automatic aging promotion and no quick-win bonus. Bring N to a human aging review. |
| Age before effort | O: sprint 100, Normal, age 20 days, XXL. P: sprint 100, Normal, age 2 days, XXS. | **O → P.** Same tier, sprint, and importance; older creation wins. Large does not mean important, but small does not jump the queue either. |
| Blocking | Q: blocked with “Awaiting approval,” sprint 100, due Nov 23. R: unblocked, sprint 100, no date. | **Q → R.** Tier 1 beats tier 3. Q says “Unblock first”; it is not presented as runnable. No new blocked column, no automatic unblock or status change. |
| Missing data and final tie | S: ID 10, Normal, backlog, no date/size, valid creation Nov 1. T: ID 11, same values and timestamp. U: ID 9, same values but invalid creation time. | **S → T → U.** All tier 5; equal valid timestamps use ID ascending; invalid age sorts last despite its smaller ID. Unestimated size is neutral. |
| Importance within sprint | V: sprint 100, High, age 1 day. W: sprint 100, Low, age 90 days. | **V → W.** Both tier 3; importance precedes age. Low still gets the sprint boost over ordinary backlog. |
| Columns and completion | X: Critical, Not started. Y: Normal, In progress. Z: Done, due Nov 20. | **No global X/Y/Z comparison.** X stays in Not started; Y stays in In progress. Z stays in Done, uses Recent among Done cards, and is not flagged overdue. |
| No current sprint configured | AA: sprint 100, age 1 day. AB: backlog, age 10 days. Both Normal with no date. | **AB → AA.** Neither gets a sprint boost; both tier 5, older wins. Current filter still follows existing behavior and shows no tasks without a current sprint; Priority must not broaden it. |
| Midnight and tie override | AC: Normal backlog due Nov 28. AD: High backlog no date. | On Nov 24, **AD → AC** (tier 4 vs 5). On Nov 25 UTC, **AC → AD** (tier 2 vs 4). No write occurs; labels and order update together. |
| Equal Critical tasks | AE: Critical backlog, due Nov 20, age 30 days. AF: Critical sprint 100, no date, age 1 day. | **AF → AE.** Both tier 0; deadline tie key is inactive; current sprint wins. This is intentional and needs review, not an undocumented accident. |

Additional data-quality boundary: a date such as `2026-02-30` is invalid, not March 2; a creation timestamp after now is unknown for ranking, not negative age. These cases need visible diagnostics and deterministic fallback, not database rewrites.

## 8. Future data and implementation needs

### Required only if the proposal is approved

1. **Persistent importance:** propose `tasks.importance` as constrained text, non-null, default `normal`, with allowed values `critical/high/normal/low`. Update both the shared runtime/types contract in `shared/schema.ts` and database definition in `server/schema.ts`; they serve different roles.
2. **Safe migration:** add the field with a safe default/backfill for existing rows and a database constraint. Supply an explicit repeatable migration using repository conventions; verify fresh and existing databases with synthetic data. Never infer importance from titles, size, age, assignees, or client identity.
3. **Service/API wiring:** map, create, validate, and update importance in `server/taskService.ts` and relevant route validation. Omitted create = Normal; omitted update = unchanged; explicit Low/Critical survives save and reload. Return it consistently in task responses. Preserve existing authorization and blocked/project/milestone validation.
4. **UI:** board sort control, accessible reason text, importance badges, and create/edit/detail controls. Audit the actual detail-panel editing path and live refresh behavior so saved values are not dropped or overwritten by defaults.
5. **Activity:** log human importance changes in the existing task activity system with readable old/new values. A derived re-sort must not create task-edit history.
6. **Pure ordering/date helpers:** inject context, keep filters unchanged, centralize the approved day policy and deterministic keys. No database score, stored age, rank, blocked-since field, or sprint-importance field is needed.
7. **Other writers/readers:** inspect chat proposals, direct MCP writes, imports, and task fixtures for compatibility. Existing clients omitting importance must continue working. For v1, do **not** expand chatbot proposal JSON or auto-infer importance; preserve existing explicit review/approval behavior. Any integration-level importance editing is a separately approved scope extension.

### Not required in v1

- No migration to statuses, sprint assignments, milestone sprint availability, or archive fields.
- No manual position column, sortable drag handles, or ranking writes.
- No sprint dates or hours-per-size mapping. Add these only if separately justified.
- No production data access or migrations during this discovery work.

Migration rollback should disable the feature/read paths first and preserve saved importance until an approved cleanup plan. Do not drop human input automatically to revert a UI experiment.

## 9. Observable acceptance criteria for a future implementation

1. **Opt-in and boundaries:** Existing order is initially selected. Priority changes only within-column order for the three unfinished statuses; column membership/counts, task fields, and sprint IDs remain unchanged. Done uses Recent only when the active sort is Priority or Recent. Archives retain existing behavior.
2. **Exact comparator:** All examples in section 7 become executable synthetic fixtures and pass under an injected Nov 24, 2026 UTC clock. Reversing input order yields identical Priority results. Equal keys use numeric ID; sorting does not mutate the input array.
3. **All factors:** Tests independently change importance, date, sprint, and age and see the specified effect. Changing only size or blocked flag leaves rank identical; blocked wording and size context remain visible.
4. **Dates:** Test yesterday, today, +3, +4, year/month/leap-day boundaries, invalid dates, weekend inclusion, and viewers in different timezones. UTC midnight/background resume updates reason/order together, with no task mutation. Done is never overdue.
5. **Missing values:** Legacy absent importance reads Normal; no due date is neutral; no size says Unestimated; invalid/future age falls back as specified. No current sprint disables the boost. Invalid importance writes fail clearly; omitted PATCH never resets an existing value.
6. **Filters:** Team union, unassigned scope, project, Current/All/Backlog/specific sprint, and title search return exactly the same IDs before and after switching sort. A hidden overdue task is not pulled into Current view. A selected future sprint is not treated as the global current sprint.
7. **Persistence:** Create and edit every importance level through the real UI; reload and a second authorized viewer see the saved importance. Preferences remain local to each user/browser. Verify fresh/existing migration paths and repeated migration execution with synthetic data.
8. **Interactions:** Cross-column drag still changes only intended status; same-column dragging does not imply saved manual order. Edit/restore preserves creation age and sprint unless explicitly edited. Live updates recompute order without discarding unsaved form input or an open task.
9. **Explanation and accessibility:** Keyboard/touch users can access sort help and reasons. Importance, calculated tier, blocking, and unestimated effort are distinguishable without color; UTC and Done behavior are disclosed. No score is invented.
10. **No side effects:** Switching sorts/filters or crossing midnight emits no mutation requests or edit-history entries. Human importance edits produce a readable activity entry. Chat creation/edit approval, direct MCP behavior, authorization, and unrelated API ordering remain compatible.
11. **Rollout approval:** Product owner and Will approve policy/example outcomes and the scope of any Atlas comparison before implementation starts. Team communication and pilot review happen before enabling Priority as a wider default; default change requires separate approval.

Use unit tests for comparison/date semantics, API/migration tests for persistence/validation, and signed-in UI tests for controls, filtering, drag/drop, and live updates. Run the project's configured checks; record unrelated baseline failures honestly rather than fixing them through an unapproved broad refactor. No implementation tests are claimed to have run for this discovery document.

## 10. Review, rollout gates, and unresolved decisions

### Gate A — human policy review, before coding

The product owner must arrange review with **Will**; this task does not send the document or notify anyone. Confirm:

- Does “current sprint” represent enough commitment given the automatic creation default, or is a future explicit commitment flag needed?
- Approve the precedence and tie rules, including the two surprising Critical examples.
- Approve UTC versus a named business timezone and the three-calendar-day window.
- Approve blocked work as an attention queue, with no automatic demotion.
- Who may set Critical? Proposed v1: existing authorized task editors, no new role system. If restricted approval is required, amend scope before coding.
- Who reviews Critical inflation and aging backlog weekly?
- Are due dates promises or planning targets? Is a separate hard-deadline field needed later?
- Approve opt-in Priority, local sort preference, Existing order's lack of guarantee, Done's Recent ordering, and unchanged archive behavior.

Record approval or revise the proposal; do not treat this document's existence as approval.

### Gate B — optional Atlas validation

Only if Atlas parity is a real requirement: obtain client-approved, non-sensitive references through a human reviewer, record source/approval, and compare explicit synthetic cases. List confirmed behavior separately from assumptions. If references remain unavailable, explicitly accept a ProMazo-only policy; never label this “Atlas-compatible.”

### Gate C — implementation and internal verification

Create a separately approved implementation task using section 11. Verify migration compatibility, examples, explanation UI, and unchanged status/sprint behavior in development. Do not migrate production or merge/deploy merely because the prompt is available.

### Gate D — team communication and pilot

A human shares the approved policy and examples with the team and Will before rollout. Pilot with volunteers using the opt-in mode for a sprint; collect disputed task pairs, stale deadlines, Critical usage, and missed commitments. Use approved/synthetic cases in review; do not export client tasks to unapproved services. Decide whether to revise rules, keep opt-in, or request separate approval for a default change. Roll back the view if needed without deleting task metadata.

## 11. Copy-ready prompt for a future implementation task

```text
Implement the APPROVED ProMazo opt-in task-priority view, using
docs/task-prioritization.md as the specification. First confirm a recorded
product-owner/Will approval for Gate A (and Gate B if Atlas parity is required).
If approval or the date policy is unresolved, stop before coding and request
the missing policy decision. This prompt is not itself approval.

Read the current files before editing; revalidate the source observations.
Relevant files:
- shared/schema.ts
- server/schema.ts
- server/taskService.ts and the existing task route validation/activity paths
- client/src/pages/tasks-page.tsx
- client/src/components/task-card.tsx
- client/src/components/task-form-dialog.tsx
- client/src/components/task-detail-panel.tsx
- client/src/lib/sprints.ts
Inspect existing migration conventions, live updates, chat/MCP compatibility,
and tests without rewriting unrelated systems.

Add a constrained persistent importance field: critical/high/normal/low,
default normal. Include a repeatable migration/backfill and shared/server/API
validation, mapping, create/update persistence, actual board create/edit/detail
controls, readable change activity, and accessible badges. Omitted create
defaults normal; omitted PATCH preserves; invalid/null writes fail.
Do not infer importance from text, effort, or existing records.
Do not expand chatbot proposal JSON or bypass existing human approval.

Add Existing order (default), Recent, and opt-in Priority controls with
user/browser-local preference. Existing order preserves API sequence without
promising stability. Recent sorts valid createdAt descending, unknown/future
timestamps last, numeric ID ascending. Archives keep existing behavior.
Keep team/project/sprint/title filters and status grouping unchanged.
Priority sorts copied arrays within not_started/in_progress/needs_review only;
Done uses Recent. Never mutate query data or issue writes merely to sort.

Using an injected UTC-calendar clock (unless the approved spec was amended),
assign first matching tier:
0 critical; 1 valid due date before today; 2 due today through +3 inclusive;
3 task sprint equals non-null shared currentSprintId; 4 high; 5 remaining.
Compare tier ascending, then due date ascending ONLY in tiers 1/2, then
current-sprint membership first, importance critical/high/normal/low,
createdAt oldest first (unknown/future last), then numeric ID ascending.
No size or blocked-state rank key. Use strict calendar-date validation.
Selected sprint filter is NOT current-sprint context. Never infer sprint from
milestones or project plans. Missing current sprint means no boost.

Explain calculated reasons separately from human importance, show age/effort
context, and label blocked tasks "Unblock first" without moving/hiding them.
Make urgency labels and ranking use the same approved date policy, including
Done exclusions, midnight updates, and background-tab resume. No fake score.
Preserve statuses, explicit sprint assignment/default semantics, archive and
restore, cross-column status drag/drop, existing authorization, and drafts
during live updates. No persistent manual rank or within-column drag sorting.
Do not change server API task ordering globally or add ranking writes.

Turn every example and acceptance criterion in sections 7 and 9 into appropriate
unit/API/migration/UI checks. Include ties, missing/invalid data, timezone and
day boundaries, unchanged visible ID sets across filters, importance CRUD,
two-viewer refresh, no mutation on sort, and chat/MCP backward compatibility.
Run configured validation, report baseline failures without unrelated refactors,
and summarize implementation, migrations, and verification evidence.

Do not access Atlas/client accounts or request credentials. Any Atlas comparison
is unverified without approved references. Do not notify Will/the team, migrate
production, merge, publish, or enable a new default automatically.
Return the implementation for human review; follow Gates C and D separately.
```

## 12. Discovery verification and handoff

- Inspected the source contracts, service query/defaults, board filtering/grouping/drag handling, sprint helper, card date logic, and form controls cited above.
- Distinguished existing data from proposed importance/manual-rank concepts and documented missing sprint-date/commitment evidence.
- Specified deterministic examples and future observable acceptance criteria; these are design fixtures, not a claim of implemented behavior.
- Produced this document only; application behavior and data remain unchanged. No live UI or signed-in flow was verified because no application changes were made.
- Next action belongs to a human: review the proposal with Will, resolve Gate A decisions, and approve a separate implementation effort if desired.
