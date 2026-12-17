import { pool } from "../server/db";
import { assertDevelopmentDatabase } from "./developmentDatabaseGuard";
import { applyReflectionSchema } from "../server/reflectionMigration";

assertDevelopmentDatabase();
try {
  await applyReflectionSchema(pool);
  console.log("Reflection addition development schema applied.");
} finally { await pool.end(); }
