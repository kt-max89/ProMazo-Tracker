import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildMainChatRequest, MAIN_CHAT_MODEL, readMainChatResponse } from "../server/mainChatModel";
import { buildPrompt } from "../server/promptBuilder";
import { validateProposal } from "../server/proposalSchema";

test("main chat targets Sonnet with all system policy, identity, context and history", () => {
  const prompt = buildPrompt({
    message: "What next?", currentUserName: "Viewer", currentUserRole: "user",
    teamSprintContext: "Current team sprint priorities", projectsContext: "Project Alpha",
    history: [{ role: "user", content: "Earlier question" }, { role: "assistant", content: "Earlier answer" }],
  });
  const request = buildMainChatRequest(prompt);
  assert.equal(request.model, "claude-sonnet-4-6");
  assert.equal(MAIN_CHAT_MODEL, request.model);
  assert.match(request.system, /CURRENT USER ROLE: user/);
  assert.match(request.system, /CURRENT USER: Viewer/);
  assert.match(request.system, /Project Alpha/);
  assert.deepEqual(request.messages.slice(0, 2), [
    { role: "user", content: "Earlier question" }, { role: "assistant", content: "Earlier answer" },
  ]);
  assert.match(request.messages.at(-1)!.content, /Current team sprint priorities/);
  assert.equal("tools" in request, false);
  assert.equal("tool_choice" in request, false);
});

test("structured creation and edit outputs preserve separate optional proposal contracts", () => {
  const creation = buildMainChatRequest([{ role: "user", content: "Create task" }]);
  const edit = buildMainChatRequest([{ role: "user", content: "Edit task" }], true);
  assert.equal(creation.output_config.format.type, "json_schema");
  assert.deepEqual(creation.output_config.format.schema.required, ["answer"]);
  assert.deepEqual(Object.keys(creation.output_config.format.schema.properties), ["answer", "proposal", "questions"]);
  assert.deepEqual(Object.keys(edit.output_config.format.schema.properties), ["answer", "editProposal", "questions"]);
  assert.equal(creation.output_config.format.schema.additionalProperties, false);
  const size = (edit.output_config.format.schema.properties as any).editProposal.properties.changes.properties.size;
  assert.deepEqual(size, {
    anyOf: [{ type: "string", enum: ["XXS", "XS", "S", "M", "L", "XL", "XXL"] }, { type: "null" }],
  });
});

test("valid text blocks preserve answers and proposals for existing validators", async () => {
  const draft = { type: "create_task", tasks: [{ title: "Review the launch", description: "Verify the checklist", dueDate: "2030-01-02" }] };
  const content = JSON.stringify({ answer: "Review this draft.", proposal: draft });
  const raw = await readMainChatResponse(new Response(JSON.stringify({
    stop_reason: "end_turn", content: [{ type: "thinking", thinking: "ignored" }, { type: "text", text: content }],
  })));
  assert.equal(raw, content);
  assert.equal(validateProposal(JSON.parse(raw).proposal)?.tasks[0].title, "Review the launch");
});

test("truncation, refusal, malformed and empty answers fail explicitly", async () => {
  for (const body of [
    { stop_reason: "max_tokens", content: [{ type: "text", text: '{"answer":"unfinished' }] },
    { stop_reason: "refusal", content: [] },
    { stop_reason: "end_turn", content: [{ type: "text", text: "not JSON" }] },
    { stop_reason: "end_turn", content: [{ type: "text", text: '{"answer":" "}' }] },
  ]) await assert.rejects(readMainChatResponse(new Response(JSON.stringify(body))), /Sonnet/);
});

test("upstream failures never expose response bodies and never silently fall back", async () => {
  await assert.rejects(readMainChatResponse(new Response("sensitive upstream details", { status: 429 })), error => {
    assert.match(String(error), /HTTP 429/);
    assert.doesNotMatch(String(error), /sensitive upstream details/);
    return true;
  });
  const router = readFileSync(new URL("../server/toolIntentSelector.ts", import.meta.url), "utf8");
  const embeddings = readFileSync(new URL("../server/openai.ts", import.meta.url), "utf8");
  assert.doesNotMatch(router, /anthropic|mainChatModel|claude-sonnet/);
  assert.match(router, /model: "gpt-4o-mini"/);
  assert.match(embeddings, /model: "text-embedding-3-small"/);
});
