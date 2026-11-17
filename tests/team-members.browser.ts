// Opt-in browser verification against the development app; cleans up its own records.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { pool } from "../server/db";
import bcrypt from "bcrypt";

if (!process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DEPLOYMENT === "1") throw Error("Development preview only");
const baseURL = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const suffix = randomUUID().slice(0, 8);
const browser = await chromium.launch({
  executablePath: existsSync("/repl/tools/bin/chromium") ? "/repl/tools/bin/chromium" : undefined,
  args: ["--no-sandbox"],
});
const context = await browser.newContext({ baseURL });
const page = await context.newPage();
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
const teamIds: number[] = [];
const projectIds: number[] = [];
const taskIds: number[] = [];
let userId: number | undefined;
async function api(method: string, path: string, data?: unknown) {
  const response = await context.request.fetch(path, { method, data });
  assert.ok(response.ok(), `${method} ${path}: ${response.status()}`);
  return response.json();
}

try {
  const displayName = `Roster Test ${suffix}`;
  const email = `roster-${suffix}@example.test`, password = `Disposable-${randomUUID()}`;
  const hash = await bcrypt.hash(password, 4);
  userId = (await pool.query("INSERT INTO users(email,password_hash,display_name) VALUES($1,$2,$3) RETURNING id", [email, hash, displayName])).rows[0].id;
  await api("POST", "/api/auth/login", { email, password });
  const first = await api("POST", "/api/teams", { name: `Roster A ${suffix}`, projectIds: [] });
  teamIds.push(first.id);
  const second = await api("POST", "/api/teams", { name: `Roster B ${suffix}`, projectIds: [] });
  teamIds.push(second.id);

  await page.goto("/team-overview");
  const firstRoster = page.getByTestId(`team-members-${first.id}`);
  const secondRoster = page.getByTestId(`team-members-${second.id}`);
  await expect(firstRoster).toContainText(`${displayName} (you)`);
  await expect(secondRoster).toContainText("1 member");
  await expect(secondRoster).toContainText(`${displayName} (you)`);

  assert.deepEqual((await api("GET", "/api/auth/me")).teamIds, [first.id, second.id]);
  await page.getByRole("button", { name: `Leave ${first.name}`, exact: true }).click();
  await expect(firstRoster).toContainText("No members yet.");
  await expect(secondRoster).toContainText(`${displayName} (you)`);
  assert.deepEqual((await api("GET", "/api/auth/me")).teamIds, [second.id]);
  await page.getByRole("button", { name: `Join ${first.name}`, exact: true }).click();
  await expect(firstRoster).toContainText(`${displayName} (you)`);
  await expect(secondRoster).toContainText(`${displayName} (you)`);
  await page.reload();
  await expect(firstRoster).toContainText(`${displayName} (you)`);
  assert.deepEqual((await api("GET", "/api/users")).find((member: { id: number }) => member.id === userId).teamIds, [first.id, second.id]);
  await page.goto(`/teams/${first.id}`);
  await expect(page.getByText(displayName, { exact: true }).first()).toBeVisible();
  await page.goto("/team-overview");

  // Team creation joins its creator and must refresh the member query too.
  const newName = `Roster C ${suffix}`;
  await page.getByRole("button", { name: "Create team", exact: true }).click();
  await page.getByPlaceholder("e.g. Platform delivery").fill(newName);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Create team", exact: true }).last().click();
  await expect(page.getByText(newName, { exact: true }).first()).toBeVisible();
  const created = (await api("GET", "/api/teams")).find((team: { name: string }) => team.name === newName);
  assert.ok(created);
  teamIds.push(created.id);
  await expect(page.getByTestId(`team-members-${created.id}`)).toContainText(`${displayName} (you)`);
  assert.deepEqual((await api("GET", "/api/auth/me")).teamIds, [first.id, second.id, created.id]);

  // My teams is a union, with shared projects rendered only once.
  for (const [index, ids] of [[first.id], [second.id], [first.id, second.id]].entries()) {
    const project = await api("POST", "/api/projects", { name: `Roster project ${suffix} ${index}`, teamIds: ids });
    projectIds.push(project.id);
    const milestone = await api("POST", `/api/projects/${project.id}/milestones`, { name: "Roster fixture milestone" });
    const task = await api("POST", "/api/tasks", { title: `Roster task ${suffix} ${index}`, projectId: project.id, milestoneId: milestone.id, assigneeIds: [userId], sprintId: null });
    taskIds.push(task.id);
  }
  await page.goto("/tasks");
  await page.getByTestId("select-sprint-filter").click();
  await page.getByRole("option", { name: "All sprints", exact: true }).click();
  await page.getByTestId("input-task-search").fill(`Roster task ${suffix}`);
  await expect(page.getByTestId("select-team-scope")).toContainText("My teams");
  for (const id of taskIds) await expect(page.getByTestId(`card-task-${id}`)).toHaveCount(1);
  await api("PATCH", "/api/teams/membership", { teamId: first.id, action: "leave" });
  await page.reload();
  await page.getByTestId("select-sprint-filter").click();
  await page.getByRole("option", { name: "All sprints", exact: true }).click();
  await page.getByTestId("input-task-search").fill(`Roster task ${suffix}`);
  await expect(page.getByTestId(`card-task-${taskIds[0]}`)).toHaveCount(0);
  for (const id of taskIds.slice(1)) await expect(page.getByTestId(`card-task-${id}`)).toHaveCount(1);
  await page.getByTestId("select-team-scope").click();
  await page.getByRole("option", { name: "All teams", exact: true }).click();
  await expect(page.getByTestId(`card-task-${taskIds[0]}`)).toBeVisible();
  await page.goto("/team-overview");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByTestId(`team-members-${created.id}`)).toBeVisible();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    "Mobile page must not overflow horizontally");

  await page.route("**/api/users", route => route.fulfill({
    status: 500, contentType: "application/json", body: JSON.stringify({ message: "Test roster failure" }),
  }));
  await page.reload();
  await expect(page.getByTestId(`team-members-${created.id}`)).toContainText("Couldn’t load members.", { timeout: 20000 });
  await page.unroute("**/api/users");
  await page.getByTestId(`team-members-${created.id}`).getByRole("button", { name: "Retry" }).click();
  await expect(page.getByTestId(`team-members-${created.id}`)).toContainText(`${displayName} (you)`);
  assert.deepEqual(errors, []);
  console.log("Multi-team rosters, additive creation/join, targeted leaving, persistence, union task filters, unrestricted reads, mobile layout, and error recovery passed.");
} finally {
  // Include any team created before a test failure so cleanup remains complete.
  const remaining = await pool.query("SELECT id FROM teams WHERE name = ANY($1::text[])",
    [[`Roster A ${suffix}`, `Roster B ${suffix}`, `Roster C ${suffix}`]]);
  const cleanupIds = [...new Set([...teamIds, ...remaining.rows.map(row => row.id)])];
  if (taskIds.length) {
    await pool.query("DELETE FROM task_assignees WHERE task_id=ANY($1::int[])", [taskIds]);
    await pool.query("DELETE FROM task_comments WHERE task_id=ANY($1::int[])", [taskIds]);
    await pool.query("DELETE FROM task_activity WHERE task_id=ANY($1::int[])", [taskIds]);
    await pool.query("DELETE FROM tasks WHERE id=ANY($1::int[])", [taskIds]);
  }
  if (projectIds.length) {
    await pool.query("DELETE FROM milestones WHERE project_id=ANY($1::int[])", [projectIds]);
    await pool.query("DELETE FROM projects WHERE id=ANY($1::int[])", [projectIds]);
  }
  if (userId) {
    await pool.query("DELETE FROM session WHERE sess->'passport'->>'user' = $1 OR sess->'passport'->'user'->>'id'=$1", [String(userId)]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
  }
  if (cleanupIds.length) await pool.query("DELETE FROM teams WHERE id = ANY($1::int[])", [cleanupIds]);
  await browser.close();
  await pool.end();
}