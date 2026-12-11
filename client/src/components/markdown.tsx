import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";

// Repair only unambiguous collapsed pipe tables, leaving code and normal
// multiline Markdown untouched. Stored/editor text is never modified.
export function normalizeMarkdownTables(text: string): string {
  let fence = "";
  return text.split("\n").map((line) => {
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1][0];
      else if (marker[1][0] === fence) fence = "";
      return line;
    }
    if (fence || /^\s{4}/.test(line) || line.includes("`") || line.includes("\\|")) return line;
    const rows = line.trim().split(/\|[ \t]+\|/);
    if (rows.length < 3) return line;
    const complete = rows.map((row) => `|${row.replace(/^\|/, "").replace(/\|$/, "")}|`);
    const cells = (row: string) => row.slice(1, -1).split("|");
    const delimiter = cells(complete[1]);
    if (delimiter.length < 2 || !delimiter.every(cell => /^\s*:?-{3,}:?\s*$/.test(cell))) return line;
    if (!complete.every(row => cells(row).length === delimiter.length)) return line;
    return complete.join("\n");
  }).join("\n");
}

/** Shared safe Markdown for authored text; raw HTML is deliberately disabled. */
export function Markdown({ children, className = "", variant = "default" }: { children: string; className?: string; variant?: "default" | "assistant" }) {
  // Keep authored descriptions and user bubbles unchanged. Assistant tables
  // retain word-sized intrinsic columns instead of shrinking to single letters.
  const assistant = variant === "assistant";
  return (
    <div className={`min-w-0 max-w-full ${assistant ? "w-full" : ""} prose prose-sm dark:prose-invert prose-headings:font-display prose-headings:uppercase prose-headings:tracking-tight prose-headings:mt-3 prose-headings:mb-2 prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-code:font-mono prose-code:text-[12px] prose-pre:max-w-full prose-pre:overflow-x-auto prose-pre:rounded-[2px] prose-pre:border prose-pre:border-border prose-pre:bg-card prose-pre:text-foreground prose-a:text-brand prose-a:underline-offset-2 [&_a]:break-all [&_img]:max-w-full [overflow-wrap:anywhere] ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]} skipHtml components={{
        table: ({ node, ...props }) => <div className="max-w-full overflow-x-auto rounded-[2px] border border-border" tabIndex={0} role="region" aria-label="Markdown table"><table {...props} className={`w-full border-collapse text-sm my-0 ${assistant ? "table-auto [overflow-wrap:normal] [word-break:normal] [&_td_a]:break-normal [&_th_a]:break-normal [&_th]:whitespace-nowrap" : ""}`} /></div>,
        th: ({ node, ...props }) => <th {...props} className="border-b border-r last:border-r-0 border-border bg-muted/60 px-3 py-2 text-left font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-muted-foreground" />,
        td: ({ node, ...props }) => <td {...props} className="border-b border-r last:border-r-0 border-border px-3 py-2 align-top" />,
        a: ({ node, ...props }) => <a {...props} rel="noopener noreferrer" />,
      }}>{normalizeMarkdownTables(children)}</ReactMarkdown>
    </div>
  );
}
