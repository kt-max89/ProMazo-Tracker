import assert from "node:assert/strict";
import { MODEL_DEFINITIONS, discoverCatalog } from "../server/chatModelCatalog";
import { selectedProvider } from "../server/selectedChatProvider";
import { responseSchema } from "../server/mainChatModel";
const catalog = await discoverCatalog();
for (const model of MODEL_DEFINITIONS) {
  if (!catalog.models.some(m => m.id === model.id)) { console.log(model.id, "NOT DISCOVERED"); continue; }
  try {
    const provider = selectedProvider(model);
    const first = await provider({ system: "You must call verify_lookup before answering.", messages: [{ role: "user", content: "Call verify_lookup with query=check." }],
      tools: [{ name: "verify_lookup", description: "Required read-only verification", input_schema: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false } }] });
    const call = first.content.find(b => b.type === "tool_use");
    assert.ok(call && call.type === "tool_use");
    const final = await provider({ system: "Return answer=verified, no proposal.", messages: [
      { role: "user", content: "Verify." }, { role: "assistant", content: [call] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: call.id, content: "verified" }] },
    ] });
    assert.equal(final.stop_reason, "end_turn");
    const edit = await selectedProvider(model, responseSchema(true))({ system: "Return answer=review and editProposal type=edit_task taskId=1 changes containing ONLY dueDate=null. Omit every other change.", messages: [{ role: "user", content: "Clear task 1 due date." }] });
    const parsed = JSON.parse(edit.content.filter(b => b.type === "text").map(b => b.text).join(""));
    assert.deepEqual(parsed.editProposal.changes, { dueDate: null });
    console.log(model.id, "PASS tools, correlated results, native JSON, isolated null edit");
  } catch (e) { console.log(model.id, "FAIL", e instanceof Error ? e.message : "verification failed"); process.exitCode = 1; }
}
