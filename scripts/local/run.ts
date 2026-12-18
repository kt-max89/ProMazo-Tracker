/**
 * `npm run demo` and `npm run local`: start the local database and the app
 * together, building or updating the database first when needed. Prints the
 * address and demo logins once the app is ready. Safe to run again: if the
 * tracker is already running from this folder, it says so and exits.
 * Stop with Ctrl+C, or `npm run local:stop` from another window.
 */
import { spawn } from "node:child_process";
import { LOCAL_APP_PORT, LOCAL_DB_PORT, localEnv } from "./config";
import { localSchemaIsCurrent, prepareLocalDatabase, printLogins } from "./prepare";
import {
  clearRunInfo, isAlive, portInUse, readRunInfo, runningDatabasePid, trackerAnswersOn, writeRunInfo,
} from "./processes";

const demo = process.argv.includes("--demo");
const url = `http://localhost:${LOCAL_APP_PORT}`;
const STOP_HELP = "  Stop it: press Ctrl+C in the window running it, or run `npm run local:stop` from this folder.";
const SIDE_BY_SIDE = "To run this copy beside it instead, add these two lines to a .env file in this folder, " +
  "start again, and open http://localhost:3001:\n    PORT=3001\n    LOCAL_DB_PORT=5434";

function printReady(address = url, heading?: string): void {
  printLogins(address, heading);
  if (demo) console.log("  Demo walkthrough for agents: docs/DEMO.md");
  console.log(`${STOP_HELP}\n`);
}

function fail(message: string): never {
  console.error(`\n[local] ${message}\n`);
  process.exit(1);
}

// 1. Already running from this folder? Then there is nothing to start.
const previous = readRunInfo();
if (previous && isAlive(previous.pid) && await trackerAnswersOn(previous.port)) {
  printReady(`http://localhost:${previous.port}`, "ProMazo tracker (local) is already running from this folder.");
  process.exit(0);
}

// 2. Is the app port free?
if (await portInUse(LOCAL_APP_PORT)) {
  if (previous && isAlive(previous.appPid) && await trackerAnswersOn(LOCAL_APP_PORT)) {
    fail(`The tracker from an earlier run is still on port ${LOCAL_APP_PORT}, but it lost its window. ` +
      "Run `npm run local:stop`, then start again.");
  }
  if (await trackerAnswersOn(LOCAL_APP_PORT)) {
    fail(`Another copy of the tracker (from a different folder) is already using port ${LOCAL_APP_PORT}. ` +
      "Stop that copy first (Ctrl+C in its window, or `npm run local:stop` in its folder).\n" + SIDE_BY_SIDE);
  }
  fail(`Port ${LOCAL_APP_PORT} is used by another program. ` +
    "Close that program, or use another port: add PORT=3001 to .env and start again.");
}

// 3. Is the database port free?
if (await portInUse(LOCAL_DB_PORT)) {
  if (previous && isAlive(previous.pid) && runningDatabasePid()) {
    fail("Another `npm run demo` (or `npm run local`) from this folder is still starting. " +
      "Wait for it to print \"is ready\", or stop it with `npm run local:stop`.");
  }
  if (runningDatabasePid()) {
    fail("The local database from an earlier run is still running. Run `npm run local:stop`, then start again.");
  }
  fail(`Port ${LOCAL_DB_PORT} (the local database) is used by another program, ` +
    "often another copy of the tracker from a different folder. Stop that copy first, or use another port.\n" + SIDE_BY_SIDE);
}

// 4. Start the database, building or updating it first if needed. Imported only
// now: embedded-postgres adds an exit hook that complains about process.exit().
const { startLocalDatabase } = await import("./database");
const database = await startLocalDatabase();
writeRunInfo({ pid: process.pid, port: LOCAL_APP_PORT });
if (database.created || !localSchemaIsCurrent()) {
  if (!database.created) console.log("[local] The database schema changed since the last setup; updating it");
  try {
    await prepareLocalDatabase();
  } catch (error) {
    await database.stop().catch(() => {});
    clearRunInfo();
    throw error;
  }
}

// 5. Start the app (same as `npm run dev`, minus shell syntax Windows lacks).
const app = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
  stdio: ["ignore", "pipe", "pipe"],
  env: localEnv({ PORT: LOCAL_APP_PORT }),
});
writeRunInfo({ pid: process.pid, appPid: app.pid, port: LOCAL_APP_PORT });
console.log(`[local] Starting the app on ${url} (the first start can take a minute)`);

let ready = false;
let recent = "";
const slow = setTimeout(() => {
  if (!ready) console.log("[local] Still starting. If nothing happens within a few minutes, check the messages above.");
}, 120_000);
app.stdout.on("data", chunk => {
  process.stdout.write(chunk);
  recent = (recent + String(chunk)).slice(-500);
  if (!ready && /serving on port \d+/.test(recent)) {
    ready = true;
    clearTimeout(slow);
    printReady();
  }
});
app.stderr.on("data", chunk => process.stderr.write(chunk));

let stopping = false;
async function shutdown(code: number): Promise<void> {
  if (!stopping) {
    stopping = true;
    clearTimeout(slow);
    if (app.exitCode === null) app.kill("SIGINT");
    await database.stop().catch(() => {});
    clearRunInfo();
    if (!ready && code !== 0) console.error("\n[local] The app stopped before it was ready. See the messages above.");
    // Let Node exit on its own (embedded-postgres's exit hook prefers that);
    // force it only if something is still holding the process open.
    process.exitCode = code;
    setTimeout(() => process.exit(code), 5000).unref();
  }
}
process.on("SIGINT", () => void shutdown(0));
process.on("SIGTERM", () => void shutdown(0));
app.on("exit", code => void shutdown(code ?? 0));
