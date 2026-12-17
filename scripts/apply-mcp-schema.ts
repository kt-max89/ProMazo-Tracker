import { pool } from "../server/db";
if (process.env.NODE_ENV !== "development" || !process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DEPLOYMENT === "1") {
  throw new Error("MCP schema command is development-only; production uses Publish.");
}
try {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS mcp_state(key text PRIMARY KEY,kind text NOT NULL,data jsonb NOT NULL,expires_at timestamptz NOT NULL);
    CREATE INDEX IF NOT EXISTS mcp_state_expiry_idx ON mcp_state(expires_at);
    CREATE TABLE IF NOT EXISTS mcp_connections(id text PRIMARY KEY,user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      auth_version integer NOT NULL,client_id text NOT NULL,client_name text NOT NULL,scopes jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),last_used_at timestamptz,revoked_at timestamptz);
    CREATE TABLE IF NOT EXISTS mcp_operations(id text PRIMARY KEY,connection_id text,user_id integer,actor_name text NOT NULL,
      client_name text NOT NULL,tool text NOT NULL,target_id integer,outcome text NOT NULL,summary text NOT NULL,
      started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,duration_ms integer);
    CREATE INDEX IF NOT EXISTS mcp_operations_user_time_idx ON mcp_operations(user_id,started_at);
    CREATE TABLE IF NOT EXISTS mcp_idempotency(user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      key text NOT NULL,payload_hash text NOT NULL,result jsonb NOT NULL,operation_id text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,key));
    CREATE TABLE IF NOT EXISTS mcp_presence(operation_id text PRIMARY KEY,connection_id text NOT NULL,user_id integer NOT NULL,
      active integer NOT NULL,seen_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL);
  `);
  console.log("MCP development schema applied.");
} finally { await pool.end(); }
