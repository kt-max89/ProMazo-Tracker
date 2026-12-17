import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { operationContext } from "./mcp/context";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is required");
}

// Shared pg connection pool — also used by connect-pg-simple for sessions.
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

// Drizzle client with the full schema for type-safe queries.
export const baseDb = drizzle(pool, { schema });
export const db: typeof baseDb = new Proxy(baseDb, {
  get(target, property) {
    const executor = operationContext.getStore()?.executor ?? target;
    const value = Reflect.get(executor, property);
    return typeof value === "function" ? value.bind(executor) : value;
  },
});
