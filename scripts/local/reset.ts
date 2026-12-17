/** `npm run local:reset`: delete the local database folder and build it again. */
import fs from "node:fs";
import { LOCAL_DB_DIR } from "./config";

fs.rmSync(LOCAL_DB_DIR, { recursive: true, force: true });
console.log(`[local] Deleted ${LOCAL_DB_DIR}`);
await import("./setup");
