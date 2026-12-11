import { useState } from "react";
import { Link } from "wouter";
import { AlertTriangle, ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useMcpConsent, useDecideMcpConsent } from "@/hooks/use-mcp";
import { McpError, McpLoading, McpScopes } from "@/components/mcp/mcp-common";

export default function McpConsentPage() {
  const request = new URLSearchParams(window.location.search).get("request") || "";
  const consent = useMcpConsent(request);
  const decide = useDecideMcpConsent();
  const [write, setWrite] = useState(false);
  let callback: URL | null = null;
  try { callback = consent.data ? new URL(consent.data.redirectUri) : null; } catch { /* Invalid callbacks cannot be approved. */ }
  const hostname = callback?.hostname || "";
  const local = hostname === "localhost" || hostname.endsWith(".localhost") || hostname === "[::1]" || hostname === "::1" || /^127\./.test(hostname) || hostname === "0.0.0.0";
  const validCallback = !!callback && (callback.protocol === "https:" || (callback.protocol === "http:" && local));
  const ready = !!request && !!consent.data?.csrfToken && !consent.isError && !consent.isFetching && validCallback;
  function submit(approve: boolean) {
    if (!ready || !consent.data) return;
    decide.mutate({ request, csrfToken: consent.data.csrfToken, approve, write: approve && write });
  }
  return (
    <main className="flex min-h-[100dvh] items-start justify-center bg-transparent px-4 py-8 sm:items-center sm:py-16">
      <div className="w-full max-w-lg">
        <Link href="/connections" className="mb-6 inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3.5 w-3.5" /> Back to connections</Link>
        <section className="mcp-panel overflow-hidden border-t-[3px] border-t-brand">
          <div className="border-b border-border bg-primary/5 p-6 sm:p-8"><ShieldCheck className="mb-4 h-7 w-7 text-brand" /><p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand">ProMazo · Personal authorization</p><h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight">Review assistant access<span className="text-brand" aria-hidden="true">.</span></h1><p className="mt-2 text-sm text-muted-foreground">You decide what this connection can do.</p></div>
          <div className="space-y-6 p-6 sm:p-8">
            {!request ? <McpError message="The authorization request is missing. Return to your assistant and start connecting again. No access has been granted." /> : consent.isLoading ? <McpLoading /> : consent.isError ? <McpError message="This request could not be verified. It may be expired or invalid. No access can be granted. Retry or start again from your assistant." retry={() => { setWrite(false); void consent.refetch(); }} /> : consent.data && <>
              <div><p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Assistant requesting access</p><h2 className="mt-1 break-words font-display text-xl font-bold uppercase tracking-tight">{consent.data.clientName}</h2><p className="mt-2 break-words font-mono text-xs text-muted-foreground" data-testid="mcp-current-user">Connecting as <strong className="text-foreground">{consent.data.currentUser.displayName}</strong> · User ID {consent.data.currentUser.userId}</p></div>
              <p className="text-xs leading-relaxed text-muted-foreground">Each person must authorize their own connection. This assistant will act as the account shown above even if you sign into another account in a browser tab. To change accounts, disconnect your assistant and start authorization again with the desired account.</p>
              <div><h3 className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Requested scopes</h3><McpScopes scopes={consent.data.scopes} /></div>
              <div className="rounded-[2px] border border-border p-4"><h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Return destination</h3><p className="mt-1 break-all font-mono text-sm">{hostname || "Invalid callback"}</p><p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">{consent.data.redirectUri}</p></div>
              {local && <div role="note" className="flex gap-2 rounded-[2px] border border-primary/40 bg-primary/10 p-4 text-xs leading-relaxed"><AlertTriangle className="h-4 w-4 shrink-0 text-brand" /><p>This client uses a localhost callback on your device. Only continue if you started this connection in a local app you trust. A localhost callback is not proof of who created the client.</p></div>}
              {!validCallback && <McpError message="The callback address is invalid or uses an unsupported protocol. This request cannot be authorized." />}
              <div className="mcp-notice p-4"><h3 className="font-display text-base font-bold uppercase tracking-tight">Read access by default</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">The assistant can only access information allowed by your personal ProMazo permissions. Your identity will be recorded on its operations.</p></div>
              <label className="flex cursor-pointer items-start gap-3 rounded-[2px] border border-border p-4">
                <Checkbox id="mcp-write" checked={write} disabled={!ready || decide.isPending || decide.isSuccess} onCheckedChange={value => setWrite(value === true)} className="mt-0.5" />
                <span><span className="block text-sm font-semibold">Also allow write access</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">Writes execute directly under your personal permissions. Unlike app chat proposals, MCP changes do not wait for approval in chat. Leave this unchecked for read-only access.</span></span>
              </label>
              <p className="text-xs leading-relaxed text-muted-foreground">Only continue if you recognize this assistant and started this request. You can revoke the connection at any time in Personal connections.</p>
              {decide.isError && <McpError message="Could not submit your decision. Please try again. You have not been redirected." />}
              {decide.isSuccess && <p role="status" className="font-mono text-xs font-bold uppercase tracking-[0.06em] text-brand">Decision saved. Returning to your assistant…</p>}
              <div className="flex flex-col-reverse gap-3 sm:flex-row"><Button className="sm:flex-1" variant="outline" disabled={!ready || decide.isPending || decide.isSuccess} onClick={() => submit(false)}>Deny access</Button><Button className="sm:flex-1" disabled={!ready || decide.isPending || decide.isSuccess} onClick={() => submit(true)}>{decide.isPending ? "Submitting…" : write ? "Allow read & write" : "Allow read-only"}</Button></div>
            </>}
          </div>
        </section>
      </div>
    </main>
  );
}
