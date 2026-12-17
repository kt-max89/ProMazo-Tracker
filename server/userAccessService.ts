import { randomInt } from "node:crypto";
import bcrypt from "bcrypt";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { trackerSettingsTable, usersTable, userTeamsTable } from "./schema";
import type { ManagedUser, UserAccessAction } from "@shared/schema";

const TEMP_PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export function generateTemporaryPassword(): string {
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let group = "";
    for (let i = 0; i < 4; i++) {
      group += TEMP_PASSWORD_ALPHABET[randomInt(TEMP_PASSWORD_ALPHABET.length)];
    }
    groups.push(group);
  }
  return groups.join("-");
}

// Every role/status change and initial reconciliation share this lock.
// Rechecking the actor inside it prevents a demoted admin from winning a race.
const ACCESS_LOCK = 820021;
const safeFields = {
  id: usersTable.id,
  email: usersTable.email,
  displayName: usersTable.displayName,
  role: usersTable.role,
  teamId: usersTable.teamId,
  isActive: usersTable.isActive,
};

export class UserAccessError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function listManagedUsers(): Promise<ManagedUser[]> {
  const users = await db.select(safeFields).from(usersTable)
    .orderBy(asc(usersTable.displayName), asc(usersTable.id));
  const links = await db.select().from(userTeamsTable);
  return users.map(user => ({ ...user, role: user.role as ManagedUser["role"],
    teamIds: Array.from(new Set([...links.filter(link => link.userId === user.id).map(link => link.teamId), ...(user.teamId == null ? [] : [user.teamId])])).sort((a,b) => a-b),
  }));
}

export async function changeUserAccess(
  actorId: number,
  targetId: number,
  action: UserAccessAction,
): Promise<ManagedUser> {
  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${ACCESS_LOCK})`);
    const [actor] = await tx.select(safeFields).from(usersTable).where(eq(usersTable.id, actorId));
    if (!actor?.isActive || actor.role !== "admin") {
      throw new UserAccessError(403, "Active admin access required");
    }
    const [target] = await tx.select(safeFields).from(usersTable).where(eq(usersTable.id, targetId));
    if (!target) throw new UserAccessError(404, "User not found");

    if (target.role === "admin" && target.isActive && (action === "demote" || action === "deactivate")) {
      const activeAdmins = await tx.select({ id: usersTable.id }).from(usersTable)
        .where(sql`${usersTable.role} = 'admin' AND ${usersTable.isActive} = true`);
      if (activeAdmins.length <= 1) {
        throw new UserAccessError(409, "The last active admin cannot be demoted or deactivated. Promote another active user first.");
      }
    }

    const changes = action === "promote" ? { role: "admin" }
      : action === "demote" ? { role: "user" }
      : action === "reactivate" ? { isActive: true }
      : { isActive: false, authVersion: sql`${usersTable.authVersion} + 1` };
    const [updated] = await tx.update(usersTable).set(changes)
      .where(eq(usersTable.id, targetId)).returning(safeFields);
    if (action === "deactivate") {
      await tx.execute(sql`UPDATE mcp_connections SET revoked_at=now() WHERE user_id=${targetId} AND revoked_at IS NULL`);
      await tx.execute(sql`DELETE FROM mcp_presence WHERE user_id=${targetId}`);
      // Remove stored sessions, including pre-versioned Passport sessions.
      await tx.execute(sql`
        DELETE FROM session
        WHERE sess->'passport'->>'user' = ${String(targetId)}
           OR sess->'passport'->'user'->>'id' = ${String(targetId)}
      `);
    }
    const links = await tx.select().from(userTeamsTable).where(eq(userTeamsTable.userId, targetId));
    return { ...updated, teamIds: Array.from(new Set([...links.map(link => link.teamId), ...(updated.teamId == null ? [] : [updated.teamId])])).sort((a,b) => a-b) } as ManagedUser;
  });
}

export async function adminResetUserPassword(
  actorId: number,
  targetId: number,
  preserveSessionId?: string,
): Promise<{ user: ManagedUser; authVersion: number; temporaryPassword: string }> {
  // Generate and hash before taking the advisory lock so bcrypt CPU work does not block other access updates.
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);

  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${ACCESS_LOCK})`);
    const [actor] = await tx.select(safeFields).from(usersTable).where(eq(usersTable.id, actorId));
    if (!actor?.isActive || actor.role !== "admin") {
      throw new UserAccessError(403, "Active admin access required");
    }
    const [target] = await tx.select(safeFields).from(usersTable).where(eq(usersTable.id, targetId));
    if (!target) throw new UserAccessError(404, "User not found");
    if (!target.isActive) {
      throw new UserAccessError(409, "Inactive accounts cannot have their password reset. Reactivate the account first.");
    }

    const [updated] = await tx.update(usersTable)
      .set({ passwordHash, authVersion: sql`${usersTable.authVersion} + 1` })
      .where(sql`${usersTable.id} = ${targetId} AND ${usersTable.isActive} = true`)
      .returning({ ...safeFields, authVersion: usersTable.authVersion });
    if (!updated) {
      throw new UserAccessError(409, "Account status changed. Refresh and try again.");
    }

    await tx.execute(sql`UPDATE mcp_connections SET revoked_at=now() WHERE user_id=${targetId} AND revoked_at IS NULL`);
    await tx.execute(sql`DELETE FROM mcp_presence WHERE user_id=${targetId}`);
    if (preserveSessionId) {
      await tx.execute(sql`
        DELETE FROM session
        WHERE sid <> ${preserveSessionId}
          AND (sess->'passport'->>'user' = ${String(targetId)}
            OR sess->'passport'->'user'->>'id' = ${String(targetId)})
      `);
    } else {
      await tx.execute(sql`
        DELETE FROM session
        WHERE sess->'passport'->>'user' = ${String(targetId)}
           OR sess->'passport'->'user'->>'id' = ${String(targetId)}
      `);
    }

    const links = await tx.select().from(userTeamsTable).where(eq(userTeamsTable.userId, targetId));
    const { authVersion, ...safeUser } = updated;
    return {
      user: {
        ...safeUser,
        role: safeUser.role as ManagedUser["role"],
        teamIds: Array.from(new Set([...links.map(link => link.teamId), ...(safeUser.teamId == null ? [] : [safeUser.teamId])])).sort((a, b) => a - b),
      },
      authVersion,
      temporaryPassword,
    };
  });
}

/**
 * One-time data-only reconciliation. Schema application is handled by the
 * development schema flow / Publish, never by new startup DDL.
 */
export async function initializeInitialAdminAccess(): Promise<void> {
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) {
    console.warn("[user-access] Initial admin setup not configured; existing roles preserved.");
    return;
  }
  await db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${ACCESS_LOCK})`);
    const [settings] = await tx.select({ configured: trackerSettingsTable.initialAdminConfigured })
      .from(trackerSettingsTable).where(eq(trackerSettingsTable.id, 1));
    if (settings?.configured) return;
    if (!settings) throw new Error("Initial admin setup requires tracker settings.");
    const candidates = await tx.select({ id: usersTable.id }).from(usersTable)
      .where(sql`lower(${usersTable.email}) = ${email}`);
    if (candidates.length !== 1) {
      throw new Error("Initial admin account is missing or ambiguous; no accounts were changed.");
    }
    const designatedId = candidates[0].id;
    await tx.update(usersTable).set({
      role: sql`CASE WHEN ${usersTable.id} = ${designatedId} THEN 'admin' ELSE 'user' END`,
    });
    await tx.update(usersTable).set({ isActive: true }).where(eq(usersTable.id, designatedId));
    await tx.update(trackerSettingsTable).set({ initialAdminConfigured: true })
      .where(eq(trackerSettingsTable.id, 1));
    console.log("[user-access] Initial admin reconciliation completed; accounts and work preserved.");
  });
}