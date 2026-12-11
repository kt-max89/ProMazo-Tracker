import { pool } from "../server/db";
import { assertDevelopmentDatabase } from "./developmentDatabaseGuard";
import { applySprintPlanSchema } from "../server/sprintPlanMigration";

assertDevelopmentDatabase();
try {
  await applySprintPlanSchema(pool);
  console.log("Project sprint plan development schema applied.");
} finally { await pool.end(); }