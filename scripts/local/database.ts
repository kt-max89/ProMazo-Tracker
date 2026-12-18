/**
 * Starts the Fellow's private Postgres from `.local-db/`, creating it on first
 * use. Uses real Postgres 16 binaries from the embedded-postgres package, so
 * nothing needs installing besides `npm install`.
 */
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import {
  LOCAL_DB_DIR, LOCAL_DB_NAME, LOCAL_DB_PASSWORD, LOCAL_DB_PORT, LOCAL_DB_USER,
} from "./config";

export type LocalDatabase = { created: boolean; stop: () => Promise<void> };

export async function startLocalDatabase(): Promise<LocalDatabase> {
  const logs: string[] = [];
  const server = new EmbeddedPostgres({
    databaseDir: LOCAL_DB_DIR,
    port: LOCAL_DB_PORT,
    user: LOCAL_DB_USER,
    password: LOCAL_DB_PASSWORD,
    persistent: true,
    // Postgres refuses to run as root (some Linux containers); harmless elsewhere.
    createPostgresUser: os.userInfo().uid === 0,
    // Newer npm skips install scripts unless approved, including the one that
    // restores the Postgres library links (needed on Linux). Restore them here.
    autoRehydrateSymlinks: true,
    // Same as Replit's database. Otherwise Postgres uses the computer's time
    // zone, and session expiry times stored without a zone come back shifted.
    postgresFlags: ["-c", "timezone=UTC"],
    onLog: message => logs.push(String(message)),
    onError: message => logs.push(String(message)),
  });

  const created = !fs.existsSync(path.join(LOCAL_DB_DIR, "PG_VERSION"));
  try {
    if (created) {
      console.log(`[local] Creating a new local database in ${LOCAL_DB_DIR}`);
      await server.initialise();
    }
    await server.start();
  } catch (error) {
    console.error(logs.slice(-20).join("\n"));
    throw new Error(
      `Could not start the local database on port ${LOCAL_DB_PORT}. ` +
      "If `npm run local` is already running in another window, stop it first. " +
      "If another program uses that port, set LOCAL_DB_PORT to a free port. " +
      "To start over completely, delete the .local-db folder and run `npm run local:setup` again.",
      { cause: error },
    );
  }

  await ensureDatabase();
  return { created, stop: () => server.stop() };
}

async function ensureDatabase(): Promise<void> {
  const client = new pg.Client({
    host: "localhost", port: LOCAL_DB_PORT, user: LOCAL_DB_USER,
    password: LOCAL_DB_PASSWORD, database: "postgres",
  });
  await client.connect();
  try {
    const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [LOCAL_DB_NAME]);
    if (!rowCount) await client.query(`CREATE DATABASE "${LOCAL_DB_NAME}"`);
  } finally {
    await client.end();
  }
}
