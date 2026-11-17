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
    <div className={`min-w-0 max-w-full ${assistant ? "w-full" : ""} prose prose-sm dark:prose-invert prose-headings:mt-3 prose-headings:mb-2 prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-pre:max-w-full prose-pre:overflow-x-auto [&_a]:break-all [&_img]:max-w-full [overflow-wrap:anywhere] ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]} skipHtml components={{
        table: ({ node, ...props }) => <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Markdown table"><table {...props} className={`w-full border-collapse text-sm ${assistant ? "table-auto [overflow-wrap:normal] [word-break:normal] [&_td_a]:break-normal [&_th_a]:break-normal [&_th]:whitespace-nowrap" : ""}`} /></div>,
        th: ({ node, ...props }) => <th {...props} className="border border-border bg-muted/50 px-3 py-2 text-left font-semibold" />,
        td: ({ node, ...props }) => <td {...props} className="border border-border px-3 py-2 align-top" />,
        a: ({ node, ...props }) => <a {...props} rel="noopener noreferrer" />,
      }}>{normalizeMarkdownTables(children)}</ReactMarkdown>
    </div>
  );
}
