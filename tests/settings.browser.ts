import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import bcrypt from "bcrypt";
import { pool } from "../server/db";

if (!process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DEPLOYMENT === "1") throw Error("Development preview only");
const baseURL = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const browser = await chromium.launch({ executablePath: existsSync("/repl/tools/bin/chromium") ? "/repl/tools/bin/chromium" : undefined, args: ["--no-sandbox"] });
const ids: number[] = [];
const errors: string[] = [];
try {
  const anonymous = await browser.newContext({ baseURL });
  const signedOut = await anonymous.newPage();
  for (const path of ["/settings", "/admin", "/connections?operation=test#setup=test", "/mcp/consent?request=test"]) {
    await signedOut.goto(path);
    await expect(signedOut.getByTestId("input-email")).toBeVisible();
    await expect(signedOut.getByRole("heading", { name: "Settings", exact: true })).toHaveCount(0);
  }
  assert.equal((await anonymous.request.get("/api/mcp/connections")).status(), 401);
  assert.equal((await anonymous.request.post("/api/auth/password", { data: {} })).status(), 401);
  await anonymous.close();
  for (const role of ["user", "admin"]) {
    const email = `settings-${randomUUID()}@example.test`, password = randomUUID();
    const { rows } = await pool.query("INSERT INTO users(email,password_hash,display_name,role) VALUES($1,$2,$3,$4) RETURNING id",
      [email, await bcrypt.hash(password, 4), `Settings ${role}`, role]);
    ids.push(rows[0].id);
    const context = await browser.newContext({ baseURL });
    await context.addInitScript(() => {
      const Original = window.EventSource;
      (window as any).liveChecks = { ready: 0, changes: 0 };
      window.EventSource = class extends Original {
        constructor(url: string | URL, options?: EventSourceInit) {
          super(url, options);
          this.addEventListener("ready", () => (window as any).liveChecks.ready++);
          this.addEventListener("change", () => (window as any).liveChecks.changes++);
        }
      };
    });
    assert.equal((await context.request.post("/api/auth/login", { data: { email, password } })).status(), 200);
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/settings");
      // The preview proxy's banner can cover fixed app controls on phones.
      await page.addStyleTag({ content: "#replit-dev-banner { display: none !important; }" });
      await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
      await expect(page.locator('main a[href="/admin"]')).toHaveCount(role === "admin" ? 1 : 0);
      if (width < 768) await page.getByRole("button", { name: "Open sidebar", exact: true }).click();
      await expect(page.getByTestId("link-sidebar-settings")).toHaveAttribute("aria-current", "page");
      await expect(page.locator('aside a[href="/connections"]')).toHaveCount(0);
      await page.getByTestId("link-sidebar-settings").click();
      if (width < 768) await page.getByTestId("button-close-sidebar").click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      mkdirSync("generated-artifacts", { recursive: true });
      await page.screenshot({ path: `generated-artifacts/settings-${role}-${width}.png`, fullPage: true });
      await page.getByTestId("link-settings-connections").click();
      await expect(page.getByRole("heading", { name: "Personal connections" })).toBeVisible();
      await page.getByRole("link", { name: "Back to Settings", exact: true }).click();
      await expect(page).toHaveURL(`${baseURL}/settings`);
      if (role === "admin") {
        await page.locator('main a[href="/admin"]').click();
        await expect(page.getByRole("heading", { name: "Administrative settings", exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Back to Settings" }).click();
        await expect(page).toHaveURL(`${baseURL}/settings`);
      } else {
        await page.goto("/admin");
        await expect(page.getByRole("heading", { name: "404 Page Not Found" })).toBeVisible();
        await expect(page.getByTestId("admin-page")).toHaveCount(0);
      }
    }
    assert.equal((await context.request.get("/api/admin/users")).status(), role === "admin" ? 200 : 403);
    const otherSession = await browser.newContext({ baseURL });
    assert.equal((await otherSession.request.post("/api/auth/login", { data: { email, password } })).status(), 200);
    const newPassword = randomUUID();
    assert.equal((await context.request.post("/api/auth/password", { data: { currentPassword: password, newPassword } })).status(), 403);
    assert.equal((await context.request.post("/api/auth/password", {
      headers: { "X-Password-Change": "1" }, data: { currentPassword: password, newPassword: "short" },
    })).status(), 400);
    assert.equal((await context.request.post("/api/auth/password", {
      headers: { "X-Password-Change": "1" }, data: { currentPassword: password, newPassword: "🙂".repeat(19) },
    })).status(), 400);
    await page.goto("/settings");
    await page.getByRole("button", { name: "Reset password", exact: true }).click();
    await page.getByLabel("Current password", { exact: true }).fill("incorrect-password");
    await page.getByLabel("New password", { exact: true }).fill(newPassword);
    await page.getByLabel("Confirm new password", { exact: true }).fill("mismatch");
    await page.getByRole("button", { name: "Update password", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText("The new passwords do not match.");
    await page.getByLabel("Confirm new password", { exact: true }).fill(newPassword);
    await page.getByRole("button", { name: "Update password", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText("Your current password is incorrect.");
    await page.getByLabel("Current password", { exact: true }).fill(password);
    await expect.poll(() => page.evaluate(() => (window as any).liveChecks.ready)).toBeGreaterThan(0);
    const readyBefore = await page.evaluate(() => (window as any).liveChecks.ready);
    await page.getByRole("button", { name: "Update password", exact: true }).click();
    await expect(page.getByTestId("input-current-password")).toHaveCount(0);
    await expect(page.getByText("Password updated", { exact: true })).toBeVisible();
    assert.equal((await context.request.get("/api/auth/me")).status(), 200);
    await expect.poll(() => page.evaluate(() => (window as any).liveChecks.ready)).toBeGreaterThan(readyBefore);
    const changesBefore = await page.evaluate(() => (window as any).liveChecks.changes);
    await pool.query(`WITH changed AS (
      INSERT INTO live_revisions(domain,revision) VALUES('users',1)
      ON CONFLICT(domain) DO UPDATE SET revision=live_revisions.revision+1 RETURNING domain)
      SELECT pg_notify('tracker_live',domain) FROM changed`);
    await expect.poll(() => page.evaluate(() => (window as any).liveChecks.changes), { timeout: 10000 }).toBeGreaterThan(changesBefore);
    assert.equal((await otherSession.request.get("/api/auth/me")).status(), 401);
    assert.equal((await otherSession.request.post("/api/auth/login", { data: { email, password } })).status(), 401);
    assert.equal((await otherSession.request.post("/api/auth/login", { data: { email, password: newPassword } })).status(), 200);
    await page.getByRole("button", { name: "Reset password", exact: true }).click();
    await expect(page.getByLabel("Current password", { exact: true })).toHaveValue("");
    await page.getByLabel("Current password", { exact: true }).fill("cancelled-draft");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("button", { name: "Reset password", exact: true }).click();
    await expect(page.getByLabel("Current password", { exact: true })).toHaveValue("");
    await page.screenshot({ path: `generated-artifacts/password-${role}-mobile.png`, fullPage: true });
    await otherSession.close();
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log("Settings: member/admin desktop/mobile navigation, access protection, password validation/change, old-password rejection, session invalidation and cancel passed.");
} finally {
  await browser.close();
  for (const id of ids) {
    await pool.query("DELETE FROM session WHERE sess->'passport'->'user'->>'id'=$1", [String(id)]);
    await pool.query("DELETE FROM users WHERE id=$1", [id]);
  }
  await pool.end();
}
