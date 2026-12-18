/**
 * Drizzle ORM table definitions for all entities.
 * Imported by server/db.ts, server/storage.ts, server/taskService.ts,
 * server/projectService.ts. NOT imported by the client.
 */
import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  timestamp,
  date,
  jsonb,
  check,
  index,
  primaryKey,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { Mascot } from "@shared/mascots";
export * from "./mcp/schema";

// ─── Users ───────────────────────────────────────────────────────────────────

export const teamsTable = pgTable("teams", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  socialContract: text("social_contract").notNull().default(""),
  mascot: jsonb("mascot").$type<Mascot>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("user"),
  displayName: text("display_name").notNull(),
  teamId: integer("team_id").references(() => teamsTable.id),
  isActive: boolean("is_active").notNull().default(true),
  authVersion: integer("auth_version").notNull().default(0),
});

// Shared instruction policy, separate from the application's response contracts.
export const userTeamsTable = pgTable("user_teams", {
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  teamId: integer("team_id").notNull().references(() => teamsTable.id, { onDelete: "cascade" }),
}, table => [
  primaryKey({ columns: [table.userId, table.teamId] }),
  index("user_teams_team_idx").on(table.teamId),
]);

export const agentInstructionsTable = pgTable("agent_instructions", {
  id: integer("id").primaryKey(),
  instructions: text("instructions").notNull(),
  version: integer("version").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [check("agent_instructions_singleton", sql`${table.id} = 1`)]);

// Coalesced change counters, not a record/event history.
export const liveRevisionsTable = pgTable("live_revisions", {
  domain: text("domain").primaryKey(),
  revision: integer("revision").notNull().default(0),
});

export const presenceLeasesTable = pgTable("presence_leases", {
  sessionId: text("session_id").notNull(),
  tabId: text("tab_id").notNull(),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  authVersion: integer("auth_version").notNull(),
  page: text("page").notNull(),
  active: boolean("active").notNull(),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, table => [
  primaryKey({ columns: [table.sessionId, table.tabId] }),
  index("presence_leases_expiry_idx").on(table.expiresAt),
  index("presence_leases_user_idx").on(table.userId),
]);

// ─── Documents & chunks ──────────────────────────────────────────────────────

export const documentsTable = pgTable("documents", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  filename: text("filename").notNull(),
  adminOnly: boolean("admin_only").notNull().default(false),
  allowedUsers: jsonb("allowed_users").$type<string[]>().notNull().default([]),
  allowedDomain: text("allowed_domain"),
  chunkCount: integer("chunk_count").notNull().default(0),
  uploadedBy: integer("uploaded_by")
    .notNull()
    .references(() => usersTable.id),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const chunksTable = pgTable("chunks", {
  id: serial("id").primaryKey(),
  documentId: integer("document_id")
    .notNull()
    .references(() => documentsTable.id),
  chunkIndex: integer("chunk_index").notNull(),
  chunkText: text("chunk_text").notNull(),
  chunkHash: text("chunk_hash").notNull(),
  // Stored as JSONB (float array); JS-side cosine similarity — no pgvector needed.
  embedding: jsonb("embedding").$type<number[] | null>(),
});

// ─── Citations ───────────────────────────────────────────────────────────────

export const citationsTable = pgTable("citations", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  documentId: integer("document_id")
    .notNull()
    .references(() => documentsTable.id),
  chunkId: integer("chunk_id")
    .notNull()
    .references(() => chunksTable.id),
  query: text("query").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ─── Chat sessions & messages ─────────────────────────────────────────────────

export const chatSessionsTable = pgTable("chat_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  title: text("title").notNull().default("New Chat"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const chatMessagesTable = pgTable("chat_messages", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id")
    .notNull()
    .references(() => chatSessionsTable.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  taskReferences: jsonb("task_references").$type<import("../shared/schema").TaskReferenceContext>(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ─── Projects ─────────────────────────────────────────────────────────────────

export const projectsTable = pgTable("projects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  timeline: text("timeline"),
  teamId: integer("team_id").references(() => teamsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ─── Milestones ──────────────────────────────────────────────────────────────

export const projectTeamsTable = pgTable("project_teams", {
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  teamId: integer("team_id").notNull().references(() => teamsTable.id, { onDelete: "cascade" }),
}, table => [
  primaryKey({ columns: [table.projectId, table.teamId] }),
  index("project_teams_team_idx").on(table.teamId),
]);

export const milestonesTable = pgTable("milestones", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id),
  name: text("name").notNull(),
  description: text("description"),
  timeline: text("timeline"),
  excludedSprintIds: jsonb("excluded_sprint_ids").$type<number[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ─── Sprints ─────────────────────────────────────────────────────────────────

export const sprintsTable = pgTable("sprints", {
  id: serial("id").primaryKey(),
  number: integer("number").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const projectSprintPlansTable = pgTable("project_sprint_plans", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  sprintId: integer("sprint_id").notNull().references(() => sprintsTable.id),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  uniqueIndex("project_sprint_plans_project_sprint_unique").on(table.projectId, table.sprintId),
]);

/**
 * A one-row table for tracker-wide settings. `id` is always 1; storing the
 * current sprint here makes it shared by every signed-in user.
 */
export const trackerSettingsTable = pgTable("tracker_settings", {
  id: integer("id").primaryKey(),
  currentSprintId: integer("current_sprint_id").references(() => sprintsTable.id),
  sprint68BackfillCompleted: boolean("sprint_68_backfill_completed")
    .notNull()
    .default(false),
  initialAdminConfigured: boolean("initial_admin_configured").notNull().default(false),
});

// ─── Sprint reflections ───────────────────────────────────────────────────────

export const reflectionsTable = pgTable("reflections", {
  id: serial("id").primaryKey(),
  authorId: integer("author_id").references(() => usersTable.id, { onDelete: "set null" }),
  authorName: text("author_name").notNull(),
  sprintId: integer("sprint_id")
    .notNull()
    .references(() => sprintsTable.id),
  summary: text("summary").notNull(),
  wastes: jsonb("wastes")
    .$type<Array<{ category: "wastefulness" | "imbalance" | "overload"; description: string }>>()
    .notNull(),
  kaizenWhat: text("kaizen_what").notNull(),
  kaizenWhy: text("kaizen_why").notNull(),
  kaizenDone: text("kaizen_done").notNull(),
  impact: text("impact").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ─── Tasks ────────────────────────────────────────────────────────────────────

export const reflectionAdditionsTable = pgTable("reflection_additions", {
  id: serial("id").primaryKey(),
  reflectionId: integer("reflection_id").notNull().references(() => reflectionsTable.id, { onDelete: "cascade" }),
  authorId: integer("author_id").references(() => usersTable.id, { onDelete: "set null" }),
  authorName: text("author_name").notNull(),
  field: text("field").notNull(),
  text: text("text").notNull(),
  wasteIndex: integer("waste_index"),
  wasteAdditionId: integer("waste_addition_id"),
  category: text("category"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("reflection_additions_reflection_idx").on(table.reflectionId, table.id)]);

export const tasksTable = pgTable(
  "tasks",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    description: text("description"),
    status: text("status").notNull().default("not_started"),
    isBlocked: boolean("is_blocked").notNull().default(false),
    blockedReason: text("blocked_reason"),
    size: text("size"),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: integer("created_by").references(() => usersTable.id, { onDelete: "set null" }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    dueDate: date("due_date"),
    projectId: integer("project_id").references(() => projectsTable.id),
    milestoneId: integer("milestone_id").references(() => milestonesTable.id),
    sprintId: integer("sprint_id").references(() => sprintsTable.id),
  },
  table => [
    check(
      "tasks_status_check",
      sql`${table.status} IN ('not_started', 'in_progress', 'needs_review', 'done')`,
    ),
  ],
);

// ─── Task assignees (many-to-many) ─────────────────────────────────────────────

export const taskAssigneesTable = pgTable("task_assignees", {
  taskId: integer("task_id")
    .notNull()
    .references(() => tasksTable.id),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
});

// ─── Task comments ────────────────────────────────────────────────────────────

export const taskCommentsTable = pgTable("task_comments", {
  id: serial("id").primaryKey(),
  taskId: integer("task_id")
    .notNull()
    .references(() => tasksTable.id, { onDelete: "cascade" }),
  authorId: integer("author_id").references(() => usersTable.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ─── Task activity ────────────────────────────────────────────────────────────

export const taskActivityTable = pgTable(
  "task_activity",
  {
    id: serial("id").primaryKey(),
    taskId: integer("task_id")
      .notNull()
      .references(() => tasksTable.id, { onDelete: "cascade" }),
    actorId: integer("actor_id").references(() => usersTable.id, { onDelete: "set null" }),
    actorName: text("actor_name").notNull(),
    eventType: text("event_type").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index("task_activity_task_created_idx").on(table.taskId, table.createdAt, table.id),
  ],
);

// ─── Team posts ───────────────────────────────────────────────────────────────

export const teamPostsTable = pgTable("team_posts", {
  id: serial("id").primaryKey(),
  authorId: integer("author_id").references(() => usersTable.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  pinned: boolean("pinned").notNull().default(false),
});
