/**
 * Brings the local database up to the app's current schema and loads the demo
 * data. Called by `npm run local:setup`, and by `npm run local` on first run.
 * Safe to run again after pulling new code.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DEMO_ADMIN_EMAIL, DEMO_FELLOW_EMAIL, DEMO_PASSWORD, LOCAL_DB_DIR, localEnv } from "./config";

// The same schema steps scripts/post-merge.sh runs on Replit, in the same order.
const SCHEMA_SCRIPTS = [
  "scripts/apply-user-access-schema.ts",
  "scripts/apply-team-workspace-schema.ts",
  "scripts/apply-sprint-plan-schema.ts",
  "scripts/apply-live-schema.ts",
  "scripts/apply-reflection-schema.ts",
];

// Files that define the tables. When any of them changes (say, after pulling new
// code), `npm run local` and `npm run demo` bring the database up to date first.
const SCHEMA_FILES = ["drizzle.config.ts", "server/schema.ts", ...SCHEMA_SCRIPTS];
const SCHEMA_STAMP = path.join(LOCAL_DB_DIR, "promazo-schema.sha256");

function schemaFingerprint(): string {
  const hash = createHash("sha256");
  for (const file of SCHEMA_FILES) hash.update(file).update(fs.readFileSync(file));
  return hash.digest("hex");
}

/** True if the local database was last prepared with the current schema files. */
export function localSchemaIsCurrent(): boolean {
  try {
    return fs.readFileSync(SCHEMA_STAMP, "utf8").trim() === schemaFingerprint();
  } catch {
    return false;
  }
}

function run(label: string, command: "npx" | "node", args: string[]): void {
  console.log(`[local] ${label}`);
  const result = command === "node"
    ? spawnSync(process.execPath, args, { stdio: "inherit", env: localEnv() })
    // npx resolves to npx.cmd on Windows, which needs a shell.
    : spawnSync("npx", args, { stdio: "inherit", env: localEnv(), shell: process.platform === "win32" });
  if (result.status !== 0) {
    throw new Error(`[local] "${label}" failed. See the output above.`);
  }
}

export async function prepareLocalDatabase(): Promise<void> {
  run("Creating tables from server/schema.ts", "npx", ["drizzle-kit", "push", "--force"]);
  for (const script of SCHEMA_SCRIPTS) run(`Applying ${script}`, "node", ["--import", "tsx", script]);

  // Server modules read DATABASE_URL when imported, so set the env first.
  Object.assign(process.env, localEnv());
  const { runMigrations } = await import("../../server/migrations");
  const { db, pool } = await import("../../server/db");
  const { seedDemoData } = await import("./seed");
  try {
    console.log("[local] Running startup migrations");
    await runMigrations();
    const result = await seedDemoData(db);
    console.log(result === "seeded"
      ? "[local] Loaded fake demo data"
      : "[local] Demo data already loaded, left as is");
  } finally {
    await pool.end();
  }
  fs.writeFileSync(SCHEMA_STAMP, `${schemaFingerprint()}\n`);
}

export function printLogins(url: string, heading = "ProMazo tracker (local) is ready."): void {
  console.log(`
  ${heading}
    Open:      ${url}
    Admin:     ${DEMO_ADMIN_EMAIL}  /  ${DEMO_PASSWORD}
    Fellow:    ${DEMO_FELLOW_EMAIL}  /  ${DEMO_PASSWORD}
  All data is fake and lives only in the .local-db folder on this computer.
`);
}
