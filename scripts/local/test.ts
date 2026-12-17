/**
 * `npm run local:test`: run the unit tests (`npm test`) against the local
 * database. Tests make their own throwaway schemas, so demo data is untouched.
 */
import { spawnSync } from "node:child_process";
import { localEnv } from "./config";
import { startLocalDatabase } from "./database";
import { prepareLocalDatabase } from "./prepare";

const database = await startLocalDatabase();
let status = 1;
try {
  if (database.created) await prepareLocalDatabase();
  status = spawnSync("npm", ["test"], {
    stdio: "inherit", env: localEnv(), shell: process.platform === "win32",
  }).status ?? 1;
} finally {
  await database.stop();
}
process.exitCode = status;
