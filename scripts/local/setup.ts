/** `npm run local:setup`: create or update the local database, then stop it. */
import { LOCAL_APP_PORT } from "./config";
import { startLocalDatabase } from "./database";
import { prepareLocalDatabase, printLogins } from "./prepare";

const database = await startLocalDatabase();
try {
  await prepareLocalDatabase();
} finally {
  await database.stop();
}
printLogins(`http://localhost:${LOCAL_APP_PORT}`, "ProMazo tracker (local) is set up. It isn't running yet.");
console.log("  Start it with: npm run demo\n");
