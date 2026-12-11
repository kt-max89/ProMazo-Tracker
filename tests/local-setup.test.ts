import test from "node:test";
import assert from "node:assert/strict";
import {
  assertDevelopmentDatabase, assertLocalSeedTarget, developmentDatabaseTarget, isLocalDatabaseUrl,
} from "../scripts/developmentDatabaseGuard";

const LOCAL_URL = "postgresql://tracker:tracker-local@localhost:5433/promazo_tracker";
const REMOTE_URL = "postgresql://user:pass@db.example.com:5432/tracker";
const local = { NODE_ENV: "development", PROMAZO_LOCAL: "1", DATABASE_URL: LOCAL_URL };

test("only localhost database URLs count as local", () => {
  assert.equal(isLocalDatabaseUrl(LOCAL_URL), true);
  assert.equal(isLocalDatabaseUrl("postgresql://u:p@127.0.0.1:5433/db"), true);
  assert.equal(isLocalDatabaseUrl(REMOTE_URL), false);
  assert.equal(isLocalDatabaseUrl("postgresql://u:p@localhost.example.com/db"), false);
  assert.equal(isLocalDatabaseUrl(undefined), false);
  assert.equal(isLocalDatabaseUrl("not a url"), false);
});

test("the demo seed accepts a local database on a Fellow's computer", () => {
  assert.equal(developmentDatabaseTarget(local), "local");
  assert.doesNotThrow(() => assertLocalSeedTarget(local));
});

test("the demo seed refuses remote, deployed, Replit and production databases", () => {
  const refused = [
    { ...local, DATABASE_URL: REMOTE_URL },
    { ...local, REPLIT_DEPLOYMENT: "1" },
    { ...local, REPL_ID: "some-repl" },
    { ...local, NODE_ENV: "production" },
    { ...local, PROMAZO_LOCAL: undefined },
    // The Replit development database is fine for schema scripts, never for demo logins.
    { NODE_ENV: "development", REPLIT_DEV_DOMAIN: "dev.example", DATABASE_URL: REMOTE_URL },
  ];
  for (const env of refused) {
    assert.throws(() => assertLocalSeedTarget(env as NodeJS.ProcessEnv), /only runs against a local database/);
  }
});

test("schema scripts keep the original Replit rule and add local databases", () => {
  const replitDev = { NODE_ENV: "development", REPLIT_DEV_DOMAIN: "dev.example", DATABASE_URL: REMOTE_URL };
  assert.equal(assertDevelopmentDatabase(replitDev), "replit-development");
  assert.equal(assertDevelopmentDatabase(local), "local");
  assert.throws(() => assertDevelopmentDatabase({ ...replitDev, REPLIT_DEPLOYMENT: "1" }), /restricted to the development database/);
  assert.throws(() => assertDevelopmentDatabase({ DATABASE_URL: LOCAL_URL }), /restricted to the development database/);
});
