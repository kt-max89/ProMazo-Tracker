/**
 * Fake demo data for a Fellow's local tracker. Every name and project here is
 * made up: never copy real Fellow, client or tracker data into this file.
 *
 * Safe to run more than once: if the demo admin already exists, it does nothing.
 */
import bcrypt from "bcrypt";
import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  milestonesTable, projectSprintPlansTable, projectTeamsTable, projectsTable,
  reflectionsTable, sprintsTable, taskAssigneesTable, taskCommentsTable, tasksTable,
  teamPostsTable, teamsTable, trackerSettingsTable, usersTable,
} from "../../server/schema";
import { assertLocalSeedTarget } from "../developmentDatabaseGuard";
import { DEMO_ADMIN_EMAIL, DEMO_FELLOW_EMAIL, DEMO_PASSWORD } from "./config";

type Status = "not_started" | "in_progress" | "needs_review" | "done";
type Size = "XS" | "S" | "M" | "L" | "XL";

const PEOPLE = [
  { key: "admin", email: DEMO_ADMIN_EMAIL, displayName: "Demo Admin", role: "admin" },
  { key: "fellow", email: DEMO_FELLOW_EMAIL, displayName: "Demo Fellow", role: "user" },
  { key: "alex", email: "alex.rivera@local.test", displayName: "Alex Rivera", role: "user" },
  { key: "sam", email: "sam.patel@local.test", displayName: "Sam Patel", role: "user" },
  { key: "jordan", email: "jordan.lee@local.test", displayName: "Jordan Lee", role: "user" },
] as const;
type Person = (typeof PEOPLE)[number]["key"];

const PROJECTS = [
  {
    name: "Onboarding Portal Refresh",
    description: "Make the new-hire onboarding portal faster to finish and easier to track.",
    timeline: "Sprints 68 to 71",
    milestones: ["Discovery interviews", "Portal prototype"],
  },
  {
    name: "Survey Insights Dashboard",
    description: "Turn quarterly survey exports into a dashboard leadership reads every sprint.",
    timeline: "Sprints 69 to 72",
    milestones: ["Data cleanup", "Dashboard v1"],
  },
  {
    name: "Internal Tools Cleanup",
    description: "Retire unused internal forms and document the ones that stay.",
    timeline: "Ongoing",
    milestones: ["Form inventory"],
  },
];

// [project index, milestone index or null, title, status, size, sprint, assignees, blocked reason]
const TASKS: Array<[number, number | null, string, Status, Size, 68 | 69 | 70 | null, Person[], string?]> = [
  [0, 0, "Draft interview guide for new hires", "done", "S", 68, ["fellow"]],
  [0, 0, "Schedule five discovery interviews", "done", "XS", 68, ["alex"]],
  [0, 0, "Summarize interview themes", "needs_review", "M", 69, ["fellow", "alex"]],
  [0, 1, "Sketch portal home screen", "in_progress", "M", 69, ["sam"]],
  [0, 1, "Write checklist copy for week one", "in_progress", "S", 69, ["fellow"]],
  [0, 1, "Prototype progress tracker widget", "not_started", "L", 70, ["sam", "jordan"]],
  [0, 1, "Usability test the prototype", "not_started", "M", 70, ["alex"]],
  [0, null, "Confirm portal hosting owner", "in_progress", "XS", 69, ["admin"], "Waiting on IT to name an owner"],
  [1, 0, "Export last two quarters of survey data", "done", "S", 68, ["jordan"]],
  [1, 0, "Remove duplicate survey responses", "done", "S", 68, ["jordan"]],
  [1, 0, "Map survey questions to themes", "needs_review", "M", 69, ["fellow"]],
  [1, 1, "Pick chart types for each theme", "in_progress", "S", 69, ["sam"]],
  [1, 1, "Build dashboard first draft", "not_started", "L", 70, ["jordan", "fellow"]],
  [1, 1, "Add sprint-over-sprint trend line", "not_started", "M", 70, ["jordan"]],
  [1, 1, "Review dashboard with sponsor", "not_started", "S", 70, ["admin"]],
  [1, null, "Get access to the survey tool export", "in_progress", "XS", 69, ["alex"], "Access request pending"],
  [2, 0, "List every internal form in use", "done", "M", 68, ["alex"]],
  [2, 0, "Tag forms with owner and last use", "in_progress", "M", 69, ["alex", "sam"]],
  [2, 0, "Flag forms unused for 6 months", "not_started", "S", 70, ["sam"]],
  [2, null, "Write retirement notice template", "not_started", "XS", null, ["fellow"]],
  [2, null, "Document the forms that stay", "not_started", "L", null, []],
  [0, null, "Collect feedback on onboarding emails", "not_started", "S", null, []],
  [1, null, "Decide survey refresh cadence", "needs_review", "XS", 69, ["admin", "fellow"]],
  [2, null, "Archive the old forms folder", "done", "XS", 68, ["jordan"]],
  [0, 1, "Accessibility check on portal sketch", "not_started", "S", 70, ["jordan"]],
];

function daysFromToday(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export async function seedDemoData(db: NodePgDatabase<any>): Promise<"seeded" | "already-seeded"> {
  assertLocalSeedTarget();

  const existing = await db.select({ id: usersTable.id }).from(usersTable)
    .where(eq(usersTable.email, DEMO_ADMIN_EMAIL));
  if (existing.length) return "already-seeded";

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await db.transaction(async tx => {
    const [team] = await tx.insert(teamsTable).values({
      name: "Demo Team",
      socialContract: "We update our tasks before standup and ask for help early.",
    }).returning();

    const users = new Map<Person, number>();
    for (const person of PEOPLE) {
      const [row] = await tx.insert(usersTable).values({
        email: person.email, displayName: person.displayName, role: person.role,
        passwordHash, teamId: team.id,
      }).returning({ id: usersTable.id });
      users.set(person.key, row.id);
    }

    const sprints = new Map<number, number>();
    for (const number of [68, 69, 70]) {
      await tx.insert(sprintsTable).values({ number }).onConflictDoNothing();
      const [row] = await tx.select({ id: sprintsTable.id }).from(sprintsTable).where(eq(sprintsTable.number, number));
      sprints.set(number, row.id);
    }
    // Sprint 69 is "now"; the startup migration already made settings row 1.
    await tx.insert(trackerSettingsTable).values({
      id: 1, currentSprintId: sprints.get(69)!, sprint68BackfillCompleted: true, initialAdminConfigured: true,
    }).onConflictDoUpdate({
      target: trackerSettingsTable.id,
      set: { currentSprintId: sprints.get(69)!, sprint68BackfillCompleted: true, initialAdminConfigured: true },
    });

    const projectIds: number[] = [];
    const milestoneIds: number[][] = [];
    for (const project of PROJECTS) {
      const [row] = await tx.insert(projectsTable).values({
        name: project.name, description: project.description, timeline: project.timeline, teamId: team.id,
      }).returning({ id: projectsTable.id });
      projectIds.push(row.id);
      await tx.insert(projectTeamsTable).values({ projectId: row.id, teamId: team.id });
      const ids: number[] = [];
      for (const name of project.milestones) {
        const [milestone] = await tx.insert(milestonesTable).values({ projectId: row.id, name })
          .returning({ id: milestonesTable.id });
        ids.push(milestone.id);
      }
      milestoneIds.push(ids);
    }

    const taskIds: number[] = [];
    for (const [index, [project, milestone, title, status, size, sprint, assignees, blockedReason]] of TASKS.entries()) {
      const [task] = await tx.insert(tasksTable).values({
        title,
        description: `Demo task for ${PROJECTS[project].name}.`,
        status, size,
        isBlocked: Boolean(blockedReason),
        blockedReason: blockedReason ?? null,
        projectId: projectIds[project],
        milestoneId: milestone === null ? null : milestoneIds[project][milestone],
        sprintId: sprint === null ? null : sprints.get(sprint)!,
        createdBy: users.get("admin")!,
        dueDate: sprint === 70 ? daysFromToday(7 + (index % 5)) : null,
      }).returning({ id: tasksTable.id });
      taskIds.push(task.id);
      for (const person of assignees) {
        await tx.insert(taskAssigneesTable).values({ taskId: task.id, userId: users.get(person)! });
      }
    }

    await tx.insert(taskCommentsTable).values([
      { taskId: taskIds[2], authorId: users.get("alex")!, body: "Three themes so far: paperwork, access, and who to ask." },
      { taskId: taskIds[2], authorId: users.get("admin")!, body: "Nice. Can you add one quote per theme?" },
      { taskId: taskIds[7], authorId: users.get("admin")!, body: "Pinged IT again on Tuesday." },
      { taskId: taskIds[10], authorId: users.get("fellow")!, body: "Ready for review. Two questions didn't fit any theme." },
    ]);

    await tx.insert(teamPostsTable).values({
      authorId: users.get("admin")!, pinned: true,
      body: "Welcome to your local tracker! Everything here is fake demo data, so click around freely.",
    });

    await tx.insert(projectSprintPlansTable).values({
      projectId: projectIds[0], sprintId: sprints.get(69)!,
      content: "Finish the interview summary and get the portal sketch in front of two new hires.",
    });

    await tx.insert(reflectionsTable).values({
      authorId: users.get("fellow")!, authorName: "Demo Fellow", sprintId: sprints.get(68)!,
      summary: "Interviews went well but scheduling took longer than planned.",
      wastes: [{ category: "wastefulness", description: "Rescheduled two interviews by email back and forth." }],
      kaizenWhat: "Share a booking link instead of proposing times.",
      kaizenWhy: "Cuts the back and forth.",
      kaizenDone: "Booking link added to the interview template.",
      impact: "Saves about an hour per round of interviews.",
    });
  });

  return "seeded";
}
