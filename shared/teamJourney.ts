import type { Project, Task, Team } from "./schema";
import { teamIdsFor } from "./teamMembership";

export type JourneyTask = Pick<Task, "id" | "title" | "status" | "projectId" | "sprintId" | "isArchived">;
type JourneyTeam = Pick<Team, "id" | "name" | "mascot">;
type JourneyProject = Pick<Project, "id" | "teamId"> & { teamIds?: readonly number[] };
export type JourneyScope = { kind: "sprint"; sprintId: number } | { kind: "all" };
export type JourneyLane = {
  team: JourneyTeam;
  tasks: JourneyTask[];
  total: number;
  done: number;
  /** null means no tasks, not a 0% completion rate. */
  ratio: number | null;
};

export function buildTeamJourney(
  teams: readonly JourneyTeam[],
  projects: readonly JourneyProject[],
  tasks: readonly JourneyTask[],
  scope: JourneyScope,
): { lanes: JourneyLane[]; unassigned: number } {
  const lanes: JourneyLane[] = teams.map(team => ({ team, tasks: [], total: 0, done: 0, ratio: null }));
  const laneById = new Map(lanes.map(lane => [lane.team.id, lane]));
  const projectsById = new Map(projects.map(project => [project.id, project]));
  let unassigned = 0;
  const seen = new Set<number>();
  for (const task of tasks) {
    if (task.isArchived || (scope.kind === "sprint" && task.sprintId !== scope.sprintId) || seen.has(task.id)) continue;
    seen.add(task.id);
    const linkedTeams = task.projectId == null ? [] : teamIdsFor(projectsById.get(task.projectId));
    let linked = false;
    // Match the existing task board: shared projects count once per linked team.
    for (const id of linkedTeams) {
      const lane = laneById.get(id);
      if (!lane) continue;
      linked = true;
      lane.tasks.push(task);
      lane.total++;
      if (task.status === "done") lane.done++;
    }
    if (!linked) unassigned++;
  }
  for (const lane of lanes) {
    lane.ratio = lane.total === 0 ? null : lane.done / lane.total;
  }
  // The furthest mascot is displayed first; ties are alphabetical. Teams with
  // no assigned work stay visible, but aren't ranked as if they had zero progress.
  lanes.sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1) || a.team.name.localeCompare(b.team.name) || a.team.id - b.team.id);
  return { lanes, unassigned };
}

export function journeyPercent(lane: Pick<JourneyLane, "done" | "total">): number | null {
  // Never show 100% before every task is done, even for a large project.
  return lane.total > 0 ? Math.floor(lane.done * 100 / lane.total) : null;
}
