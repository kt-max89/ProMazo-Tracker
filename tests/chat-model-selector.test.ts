import test from "node:test";
import assert from "node:assert/strict";
import { discoverCatalog, resolveChatModel } from "../server/chatModelCatalog";
import { strictSchema, decodeOmissions, selectedProvider } from "../server/selectedChatProvider";
import { responseSchema } from "../server/mainChatModel";

test("discovery intersects vetted definitions and reports sanitized provider failures", async () => {
  const catalog = await discoverCatalog(async provider => {
    if (provider === "anthropic") throw Error("private credential details");
    return { data: [{ id: "gpt-4.1" }, { id: "text-embedding-3-small" }, { id: "unknown-chat" }] };
  });
  assert.deepEqual(catalog.models.map(m => m.id), ["gpt-4.1"]);
  assert.equal(catalog.defaultId, "gpt-4.1");
  assert.doesNotMatch(JSON.stringify(catalog), /private credential/);
});
test("strict schemas preserve explicit null clears independently of omitted edits", () => {
  const schema = strictSchema(responseSchema(true));
  assert.deepEqual(schema.required, ["answer", "editProposal", "questions"]);
  assert.deepEqual(decodeOmissions({ answer: "review", editProposal: { changes: {
    title: "__OMITTED__", dueDate: null, assigneeIds: [],
  } } }), { answer: "review", editProposal: { changes: { dueDate: null, assigneeIds: [] } } });
});
test("provider errors are sanitized and never fall back; absent key fails explicitly", async () => {
  const oldFetch = globalThis.fetch, oldKey = process.env.OPENAI_API_KEY;
  try {
    delete process.env.OPENAI_API_KEY;
    await assert.rejects(selectedProvider({ id: "gpt-4.1", name: "test", provider: "openai" })({ system: "", messages: [] }), /not configured/);
    process.env.OPENAI_API_KEY = "test-only";
    let calls = 0;
    globalThis.fetch = async () => { calls++; return new Response("secret upstream body", { status: 429 }); };
    await assert.rejects(selectedProvider({ id: "gpt-4.1", name: "test", provider: "openai" })({ system: "", messages: [] }), error => {
      assert.match(String(error), /HTTP 429/); assert.doesNotMatch(String(error), /secret upstream/); return true;
    });
    assert.equal(calls, 1);
    globalThis.fetch = async () => Response.json({ data: [{ id: "gpt-4.1" }] });
    await assert.rejects(resolveChatModel("embedding-invalid"), /unavailable/);
    await assert.rejects(resolveChatModel({ id: "gpt-4.1" }), /unavailable/);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = oldKey;
  }
});
