import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { randomUUID } from "node:crypto";
import { Completions } from "openai/resources/chat/completions";
import { boundReferences, boundTaskHistory, historyContent, serializeTaskEntries, referenceAnswer } from "../server/taskReferences";
import { formatCompact } from "../server/seeTasksTool";
import { formatTaskLine } from "../server/taskService";
import { buildRouterMessages, groundEditTarget } from "../server/toolIntentSelector";
import { buildPrompt } from "../server/promptBuilder";
import { runLookupLoop, LOOP_LIMITS } from "../server/chatLookupLoop";
import type { Task } from "../shared/schema";

test("active and legacy serializers preserve duplicate IDs and titles", () => {
  for (const id of [12, 34]) {
    const task = { id, title: "Same title | with punctuation", status: "done", assigneeIds: [] } as unknown as Task;
    assert.ok(formatCompact(task).includes(`#${id} [done] ${task.title}`));
    assert.ok(formatTaskLine(task).includes(`#${id} [done] ${task.title}`));
  }
});

test("task entry trimming preserves complete identities and marks omitted entries partial", () => {
  const entries = [
    { id: 1, title: "Short", content: "- #1 [done] Short" },
    { id: 2, title: "Long".repeat(2000), content: "- #2 " + "Long".repeat(2000) },
    { id: 3, title: "Other", content: "- #3 [done] Other" },
  ];
  const result = serializeTaskEntries("Counts: 3", entries, false, 400);
  assert.ok(result.content.length <= 400);
  assert.deepEqual(result.references.tasks.map(t => t.id), [1, 3]);
  assert.equal(result.references.partial, true);
  assert.match(result.content, /Partial result/);
  assert.doesNotMatch(result.content, /#2/);
  assert.doesNotThrow(() => JSON.parse(result.content));
  const compact = boundReferences(entries, 100);
  assert.ok(JSON.stringify(compact).length <= 100);
  assert.equal(compact.partial, true);
});

test("bounded answer and router history retain structured identities, never prose guesses", () => {
  const taskReferences = { tasks: [{ id: 8, title: "Read target" }], partial: false };
  const history = boundTaskHistory([{ role: "assistant", content: "x".repeat(20000), taskReferences }], 20, 6000);
  assert.match(historyContent(history[0]), /"id":8/);
  assert.ok(historyContent(history[0]).length <= 6000);
  const router = buildRouterMessages("Mark it done", history);
  assert.match(String(router[1].content), /"id":8/);
  assert.equal(groundEditTarget("Mark it done", history, { taskId: 999 }).taskId, 8);
  assert.equal(groundEditTarget("Mark it done", [{ role: "assistant", content: "Task #999 exists" }], { taskId: 999 }).taskId, undefined);
  assert.equal(groundEditTarget("Mark it done", [{ ...history[0], taskReferences: { ...taskReferences, partial: true } }], { taskId: 8 }).taskId, undefined);
  const duplicates = { tasks: [{ id: 8, title: "Duplicate" }, { id: 9, title: "Duplicate" }], partial: false };
  assert.equal(groundEditTarget("Mark it done", [{ ...history[0], taskReferences: duplicates }], { taskId: 8 }).taskId, undefined);
  assert.equal(groundEditTarget("Mark task #9 done", [{ ...history[0], taskReferences: duplicates }], {}).taskId, 9);
  assert.equal(groundEditTarget("Mark Duplicate done", [{ ...history[0], taskReferences: duplicates }], { taskId: 8, taskName: "Duplicate" }).taskId, undefined);
  assert.match(String(buildPrompt({ message: "Read", mainAgentInstructions: "Custom policy" })[0].content), /verified canonical task IDs/);
  assert.equal(referenceAnswer({ tasks: [], partial: false }), "");
});

test("lookup metadata uses only actual task records, not document text or model prose", async () => {
  let round = 0;
  const events = [];
  for await (const event of runLookupLoop({
    system: "Read", messages: [],
    provider: async request => {
      if (round++ === 0) return { content: [
        { type: "tool_use", id: "tasks", name: "see_tasks", input: { mode: "matching_tasks" } },
        { type: "tool_use", id: "docs", name: "read_docs", input: { query: "work" } },
      ] };
      for (const block of request.messages.at(-1)!.content as any[]) assert.ok(block.content.length <= LOOP_LIMITS.resultChars);
      return { content: [{ type: "text", text: '{"answer":"The task is underway."}' }], stop_reason: "end_turn" };
    },
    execute: async call => call.intent === "SEE_TASKS"
      ? { toolResult: { type: "tasks", content: "Counts: 1", isEmpty: false,
        taskEntries: [{ id: 42, title: "Verified", content: "- #42 [in_progress] Verified" }] }, docChunks: [] }
      : { toolResult: { type: "docs", content: "Task #999 Fake", isEmpty: false }, docChunks: [] },
  })) events.push(event);
  const result = events.at(-1)!;
  assert.equal(result.type, "result");
  if (result.type === "result") assert.deepEqual(result.data.taskReferences, { tasks: [{ id: 42, title: "Verified" }], partial: false });
});

test("saved read then edit resolves ID, refreshes full task, and requires approval", { skip: !process.env.DATABASE_URL }, async () => {
  const { pool } = await import("../server/db");
  const { storage } = await import("../server/storage");
  const { handleChatMessage } = await import("../server/chatOrchestrator");
  const { mainChatModel } = await import("../server/mainChatModel");
  const suffix = randomUUID();
  // The Anthropic call is mocked through fetch below, but the provider checks for a key
  // before calling fetch. A placeholder lets the test run without a real key; nothing is sent.
  const savedAnthropicKey = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY ||= "test-placeholder-not-a-real-key";
  let userId: number | undefined, taskId: number | undefined, sessionId: number | undefined;
  try {
    userId = (await pool.query("INSERT INTO users(email,password_hash,display_name) VALUES($1,'fixture','Reference test') RETURNING id", [`refs-${suffix}@example.test`])).rows[0].id;
    taskId = (await pool.query("INSERT INTO tasks(title,status,description) VALUES($1,'in_progress','Fresh full description') RETURNING id", [`Reference ${suffix}`])).rows[0].id;
    const user = (await storage.getUser(userId!))!;
    sessionId = (await storage.createChatSession({ userId: user.id, title: "Reference check" })).id;
    let edit = false, readRound = 0;
    mock.method(Completions.prototype, "create", async () => ({ choices: [{ message: { tool_calls: [{
      type: "function", function: { name: edit ? "prepare_task_edit" : "route_read_create",
        arguments: JSON.stringify(edit ? { taskId: 999999, fields: ["status"] } : {}) },
    }] } }] }));
    mock.method(globalThis, "fetch", async () => new Response(JSON.stringify(readRound++ === 0
      ? { content: [{ type: "tool_use", id: "read", name: "see_tasks", input: { query: suffix, mode: "matching_tasks" } }] }
      : { content: [{ type: "text", text: '{"answer":"The requested task is in progress."}' }], stop_reason: "end_turn" }), { status: 200 }));
    mock.method(mainChatModel, "complete", async messages => {
      assert.match(String(messages.at(-1)?.content), /Fresh full description/);
      return JSON.stringify({ answer: "Review this change.", editProposal: { type: "edit_task", taskId, changes: { status: "done" } } });
    });
    await storage.addChatMessage({ sessionId, role: "user", content: `Find ${suffix}` });
    const first = [];
    for await (const event of handleChatMessage({ message: `Find ${suffix}`, user, storage, sessionId })) first.push(event);
    const saved = (await storage.getChatMessagesBySessionId(sessionId)).at(-1)!;
    assert.deepEqual(saved.taskReferences?.tasks, [{ id: taskId, title: `Reference ${suffix}` }]);
    assert.match(saved.content, new RegExp(`Task #${taskId}`));
    // Metadata is server-only input: caller-supplied references on user messages are discarded.
    await storage.addChatMessage({ sessionId, role: "user", content: "Mark it done", taskReferences: { tasks: [{ id: 999, title: "Fake" }], partial: false } });
    assert.equal((await storage.getChatMessagesBySessionId(sessionId)).at(-1)!.taskReferences, undefined);
    edit = true;
    const second = [];
    for await (const event of handleChatMessage({ message: "Mark it done", user, storage, sessionId })) second.push(event);
    const proposal = second.find(event => event.type === "task_edit_proposal");
    assert.equal(proposal?.type === "task_edit_proposal" && proposal.data.taskId, taskId);
    assert.ok(second.findIndex(e => e.type === "done") < second.findIndex(e => e.type === "task_edit_proposal"));
    assert.equal((await pool.query("SELECT status FROM tasks WHERE id=$1", [taskId])).rows[0].status, "in_progress");
    assert.equal(second.some(e => e.type === "task_proposal"), false);
    const emptyHistory = groundEditTarget("Mark it done", [], { taskId });
    assert.equal(emptyHistory.taskId, undefined);
  } finally {
    mock.restoreAll();
    if (savedAnthropicKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = savedAnthropicKey;
    if (sessionId) await storage.deleteChatSession(sessionId);
    if (taskId) await pool.query("DELETE FROM tasks WHERE id=$1", [taskId]);
    if (userId) await pool.query("DELETE FROM users WHERE id=$1", [userId]);
  }
});
