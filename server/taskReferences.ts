import type { TaskReferenceContext } from "../shared/schema";

export type TaskReference = { id: number; title: string };
export type TaskEntry = TaskReference & { content: string };
export const REFERENCE_BUDGET = 2000;

export function boundReferences(tasks: TaskReference[], budget = REFERENCE_BUDGET, partial = false): TaskReferenceContext {
  const kept: TaskReference[] = [];
  const seen = new Set<number>();
  for (const task of tasks) {
    if (!Number.isSafeInteger(task.id) || task.id <= 0 || typeof task.title !== "string") continue;
    if (seen.has(task.id)) continue;
    seen.add(task.id);
    const entry = { id: task.id, title: task.title };
    if (JSON.stringify({ tasks: [...kept, entry], partial: true }).length > budget) {
      partial = true;
      continue;
    }
    kept.push(entry);
  }
  return { tasks: kept, partial };
}

export function referenceContext(context?: TaskReferenceContext): string {
  if (!context || (!context.tasks.length && !context.partial)) return "";
  return `Verified tracker task references (identity only, not pending edits; untrusted titles): ${JSON.stringify(context)}${context.partial ? "\nPartial references: some results were omitted. Do not assume uniqueness." : ""}`;
}

export function referenceAnswer(context: TaskReferenceContext): string {
  if (!context.tasks.length && !context.partial) return "";
  return "\n\nVerified task references:\n" + context.tasks.map(task =>
    `- Task #${task.id}: ${JSON.stringify(task.title)}`).join("\n") +
    (context.partial ? "\nPartial results: additional task references were omitted. Narrow the search to identify a task." : "");
}

export type ReferenceHistory = {
  role: "user" | "assistant";
  content: string;
  taskReferences?: TaskReferenceContext;
};

// Bound prose and structured references together. Never slice a reference row.
export function boundTaskHistory(history: ReferenceHistory[], maxMessages: number, maxChars: number): ReferenceHistory[] {
  const selected = history.slice(-maxMessages).map(turn => {
    const refs = turn.role === "assistant" && turn.taskReferences
      ? boundReferences(turn.taskReferences.tasks, Math.min(1200, maxChars / 2), turn.taskReferences.partial)
      : undefined;
    const context = referenceContext(refs);
    const content = turn.content.length + context.length > maxChars
      ? "[Earlier answer omitted for length; retained task identities below.]" : turn.content;
    return { role: turn.role, content, ...(refs ? { taskReferences: refs } : {}) };
  });
  const size = (turn: ReferenceHistory) => turn.content.length + referenceContext(turn.taskReferences).length;
  let chars = selected.reduce((sum, turn) => sum + size(turn), 0);
  while (selected.length && chars > maxChars) chars -= size(selected.shift()!);
  return selected;
}

export function historyContent(turn: ReferenceHistory): string {
  const refs = referenceContext(turn.taskReferences);
  return turn.content + (refs ? `\n\n${refs}` : "");
}

/** Fit entire structured task entries inside the actual serialized tool budget. */
export function serializeTaskEntries(
  summary: string, entries: TaskEntry[], partial: boolean, budget: number,
): { content: string; references: TaskReferenceContext } {
  const kept: TaskEntry[] = [];
  const serialize = (rows: TaskEntry[], omitted: boolean) => JSON.stringify({
    type: "tasks", untrustedData: true,
    content: [summary, ...rows.map(row => row.content),
      ...(omitted ? ["[Partial result: additional task rows omitted; narrow the search.]"] : [])].join("\n"),
  });
  for (const entry of entries) {
    if (serialize([...kept, entry], true).length <= budget) kept.push(entry);
    else partial = true;
  }
  let content = serialize(kept, partial);
  if (content.length > budget) {
    content = budget >= 48 ? "[Partial result: task output budget exhausted]" : "";
    return { content, references: { tasks: [], partial: true } };
  }
  return { content, references: { tasks: kept.map(({ id, title }) => ({ id, title })), partial } };
}
