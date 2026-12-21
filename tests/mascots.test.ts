import assert from "node:assert/strict";
import test from "node:test";
import { defaultMascot, isTaskCompletion, mascotCast, mascotSchema, updateTeamMascotSchema, MAX_CELEBRATION_MASCOTS, canCustomizeMascot, mascotTeamFor, resolveMascotPose, MASCOT_OUTFITS, MASCOT_HAIR, MASCOT_OUTFIT_LABELS, MASCOT_HAIR_LABELS } from "../shared/mascots";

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

test("both team mascots dance, with the completing project team leading", () => {
  const custom = { base: "pip", name: "Pixie" } as const;
  const teams = [{ id: 1, name: "Alpha" }, { id: 2, name: "Beta", mascot: custom }];
  const projects = [{ id: 10, teamId: 2, teamIds: [2] }];
  const { entries: cast, moreTeams } = mascotCast({ projectId: 10 }, projects, teams, { teamIds: [1] });
  assert.equal(moreTeams, 0);
  assert.equal(cast[0].teamName, "Beta");
  assert.deepEqual(cast[0].mascot, custom);
  assert.equal(cast.length, 2);
  assert.deepEqual(cast.map(c => c.teamId), [2, 1]);
  assert.equal(mascotCast({ projectId: null }, projects, teams, { teamIds: [1] }).entries[0].teamName, "Alpha");
  assert.equal(mascotCast({ projectId: null }, [], [], {}).entries[0].mascot.base, "aris");
});

test("eight teams: two linked teams lead and the cast is capped at six", () => {
  const teams = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, name: `Team ${i + 1}`, mascot: { base: "pip" as const, name: "Pixel" } }));
  const { entries: cast, moreTeams } = mascotCast({ projectId: 10 }, [{ id: 10, teamId: 7, teamIds: [7, 4] }], teams, {});
  assert.equal(cast.length, MAX_CELEBRATION_MASCOTS);
  assert.equal(moreTeams, 2);
  assert.deepEqual(cast.map(c => c.teamId), [4, 7, 1, 2, 3, 5]);
  assert.equal(new Set(cast.map(c => c.teamId)).size, 6);
});

test("only current team members can customize; explicit empty memberships never fall back", () => {
  assert.equal(canCustomizeMascot(2, { teamIds: [1, 2] }), true);
  assert.equal(canCustomizeMascot(2, { teamIds: [1] }), false);
  assert.equal(canCustomizeMascot(2, { teamId: 2, teamIds: [] }), false);
  assert.equal(canCustomizeMascot(2, { teamId: 2 }), false);
  assert.equal(canCustomizeMascot(2, null), false);
});

test("decorative mascot team is a real linked/member team, selected alphabetically", () => {
  const teams = [{ id: 2, name: "Zulu" }, { id: 1, name: "Alpha" }, { id: 3, name: "Beta" }];
  assert.equal(mascotTeamFor(teams, { teamIds: [2, 3] })?.id, 3);
  assert.equal(mascotTeamFor(teams, { teamIds: [] }), undefined);
  assert.equal(mascotTeamFor(teams, { teamId: 1 })?.id, 1);
});

test("every outfit and hair value has a human-readable label", () => {
  for (const outfit of MASCOT_OUTFITS) assert.ok(MASCOT_OUTFIT_LABELS[outfit]);
  for (const hair of MASCOT_HAIR) assert.ok(MASCOT_HAIR_LABELS[hair]);
  assert.equal(MASCOT_OUTFIT_LABELS.labcoat, "Lab coat");
  assert.equal(MASCOT_OUTFIT_LABELS.tshirt, "T-shirt");
  assert.equal(MASCOT_HAIR_LABELS.bigcurly, "Big curly");
});

test("pose names fall back to rest for unknown or inherited actions", () => {
  const actions = { sleep: {}, gradcap: {}, rest: {}, typing: {} };
  for (const action of ["sleep", "gradcap", "typing", "rest"]) assert.equal(resolveMascotPose(action, actions), action);
  for (const unknown of ["missing", "constructor", "toString", "__proto__"]) assert.equal(resolveMascotPose(unknown, actions), "rest");
});
