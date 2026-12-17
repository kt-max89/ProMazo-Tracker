import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import bcrypt from "bcrypt";
import { chromium, expect } from "@playwright/test";
import { pool } from "../server/db";
if (!process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DEPLOYMENT === "1") throw Error("Development only");
const baseURL = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const browser = await chromium.launch({ executablePath: existsSync("/repl/tools/bin/chromium") ? "/repl/tools/bin/chromium" : undefined, args: ["--no-sandbox"] });
const context = await browser.newContext({ baseURL });
const page = await context.newPage();
page.on("response", async response => {
  if (response.url().endsWith("/api/chat")) {
    const text = await response.text().catch(() => "");
    for (const line of text.split("\n").filter(line => line.startsWith("data: "))) {
      const event = JSON.parse(line.slice(6));
      if (event.type === "error") console.log("CHAT ERROR", event.data);
    }
  }
});
const suffix = randomUUID(), password = randomUUID(), email = `models-${suffix}@example.test`;
let userId: number | undefined;
try {
  userId = (await pool.query("INSERT INTO users(email,password_hash,display_name) VALUES($1,$2,$3) RETURNING id", [email, await bcrypt.hash(password, 4), "Model Test"])).rows[0].id;
  assert.equal((await context.request.get("/api/chat-models")).status(), 401);
  assert.equal((await context.request.post("/api/auth/login", { data: { email, password } })).status(), 200);
  await page.goto("/");
  const picker = page.getByTestId("chat-model");
  await expect(picker).toBeEnabled();
  await picker.selectOption("gpt-4.1-mini");
  await page.reload();
  await expect(picker).toHaveValue("gpt-4.1-mini");
  await page.evaluate(id => localStorage.setItem(`chat-model:${id}`, "retired"), userId);
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "previous model" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(picker).toBeEnabled();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: "/tmp/chat-model-mobile.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.reload();
  for (const modelId of ["gpt-4.1-mini", "claude-sonnet-4-6"]) {
    await picker.selectOption(modelId);
    const input = page.getByTestId("input-query");
    await input.fill(`Draft a new task titled "Verify model selector ${suffix}" to check browser persistence. Search for related tasks first. Leave it unassigned, no project.`);
    await input.press("Enter");
    await expect(picker).toBeDisabled();
    await expect(page.getByTestId("proposal-modal")).toBeVisible({ timeout: 180000 });
    await page.getByTestId("button-proposal-not-yet").click();
    const session = new URL(page.url()).searchParams.get("session");
    assert.ok(session);
    await page.goto("/");
    await expect(picker).toHaveValue(modelId);
    await page.goto(`/?session=${session}`);
    await expect(picker).toHaveValue(modelId);
    await expect(input).toBeEnabled();
    const task = await context.request.post("/api/tasks", { data: { title: `Edit check ${suffix}`, sprintId: null } });
    const taskData = await task.json();
    await input.fill(`Rename existing task #${taskData.id} to "Reviewed model ${suffix}".`);
    await input.press("Enter");
    await expect(page.getByTestId("task-edit-proposal-review")).toBeVisible({ timeout: 180000 });
    console.log(modelId, "creation and edit review passed");
    assert.equal((await context.request.get(`/api/tasks/${taskData.id}`)).status(), 200);
    assert.equal((await pool.query("SELECT title FROM tasks WHERE id=$1", [taskData.id])).rows[0].title, `Edit check ${suffix}`);
    await page.goto("/");
  }
  const before = (await pool.query("SELECT count(*) FROM chat_messages WHERE session_id IN (SELECT id FROM chat_sessions WHERE user_id=$1)", [userId])).rows[0].count;
  assert.equal((await context.request.post("/api/chat", { data: { query: "hello", modelId: "invalid" } })).status(), 422);
  assert.equal((await pool.query("SELECT count(*) FROM chat_messages WHERE session_id IN (SELECT id FROM chat_sessions WHERE user_id=$1)", [userId])).rows[0].count, before);
  await page.evaluate(id => localStorage.setItem(`chat-model:${id}`, "retired"), userId);
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "previous model" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(picker).toBeEnabled();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: "/tmp/chat-model-mobile.png" });
  console.log("PASS both providers: creation/edit review, no unapproved writes, persistence, history/new navigation, invalid model, reset notice, mobile");
} finally {
  await context.request.post("/api/auth/logout");
  await browser.close();
  if (userId) {
    await pool.query("DELETE FROM task_activity WHERE task_id IN (SELECT id FROM tasks WHERE created_by=$1)", [userId]);
    await pool.query("DELETE FROM task_assignees WHERE task_id IN (SELECT id FROM tasks WHERE created_by=$1)", [userId]);
    await pool.query("DELETE FROM tasks WHERE created_by=$1", [userId]);
    await pool.query("DELETE FROM chat_messages WHERE session_id IN (SELECT id FROM chat_sessions WHERE user_id=$1)", [userId]);
    await pool.query("DELETE FROM chat_sessions WHERE user_id=$1", [userId]);
    await pool.query("DELETE FROM presence_leases WHERE user_id=$1", [userId]);
    await pool.query("DELETE FROM users WHERE id=$1", [userId]);
  }
  await pool.end();
}
