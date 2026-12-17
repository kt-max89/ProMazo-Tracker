import { pool } from "../server/db";

if (process.env.NODE_ENV !== "development" || !process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DEPLOYMENT === "1") {
  throw new Error("This schema command is restricted to the development database.");
}
try {
  await pool.query("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS task_references jsonb");
  console.log("Chat reference development schema applied.");
} finally { await pool.end(); }
