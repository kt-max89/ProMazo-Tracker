/**
 * Helpers for `npm run local` / `npm run demo` and `npm run local:stop`: find
 * out whether the tracker (or its database) is already running from this folder.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { LOCAL_DB_DIR } from "./config";

/** Written while `npm run local` runs, so a second run or `local:stop` can find it. */
export type RunInfo = { pid: number; appPid?: number; port: string };
const RUN_FILE = path.join(LOCAL_DB_DIR, "promazo-local-run.json");

export function readRunInfo(): RunInfo | null {
  try {
    return JSON.parse(fs.readFileSync(RUN_FILE, "utf8"));
  } catch {
    return null;
  }
}

export function writeRunInfo(info: RunInfo): void {
  fs.writeFileSync(RUN_FILE, JSON.stringify(info));
}

export function clearRunInfo(): void {
  fs.rmSync(RUN_FILE, { force: true });
}

export function isAlive(pid: number | undefined): pid is number {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error: any) {
    return error?.code === "EPERM";
  }
}

/** Stops a process (and on Windows its children). SIGINT lets Postgres shut down cleanly. */
export function stopProcess(pid: number, signal: NodeJS.Signals = "SIGTERM"): void {
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(pid), "/t", "/f"], { stdio: "ignore" });
    return;
  }
  try { process.kill(pid, signal); } catch { /* already gone */ }
}

export async function waitForExit(pid: number, timeoutMs = 15_000): Promise<boolean> {
  for (const start = Date.now(); Date.now() - start < timeoutMs;) {
    if (!isAlive(pid)) return true;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  return !isAlive(pid);
}

/** True if something accepts connections on this port (IPv4 or IPv6 loopback). */
export async function portInUse(port: number | string): Promise<boolean> {
  const probes = ["127.0.0.1", "::1"].map(host => new Promise<boolean>(resolve => {
    const socket = net.connect({ host, port: Number(port) });
    const done = (answer: boolean) => { socket.destroy(); resolve(answer); };
    socket.setTimeout(1000, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  }));
  return (await Promise.all(probes)).some(Boolean);
}

/** True if the program on this port is a ProMazo tracker (any copy, any folder). */
export async function trackerAnswersOn(port: number | string): Promise<boolean> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/auth`, { signal: AbortSignal.timeout(5000) });
    return (await res.text()).includes("ProMazo Task Tracker");
  } catch {
    return false;
  }
}

/** PID of a Postgres server still running from this folder's database, if any. */
export function runningDatabasePid(): number | null {
  try {
    // postmaster.pid: line 1 is the PID, line 2 the data folder. Postgres
    // deletes it on a clean shutdown, so a leftover file may be stale.
    const [pid, dataDir] = fs.readFileSync(path.join(LOCAL_DB_DIR, "postmaster.pid"), "utf8").split("\n");
    if (fs.realpathSync(dataDir.trim()) !== fs.realpathSync(LOCAL_DB_DIR)) return null;
    return isAlive(Number(pid)) ? Number(pid) : null;
  } catch {
    return null;
  }
}
