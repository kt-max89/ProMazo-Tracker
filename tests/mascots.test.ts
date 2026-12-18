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

test("every team mascot joins the dance, with the completing project team leading", () => {
  const custom = { base: "pip", name: "Pixie" } as const;
  const teams = [{ id: 1, name: "Alpha" }, { id: 2, name: "Beta", mascot: custom }];
  const projects = [{ id: 10, teamId: 2, teamIds: [2] }];
  const cast = mascotCast({ projectId: 10 }, projects, teams, { teamIds: [1] });
  assert.equal(cast[0].teamName, "Beta");
  assert.deepEqual(cast[0].mascot, custom);
  assert.equal(cast.length, 2);
  assert.deepEqual(cast.map(c => c.teamId), [2, 1]);
  assert.equal(mascotCast({ projectId: null }, projects, teams, { teamIds: [1] })[0].teamName, "Alpha");
  assert.equal(mascotCast({ projectId: null }, [], [], {})[0].mascot.base, "aris");
});

test("a large celebration includes every team, even teams that share a character", () => {
  const teams = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, name: `Team ${i + 1}`, mascot: { base: "pip" as const, name: "Pixel" } }));
  const cast = mascotCast({ projectId: 10 }, [{ id: 10, teamId: 7, teamIds: [7, 4] }], teams, {});
  assert.equal(cast.length, 8);
  assert.deepEqual(cast.slice(0, 2).map(c => c.teamId), [4, 7]);
  assert.equal(new Set(cast.map(c => c.teamId)).size, 8);
});
