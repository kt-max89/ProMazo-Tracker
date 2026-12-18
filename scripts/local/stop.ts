/**
 * `npm run local:stop`: stop the local tracker started from this folder by
 * `npm run demo` or `npm run local`, from any window. Also cleans up an app or
 * database left behind when an earlier run was killed instead of stopped.
 */
import { LOCAL_DB_PORT } from "./config";
import {
  clearRunInfo, isAlive, portInUse, readRunInfo, runningDatabasePid, stopProcess, trackerAnswersOn, waitForExit,
} from "./processes";

const info = readRunInfo();
let stopped = false;

// Only signal PIDs while the tracker or its database is still up: a PID from a
// run before a restart may now belong to an unrelated program.
if (info && (runningDatabasePid() || await trackerAnswersOn(info.port))) {
  for (const pid of [info.pid, info.appPid]) {
    if (!isAlive(pid)) continue;
    stopProcess(pid);
    await waitForExit(pid);
    stopped = true;
  }
}

const databasePid = runningDatabasePid();
if (databasePid && await portInUse(LOCAL_DB_PORT)) {
  // SIGINT is Postgres's "fast shutdown": it closes connections and exits cleanly.
  stopProcess(databasePid, "SIGINT");
  if (!await waitForExit(databasePid)) {
    console.error(`[local] The local database (process ${databasePid}) did not stop. Restarting the computer will stop it.`);
    process.exit(1);
  }
  stopped = true;
}

clearRunInfo();
console.log(stopped
  ? "[local] Stopped the local tracker and its database."
  : "[local] Nothing from this folder was running.");
