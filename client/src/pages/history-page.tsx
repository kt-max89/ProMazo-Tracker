import { useQuery } from "@tanstack/react-query";
import { LivePresence } from "@/lib/live";
import { Link } from "wouter";
import { ArrowLeft, BookOpen, FileText, Loader2, Sun, Moon } from "lucide-react";
import { useTheme } from "@/components/theme-provider";

type CitationRecord = {
  id: number;
  userId: number;
  documentId: number;
  chunkId: number;
  query: string;
  createdAt: string;
  documentTitle: string;
};

export default function HistoryPage() {
  const { theme, toggleTheme } = useTheme();
  const { data: citations, isLoading } = useQuery<CitationRecord[]>({
    queryKey: ["/api/citations"],
  });

  const grouped = citations?.reduce((acc, cit) => {
    const key = `${cit.query}-${cit.createdAt.slice(0, 16)}`;
    if (!acc[key]) acc[key] = { query: cit.query, createdAt: cit.createdAt, docs: [] };
    acc[key].docs.push(cit.documentTitle);
    return acc;
  }, {} as Record<string, { query: string; createdAt: string; docs: string[] }>);

  const entries = grouped ? Object.values(grouped) : [];

  return (
    <div className="min-h-screen bg-transparent" data-testid="history-page">
      <header className="bg-card/95 border-b border-border px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/">
            <button data-testid="link-back" className="p-2 rounded-[2px] border border-border bg-card hover:bg-muted transition-colors">
              <ArrowLeft className="w-4 h-4" />
            </button>
          </Link>
          <BookOpen className="w-4 h-4 text-brand shrink-0" />
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand leading-none mb-0.5">
              ProMazo / Knowledge Log
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight leading-none">
              Citation History<span className="text-brand">.</span>
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            data-testid="button-toggle-theme"
            aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            onClick={toggleTheme}
            className="p-2 rounded-[2px] border border-border bg-card hover:bg-muted transition-colors"
            title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
          >
            {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
          <LivePresence />
        </div>
      </header>

      <div className="max-w-3xl mx-auto p-4 sm:p-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-5 h-5 animate-spin text-brand" />
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-[2px] border border-dashed border-border bg-card/85 text-center py-12 px-6 text-muted-foreground">
            <BookOpen className="w-7 h-7 mx-auto mb-2.5 text-brand/60" />
            <p className="font-mono text-xs uppercase tracking-[0.08em]">No queries yet. Start asking questions!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {entries.map((entry, i) => (
              <div
                key={i}
                className="rounded-[2px] border border-border border-l-[3px] border-l-brand bg-card px-4 py-3.5"
                data-testid={`card-citation-${i}`}
              >
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-brand">
                    Query #{entries.length - i}
                  </span>
                  <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground tabular-nums">
                    {new Date(entry.createdAt).toLocaleString()}
                  </p>
                </div>
                <p className="text-sm font-medium mb-2.5 text-foreground" data-testid={`text-query-${i}`}>{entry.query}</p>
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border/60">
                  {Array.from(new Set(entry.docs)).map((doc, di) => (
                    <span
                      key={di}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-border bg-muted/50 font-mono text-[10px] font-bold uppercase tracking-[0.04em] text-muted-foreground"
                    >
                      <FileText className="w-3 h-3 text-brand shrink-0" /> {doc}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
