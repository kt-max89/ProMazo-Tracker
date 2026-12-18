import assert from "node:assert/strict";
import test from "node:test";
import { buildTeamJourney, journeyPercent, type JourneyTask } from "../shared/teamJourney";

const teams = [{ id: 1, name: "Alpha" }, { id: 2, name: "Beta" }, { id: 3, name: "Gamma" }, { id: 4, name: "No projects" }];
const projects = [
  { id: 1, teamId: 1, teamIds: [1] },
  { id: 2, teamId: 2, teamIds: [2] },
  { id: 3, teamId: 1, teamIds: [1, 3, 1] },
  { id: 4, teamId: 3, teamIds: [] },
  { id: 5, teamId: 3 },
];
const task = (id: number, projectId: number | null, status: JourneyTask["status"], sprintId: number | null = 10, isArchived = false): JourneyTask => ({ id, title: `Task ${id}`, status, projectId, sprintId, isArchived });
const tasks = [
  task(1, 1, "done"), task(2, 1, "in_progress"), task(3, 2, "done"),
  task(4, 2, "done"), task(5, 3, "needs_review"), task(6, 3, "done"),
  task(7, 4, "done"), task(8, null, "done"), task(9, 1, "done", 9),
  task(10, 1, "done", 10, true), task(11, 5, "not_started"), task(12, 2, "not_started", null),
];

test("current sprint ranks each team by completed proportion and includes empty teams", () => {
  const result = buildTeamJourney(teams, projects, tasks, { kind: "sprint", sprintId: 10 });
  assert.deepEqual(result.lanes.map(lane => [lane.team.name, lane.done, lane.total, journeyPercent(lane)]), [
    ["Beta", 2, 2, 100], ["Alpha", 2, 4, 50], ["Gamma", 1, 3, 33], ["No projects", 0, 0, null],
  ]);
  assert.equal(result.unassigned, 2);
});

test("all active tasks include other sprints and unscheduled but exclude archived", () => {
  const result = buildTeamJourney(teams, projects, tasks, { kind: "all" });
  assert.deepEqual(result.lanes.map(lane => [lane.team.name, lane.done, lane.total, journeyPercent(lane)]), [
    ["Beta", 2, 3, 66], ["Alpha", 3, 5, 60], ["Gamma", 1, 3, 33], ["No projects", 0, 0, null],
  ]);
});

test("a real complete or reopen moves only the affected project teams, shared work counts once", () => {
  const changed = tasks.map(t => t.id === 5 ? { ...t, status: "done" as const } : t);
  const result = buildTeamJourney(teams, projects, [...changed, changed[4]], { kind: "sprint", sprintId: 10 });
  assert.equal(result.lanes.find(lane => lane.team.id === 1)?.ratio, 3 / 4);
  assert.equal(result.lanes.find(lane => lane.team.id === 3)?.ratio, 2 / 3);
  assert.equal(result.lanes.find(lane => lane.team.id === 2)?.ratio, 1);
  const reopened = buildTeamJourney(teams, projects, changed.map(t => t.id === 5 ? { ...t, status: "not_started" as const } : t), { kind: "sprint", sprintId: 10 });
  assert.equal(reopened.lanes.find(lane => lane.team.id === 1)?.ratio, 1 / 2);
});

test("completion percent does not round a nearly finished project to 100", () => {
  assert.equal(journeyPercent({ done: 999, total: 1000 }), 99);
  assert.equal(journeyPercent({ done: 58, total: 100 }), 58);
  assert.equal(journeyPercent({ done: 1, total: 1 }), 100);
  assert.equal(journeyPercent({ done: 0, total: 0 }), null);
});
