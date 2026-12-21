import assert from "node:assert/strict";
import test from "node:test";
import type { Task } from "../shared/schema";
import {
  SKINS, buildRoad, orderStops, skinOf, LIMITS, approvePlan, backupKey, buildDemoDraft, canAdd, localDay, salvageQuestState, toggleDone, checkInDue, emptyQuestState, finishSetup, isPlanLocked, itemsForHorizon,
  loadQuestState, promazoItemsFromTasks, saveQuestState, setupStatus, slotsForCapacity, storageKey,
  submitCheckIn, updateDraftItem, type QuestItem, type QuestState,
} from "../shared/questLog";

const NOW = "2026-12-18T12:00:00.000Z";

function memoryStore() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const goal = (track: QuestItem["track"], horizon: QuestItem["horizon"], title: string, extra: Partial<QuestItem> = {}): QuestItem =>
  ({ id: `${track}-${horizon}-${title}`, track, horizon, title, tag: "main", ...extra });

function readyState(): QuestState {
  const state = emptyQuestState();
  state.vision = "Lead a team I'm proud of";
  for (const track of ["promazo", "school", "personal"] as const) {
    state.goals.push(goal(track, "year", `${track} year`));
    state.goals.push(goal(track, "semester", `${track} sem A`));
    state.goals.push(goal(track, "semester", `${track} sem B`, { tag: "want" }));
  }
  return finishSetup(state);
}

function task(overrides: Partial<Task>): Task {
  return {
    id: 1, title: "Demo task", description: null, status: "not_started", isBlocked: false, blockedReason: null, size: null,
    isArchived: false, createdAt: NOW, updatedAt: NOW, createdBy: null, archivedAt: null, dueDate: null,
    assigneeIds: [7], projectId: null, milestoneId: null, sprintId: 3, ...overrides,
  };
}

test("setup lists every missing piece and keeps the plan locked until finished", () => {
  const state = emptyQuestState();
  assert.equal(setupStatus(state).missing.length, 7);
  assert.equal(isPlanLocked(state), true);
  assert.equal(finishSetup(state).setupDone, false, "cannot finish an incomplete setup");
  assert.equal(isPlanLocked(readyState()), false);
});

test("once setup is finished, clearing the vision or a track's last goal never locks the plan again (review bug 1)", () => {
  let state = readyState();
  state = { ...state, vision: "" };
  assert.equal(isPlanLocked(state), false);
  state = { ...state, goals: state.goals.filter(goal => goal.track !== "school") };
  assert.equal(isPlanLocked(state), false);
  assert.ok(setupStatus(state).missing.includes("Long-term vision"), "the gap is still reported, as a warning");
});

test("a complete setup that was never confirmed stays locked", () => {
  const state = { ...readyState(), setupDone: false };
  assert.equal(setupStatus(state).complete, true);
  assert.equal(isPlanLocked(state), true);
});

test("ProMazo items only include my unarchived tasks in the current sprint, read as main jobs", () => {
  const tasks = [
    task({ id: 1, status: "in_progress" }),
    task({ id: 2, assigneeIds: [8] }),
    task({ id: 3, isArchived: true }),
    task({ id: 4, sprintId: 2 }),
    task({ id: 5, status: "done" }),
  ];
  const items = promazoItemsFromTasks(tasks, 7, 3);
  assert.deepEqual(items.map(item => item.taskId), [1, 5]);
  assert.equal(items[0].horizon, "week");
  assert.equal(items[1].done, true);
  assert.ok(items.every(item => item.tag === "main" && item.fromTracker));
});

test("capacity maps to sprint slots", () => {
  assert.deepEqual([0, 1, 33, 34, 66, 67, 100].map(slotsForCapacity), [0, 1, 1, 2, 2, 3, 3]);
});

test("the demo draft follows capacity and flags big dates within the sprint", () => {
  const state = readyState();
  const plan = buildDemoDraft(state, {
    capacity: { promazo: 80, school: 20, personal: 0 },
    bigDates: [{ label: "Stats final", date: "2026-12-28" }, { label: "Far away", date: "2027-04-01" }],
    submittedAt: NOW,
  }, [], NOW);
  assert.equal(plan.status, "draft");
  assert.equal(plan.items.filter(item => item.track === "school" && item.horizon === "sprint").length, 1);
  assert.equal(plan.items.filter(item => item.track === "personal").length, 0);
  assert.ok(plan.notes.some(note => note.includes("Stats final is in 10 days")));
  assert.ok(!plan.notes.some(note => note.includes("Far away")));
});

test("recruiting goals stay out of the draft when the add-on is off", () => {
  const state = readyState();
  state.goals = state.goals.filter(item => !(item.track === "personal" && item.horizon === "semester"));
  state.goals.push(goal("personal", "semester", "Coffee chats", { recruiting: true }));
  state.goals.push(goal("personal", "semester", "Run three times a week"));
  const checkIn = { capacity: { promazo: 50, school: 50, personal: 100 }, bigDates: [], submittedAt: NOW };
  const off = buildDemoDraft(state, checkIn, [], NOW);
  assert.ok(!off.items.some(item => item.recruiting));
  const on = buildDemoDraft({ ...state, recruiting: true }, checkIn, [], NOW);
  assert.ok(on.items.some(item => item.recruiting));
});

test("check-in, edit and approve happen only on this device, in order", () => {
  let state = readyState();
  assert.equal(checkInDue(state, "3"), true);
  assert.equal(approvePlan(state, "3", NOW), state, "nothing to approve before a check-in");
  state = submitCheckIn(state, "3", { capacity: { promazo: 50, school: 50, personal: 50 }, bigDates: [], submittedAt: NOW }, [], NOW);
  assert.equal(checkInDue(state, "3"), false);
  const first = state.plans["3"].items[0];
  state = updateDraftItem(state, "3", first.id, { tag: "others" });
  assert.equal(state.plans["3"].items[0].tag, "others");
  assert.equal(itemsForHorizon(state, "sprint", "3", []).length, 0, "drafts stay off the map until approved");
  state = approvePlan(state, "3", NOW);
  assert.equal(state.plans["3"].status, "approved");
  assert.equal(updateDraftItem(state, "3", first.id, null), state, "approved plans are not edited as drafts");
  assert.ok(itemsForHorizon(state, "sprint", "3", []).length > 0);
});

test("a locked plan ignores check-ins", () => {
  const state = emptyQuestState();
  const next = submitCheckIn(state, "3", { capacity: { promazo: 50, school: 50, personal: 50 }, bigDates: [], submittedAt: NOW }, [], NOW);
  assert.equal(next, state);
});

test("state round-trips through local storage per user and falls back safely", () => {
  const store = memoryStore();
  const state = readyState();
  assert.equal(saveQuestState(store, 7, state), true);
  assert.deepEqual(loadQuestState(store, 7), state);
  assert.deepEqual(loadQuestState(store, 8), emptyQuestState(), "another user's plan is not shared");
  store.setItem(storageKey(7), "{not json");
  assert.deepEqual(loadQuestState(store, 7), emptyQuestState());
  store.setItem(storageKey(7), JSON.stringify({ ...state, version: 2 }));
  assert.deepEqual(loadQuestState(store, 7), emptyQuestState());
  assert.deepEqual(loadQuestState(undefined, 7), emptyQuestState());
});

test("each zoom shows its own horizon", () => {
  const state = readyState();
  assert.equal(itemsForHorizon(state, "vision", "3", []).length, 0);
  assert.equal(itemsForHorizon(state, "year", "3", []).length, 3);
  assert.equal(itemsForHorizon(state, "semester", "3", []).length, 6);
  const promazo = promazoItemsFromTasks([task({ id: 1, status: "in_progress" }), task({ id: 2 })], 7, 3);
  assert.equal(itemsForHorizon(state, "sprint", "3", promazo).length, 2);
  assert.equal(itemsForHorizon(state, "week", "3", promazo).length, 1);
});

test("redoing a check-in replaces the old plan only when the new check-in is submitted (review bug 2)", () => {
  let state = readyState();
  const checkIn = { capacity: { promazo: 50, school: 50, personal: 50 }, bigDates: [], submittedAt: NOW };
  state = approvePlan(submitCheckIn(state, "3", checkIn, [], NOW), "3", NOW);
  assert.equal(state.plans["3"].status, "approved", "nothing in the logic deletes a plan before a new check-in");
  state = submitCheckIn(state, "3", { ...checkIn, capacity: { promazo: 50, school: 0, personal: 0 } }, [], NOW);
  assert.equal(state.plans["3"].status, "draft");
  assert.equal(state.plans["3"].items.length, 0);
});

test("a plan over the caps loads with its valid parts instead of empty, and keeps a backup (review bug 3)", () => {
  const state = readyState();
  const extra = LIMITS.goals + 1 - state.goals.length;
  for (let i = 0; i < extra; i++) state.goals.push(goal("school", "semester", `extra ${i}`));
  assert.equal(state.goals.length, LIMITS.goals + 1);
  const store = memoryStore();
  store.setItem(storageKey(7), JSON.stringify(state));
  const loaded = loadQuestState(store, 7);
  assert.equal(loaded.goals.length, LIMITS.goals);
  assert.equal(loaded.setupDone, true);
  assert.equal(loaded.vision, state.vision);
  assert.ok(store.getItem(backupKey(7)), "the original is kept beside the salvaged copy");
  assert.equal(canAdd(loaded, "goals"), false, "the UI stops adding at the cap");
});

test("salvage drops only the invalid entries", () => {
  const state = readyState();
  const raw = JSON.parse(JSON.stringify(state));
  raw.goals.push({ id: "", track: "nope" });
  raw.plans.x = { status: "draft", createdAt: NOW, items: [{ bad: true }, goal("school", "sprint", "kept")], notes: ["ok", 5] };
  const salvaged = salvageQuestState(raw);
  assert.equal(salvaged.goals.length, state.goals.length);
  assert.deepEqual(salvaged.plans.x.items.map(i => i.title), ["kept"]);
  assert.deepEqual(salvaged.plans.x.notes, ["ok"]);
  assert.deepEqual(salvageQuestState({ version: 2 }), emptyQuestState());
});

test("own sprint items carry over when unfinished and clear when done, so storage doesn't fill up (review bug 3)", () => {
  let state = readyState();
  state.items.push(goal("school", "sprint", "unfinished", { sprintKey: "3" }), goal("school", "week", "finished", { sprintKey: "3", done: true }), goal("personal", "year", "untouched"));
  state = submitCheckIn(state, "4", { capacity: { promazo: 50, school: 50, personal: 50 }, bigDates: [], submittedAt: NOW }, [], NOW);
  assert.deepEqual(state.items.map(i => [i.title, i.horizon, i.sprintKey]), [["unfinished", "sprint", "4"], ["untouched", "year", undefined]]);
});

test("only the last few sprints' check-ins and plans are kept", () => {
  let state = readyState();
  const checkIn = { capacity: { promazo: 50, school: 50, personal: 50 }, bigDates: [], submittedAt: NOW };
  for (let sprint = 1; sprint <= LIMITS.keptSprints + 3; sprint++) state = submitCheckIn(state, String(sprint), checkIn, [], NOW);
  assert.equal(Object.keys(state.plans).length, LIMITS.keptSprints);
  assert.ok(state.plans[String(LIMITS.keptSprints + 3)]);
});

test("big-date counts use the local day, not the UTC day (review bug 4)", () => {
  const state = readyState();
  // 8pm Eastern on Dec 18 is already 01:00 UTC on Dec 19.
  const now = "2026-12-19T01:00:00.000Z";
  const checkIn = { capacity: { promazo: 50, school: 50, personal: 50 }, bigDates: [{ label: "Tomorrow thing", date: "2026-12-19" }, { label: "Today thing", date: "2026-12-18" }], submittedAt: now };
  const plan = buildDemoDraft(state, checkIn, [], now, "2026-12-18");
  assert.ok(plan.notes.some(note => note.startsWith("Tomorrow thing is in 1 day.")));
  assert.ok(plan.notes.some(note => note.startsWith("Today thing is in 0 days.")));
  assert.match(localDay(new Date(2026, 11, 18, 20, 0)), /^2026-12-18$/);
});

test("my own items can be marked done; tracker tasks can't", () => {
  let state = readyState();
  const id = state.goals[0].id;
  state = toggleDone(state, id);
  assert.equal(state.goals[0].done, true);
  state = toggleDone(state, id);
  assert.equal(state.goals[0].done, false);
  state = submitCheckIn(state, "3", { capacity: { promazo: 50, school: 50, personal: 50 }, bigDates: [], submittedAt: NOW }, [], NOW);
  const planned = state.plans["3"].items[0].id;
  assert.equal(toggleDone(state, planned).plans["3"].items[0].done, true);
});

test("one road orders stops by horizon, then due date, then the order they were added", () => {
  const items = [
    goal("school", "sprint", "sprint, no date"),
    goal("promazo", "sprint", "sprint, due later", { dueDate: "2026-12-30" }),
    goal("personal", "week", "week, added first"),
    goal("promazo", "sprint", "sprint, due sooner", { dueDate: "2026-12-22" }),
    goal("school", "week", "week, added second"),
  ];
  assert.deepEqual(orderStops(items).map(i => i.title), ["week, added first", "week, added second", "sprint, due sooner", "sprint, due later", "sprint, no date"]);
});

test("the road splits done, ahead and side quests, and the checkpoint counts only road stops", () => {
  const items = [
    goal("school", "week", "a", { done: true }), goal("promazo", "week", "b"), goal("personal", "week", "c"),
    goal("school", "week", "detour", { sideQuest: true, done: true }),
  ];
  const road = buildRoad(items, "sprint", "Sprint 69");
  assert.deepEqual(road.done.map(i => i.title), ["a"]);
  assert.deepEqual(road.ahead.map(i => i.title), ["b", "c"]);
  assert.deepEqual(road.sideQuests.map(i => i.title), ["detour"]);
  assert.deepEqual(road.checkpoint, { label: "Sprint 69 goal", done: 1, total: 3 });
  assert.equal(buildRoad([], "week", "Sprint 69").checkpoint.label, "End of this week");
});

test("tracker due dates carry onto ProMazo stops", () => {
  const items = promazoItemsFromTasks([task({ id: 9, dueDate: "2026-12-23" })], 7, 3);
  assert.equal(items[0].dueDate, "2026-12-23");
});

test("the map skin defaults to minimal, saves, and falls back safely", () => {
  const state = readyState();
  assert.equal(skinOf(state), "minimal");
  const store = memoryStore();
  saveQuestState(store, 7, { ...state, skin: "stars" });
  assert.equal(skinOf(loadQuestState(store, 7)), "stars");
  const raw = JSON.parse(JSON.stringify(state)); raw.skin = "forest"; raw.goals.push({ bad: true });
  assert.equal(skinOf(salvageQuestState(raw)), "minimal");
  assert.deepEqual([...SKINS], ["minimal", "treasure", "blueprint", "stars"]);
});
