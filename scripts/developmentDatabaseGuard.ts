/**
 * Schema and seed commands may only touch a development database:
 * - the Replit development database (the original rule), or
 * - a local database on the Fellow's own computer (`npm run local:setup`).
 * A deployment is always refused.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function isLocalDatabaseUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

export type DatabaseTarget = "replit-development" | "local" | "refused";

export function developmentDatabaseTarget(env: NodeJS.ProcessEnv = process.env): DatabaseTarget {
  if (env.REPLIT_DEPLOYMENT === "1") return "refused";
  if (env.NODE_ENV !== "development") return "refused";
  if (env.REPLIT_DEV_DOMAIN) return "replit-development";
  // Local runs: off Replit entirely, opted in, and pointed at this computer.
  if (env.PROMAZO_LOCAL === "1" && !env.REPL_ID && isLocalDatabaseUrl(env.DATABASE_URL)) {
    return "local";
  }
  return "refused";
}

export function assertDevelopmentDatabase(env: NodeJS.ProcessEnv = process.env): DatabaseTarget {
  const target = developmentDatabaseTarget(env);
  if (target === "refused") {
    throw new Error("This schema command is restricted to the development database.");
  }
  return target;
}

/** The seed adds demo logins, so it is stricter: local databases only. */
export function assertLocalSeedTarget(env: NodeJS.ProcessEnv = process.env): void {
  if (developmentDatabaseTarget(env) !== "local") {
    throw new Error(
      "The demo seed only runs against a local database on your own computer (npm run local:setup).",
    );
  }
}
