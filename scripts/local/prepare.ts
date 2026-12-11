/**
 * Brings the local database up to the app's current schema and loads the demo
 * data. Called by `npm run local:setup`, and by `npm run local` on first run.
 * Safe to run again after pulling new code.
 */
import { spawnSync } from "node:child_process";
import { DEMO_ADMIN_EMAIL, DEMO_FELLOW_EMAIL, DEMO_PASSWORD, localEnv } from "./config";

// The same schema steps scripts/post-merge.sh runs on Replit, in the same order.
const SCHEMA_SCRIPTS = [
  "scripts/apply-user-access-schema.ts",
  "scripts/apply-team-workspace-schema.ts",
  "scripts/apply-sprint-plan-schema.ts",
  "scripts/apply-live-schema.ts",
  "scripts/apply-reflection-schema.ts",
];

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
}

export function printLogins(url: string): void {
  console.log(`
  ProMazo tracker (local) is ready.
    Open:      ${url}
    Admin:     ${DEMO_ADMIN_EMAIL}  /  ${DEMO_PASSWORD}
    Fellow:    ${DEMO_FELLOW_EMAIL}  /  ${DEMO_PASSWORD}
  All data is fake and lives only in the .local-db folder on this computer.
`);
}
