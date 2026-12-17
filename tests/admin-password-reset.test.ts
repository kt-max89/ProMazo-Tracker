import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import express from "express";
import passport from "passport";
import bcrypt from "bcrypt";
import { request as playwrightRequest } from "@playwright/test";
import { setupAuth } from "../server/auth";
import { registerPasswordRoutes } from "../server/passwordRoutes";
import { generateTemporaryPassword, changeUserAccess } from "../server/userAccessService";
import { pool } from "../server/db";

test("generateTemporaryPassword produces high-entropy unambiguous grouped passwords within limits", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const pw = generateTemporaryPassword();
    assert.match(pw, /^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$/);
    assert.ok(pw.length >= 8 && Buffer.byteLength(pw, "utf8") <= 72);
    assert.ok(!seen.has(pw));
    seen.add(pw);
  }
});

test("admin password reset enforces auth, CSRF, active status, session/MCP revocation, and login with temp password", {
  skip: !process.env.DATABASE_URL,
  timeout: 60_000,
}, async () => {
  const suffix = randomUUID().slice(0, 8);
  const initialPassword = `Initial-${randomUUID()}`;
  const hash = await bcrypt.hash(initialPassword, 4);
  const ids: number[] = [];
  const connectionIds: string[] = [];

  const app = express();
  app.use(express.json());
  setupAuth(app);
  app.post("/api/auth/login", passport.authenticate("local"), (req, res) => {
    const { passwordHash: _, authVersion: _v, ...safeUser } = req.user!;
    res.json(safeUser);
  });
  app.get("/api/auth/me", (req, res) => {
    if (!req.isAuthenticated()) return res.status(401).json({ message: "Not authenticated" });
    const { passwordHash: _, authVersion: _v, ...safeUser } = req.user!;
    res.json(safeUser);
  });
  registerPasswordRoutes(app);

  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const baseURL = `http://127.0.0.1:${(server.address() as any).port}`;

  const anon = await playwrightRequest.newContext({ baseURL });
  const adminCtx = await playwrightRequest.newContext({ baseURL });
  const adminSecondCtx = await playwrightRequest.newContext({ baseURL });
  const memberCtx = await playwrightRequest.newContext({ baseURL });

  try {
    const adminEmail = `reset-admin-${suffix}@example.test`;
    const memberEmail = `reset-member-${suffix}@example.test`;
    const inactiveEmail = `reset-inactive-${suffix}@example.test`;

    const inserted = await pool.query<{ id: number }>(
      `INSERT INTO users(email, password_hash, display_name, role, is_active)
       VALUES ($1, $4, 'Reset Admin', 'admin', true),
              ($2, $4, 'Reset Member', 'user', true),
              ($3, $4, 'Reset Inactive', 'user', false)
       RETURNING id`,
      [adminEmail, memberEmail, inactiveEmail, hash],
    );
    const [adminId, memberId, inactiveId] = inserted.rows.map(r => r.id);
    ids.push(adminId, memberId, inactiveId);

    // Seed an active MCP connection and presence lease for both member and admin.
    const memberConnId = randomUUID();
    const adminConnId = randomUUID();
    connectionIds.push(memberConnId, adminConnId);
    await pool.query(
      `INSERT INTO mcp_connections(id, user_id, auth_version, client_id, client_name, scopes)
       VALUES ($1, $2, 0, 'client-1', 'Test Client', '["tracker:read"]'::jsonb),
              ($3, $4, 0, 'client-2', 'Test Client', '["tracker:read"]'::jsonb)`,
      [memberConnId, memberId, adminConnId, adminId],
    );
    await pool.query(
      `INSERT INTO mcp_presence(operation_id, connection_id, user_id, active, expires_at)
       VALUES ($1, $2, $3, 1, now() + interval '30 seconds'),
              ($4, $5, $6, 1, now() + interval '30 seconds')`,
      [randomUUID(), memberConnId, memberId, randomUUID(), adminConnId, adminId],
    );

    // Unauthenticated rejected.
    assert.equal((await anon.post(`/api/admin/users/${memberId}/reset-password`, {
      headers: { "X-Admin-Password-Reset": "1" },
      data: {},
    })).status(), 403);

    // Log in all contexts.
    assert.equal((await adminCtx.post("/api/auth/login", { data: { email: adminEmail, password: initialPassword } })).status(), 200);
    assert.equal((await adminSecondCtx.post("/api/auth/login", { data: { email: adminEmail, password: initialPassword } })).status(), 200);
    assert.equal((await memberCtx.post("/api/auth/login", { data: { email: memberEmail, password: initialPassword } })).status(), 200);

    // Non-admin rejected.
    assert.equal((await memberCtx.post(`/api/admin/users/${memberId}/reset-password`, {
      headers: { "X-Admin-Password-Reset": "1" },
      data: {},
    })).status(), 403);

    // Missing CSRF header or cross-site rejected.
    assert.equal((await adminCtx.post(`/api/admin/users/${memberId}/reset-password`, { data: {} })).status(), 403);
    assert.equal((await adminCtx.post(`/api/admin/users/${memberId}/reset-password`, {
      headers: { "X-Admin-Password-Reset": "1", "sec-fetch-site": "cross-site" },
      data: {},
    })).status(), 403);

    // Invalid ID / missing user / inactive user.
    assert.equal((await adminCtx.post("/api/admin/users/0/reset-password", {
      headers: { "X-Admin-Password-Reset": "1" },
      data: {},
    })).status(), 400);
    assert.equal((await adminCtx.post("/api/admin/users/99999999/reset-password", {
      headers: { "X-Admin-Password-Reset": "1" },
      data: {},
    })).status(), 404);
    assert.equal((await adminCtx.post(`/api/admin/users/${inactiveId}/reset-password`, {
      headers: { "X-Admin-Password-Reset": "1" },
      data: {},
    })).status(), 409);

    // Reset member password.
    const resetRes = await adminCtx.post(`/api/admin/users/${memberId}/reset-password`, {
      headers: { "X-Admin-Password-Reset": "1" },
      data: {},
    });
    assert.equal(resetRes.status(), 200);
    assert.equal(resetRes.headers()["cache-control"], "no-store");
    const resetBody = await resetRes.json();
    assert.equal(resetBody.user.id, memberId);
    assert.equal(typeof resetBody.temporaryPassword, "string");
    assert.ok(resetBody.temporaryPassword.length >= 16);

    // Member's existing session is immediately invalidated.
    assert.equal((await memberCtx.get("/api/auth/me")).status(), 401);

    // Member's MCP connection is revoked and presence cleared.
    const memberConn = await pool.query("SELECT revoked_at FROM mcp_connections WHERE id=$1", [memberConnId]);
    assert.ok(memberConn.rows[0].revoked_at !== null);
    const memberPresence = await pool.query("SELECT 1 FROM mcp_presence WHERE user_id=$1", [memberId]);
    assert.equal(memberPresence.rowCount, 0);

    // Old password fails; temporary password succeeds; member can change password afterward.
    assert.equal((await memberCtx.post("/api/auth/login", { data: { email: memberEmail, password: initialPassword } })).status(), 401);
    assert.equal((await memberCtx.post("/api/auth/login", { data: { email: memberEmail, password: resetBody.temporaryPassword } })).status(), 200);
    const selfChange = await memberCtx.post("/api/auth/password", {
      headers: { "X-Password-Change": "1" },
      data: { currentPassword: resetBody.temporaryPassword, newPassword: `Chosen-${randomUUID()}` },
    });
    assert.equal(selfChange.status(), 200);

    // Self-reset by admin keeps current session alive while invalidating other sessions & MCP.
    const selfReset = await adminCtx.post(`/api/admin/users/${adminId}/reset-password`, {
      headers: { "X-Admin-Password-Reset": "1" },
      data: {},
    });
    assert.equal(selfReset.status(), 200);
    const selfResetBody = await selfReset.json();
    assert.equal((await adminCtx.get("/api/auth/me")).status(), 200);
    assert.equal((await adminSecondCtx.get("/api/auth/me")).status(), 401);
    const adminConn = await pool.query("SELECT revoked_at FROM mcp_connections WHERE id=$1", [adminConnId]);
    assert.ok(adminConn.rows[0].revoked_at !== null);
    assert.equal((await adminSecondCtx.post("/api/auth/login", { data: { email: adminEmail, password: selfResetBody.temporaryPassword } })).status(), 200);

    // Deactivating member still works and prevents subsequent resets.
    await changeUserAccess(adminId, memberId, "deactivate");
    assert.equal((await adminCtx.post(`/api/admin/users/${memberId}/reset-password`, {
      headers: { "X-Admin-Password-Reset": "1" },
      data: {},
    })).status(), 409);
  } finally {
    await anon.dispose();
    await adminCtx.dispose();
    await adminSecondCtx.dispose();
    await memberCtx.dispose();
    await new Promise<void>(resolve => server.close(() => resolve()));
    if (connectionIds.length) {
      await pool.query("DELETE FROM mcp_presence WHERE connection_id = ANY($1::text[])", [connectionIds]);
      await pool.query("DELETE FROM mcp_connections WHERE id = ANY($1::text[])", [connectionIds]);
    }
    if (ids.length) {
      await pool.query(`DELETE FROM session WHERE
        (sess->'passport'->'user'->>'id') = ANY($1::text[]) OR
        (sess->'passport'->>'user') = ANY($1::text[])`, [ids.map(String)]);
      await pool.query("DELETE FROM users WHERE id = ANY($1::int[])", [ids]);
    }
    await pool.end();
  }
});
