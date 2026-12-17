import type { SprintReflection } from "@shared/schema";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function preview(value: string, length = 90): string {
  const compact = value.replace(/\s+/g, " ").trim();
  return compact.length > length ? `${compact.slice(0, length - 1)}…` : compact;
}

export function ReflectionsTable({
  reflections,
  onSelect,
}: {
  reflections: SprintReflection[];
  onSelect: (reflection: SprintReflection) => void;
}) {
  return (
    <div className="rounded-[2px] border border-border bg-card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40">
            <TableHead className="font-mono text-[10px] font-bold uppercase tracking-[0.08em]">Person</TableHead>
            <TableHead className="font-mono text-[10px] font-bold uppercase tracking-[0.08em]">Sprint</TableHead>
            <TableHead className="font-mono text-[10px] font-bold uppercase tracking-[0.08em]">Summary</TableHead>
            <TableHead className="font-mono text-[10px] font-bold uppercase tracking-[0.08em]">Impact</TableHead>
            <TableHead className="font-mono text-[10px] font-bold uppercase tracking-[0.08em]">Submitted</TableHead>
            <TableHead className="w-16"><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {reflections.map(reflection => (
            <TableRow
              key={reflection.id}
              data-testid={`row-reflection-${reflection.id}`}
            >
              <TableCell className="font-medium whitespace-nowrap">{reflection.authorName}</TableCell>
              <TableCell className="whitespace-nowrap">
                <span className="rounded-[2px] border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.04em] text-brand">
                  Sprint {reflection.sprintNumber}
                </span>
              </TableCell>
              <TableCell className="max-w-[18rem] truncate" title={reflection.summary}>
                {preview(reflection.summary)}
              </TableCell>
              <TableCell className="max-w-[18rem] truncate" title={reflection.impact}>
                {preview(reflection.impact)}
              </TableCell>
              <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground tabular-nums">
                {new Date(reflection.createdAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </TableCell>
              <TableCell>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onSelect(reflection)}
                  aria-label={`View ${reflection.authorName}'s Sprint ${reflection.sprintNumber} reflection`}
                  title="View full reflection"
                >
                  <Eye className="h-4 w-4" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}