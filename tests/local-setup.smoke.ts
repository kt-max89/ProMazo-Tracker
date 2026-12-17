/**
 * `npm run test:local-setup`: build a brand-new local database in a temporary
 * folder with `npm run local`, then sign in as the demo admin and list tasks.
 * Uses its own ports, so it can run beside a Fellow's normal local tracker.
 */
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// Inside the project (gitignored): some systems' temp folders are private to
// one user, which Postgres can't use when it runs as its own user.
const dir = path.resolve(`.local-db-smoke-${process.pid}`);
const appPort = "3901";
const env = { ...process.env, LOCAL_DB_DIR: path.join(dir, "db"), LOCAL_DB_PORT: "5491", PORT: appPort };
// 127.0.0.1, not localhost: the server listens on IPv4 and Node may try IPv6 first.
const base = `http://127.0.0.1:${appPort}`;

const app = spawn(process.execPath, ["--import", "tsx", "scripts/local/run.ts"], {
  env, stdio: ["ignore", "pipe", "pipe"],
});
let output = "";
app.stdout.on("data", chunk => { output += chunk; });
app.stderr.on("data", chunk => { output += chunk; });

async function waitForApp(): Promise<void> {
  for (let i = 0; i < 120; i += 1) {
    if (app.exitCode !== null) throw new Error(`local run exited early:\n${output}`);
    try {
      if ((await fetch(base)).ok) return;
    } catch { /* not up yet */ }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error(`app did not start:\n${output}`);
}

try {
  await waitForApp();
  const login = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "admin@local.test", password: "local-demo" }),
  });
  assert.equal(login.status, 200, "demo admin can sign in");
  const cookie = login.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie, "sign-in sets a session cookie");
  const user = await login.json();
  assert.equal(user.role, "admin");

  const tasks = await fetch(`${base}/api/tasks`, { headers: { cookie } });
  assert.equal(tasks.status, 200);
  const list = await tasks.json();
  assert.equal(list.length, 25, "seeded demo tasks are listed");

  const wrong = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "admin@local.test", password: "wrong" }),
  });
  assert.equal(wrong.status, 401, "a wrong password is still refused");
  console.log("Local setup smoke test passed: fresh database, demo sign-in, 25 tasks.");
} finally {
  if (app.exitCode === null) {
    const exited = new Promise(resolve => app.once("exit", resolve));
    app.kill("SIGINT");
    await exited;
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
