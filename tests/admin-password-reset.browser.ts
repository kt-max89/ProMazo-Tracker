import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import bcrypt from "bcrypt";
import { pool } from "../server/db";

if (!process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DEPLOYMENT === "1") {
  throw new Error("Development preview only");
}

const baseURL = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const suffix = randomUUID().slice(0, 8);
const password = `Disposable-${randomUUID()}`;
const ids: number[] = [];

const browser = await chromium.launch({
  executablePath: existsSync("/repl/tools/bin/chromium") ? "/repl/tools/bin/chromium" : undefined,
  args: ["--no-sandbox"],
});

const adminContext = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 } });
const memberContext = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 } });
const adminPage = await adminContext.newPage();
const memberPage = await memberContext.newPage();
const errors: string[] = [];
adminPage.on("pageerror", error => errors.push(error.message));
memberPage.on("pageerror", error => errors.push(error.message));

try {
  const hash = await bcrypt.hash(password, 4);
  const adminEmail = `pwreset-admin-${suffix}@example.test`;
  const memberEmail = `pwreset-member-${suffix}@example.test`;
  const inactiveEmail = `pwreset-inactive-${suffix}@example.test`;

  const rows = await pool.query<{ id: number }>(
    `INSERT INTO users(email, password_hash, display_name, role, is_active)
     VALUES ($1, $4, $5, 'admin', true),
            ($2, $4, $6, 'user', true),
            ($3, $4, $7, 'user', false)
     RETURNING id`,
    [
      adminEmail,
      memberEmail,
      inactiveEmail,
      hash,
      `Reset Admin ${suffix}`,
      `Reset Member ${suffix}`,
      `Reset Inactive ${suffix}`,
    ],
  );
  ids.push(...rows.rows.map(r => r.id));
  const [_adminId, memberId, inactiveId] = ids;

  // Sign in both admin and member.
  assert.equal((await adminContext.request.post("/api/auth/login", { data: { email: adminEmail, password } })).status(), 200);
  assert.equal((await memberContext.request.post("/api/auth/login", { data: { email: memberEmail, password } })).status(), 200);
  assert.equal((await memberContext.request.get("/api/auth/me")).status(), 200);

  await adminPage.goto("/admin");
  await expect(adminPage.getByRole("heading", { name: "User management" })).toBeVisible();

  // Inactive user's Reset password button is disabled.
  await expect(adminPage.getByTestId(`button-reset-password-${inactiveId}`)).toBeDisabled();

  // Clicking Reset password opens confirmation dialog; cancelling does not change password.
  await adminPage.getByTestId(`button-reset-password-${memberId}`).click();
  await expect(adminPage.getByTestId("dialog-confirm-reset-password")).toBeVisible();
  await adminPage.getByTestId("button-cancel-reset-password").click();
  await expect(adminPage.getByTestId("dialog-confirm-reset-password")).toHaveCount(0);
  assert.equal((await memberContext.request.get("/api/auth/me")).status(), 200);

  // Confirm reset -> displays one-time temporary password.
  await adminPage.getByTestId(`button-reset-password-${memberId}`).click();
  await adminPage.getByTestId("button-confirm-reset-password").click();
  await expect(adminPage.getByTestId("dialog-temporary-password")).toBeVisible();
  const tempPassword = await adminPage.getByTestId("input-temporary-password").inputValue();
  assert.ok(tempPassword.length >= 16, "temporary password is shown");

  // Mobile layout check while dialog is open and after closing.
  await adminPage.setViewportSize({ width: 402, height: 874 });
  assert.ok(await adminPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await adminPage.getByTestId("button-close-temporary-password").click();
  await expect(adminPage.getByTestId("dialog-temporary-password")).toHaveCount(0);
  assert.ok(await adminPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  // Member's prior session is invalidated, and member can sign in with the temporary password.
  assert.equal((await memberContext.request.get("/api/auth/me")).status(), 401);
  await memberPage.goto("/auth");
  await memberPage.getByTestId("input-email").fill(memberEmail);
  await memberPage.getByTestId("input-password").fill(tempPassword);
  await memberPage.getByTestId("button-submit-auth").click();
  await expect(memberPage.getByTestId("auth-page")).toHaveCount(0);
  assert.equal((await memberContext.request.get("/api/auth/me")).status(), 200);

  assert.deepEqual(errors, []);
  console.log("Admin temporary password reset confirmation, copyable one-time display, session revocation, sign-in, inactive guard, and mobile layout passed.");
} finally {
  await adminContext.close();
  await memberContext.close();
  await browser.close();
  if (ids.length) {
    await pool.query(`DELETE FROM session WHERE
      (sess->'passport'->'user'->>'id') = ANY($1::text[]) OR
      (sess->'passport'->>'user') = ANY($1::text[])`, [ids.map(String)]);
    await pool.query("DELETE FROM users WHERE id = ANY($1::int[])", [ids]);
  }
  await pool.end();
}
