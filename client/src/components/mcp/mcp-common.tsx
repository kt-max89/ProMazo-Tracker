import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { AlertTriangle, ArrowLeft, Check, Copy, PanelLeft, Plug, ShieldCheck } from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import "./mcp.css";

export function McpShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(() => window.innerWidth >= 768);
  const { user } = useAuth();
  return (
    <div className="flex min-h-[100dvh] bg-transparent">
      {open && <div className="fixed inset-0 z-40 bg-foreground/20 md:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <div className={open ? "fixed inset-y-0 left-0 z-50 flex md:sticky md:top-0 md:h-[100dvh] md:z-auto" : "hidden"}>
        <AppSidebar open={open} onToggle={setOpen} activePage="settings" />
      </div>
      <div className="min-w-0 flex-1">
        <header className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-border bg-card/95 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => setOpen(!open)} aria-label={open ? "Close sidebar" : "Open sidebar"}><PanelLeft className="h-4 w-4" /></Button>
            <Link href="/connections" className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.1em]"><Plug className="h-4 w-4 text-brand" /> Connections</Link>
          </div>
          <span className="flex min-w-0 items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0 text-brand" /><span className="break-words">Personal access · {user?.displayName}</span></span>
        </header>
        <main className="mx-auto w-full max-w-[1440px] px-4 py-7 sm:px-8 sm:py-10">
          <Link href="/settings" className="mb-6 inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3.5 w-3.5" /> Back to Settings</Link>
          {children}
        </main>
      </div>
    </div>
  );
}

export function McpLoading() {
  return <div className="space-y-4" role="status" aria-label="Loading connection details"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-24 w-full" /><Skeleton className="h-32 w-full" /></div>;
}

export function McpError({ message, retry }: { message: string; retry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center gap-3 rounded-[2px] border border-[#eb6b7e] bg-[#eb6b7e]/10 p-4 text-sm"><AlertTriangle className="h-4 w-4 shrink-0 text-destructive" /><span className="min-w-0 flex-1">{message}</span>{retry && <Button variant="outline" size="sm" onClick={retry}>Try again</Button>}</div>;
}

export function CopyField({ value, label }: { value: string; label: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      toast({ title: "Copy unavailable", description: "Select the field and copy it manually.", variant: "destructive" });
    }
  }
  return <div className="flex min-w-0 items-center gap-2"><input aria-label={label} readOnly value={value} onFocus={e => e.target.select()} className="mcp-field font-mono text-xs" /><Button variant="outline" size="icon" aria-label={`Copy ${label}`} onClick={copy}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</Button></div>;
}

export function McpScopes({ scopes }: { scopes: string[] }) {
  return <div className="flex flex-wrap gap-1.5">{scopes.length ? scopes.map(scope => <span key={scope} className="max-w-full break-all rounded-[2px] border border-border bg-muted/50 px-2 py-1 font-mono text-[11px]">{scope}</span>) : <span className="text-xs text-muted-foreground">No scopes granted</span>}</div>;
}

export function mcpDate(value: string | null) {
  if (!value) return "Never";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown time" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
