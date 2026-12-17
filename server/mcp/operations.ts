import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { baseDb, pool } from "../db";
import { storage } from "../storage";
import { liveCoordinator } from "../live";
import { operationContext } from "./context";
import { oauth, digest } from "./auth";
import { executeTool, parseTool, writeTools, MCP_TOOLS } from "./tools";

function canonical(value: any): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(k=>`${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}
export async function finishPresence(operationId: string, remove = false) {
  if (remove) await pool.query("DELETE FROM mcp_presence WHERE operation_id=$1",[operationId]);
  else await pool.query("UPDATE mcp_presence SET active=0,seen_at=now(),expires_at=now()+interval '2 minutes' WHERE operation_id=$1",[operationId]);
  await liveCoordinator.publish("presence");
}
export async function runOperation(connectionId: string, name: string, input: unknown, signal?: AbortSignal) {
  const start = Date.now(), operationId = randomUUID();
  const known = MCP_TOOLS.some(t=>t.name===name);
  let connection: any;
  try { connection = await oauth.activeConnection(connectionId); } catch { /* record a sanitized denial below */ }
  await pool.query(`INSERT INTO mcp_operations(id,connection_id,user_id,actor_name,client_name,tool,outcome,summary)
    VALUES($1,$2,$3,$4,$5,$6,'running','Operation started')`,
  [operationId,connectionId,connection?.user_id ?? null,connection?.display_name ?? "Unavailable member",connection?.client_name ?? "Unknown client",known?name:"unknown_tool"]);
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let leased = false;
  const disconnected = () => { if (leased) void finishPresence(operationId,true).catch(()=>{}); };
  signal?.addEventListener("abort",disconnected,{once:true});
  let denied = !connection;
  try {
    if (!connection) throw new Error("Connection is no longer authorized.");
    if (writeTools.has(name) && !connection.scopes.includes("tracker:write")) {
      denied = true; throw new Error("This connection is read-only. Reconnect with explicit write permission.");
    }
    const args = parseTool(name,input);
    if (signal?.aborted) throw new Error("Client disconnected before execution.");
    const candidateId=args.taskId ?? args.projectId;
    const targetId = Number.isSafeInteger(candidateId) ? candidateId : null;
    await pool.query("UPDATE mcp_operations SET target_id=$2 WHERE id=$1",[operationId,targetId]);
    await pool.query(`INSERT INTO mcp_presence(operation_id,connection_id,user_id,active,expires_at)
      VALUES($1,$2,$3,1,now()+interval '30 seconds')`,[operationId,connectionId,connection.user_id]);
    leased = true;
    await liveCoordinator.publish("presence");
    heartbeat = setInterval(()=> {
      if (signal?.aborted) return;
      void pool.query(`UPDATE mcp_presence p SET seen_at=now(),expires_at=now()+interval '30 seconds'
        FROM mcp_connections c JOIN users u ON u.id=c.user_id
        WHERE p.operation_id=$1 AND p.connection_id=c.id AND c.revoked_at IS NULL
        AND u.is_active AND u.auth_version=c.auth_version`,[operationId]).catch(()=>{});
    },10000);
    heartbeat.unref();
    const user = await storage.getUser(connection.user_id);
    if (!user?.isActive) throw new Error("Account unavailable.");
    let result: any, replayed = false, changed = false;
    if (writeTools.has(name)) {
      result = await baseDb.transaction(async tx => {
        await tx.execute(sql`SET LOCAL statement_timeout = '20s'`);
        await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
        // Serialize per-member idempotency keys across clients and server instances.
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${user.id}:${args.idempotencyKey}`},0))`);
        const authorized = await tx.execute(sql`SELECT c.id FROM mcp_connections c JOIN users u ON u.id=c.user_id
          WHERE c.id=${connectionId} AND c.revoked_at IS NULL AND u.is_active AND u.auth_version=c.auth_version
          AND c.scopes ? 'tracker:write' FOR SHARE OF c,u`);
        if (!authorized.rows.length || signal?.aborted) throw new Error("Connection revoked or client disconnected.");
        const hash = digest(canonical({ name,args }));
        const prior = await tx.execute(sql`SELECT payload_hash,result FROM mcp_idempotency WHERE user_id=${user.id} AND key=${args.idempotencyKey}`);
        if (prior.rows.length) {
          if (prior.rows[0].payload_hash !== hash) throw new Error("Idempotency key conflict. Use a new key for a different operation.");
          replayed = true; return prior.rows[0].result;
        }
        const context = { executor:tx,operationId,changed:false };
        const output = await operationContext.run(context,()=>executeTool(name,args,user));
        changed = context.changed;
        const response = { ...output,operationId };
        await tx.execute(sql`INSERT INTO mcp_idempotency(user_id,key,payload_hash,result,operation_id)
          VALUES(${user.id},${args.idempotencyKey},${hash},${JSON.stringify(response)}::jsonb,${operationId})`);
        await tx.execute(sql`UPDATE mcp_operations SET outcome='success',summary=${changed ? "Change saved via MCP" : "No change needed"},
          target_id=${output.taskId ?? targetId},finished_at=now(),duration_ms=${Date.now()-start} WHERE id=${operationId}`);
        return response;
      });
      if (changed) await liveCoordinator.publish("tasks");
    } else {
      // Reads can finish in the background after disconnect but never mutate work.
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        result = await Promise.race([executeTool(name,args,user), new Promise((_,reject)=> {
          timer=setTimeout(()=>reject(new Error("Read timed out. Narrow the query and retry.")),30000);
        })]);
      } finally { if(timer) clearTimeout(timer); }
      await oauth.activeConnection(connectionId); // do not return data after revocation
    }
    if (JSON.stringify(result).length > 80000) throw new Error("Result exceeds the safe output limit. Narrow filters or use a detail tool.");
    await pool.query("UPDATE mcp_connections SET last_used_at=now() WHERE id=$1",[connectionId]);
    await pool.query(`UPDATE mcp_operations SET outcome='success',summary=$2,finished_at=now(),duration_ms=$3,target_id=COALESCE(target_id,$4) WHERE id=$1`,
      [operationId,replayed ? "Prior successful result returned; no duplicate write" : writeTools.has(name) ? changed ? "Change saved via MCP" : "No change needed" : "Read completed",Date.now()-start,result.taskId ?? null]);
    // Identity has a deliberately minimal public shape; its trace stays server-side.
    if (name === "get_current_user") return result;
    return { ...result, operationId, ...(replayed ? {replayed:true} : {}) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    // Allowlist useful validation failures, never SQL/provider messages or inputs.
    const safe = /^(Read timed out|Task not found|This connection is read-only|Connection|Account unavailable|Client disconnected|Idempotency key conflict|Result exceeds|A record exceeds|Due date|Select an active|Assignee #\d+ is unavailable|Select a milestone|Select a milestone belonging|Project not found|Sprint not found|This task is archived|Add a blocked reason|Mark the task as blocked|A milestone is required|Milestone does not belong|Blocked reason|Title is required)/.test(message)
      ? message : error && typeof error === "object" && "issues" in error
        ? "Invalid tool arguments. Check the schema, IDs, date and required fields; actor identity cannot be supplied." : "Operation failed. Check the tool arguments and retry; contact an admin with the operation ID if it persists.";
    await pool.query("UPDATE mcp_operations SET outcome=$2,summary=$3,finished_at=now(),duration_ms=$4 WHERE id=$1 AND outcome='running'",
      [operationId,denied?"denied":"failure",denied?"Permission denied":"Operation failed",Date.now()-start]);
    return { error:safe,operationId,isError:true };
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    signal?.removeEventListener("abort",disconnected);
    if (leased) await finishPresence(operationId,signal?.aborted).catch(()=>{});
  }
}

export async function recordAuthenticationDenial(token: string | undefined, tool: string) {
  const row = token ? (await pool.query(`SELECT c.id,c.user_id,c.client_name,u.display_name FROM mcp_state s
    JOIN mcp_connections c ON c.id=s.data->>'connectionId' JOIN users u ON u.id=c.user_id
    WHERE s.key=$1 AND s.kind='access'`,[digest(token)])).rows[0] : undefined;
  await pool.query(`INSERT INTO mcp_operations(id,connection_id,user_id,actor_name,client_name,tool,outcome,summary,finished_at,duration_ms)
    VALUES($1,$2,$3,$4,$5,$6,'denied','Authentication denied',now(),0)`,
  [randomUUID(),row?.id ?? null,row?.user_id ?? null,row?.display_name ?? "Unauthenticated",row?.client_name ?? "Unknown client",
    MCP_TOOLS.some(t=>t.name===tool)?tool:"authentication"]);
}

export async function pruneMcpHistory() {
  // Bounded diagnostic retention; idempotency keys intentionally outlive traces
  // so an old retry cannot silently execute the write a second time.
  await pool.query("DELETE FROM mcp_operations WHERE started_at<now()-interval '30 days'");
  await pool.query("DELETE FROM mcp_state WHERE expires_at<now()");
  await pool.query("DELETE FROM mcp_presence WHERE expires_at<now()");
  await pool.query("UPDATE mcp_operations SET outcome='interrupted',summary='Execution interrupted; retry writes with the same idempotency key',finished_at=now() WHERE outcome='running' AND started_at<now()-interval '5 minutes'");
}
