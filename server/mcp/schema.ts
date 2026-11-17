import { pgTable, text, integer, jsonb, timestamp, index, primaryKey } from "drizzle-orm/pg-core";
import { usersTable } from "../schema";

export const mcpStateTable = pgTable("mcp_state", {
  key: text("key").primaryKey(), kind: text("kind").notNull(), data: jsonb("data").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, t => [index("mcp_state_expiry_idx").on(t.expiresAt)]);
export const mcpConnectionsTable = pgTable("mcp_connections", {
  id: text("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  authVersion: integer("auth_version").notNull(), clientId: text("client_id").notNull(),
  clientName: text("client_name").notNull(), scopes: jsonb("scopes").$type<string[]>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});
export const mcpOperationsTable = pgTable("mcp_operations", {
  id: text("id").primaryKey(), connectionId: text("connection_id"),
  userId: integer("user_id"), actorName: text("actor_name").notNull(),
  clientName: text("client_name").notNull(), tool: text("tool").notNull(),
  targetId: integer("target_id"), outcome: text("outcome").notNull(),
  summary: text("summary").notNull(), startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }), durationMs: integer("duration_ms"),
}, t => [index("mcp_operations_user_time_idx").on(t.userId, t.startedAt)]);
export const mcpIdempotencyTable = pgTable("mcp_idempotency", {
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  key: text("key").notNull(), payloadHash: text("payload_hash").notNull(),
  result: jsonb("result").notNull(), operationId: text("operation_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.userId, t.key] })]);
export const mcpPresenceTable = pgTable("mcp_presence", {
  operationId: text("operation_id").primaryKey(), connectionId: text("connection_id").notNull(),
  userId: integer("user_id").notNull(), active: integer("active").notNull(),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
