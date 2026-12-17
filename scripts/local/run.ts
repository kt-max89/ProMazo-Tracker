/**
 * `npm run local`: start the local database and the app together.
 * Stop both with Ctrl+C.
 */
import { spawn } from "node:child_process";
import { LOCAL_APP_PORT, localEnv } from "./config";
import { startLocalDatabase } from "./database";
import { prepareLocalDatabase, printLogins } from "./prepare";

const database = await startLocalDatabase();
if (database.created) await prepareLocalDatabase();

// Same as `npm run dev`, minus the shell syntax that Windows doesn't support.
const app = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
  stdio: "inherit",
  env: localEnv({ PORT: LOCAL_APP_PORT }),
});
printLogins(`http://localhost:${LOCAL_APP_PORT}`);

let stopping = false;
async function shutdown(code: number): Promise<never> {
  if (!stopping) {
    stopping = true;
    if (app.exitCode === null) app.kill("SIGINT");
    await database.stop().catch(() => {});
  }
  process.exit(code);
}
process.on("SIGINT", () => void shutdown(0));
process.on("SIGTERM", () => void shutdown(0));
app.on("exit", code => void shutdown(code ?? 0));
