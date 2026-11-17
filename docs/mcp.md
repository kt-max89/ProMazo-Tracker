# Personal MCP connections

## Deployment and compatibility

The canonical resource is `https://promazo-tasks.replit.app/mcp`, verified from
deployment metadata. Publish the changes before connecting external clients.
The development schema includes the new OAuth, connection, trace, presence and
idempotency tables. Post-merge applies development schema only; Publish manages
production schema. No startup or deployment-build DDL was added.

The maintained `@modelcontextprotocol/sdk` handles Streamable HTTP, MCP protocol
validation, OAuth discovery, dynamic registration, exact redirect matching
(loopback port relaxation only), and S256 PKCE verification. Public OAuth clients
use DCR and `token_endpoint_auth_method=none`. CIMD and confidential/static-client
authentication are not advertised. Other standards-compliant public DCR clients
can connect. The server does not fetch client-supplied URLs.

Official documentation checked November 17, 2026:
- https://developers.openai.com/api/docs/guides/developer-mode
  (currently redirects to the custom MCP server/plugin instructions)
- https://claude.com/docs/connectors/building/authentication
- https://claude.com/docs/connectors/custom/remote-mcp
- https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization

ChatGPT web: Plugins → plus → Add custom MCP server → Server URL → OAuth/DCR →
create and install. Workspace/account security restrictions may prevent setup.
Claude: Settings → Connectors → Add custom connector. Team/Enterprise owners may
need to add the connector before members connect their own accounts. Availability
depends on the client's current account and organization settings; consult the
linked official instructions rather than promising a particular plan entitlement.

Protocol-client tests are separate from real ChatGPT/Claude UI testing.
Neither external account UI has been tested in this workspace. Installation is
not guaranteed to be one-click.

## Authorization

Members manage connections at `/connections`. Personal setup links use a URL
fragment, expire after ten minutes, require the original member's current login,
and are consumed once. They open setup instructions; they are NOT bearer tokens.
Every OAuth connection separately requires signed-in, account-bound consent with
an explicit write opt-in. Callback hostname and loopback warnings are displayed.
CSRF tokens and origin checks protect session-authenticated mutations.

Access tokens expire after one hour. Refresh tokens expire after thirty days,
rotate on use, and reuse revokes the connection. All opaque tokens/codes/setup
links are stored by SHA-256 digest, never plaintext. Authorization codes last two
minutes and are single-use, client-, redirect-, and resource-bound. Every call
checks account activation, auth-version, revocation and its intended audience.
Account reactivation never restores old credentials.

`tracker:read` permits discovery and the thirteen read tools.
`tracker:write` additionally permits the five enumerated task/comment mutations.
External writes execute as that member directly; they do not use in-app chat
proposals. Client-side confirmations are not a server permission boundary.
There are no admin, ingestion, project-editing, bulk-delete or arbitrary execution
tools. Team membership is not an access boundary.

## Writes, traces and presence

Each write requires a stable `idempotencyKey`. Exact retries by the same member,
including concurrent calls from different connections, return the prior result.
A changed payload with the same key fails. A transaction-scoped service context
keeps shared domain services, task history and the idempotency receipt atomic.
No-op changes do not add history. In-app services outside this context retain
their normal database connection and behavior.

Traces contain only the member/client/tool, target ID, timestamps, duration and
generic outcome summaries—not queries, descriptions, documents, token values or
external assistant conversations. Members see their own traces; admins can inspect
diagnostics. Traces expire after thirty days. Successful idempotency receipts are
retained longer (until account deletion) so an old retry cannot repeat a write.
Unknown or expired credentials create sanitized authentication-denial entries.
Interrupted traces are reconciled after five minutes. An interrupted write must
be retried with its original key.

MCP presence is a separate credential-backed lease, never a fabricated browser
session. In-flight leases renew every ten seconds and expire after thirty seconds.
Completed work appears as recent MCP activity for two minutes, not human-online
status. Disconnect/revocation/deactivation clears visibility. Browser and MCP
presence aggregate by member and expose no private tool input or output.
Committed mutations publish the existing task invalidation domain; browser drafts
and selections remain governed by the existing live-update policy.

## Verification

`npx tsx --test tests/mcp.test.ts` exercises two members, OAuth/PKCE, protocol
discovery, permission denials, personal link ownership/reuse/expiry, retries,
attribution, no-op behavior, trace privacy, presence and credential revocation.
`npx tsx tests/mcp.browser.ts` exercises real authenticated settings and consent.
Tests use disposable development fixtures and clean them up.
