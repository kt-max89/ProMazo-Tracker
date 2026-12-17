import assert from "node:assert/strict";
import test from "node:test";
import { teamMembershipSchema } from "../shared/schema";
import { sharesTeam, teamIdsFor } from "../shared/teamMembership";

test("membership arrays are authoritative, unique and stable with legacy fallback", () => {
  assert.deepEqual(teamIdsFor({ teamId: 9, teamIds: [3, 1, 3] }), [1, 3]);
  assert.deepEqual(teamIdsFor({ teamId: 9, teamIds: [] }), []);
  assert.deepEqual(teamIdsFor({ teamId: 9 }), [9]);
  assert.deepEqual(teamIdsFor(undefined), []);
  assert.equal(sharesTeam({ teamIds: [1, 2] }, { teamIds: [2, 3] }), true);
  assert.equal(sharesTeam({ teamIds: [] }, { teamIds: [] }), false);
});

test("membership changes target one team; invalid or ambiguous actions fail validation", () => {
  for (const action of ["join", "leave"]) assert.ok(teamMembershipSchema.safeParse({ teamId: 1, action }).success);
  assert.ok(teamMembershipSchema.safeParse({ teamId: 1 }).success);
  assert.ok(teamMembershipSchema.safeParse({ teamId: null }).success);
  for (const input of [{}, { teamId: 0 }, { teamId: -1 }, { teamId: 1.1 }, { teamId: "1" },
    { teamId: 1, action: "switch" }, { teamId: null, action: "leave" }, { teamId: 1, userId: 2 }]) {
    assert.equal(teamMembershipSchema.safeParse(input).success, false);
  }
});
