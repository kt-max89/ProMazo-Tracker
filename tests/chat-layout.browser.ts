// Deterministic presentation coverage with real login and saved history.
// Only model output is simulated; no paid model calls or application auth bypass.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import bcrypt from "bcrypt";
import { pool } from "../server/db";

if (!process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DEPLOYMENT === "1") throw Error("Development preview only");
const browser = await chromium.launch({
  executablePath: existsSync("/repl/tools/bin/chromium") ? "/repl/tools/bin/chromium" : undefined,
  args: ["--no-sandbox"],
});
const context = await browser.newContext({ baseURL: `https://${process.env.REPLIT_DEV_DOMAIN}` });
const page = await context.newPage();
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
const table = "| # | Title | Status | Project | Milestone | Due Date | Size |\n|---|---|---|---|---|---|---|\n| [#39](/tasks/39) | Make the app generally more awesome with accessible navigation and clear project summaries | Not Started | Alpha Project | Test | 2026-10-03 | S |\n| [#7](/tasks/7) | Project task | In Progress | Alpha Project | Test | — | — |";
const answer = `## Current sprint\n\n${table}\n\n**Two tasks** to review.\n\n- First item\n- Second item\n\n\`\`\`text\n${"long-code-".repeat(70)}\n\`\`\`\n\n${"A long answer wraps naturally. ".repeat(40)}`;
let userId: number | undefined;
try {
  const email = `layout-${randomUUID()}@example.test`, password = randomUUID();
  userId = (await pool.query("INSERT INTO users(email,password_hash,display_name) VALUES($1,$2,$3) RETURNING id",
    [email, await bcrypt.hash(password, 4), "Layout Test"])).rows[0].id;
  assert.equal((await context.request.post("/api/auth/login", { data: { email, password } })).status(), 200);
  const session = await (await context.request.post("/api/chat-sessions", { data: { title: "Layout fixture" } })).json();
  await pool.query("INSERT INTO chat_messages(session_id,role,content) VALUES($1,'user',$2),($1,'assistant',$3)",
    [session.id, "Show my tasks", answer]);
  await pool.query("INSERT INTO chat_messages(session_id,role,content) VALUES($1,'assistant','Ready.')", [session.id]);
  // A controlled stream exposes the actual thinking, route, citation and token UI.
  await page.addInitScript(({ answer }) => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      if (args[0] !== "/api/chat") return original(...args);
      return new Response(new ReadableStream({
        start(controller) {
          const encoder = new TextEncoder();
          controller.enqueue(encoder.encode('data: {"type":"route","data":"SEE_TASKS"}\n\n'));
          setTimeout(() => {
            for (const event of [
              { type: "token", data: answer },
              { type: "citations", data: [{ documentId: 1, documentTitle: "Sprint notes", chunkId: 1, chunkText: "Relevant context", similarity: 0.95 }] },
              { type: "done" },
            ]) controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
            controller.close();
          }, 1500);
        },
      }), { headers: { "Content-Type": "text/event-stream" } });
    };
  }, { answer });
  mkdirSync("generated-artifacts/chat-layout", { recursive: true });
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/?session=${session.id}`);
    await expect(page.getByTestId("text-assistant-message-1")).toBeVisible();
    await expect(page.getByTestId("text-assistant-message-2")).toHaveText("Ready.");
    if (width === 1440) {
      const sidebarWidth = (await page.getByTestId("chat-transcript").boundingBox())!.width;
      assert.ok(sidebarWidth < width - 100);
      assert.ok(Math.abs((await page.getByTestId("text-assistant-message-1").boundingBox())!.width - sidebarWidth) < 2);
    }
    if (await page.getByTestId("button-close-sidebar").isVisible()) await page.getByTestId("button-close-sidebar").click();
    const transcript = page.getByTestId("chat-transcript");
    const response = page.getByTestId("text-assistant-message-1");
    const bounds = await transcript.boundingBox();
    assert.ok(bounds);
    assert.ok(Math.abs((await response.boundingBox())!.width - bounds.width) < 2);
    assert.ok(Math.abs((await page.getByTestId("input-query").boundingBox())!.x - bounds.x) < 2);
    const styles = await response.evaluate(el => {
      const s = getComputedStyle(el.parentElement!);
      return [s.backgroundColor, s.borderTopWidth, s.paddingLeft, s.borderRadius];
    });
    assert.deepEqual(styles, ["rgba(0, 0, 0, 0)", "0px", "0px", "0px"]);
    const user = page.getByTestId("text-user-message-0");
    assert.ok(await user.evaluate(el => {
      const s = getComputedStyle(el.parentElement!);
      return s.backgroundColor !== "rgba(0, 0, 0, 0)" && parseFloat(s.borderRadius) > 0;
    }));
    assert.ok(Math.abs((await user.boundingBox())!.x + (await user.boundingBox())!.width + 16 - (bounds.x + bounds.width)) < 2);
    const region = response.getByRole("region", { name: "Markdown table" });
    assert.equal(await region.locator("th").count(), 7);
    for (const selector of ["th:nth-child(5)", "th:nth-child(7)", "td:first-child a"]) {
      assert.ok(await region.locator(selector).first().evaluate(el => {
        const r = document.createRange(); r.selectNodeContents(el);
        return r.getClientRects().length === 1;
      }), `${width}px: ${selector} must stay on one line`);
    }
    assert.ok(await region.evaluate(el => el.scrollWidth >= el.clientWidth));
    if (width <= 390) {
      assert.ok(await region.evaluate(el => el.scrollWidth > el.clientWidth));
      await region.evaluate(el => { el.scrollLeft = el.scrollWidth; });
      assert.ok(await region.evaluate(el => el.scrollLeft > 0));
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await expect(page.getByTestId("button-send")).toBeInViewport();
    await region.evaluate(el => { el.scrollLeft = 0; el.scrollIntoView({ block: "start" }); });
    await page.screenshot({ path: `generated-artifacts/chat-layout/${width}.png` });
  }
  await page.goto("/");
  const input = page.getByTestId("input-query");
  await input.fill("A new response");
  await input.press("Enter");
  await expect(page.getByText("Thinking...", { exact: true })).toBeVisible();
  await expect(page.getByTestId("tool-indicator-1")).toContainText("Searching tasks");
  await expect(input).toBeDisabled();
  await expect(page.getByTestId("text-assistant-message-1")).toContainText("Current sprint");
  await expect(page.getByTestId("citation-1-0")).toHaveAttribute("title", "Relevant context");
  await expect(input).toBeEnabled();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(errors, []);
  console.log("PASS: saved/new answers, desktop/tablet/phone widths, table scrolling, headers/IDs, user bubbles, composer alignment, thinking/tools/citations, no page overflow.");
} finally {
  await context.request.post("/api/auth/logout").catch(() => {});
  await browser.close();
  if (userId !== undefined) {
    await pool.query("DELETE FROM chat_messages WHERE session_id IN (SELECT id FROM chat_sessions WHERE user_id=$1)", [userId]);
    await pool.query("DELETE FROM chat_sessions WHERE user_id=$1", [userId]);
    await pool.query("DELETE FROM presence_leases WHERE user_id=$1", [userId]);
    await pool.query("DELETE FROM users WHERE id=$1", [userId]);
  }
  await pool.end();
}
