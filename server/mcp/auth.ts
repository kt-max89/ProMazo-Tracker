import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { OAuthServerProvider, AuthorizationParams } from "@modelcontextprotocol/sdk/server/auth/provider.js";
import type { OAuthClientInformationFull } from "@modelcontextprotocol/sdk/shared/auth.js";
import { InvalidClientMetadataError, InvalidGrantError, InvalidScopeError, InvalidTokenError, InvalidTargetError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import type { Response } from "express";
import type { PoolClient } from "pg";
import { pool } from "../db";
import { storage } from "../storage";

export const MCP_ORIGIN = "https://promazo-tasks.replit.app";
export const MCP_SCOPES = ["tracker:read", "tracker:write"];
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const nonce = () => randomBytes(32).toString("base64url");
type SqlClient = Pick<PoolClient, "query">;
export async function putState(kind: string, token: string, data: unknown, seconds: number, client: SqlClient = pool) {
  await client.query("INSERT INTO mcp_state(key,kind,data,expires_at) VALUES($1,$2,$3,now()+$4*interval '1 second')",
    [digest(token), kind, JSON.stringify(data), seconds]);
}
export async function getState(kind: string, token: string, client: SqlClient = pool, lock = false) {
  const { rows } = await client.query(`SELECT data FROM mcp_state WHERE key=$1 AND kind=$2 AND expires_at>now()${lock ? " FOR UPDATE" : ""}`, [digest(token), kind]);
  return rows[0]?.data;
}
export async function transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try { await client.query("BEGIN"); const result = await run(client); await client.query("COMMIT"); return result; }
  catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
export function validRedirect(value: string): boolean {
  try {
    const url = new URL(value);
    return !url.hash && !url.username && !url.password && value.length <= 2048 &&
      (url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)));
  } catch { return false; }
}
export class TrackerOAuthProvider implements OAuthServerProvider {
  readonly resource: string;
  constructor(readonly origin = MCP_ORIGIN) { this.resource = `${origin}/mcp`; }
  clientsStore = {
    getClient: async (id: string): Promise<OAuthClientInformationFull | undefined> => getState("client", id),
    registerClient: async (input: Omit<OAuthClientInformationFull, "client_id" | "client_id_issued_at">): Promise<OAuthClientInformationFull> => {
      if (input.token_endpoint_auth_method !== "none" || !input.redirect_uris.length || input.redirect_uris.length > 5 ||
          !input.redirect_uris.every(validRedirect)) throw new InvalidClientMetadataError("Public clients with explicit HTTPS or loopback redirect URIs are required.");
      const client: OAuthClientInformationFull = {
        client_id: randomUUID(), client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: (input.client_name || "MCP client").slice(0, 100),
        redirect_uris: input.redirect_uris, token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"], response_types: ["code"],
      };
      await putState("client", client.client_id, client, 365 * 86400);
      return client;
    },
  };
  checkResource(resource?: URL) {
    if (resource?.href !== this.resource) throw new InvalidTargetError("Use this server's exact MCP resource URL.");
  }
  async authorize(client: OAuthClientInformationFull, params: AuthorizationParams, res: Response) {
    this.checkResource(params.resource);
    const scopes = params.scopes?.length ? params.scopes : ["tracker:read"];
    if (!scopes.includes("tracker:read") || scopes.some(s => !MCP_SCOPES.includes(s))) throw new InvalidScopeError("Unsupported scope.");
    if (!/^[A-Za-z0-9_-]{43}$/.test(params.codeChallenge)) throw new InvalidGrantError("S256 PKCE is required.");
    const request = nonce();
    await putState("consent", request, {
      clientId: client.client_id, clientName: client.client_name,
      redirectUri: params.redirectUri, codeChallenge: params.codeChallenge,
      resource: this.resource, scopes, state: params.state,
      userId: res.req.isAuthenticated?.() ? res.req.user?.id : null,
    }, 600);
    res.redirect(`/mcp/consent?request=${encodeURIComponent(request)}`);
  }
  async challengeForAuthorizationCode(client: OAuthClientInformationFull, code: string) {
    const data = await getState("code", code);
    if (!data || data.clientId !== client.client_id) throw new InvalidGrantError("Invalid or expired code.");
    return data.codeChallenge as string;
  }
  async issueTokens(client: SqlClient, connectionId: string) {
    const access = nonce(), refresh = nonce();
    await putState("access", access, { connectionId, resource: this.resource }, 3600, client);
    await putState("refresh", refresh, { connectionId, resource: this.resource, used: false }, 30 * 86400, client);
    return { access_token: access, refresh_token: refresh, token_type: "Bearer", expires_in: 3600 };
  }
  async activeConnection(id: string, client: SqlClient = pool, lock = false) {
    const { rows } = await client.query(`SELECT c.*,u.display_name,u.is_active,u.auth_version AS current_version FROM mcp_connections c
      JOIN users u ON u.id=c.user_id WHERE c.id=$1 ${lock ? "FOR UPDATE OF c FOR SHARE OF u" : ""}`, [id]);
    const row = rows[0];
    if (!row || row.revoked_at || !row.is_active || row.auth_version !== row.current_version) throw new InvalidTokenError("Connection revoked or account access changed.");
    return row;
  }
  async exchangeAuthorizationCode(client: OAuthClientInformationFull, code: string, _verifier?: string, redirectUri?: string, resource?: URL) {
    this.checkResource(resource);
    return transaction(async tx => {
      const data = await getState("code", code, tx, true);
      if (!data || data.clientId !== client.client_id || data.redirectUri !== redirectUri || data.resource !== this.resource) throw new InvalidGrantError("Invalid authorization code.");
      const connection = await this.activeConnection(data.connectionId, tx, true);
      await tx.query("DELETE FROM mcp_state WHERE key=$1", [digest(code)]);
      return { ...await this.issueTokens(tx, connection.id), scope: connection.scopes.join(" ") };
    });
  }
  async exchangeRefreshToken(client: OAuthClientInformationFull, token: string, scopes?: string[], resource?: URL) {
    this.checkResource(resource);
    const result = await transaction(async tx => {
      const data = await getState("refresh", token, tx, true);
      if (!data || data.resource !== this.resource) throw new InvalidGrantError("Invalid refresh token.");
      let connection;
      try { connection = await this.activeConnection(data.connectionId, tx, true); }
      catch { throw new InvalidGrantError("Connection no longer authorized."); }
      if (connection.client_id !== client.client_id) throw new InvalidGrantError("Refresh token belongs to another client.");
      if (data.used) {
        await tx.query("UPDATE mcp_connections SET revoked_at=now() WHERE id=$1", [connection.id]);
        await tx.query("DELETE FROM mcp_presence WHERE connection_id=$1", [connection.id]);
        return null;
      }
      if (scopes && scopes.some(s => !connection.scopes.includes(s))) throw new InvalidScopeError("Cannot expand a grant during refresh.");
      await tx.query("UPDATE mcp_state SET data=jsonb_set(data,'{used}','true') WHERE key=$1", [digest(token)]);
      return { ...await this.issueTokens(tx, connection.id), scope: connection.scopes.join(" ") };
    });
    if (!result) throw new InvalidGrantError("Refresh token reuse revoked this connection. Reconnect.");
    return result;
  }
  async verifyAccessToken(token: string) {
    const data = await getState("access", token);
    if (!data || data.resource !== this.resource) throw new InvalidTokenError("Invalid or expired access token.");
    const connection = await this.activeConnection(data.connectionId);
    return { token, clientId: connection.client_id, scopes: connection.scopes as string[],
      resource: new URL(this.resource), extra: { userId: connection.user_id, displayName: connection.display_name, connectionId: connection.id } };
  }
  async revokeToken(client: OAuthClientInformationFull, request: { token: string }) {
    const data = await getState("access", request.token) ?? await getState("refresh", request.token);
    if (!data) return;
    await pool.query("UPDATE mcp_connections SET revoked_at=now() WHERE id=$1 AND client_id=$2", [data.connectionId, client.client_id]);
    await pool.query("DELETE FROM mcp_presence WHERE connection_id IN (SELECT id FROM mcp_connections WHERE revoked_at IS NOT NULL)");
  }
}
export const oauth = new TrackerOAuthProvider();

export async function consentInfo(request: string, userId: number) {
  return transaction(async tx => {
    const data = await getState("consent", request, tx, true);
    if (!data || (data.userId && data.userId !== userId)) throw new InvalidGrantError("Expired request or wrong account.");
    data.userId = userId;
    await tx.query("UPDATE mcp_state SET data=$2 WHERE key=$1", [digest(request), JSON.stringify(data)]);
    return data;
  });
}
export async function finishConsent(request: string, userId: number, approve: boolean, write: boolean) {
  return transaction(async tx => {
    const data = await getState("consent", request, tx, true);
    if (!data || data.userId !== userId) throw new InvalidGrantError("Expired request or wrong account.");
    const user = await storage.getUser(userId);
    if (!user?.isActive) throw new InvalidGrantError("Account unavailable.");
    const redirect = new URL(data.redirectUri);
    if (data.state) redirect.searchParams.set("state", data.state);
    if (approve) {
      const id = randomUUID(), code = nonce();
      const scopes = ["tracker:read", ...(write && data.scopes.includes("tracker:write") ? ["tracker:write"] : [])];
      await tx.query("INSERT INTO mcp_connections(id,user_id,auth_version,client_id,client_name,scopes) VALUES($1,$2,$3,$4,$5,$6)",
        [id,user.id,user.authVersion,data.clientId,data.clientName || "MCP client",JSON.stringify(scopes)]);
      await putState("code", code, { ...data, connectionId: id }, 120, tx);
      redirect.searchParams.set("code", code);
    } else redirect.searchParams.set("error", "access_denied");
    await tx.query("DELETE FROM mcp_state WHERE key=$1", [digest(request)]);
    return redirect.href;
  });
}
