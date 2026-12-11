import type { Express } from "express";
import bcrypt from "bcrypt";
import { rateLimit } from "express-rate-limit";
import { pool } from "./db";
import { requireAdmin, requireAuth } from "./auth";
import { storage } from "./storage";
import { adminResetUserPassword, UserAccessError } from "./userAccessService";
import { liveCoordinator } from "./live";

export function registerPasswordRoutes(app: Express) {
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    keyGenerator: req => String(req.user!.id),
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many password attempts. Please try again in 15 minutes." },
  });

  const adminResetLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    keyGenerator: req => `admin-reset:${req.user!.id}`,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many password resets. Please try again in 15 minutes." },
  });

  app.post("/api/auth/password", requireAuth, limiter, async (req, res) => {
    // A custom header cannot be sent by cross-origin forms or simple fetches.
    // This app does not allow credentialed cross-origin CORS requests.
    if (req.get("X-Password-Change") !== "1" || !req.is("application/json") ||
        req.get("sec-fetch-site") === "cross-site") {
      return res.status(403).json({ message: "Please change your password from Settings." });
    }
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== "string" || !currentPassword || currentPassword.length > 1024 ||
        typeof newPassword !== "string" || newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 72) {
      return res.status(400).json({ message: "Use a new password with at least 8 characters and at most 72 UTF-8 bytes." });
    }
    try {
      const user = req.user!;
      if (!await bcrypt.compare(currentPassword, user.passwordHash)) {
        return res.status(400).json({ message: "Your current password is incorrect." });
      }
      if (await bcrypt.compare(newPassword, user.passwordHash)) {
        return res.status(400).json({ message: "Choose a password different from your current password." });
      }
      const hash = await bcrypt.hash(newPassword, 12);
      // Compare-and-set prevents concurrent changes or deactivation from being overwritten.
      const result = await pool.query(
        `UPDATE users SET password_hash=$1, auth_version=auth_version+1
         WHERE id=$2 AND password_hash=$3 AND auth_version=$4 AND is_active=true RETURNING id`,
        [hash, user.id, user.passwordHash, user.authVersion],
      );
      if (!result.rowCount) {
        return res.status(409).json({ message: "Your account changed. Sign in again before changing your password." });
      }
      const updated = await storage.getUser(user.id);
      if (!updated?.isActive || updated.authVersion !== user.authVersion + 1) {
        return res.status(401).json({ message: "Password updated. Please sign in again with your new password." });
      }
      // Rotate the current session; all previous auth versions, including MCP,
      // are rejected by their existing authentication checks.
      req.login(updated, error => {
        if (error) return res.status(500).json({ message: "Password updated, but sign-in could not be renewed. Please sign in with your new password." });
        req.session.save(error => {
          if (error) return res.status(500).json({ message: "Password updated. Please sign in again with your new password." });
          return res.json({ message: "Password updated. Other sessions and assistant authorizations have been invalidated." });
        });
      });
    } catch {
      return res.status(500).json({ message: "Could not update your password. Please try again." });
    }
  });

  app.post("/api/admin/users/:id/reset-password", requireAdmin, adminResetLimiter, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.get("X-Admin-Password-Reset") !== "1" || !req.is("application/json") ||
        req.get("sec-fetch-site") === "cross-site") {
      return res.status(403).json({ message: "Please reset passwords from User Management." });
    }
    const targetId = Number(req.params.id);
    if (!Number.isSafeInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ message: "A valid user is required." });
    }
    try {
      const isSelf = targetId === req.user!.id;
      const result = await adminResetUserPassword(
        req.user!.id,
        targetId,
        isSelf ? req.sessionID : undefined,
      );
      await liveCoordinator.publish("presence");

      if (isSelf) {
        const updated = await storage.getUser(targetId);
        if (updated?.isActive && updated.authVersion === result.authVersion) {
          await new Promise<void>((resolve, reject) => {
            req.login(updated, loginErr => {
              if (loginErr) return reject(loginErr);
              req.session.save(saveErr => (saveErr ? reject(saveErr) : resolve()));
            });
          });
        }
      }

      return res.json({
        user: result.user,
        temporaryPassword: result.temporaryPassword,
        message: isSelf
          ? "Temporary password generated. Your other sessions and assistant authorizations have been invalidated."
          : "Temporary password generated. Active sessions and assistant authorizations have been invalidated.",
      });
    } catch (error) {
      if (error instanceof UserAccessError) {
        return res.status(error.status).json({ message: error.message });
      }
      return res.status(500).json({ message: "Could not reset this password. Please try again." });
    }
  });
}
