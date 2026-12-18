/** `npm run local:reset`: delete the local database folder and build it again. */
import fs from "node:fs";
import { LOCAL_DB_DIR } from "./config";
import { runningDatabasePid } from "./processes";

if (runningDatabasePid()) {
  console.error("\n[local] The local tracker is still running. Stop it first (`npm run local:stop`), then reset.\n");
  process.exit(1);
}
fs.rmSync(LOCAL_DB_DIR, { recursive: true, force: true });
console.log(`[local] Deleted ${LOCAL_DB_DIR}`);
await import("./setup");
