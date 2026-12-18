import assert from "node:assert/strict";
import test from "node:test";
import { defaultMascot, isTaskCompletion, mascotCast, mascotSchema, updateTeamMascotSchema } from "../shared/mascots";

test("only a real transition to done celebrates", () => {
  assert.equal(isTaskCompletion("in_progress", "done", false), true);
  assert.equal(isTaskCompletion("done", "done", false), false);
  assert.equal(isTaskCompletion("done", "in_progress", false), false);
  assert.equal(isTaskCompletion("in_progress", "done", true), false);
});

test("mascot settings validate and cannot introduce arbitrary properties", () => {
  assert.equal(mascotSchema.safeParse(defaultMascot(1)).success, true);
  assert.equal(mascotSchema.safeParse({ base: "pip", name: "Pixel", skin: 7, top: "#abcdef" }).success, true);
  assert.equal(mascotSchema.safeParse({ base: "invalid", name: "Pixel" }).success, false);
  assert.equal(mascotSchema.safeParse({ base: "pip", name: "<script>" }).success, false);
  assert.equal(mascotSchema.safeParse({ base: "pip", name: "Pixel", skin: 8 }).success, false);
  assert.equal(mascotSchema.safeParse({ base: "pip", name: "Pixel", top: "invalid" }).success, false);
  assert.equal(updateTeamMascotSchema.safeParse({ mascot: null }).success, true);
  assert.equal(updateTeamMascotSchema.safeParse({ mascot: null, name: "Other" }).success, false);
});

test("project team mascot leads celebration; teammate teams for unassigned tasks", () => {
  const custom = { base: "pip", name: "Pixie" } as const;
  const teams = [{ id: 1, name: "Alpha" }, { id: 2, name: "Beta", mascot: custom }];
  const projects = [{ id: 10, teamId: 2, teamIds: [2] }];
  const cast = mascotCast({ projectId: 10 }, projects, teams, { teamIds: [1] });
  assert.equal(cast[0].teamName, "Beta");
  assert.deepEqual(cast[0].mascot, custom);
  assert.equal(cast.length, 3);
  assert.equal(new Set(cast.map(c => c.mascot.base)).size, 3);
  assert.equal(mascotCast({ projectId: null }, projects, teams, { teamIds: [1] })[0].teamName, "Alpha");
  assert.equal(mascotCast({ projectId: null }, [], [], {})[0].mascot.base, "aris");
});
