import { pool } from "../server/db";
import { assertDevelopmentDatabase } from "./developmentDatabaseGuard";
import { applyTeamWorkspaceSchema } from "../server/teamWorkspaceMigration";

assertDevelopmentDatabase();
try {
  await applyTeamWorkspaceSchema(pool);
  console.log("Team workspace development schema applied.");
} finally { await pool.end(); }