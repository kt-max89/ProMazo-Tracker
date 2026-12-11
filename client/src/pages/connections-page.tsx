import { useEffect, useState } from "react";
import { Link2, Plug, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import {
  MCP_ENDPOINT, useMcpConnections, useMcpSetup, useConsumeMcpSetup,
  useRevokeMcpConnection, type McpConnection,
} from "@/hooks/use-mcp";
import { CopyField, McpError, McpLoading, McpScopes, McpShell, mcpDate } from "@/components/mcp/mcp-common";
import { McpInstructions } from "@/components/mcp/mcp-instructions";
import { McpTraces } from "@/components/mcp/mcp-traces";

export default function ConnectionsPage() {
  const connections = useMcpConnections();
  const setup = useMcpSetup();
  const consume = useConsumeMcpSetup();
  const revoke = useRevokeMcpConnection();
  const { toast } = useToast();
  const [token, setToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("setup") || "");
  const [setupLink, setSetupLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [endpoint, setEndpoint] = useState("");
  const [confirm, setConfirm] = useState<McpConnection | null>(null);
  useEffect(() => {
    const syncSetup = () => {
      setToken(new URLSearchParams(window.location.hash.slice(1)).get("setup") || "");
      consume.reset();
    };
    window.addEventListener("hashchange", syncSetup);
    return () => window.removeEventListener("hashchange", syncSetup);
  }, []);
  useEffect(() => {
    if (!setupLink) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [setupLink]);
  const expired = !!setupLink && Date.parse(setupLink.expiresAt) <= now;
  const csrfToken = connections.data?.csrfToken;
  const ready = !!csrfToken && !connections.isError && !connections.isFetching;
  function consumeSetup() {
    if (!ready || !csrfToken || !token) return;
    consume.mutate({ token, csrfToken }, {
      onSuccess: result => {
        setEndpoint(result.endpoint);
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
        setToken("");
        toast({ title: "Setup link redeemed", description: "Use the server URL below to configure your assistant. You will still review OAuth access." });
      },
    });
  }
  return (
    <McpShell>
      <div className="mb-8 max-w-2xl">
        <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-brand">Your assistants. Your access.</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight">Personal connections<span className="text-brand" aria-hidden="true">.</span></h1>
        {connections.data && !connections.isError && <p className="mt-3 break-words font-mono text-xs text-muted-foreground" data-testid="mcp-current-user">Signed in as <strong className="text-foreground">{connections.data.currentUser.displayName}</strong> · User ID {connections.data.currentUser.userId}</p>}
        <p className="mt-3 text-sm text-muted-foreground">Each person must authorize their own connection. A connection acts as the account that authorized it, not the account logged into another browser tab. To use a different account, disconnect your assistant and authorize again while signed in as that account.</p>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Connect an external assistant to ProMazo with your own identity. Review its permissions, follow its activity, and revoke access whenever you need.</p>
      </div>
      <div className="mcp-layout">
        <div className="min-w-0 space-y-6">
          <section className="mcp-notice flex items-start gap-3 p-5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
            <div><h2 className="font-display text-base font-bold uppercase tracking-tight">Personal access, never a shared team credential</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Every operation is attributed to you and limited by your ProMazo permissions. If you grant write access, changes execute directly — unlike proposals in app chat. Connecting does not grant extra team permissions.</p></div>
          </section>
          {token && <section className="mcp-panel space-y-3 p-5">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-tight"><Link2 className="h-4 w-4 text-brand" /> Redeem personal setup link</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">This single-use link expires after 10 minutes and requires the same owner to be signed in. It is not a connector bearer credential. Redeeming it does not authorize an assistant.</p>
            <Button disabled={!ready || consume.isPending || consume.isSuccess} onClick={consumeSetup}>{consume.isPending ? "Redeeming…" : "Redeem setup link"}</Button>
            {consume.isError && <McpError message="Could not redeem this link. It may be expired, already used, or belong to another account. Retry if the problem was temporary, or ask the owner to create a new link." />}
          </section>}
          <section className="mcp-panel space-y-5 p-5 sm:p-6">
            <div><h2 className="font-display text-lg font-bold uppercase tracking-tight">Server & setup</h2><p className="mt-1 text-xs text-muted-foreground">Use this stable endpoint in your MCP client.</p></div>
            <CopyField label="MCP server URL" value={endpoint || connections.data?.endpoint || MCP_ENDPOINT} />
            <div className="border-t border-border pt-5">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.08em]">Personal setup link</h3>
              <p className="mb-3 mt-1 text-xs leading-relaxed text-muted-foreground">A short-lived handoff for your own signed-in account. Valid for 10 minutes, single use. This is not an API key or connector bearer credential; do not paste it into a client’s Server URL field or share it with teammates.</p>
              <Button variant="outline" disabled={!ready || setup.isPending} onClick={() => {
                if (csrfToken) setup.mutate(csrfToken, { onSuccess: result => { setSetupLink(result); setNow(Date.now()); } });
              }}><Link2 className="mr-2 h-4 w-4" />{setup.isPending ? "Creating…" : "Create personal setup link"}</Button>
              {setupLink && <div className="mt-4 space-y-2 rounded-[2px] border border-border bg-muted/50 p-3">{expired ? <p role="status" className="text-xs text-muted-foreground">This setup link has expired. Create a new one above.</p> : <><CopyField key={setupLink.url} label="Personal setup link" value={setupLink.url} /><p className="font-mono text-[10px] uppercase tracking-[0.04em] text-muted-foreground">Expires {mcpDate(setupLink.expiresAt)} · Single use · Same owner login required</p></>}</div>}
              {setup.isError && <div className="mt-3"><McpError message="Could not create a setup link. Try again using the button above." /></div>}
            </div>
          </section>
          <section className="mcp-panel p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-3"><div><h2 className="font-display text-lg font-bold uppercase tracking-tight">Authorized assistants</h2><p className="mt-1 text-xs text-muted-foreground">Only connections authorized by your account.</p></div><Button size="sm" variant="ghost" disabled={connections.isFetching} onClick={() => { void connections.refetch(); }}>Refresh</Button></div>
            {connections.isLoading ? <McpLoading /> : connections.isError ? <McpError message="Could not load connections. Setup and revoke actions are unavailable until this is resolved." retry={() => { void connections.refetch(); }} /> : !connections.data?.connections.length ? <div className="rounded-[2px] border border-dashed border-border px-5 py-8 text-center"><Plug className="mx-auto mb-3 h-7 w-7 text-brand/60" /><h3 className="font-display text-base font-bold uppercase tracking-tight">No assistants connected yet</h3><p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">Add the server URL in your assistant, then sign in and review its access. Your connections will appear here.</p></div> : <ul className="divide-y divide-border">{connections.data.connections.map(connection => <li key={connection.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h3 className="break-words text-sm font-semibold">{connection.clientName}</h3><span className={`font-mono text-[10px] font-bold uppercase tracking-[0.06em] ${connection.revokedAt ? "text-muted-foreground" : "text-brand"}`}>{connection.revokedAt ? "Revoked" : "Authorized"}</span></div>{!connection.revokedAt && <Button size="sm" variant="outline" disabled={!ready || revoke.isPending} onClick={() => { revoke.reset(); setConfirm(connection); }}>Revoke access</Button>}</div>
              <McpScopes scopes={connection.scopes} />
              <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] uppercase tracking-[0.04em] text-muted-foreground"><span>Connected {mcpDate(connection.createdAt)}</span><span>Last used {mcpDate(connection.lastUsedAt)}</span>{connection.revokedAt && <span>Revoked {mcpDate(connection.revokedAt)}</span>}</div>
            </li>)}</ul>}
          </section>
          <McpTraces />
        </div>
        <McpInstructions />
      </div>
      <AlertDialog open={!!confirm} onOpenChange={open => { if (!open && !revoke.isPending) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Revoke {confirm?.clientName}?</AlertDialogTitle><AlertDialogDescription>This assistant will lose access to your ProMazo account. Existing changes and activity history will remain. You can authorize it again later.</AlertDialogDescription></AlertDialogHeader>
          {revoke.isError && <McpError message="Revocation failed. Access has not been removed. Please try again." />}
          <AlertDialogFooter><AlertDialogCancel disabled={revoke.isPending}>Keep connection</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={!ready || revoke.isPending} onClick={e => {
            e.preventDefault();
            if (confirm && csrfToken) revoke.mutate({ id: confirm.id, csrfToken }, { onSuccess: () => { setConfirm(null); toast({ title: "Connection revoked", description: "This assistant no longer has access." }); } });
          }}>{revoke.isPending ? "Revoking…" : "Revoke access"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </McpShell>
  );
}
