/**
 * Settings for the local database that `npm run local:setup` and
 * `npm run local` manage. Everything here is for a Fellow's own computer only.
 */
import fs from "node:fs";
import path from "node:path";

// Optional keys (OPENAI_API_KEY, REGISTRATION_CODE...) can go in a .env file.
// Copy .env.example to .env to start. Needs Node 20.12 or newer.
const ENV_FILE = path.resolve(process.cwd(), ".env");
if (fs.existsSync(ENV_FILE)) {
  if (typeof process.loadEnvFile === "function") process.loadEnvFile(ENV_FILE);
  else console.warn("[local] Found .env but this Node version can't read it. Install Node 20.12 or newer.");
}

export const LOCAL_DB_DIR = path.resolve(process.cwd(), process.env.LOCAL_DB_DIR || ".local-db");
export const LOCAL_DB_PORT = Number(process.env.LOCAL_DB_PORT || 5433);
export const LOCAL_DB_USER = "tracker";
// Not a secret: this database only listens on the Fellow's own computer.
export const LOCAL_DB_PASSWORD = "tracker-local";
export const LOCAL_DB_NAME = "promazo_tracker";
export const LOCAL_DATABASE_URL =
  `postgresql://${LOCAL_DB_USER}:${LOCAL_DB_PASSWORD}@localhost:${LOCAL_DB_PORT}/${LOCAL_DB_NAME}`;

// Demo logins created by the seed. Same password for both, printed after setup.
// Port 5000 (the Replit default) is taken by AirPlay on many Macs.
export const LOCAL_APP_PORT = process.env.PORT || "3000";

export const DEMO_PASSWORD = "local-demo";
export const DEMO_ADMIN_EMAIL = "admin@local.test";
export const DEMO_FELLOW_EMAIL = "fellow@local.test";

/** Environment shared by every local command (schema scripts, seed, app). */
export function localEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "development",
    DATABASE_URL: LOCAL_DATABASE_URL,
    PROMAZO_LOCAL: "1",
    SESSION_SECRET: process.env.SESSION_SECRET || "local-only-session-secret",
    ...extra,
  };
  // Never inherit Replit hosting or one-time admin settings into a local run.
  delete env.REPLIT_DEPLOYMENT;
  delete env.INITIAL_ADMIN_EMAIL;
  return env;
}
