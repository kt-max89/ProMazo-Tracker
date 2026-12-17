import { useState } from "react";
import { Link } from "wouter";
import { Activity, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useMcpMembers, useMcpTraces, type TraceFilters } from "@/hooks/use-mcp";
import { McpError, McpLoading, mcpDate } from "./mcp-common";

export function McpTraces() {
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const [filters, setFilters] = useState<TraceFilters>({ tool: "", outcome: "", userId: "", since: "" });
  const [toolDraft, setToolDraft] = useState("");
  const [period, setPeriod] = useState("");
  const [operation, setOperation] = useState(() => new URLSearchParams(window.location.search).get("operation") || "");
  const traces = useMcpTraces({ ...filters, operation, userId: admin ? filters.userId : "" });
  const members = useMcpMembers(admin);
  const allItems = traces.data?.pages.flatMap(page => page.items) ?? [];
  const items = operation ? allItems.filter(item => item.id === operation) : allItems;
  function changePeriod(value: string) {
    setPeriod(value);
    setFilters(old => ({ ...old, since: value ? new Date(Date.now() - Number(value) * 86400000).toISOString() : "" }));
  }
  return (
    <section className="mcp-panel overflow-hidden" id="mcp-activity">
      <div className="border-b border-border p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-tight"><Activity className="h-4 w-4 text-brand" /> MCP activity</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{admin ? "Your activity by default. Choose a member to review their operations." : "Only your own MCP operations appear here."} Safe summaries only; no raw tool inputs or outputs.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <form className="flex min-w-0 items-end gap-2" onSubmit={e => { e.preventDefault(); setFilters(old => ({ ...old, tool: toolDraft.trim() })); }}>
            <label className="min-w-0 flex-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Tool name<input className="mcp-field mt-1 font-sans normal-case tracking-normal text-foreground" placeholder="All tools" value={toolDraft} onChange={e => setToolDraft(e.target.value)} /></label>
            <Button variant="outline" size="icon" type="submit" aria-label="Apply tool filter"><Search className="h-4 w-4" /></Button>
          </form>
          <label className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Outcome<select className="mcp-field mt-1 font-sans normal-case tracking-normal text-foreground" value={filters.outcome} onChange={e => setFilters(old => ({ ...old, outcome: e.target.value }))}><option value="">All outcomes</option><option value="success">Success</option><option value="failure">Failure</option><option value="denied">Denied</option><option value="running">Running</option><option value="interrupted">Interrupted</option></select></label>
          <label className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Time range<select className="mcp-field mt-1 font-sans normal-case tracking-normal text-foreground" value={period} onChange={e => changePeriod(e.target.value)}><option value="">All time</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label>
          {admin && <label className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Member<select className="mcp-field mt-1 font-sans normal-case tracking-normal text-foreground" value={filters.userId} onChange={e => setFilters(old => ({ ...old, userId: e.target.value }))} disabled={members.isLoading || members.isError}><option value="">Me</option><option value="all">All members and authentication denials</option>{members.data?.filter(member => member.id !== user?.id).map(member => <option key={member.id} value={member.id}>{member.displayName || member.email}</option>)}</select></label>}
        </div>
        {members.isError && admin && <div className="mt-3"><McpError message="Member list unavailable. Your own activity is still available." retry={() => { void members.refetch(); }} /></div>}
        {operation && <div className="mt-4 flex flex-wrap items-center gap-2 rounded-[2px] border border-border bg-muted p-3 text-xs"><span className="min-w-0 flex-1 break-all">Operation <span className="font-mono">{operation}</span> · History is retained for 30 days.</span><Button size="sm" variant="ghost" onClick={() => { setOperation(""); const url = new URL(window.location.href); url.searchParams.delete("operation"); window.history.replaceState(null, "", url.pathname + url.search + url.hash); }}>Clear operation</Button></div>}
      </div>
      {traces.isLoading ? <div className="p-6"><McpLoading /></div> : traces.isError && !traces.data ? <div className="p-5"><McpError message="Could not load MCP activity." retry={() => { void traces.refetch(); }} /></div> : (
        <>
          {items.length === 0 ? <div className="px-6 py-10 text-center"><Activity className="mx-auto mb-3 h-6 w-6 text-muted-foreground" /><h3 className="font-display text-base font-bold uppercase tracking-tight">{operation ? "Operation unavailable" : "No matching activity"}</h3><p className="mt-1 text-xs text-muted-foreground">{operation ? "Check filters. The operation may be outside your access or the 30-day retention period." : "Operations will appear here when an assistant uses your connection."}</p></div> : (
            <ol className="divide-y divide-border">{items.map(item => <li key={item.id} className="p-5 sm:px-6">
              <div className="flex flex-wrap items-start justify-between gap-2"><span className="min-w-0 break-all font-mono text-xs font-bold">{item.tool}</span><span className="rounded-[2px] border border-border bg-muted/50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.04em]">{item.outcome}</span></div>
              <p className="mt-2 break-words text-sm">{item.summary || "No summary provided."}</p>
              <p className="mt-2 break-words text-xs text-muted-foreground">{item.actorName} · {item.clientName} · via MCP</p>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.04em] text-muted-foreground"><span>Started {mcpDate(item.startedAt)}</span><span>{item.finishedAt ? `Finished ${mcpDate(item.finishedAt)}` : "Not finished"}</span><span>{item.durationMs == null ? "Duration unavailable" : `${item.durationMs.toLocaleString()} ms`}</span>{item.targetId != null && <span>Target #{item.targetId}</span>}</div>
              <Link href={`/connections?operation=${encodeURIComponent(item.id)}`} onClick={() => setOperation(item.id)} className="mt-2 inline-block max-w-full break-all font-mono text-[10px] font-bold text-brand underline underline-offset-2">Operation {item.id}</Link>
            </li>)}</ol>
          )}
          {traces.isError && <div className="p-5"><McpError message="Could not load more activity." retry={() => { void traces.fetchNextPage(); }} /></div>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 font-mono text-[11px] uppercase tracking-[0.04em] text-muted-foreground"><span>{allItems.length} operations loaded</span><div className="flex gap-2"><Button size="sm" variant="ghost" disabled={traces.isFetching} onClick={() => { void traces.refetch(); }}>Refresh</Button>{traces.hasNextPage && <Button size="sm" variant="outline" disabled={traces.isFetchingNextPage} onClick={() => { void traces.fetchNextPage(); }}>{traces.isFetchingNextPage ? "Loading…" : "Load earlier entries"}</Button>}</div></div>
        </>
      )}
    </section>
  );
}
