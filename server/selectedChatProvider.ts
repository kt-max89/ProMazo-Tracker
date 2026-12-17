import { CHAT_OUTPUT_SCHEMA, ChatConfigurationError, type ClaudeProvider, type ClaudeRequest, type ClaudeResponse } from "./claudeProvider";

export type ChatModel = { id: string; provider: "openai" | "anthropic"; name: string };

// OpenAI requires every property to be required. A reserved omission marker, rather
// than null, preserves the distinction between omitted edits and explicit clears.
export function strictSchema(schema: any): any {
  if (Array.isArray(schema)) return schema.map(strictSchema);
  if (!schema || typeof schema !== "object") return schema;
  const result: any = Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, strictSchema(v)]));
  if (schema.properties) {
    result.required = Object.keys(schema.properties);
    result.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => [
      key, (schema.required ?? []).includes(key) ? strictSchema(value) : { anyOf: [
        strictSchema(value),
        { type: "string", enum: ["__OMITTED__"] },
      ] },
    ]));
  }
  return result;
}
export function decodeOmissions(value: any): any {
  if (Array.isArray(value)) return value.map(decodeOmissions);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([, v]: any) =>
    v !== "__OMITTED__")
    .map(([k, v]) => [k, decodeOmissions(v)]));
}
export async function providerFetch(provider: ChatModel["provider"], path: string, body?: unknown) {
  const key = process.env[provider === "openai" ? "OPENAI_API_KEY" : "ANTHROPIC_API_KEY"];
  if (!key) throw new ChatConfigurationError(`${provider} is not configured. Choose another model or contact an admin.`);
  try {
    const response = await fetch(`https://api.${provider}.com/v1/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", ...(provider === "openai"
        ? { Authorization: `Bearer ${key}` }
        : { "x-api-key": key, "anthropic-version": "2023-06-01" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(body === undefined ? 15_000 : 120_000),
    });
    if (!response.ok) throw new ChatConfigurationError(`${provider} could not serve the selected model (HTTP ${response.status}). Retry or choose another model. No task changes were saved.`);
    return await response.json();
  } catch (error) {
    if (error instanceof ChatConfigurationError) throw error;
    throw new ChatConfigurationError(`${provider} did not respond successfully. Retry or choose another model. No task changes were saved.`);
  }
}

export function selectedProvider(model: ChatModel, schema: object = CHAT_OUTPUT_SCHEMA): ClaudeProvider {
  return async (request: ClaudeRequest): Promise<ClaudeResponse> => {
    if (model.provider === "anthropic") {
      const data = await providerFetch("anthropic", "messages", {
        model: model.id, max_tokens: 8192, ...request,
        output_config: { format: { type: "json_schema", schema } },
      });
      if (!Array.isArray(data.content)) throw new ChatConfigurationError("Invalid model response. Please retry.");
      return data;
    }
    const messages: any[] = [{ role: "system", content: request.system +
      '\nFor optional JSON fields that do not apply, use the string "__OMITTED__". Null means an explicit clear, never omission.' }];
    for (const turn of request.messages) {
      if (typeof turn.content === "string") messages.push(turn);
      else if (turn.role === "assistant") messages.push({
        role: "assistant", content: turn.content.filter(b => b.type === "text").map(b => b.text).join("") || null,
        tool_calls: turn.content.filter(b => b.type === "tool_use").map(b => ({
          id: b.id, type: "function", function: { name: b.name, arguments: JSON.stringify(b.input) },
        })),
      });
      else for (const block of turn.content) {
        if (block.type === "tool_result") messages.push({ role: "tool", tool_call_id: block.tool_use_id, content: block.content });
        else if (block.type === "text") messages.push({ role: "user", content: block.text });
      }
    }
    const data = await providerFetch("openai", "chat/completions", {
      model: model.id, messages, max_completion_tokens: 8192,
      response_format: { type: "json_schema", json_schema: { name: "chat_answer", strict: true, schema: strictSchema(schema) } },
      ...(request.tools?.length ? {
        tools: request.tools.map(tool => ({ type: "function", function: {
          name: tool.name, description: tool.description, parameters: tool.input_schema,
        } })), tool_choice: request.tool_choice?.type ?? "auto",
      } : {}),
    });
    const choice = data.choices?.[0];
    if (!choice || choice.message.refusal || !["stop", "tool_calls"].includes(choice.finish_reason))
      throw new ChatConfigurationError("The selected model could not finish its reply. Narrow your request or choose another model.");
    const content: ClaudeResponse["content"] = [];
    if (choice.message.content) {
      try { content.push({ type: "text", text: JSON.stringify(decodeOmissions(JSON.parse(choice.message.content))) }); }
      catch { throw new ChatConfigurationError("The selected model returned invalid JSON. Please retry."); }
    }
    for (const call of choice.message.tool_calls ?? []) {
      let input: unknown;
      try { input = JSON.parse(call.function.arguments); } catch { input = {}; }
      content.push({ type: "tool_use", id: call.id, name: call.function.name, input });
    }
    return { content, stop_reason: choice.finish_reason === "stop" ? "end_turn" : "tool_use" };
  };
}
