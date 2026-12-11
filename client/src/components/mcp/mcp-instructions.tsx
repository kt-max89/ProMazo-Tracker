import { ExternalLink, ShieldCheck } from "lucide-react";

export function McpInstructions() {
  return (
    <aside className="space-y-5">
      <section className="mcp-panel p-5">
        <h2 className="font-display text-lg font-bold uppercase tracking-tight">Connect your assistant</h2>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Use the stable server URL, not your personal setup link. Sign in to ProMazo when prompted and review the requested access.</p>
        <div className="mt-5 space-y-5 text-sm">
          <div><h3 className="font-mono text-xs font-bold uppercase tracking-[0.06em]">ChatGPT web</h3><p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Plugins → plus → Add custom MCP server → Server URL. Choose OAuth (DCR), then create / install the plugin. Workspace and account security restrictions may limit availability.</p><a href="https://developers.openai.com/api/docs/guides/developer-mode" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-[0.04em] text-brand underline underline-offset-4">Official OpenAI instructions <ExternalLink className="h-3 w-3" /></a></div>
          <div className="border-t border-border pt-4"><h3 className="font-mono text-xs font-bold uppercase tracking-[0.06em]">Claude</h3><p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Settings → Connectors → Add custom connector. On Team / Enterprise, an organization owner may need to add it first. Each member then authenticates with their own ProMazo account.</p><a href="https://claude.com/docs/connectors/custom/remote-mcp" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-[0.04em] text-brand underline underline-offset-4">Official Claude instructions <ExternalLink className="h-3 w-3" /></a></div>
          <div className="border-t border-border pt-4"><h3 className="font-mono text-xs font-bold uppercase tracking-[0.06em]">Other MCP clients</h3><p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Use Streamable HTTP with OAuth PKCE / Dynamic Client Registration (DCR). Your client must support these protocols.</p></div>
        </div>
      </section>
      <section className="mcp-notice p-5">
        <h3 className="flex items-center gap-2 font-display text-base font-bold uppercase tracking-tight"><ShieldCheck className="h-4 w-4 text-brand" /> Compatibility, not a guarantee</h3>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Protocol validation and real-account testing are different checks. The protocol is Streamable HTTP + OAuth PKCE / DCR; this integration has not yet been tested in actual ChatGPT or Claude accounts. Protocol-level validation alone does not guarantee installation. There is no one-click connection guarantee.</p>
      </section>
    </aside>
  );
}
