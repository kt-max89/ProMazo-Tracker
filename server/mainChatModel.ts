import type OpenAI from "openai";
import { taskStatuses } from "@shared/schema";
import { selectedProvider, type ChatModel } from "./selectedChatProvider";
import { clarifyingQuestionsOutputSchema } from "../shared/clarifyingQuestion";

export const MAIN_CHAT_MODEL = "claude-sonnet-4-6";
const text = { type: "string" };
const nullableText = { type: ["string", "null"] };
const nullableId = { type: ["integer", "null"] };
const sizes = ["XXS", "XS", "S", "M", "L", "XL", "XXL"];

// These constrain transport output only. Existing proposal/edit validators and
// explicit approval remain the authority for all changes.
export function responseSchema(editMode: boolean) {
  const proposal = editMode ? {
    type: "object",
    properties: {
      type: { type: "string", enum: ["edit_task"] },
      taskId: { type: "integer" },
      changes: {
        type: "object",
        properties: {
          title: text, description: nullableText,
          status: { type: "string", enum: [...taskStatuses] },
          isBlocked: { type: "boolean" }, blockedReason: nullableText,
          // Keep null clearing, but avoid a nullable enum type array: the
          // provider's schema validator rejects its string enum members.
          size: { anyOf: [{ type: "string", enum: sizes }, { type: "null" }] },
          dueDate: nullableText,
          assigneeIds: { type: "array", items: { type: "integer" } },
          projectId: nullableId, milestoneId: nullableId, sprintId: nullableId,
        },
        additionalProperties: false,
      },
    },
    required: ["type", "taskId", "changes"],
    additionalProperties: false,
  } : {
    type: "object",
    properties: {
      type: { type: "string", enum: ["create_task"] },
      tasks: {
        type: "array", minItems: 1,
        items: {
          type: "object",
          properties: {
            title: text, description: text, assignedToName: text,
            assigneeIds: { type: "array", items: { type: "integer" } },
            projectName: text, milestoneName: text, dueDate: text,
            size: { type: "string", enum: sizes }, sprintId: nullableId,
          },
          required: ["title"],
          additionalProperties: false,
        },
      },
    },
    required: ["type", "tasks"],
    additionalProperties: false,
  };
  return {
    type: "object",
    properties: { answer: text, [editMode ? "editProposal" : "proposal"]: proposal, questions: clarifyingQuestionsOutputSchema },
    required: ["answer"],
    additionalProperties: false,
  };
}

export function buildMainChatRequest(
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
  editMode = false,
) {
  const system: string[] = [];
  const conversation: { role: "user" | "assistant"; content: string }[] = [];
  for (const message of messages) {
    if (typeof message.content !== "string") throw new Error("Main chat requires text messages.");
    if (message.role === "system" || message.role === "developer") system.push(message.content);
    else if (message.role === "user" || message.role === "assistant") {
      conversation.push({ role: message.role, content: message.content });
    } else throw new Error("Main chat cannot execute tools.");
  }
  return {
    model: MAIN_CHAT_MODEL,
    max_tokens: 8192,
    system: system.join("\n\n"),
    messages: conversation,
    output_config: { format: { type: "json_schema", schema: responseSchema(editMode) } },
  };
}

export async function readMainChatResponse(response: Response): Promise<string> {
  if (!response.ok) {
    // Never expose raw upstream error bodies or request headers to clients/logs.
    throw new Error(`Sonnet chat request failed (HTTP ${response.status}). Please try again.`);
  }
  const body = await response.json();
  if (body.stop_reason === "max_tokens") throw new Error("Sonnet's reply exceeded the response limit. Please narrow the request.");
  if (body.stop_reason !== "end_turn") throw new Error("Sonnet could not complete this reply. Please try again.");
  const content = (body.content ?? [])
    .filter((block: { type: string }) => block.type === "text")
    .map((block: { text: string }) => block.text).join("");
  let parsed;
  try { parsed = JSON.parse(content); }
  catch { throw new Error("Sonnet returned an invalid chat response. Please try again."); }
  if (typeof parsed?.answer !== "string" || !parsed.answer.trim()) {
    throw new Error("Sonnet returned an empty chat response. Please try again.");
  }
  return content;
}

export const mainChatModel = {
  async complete(messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[], editMode = false, model?: ChatModel, editFields?: string[]): Promise<string> {
    if (model) {
      const request = buildMainChatRequest(messages, editMode);
      const schema = responseSchema(editMode);
      // The same latest-turn field boundary enforced by application validation
      // also constrains generation; untouched fields cannot become null clears.
      if (editMode && editFields) {
        const changes = (schema.properties as any).editProposal.properties.changes;
        changes.properties = Object.fromEntries(Object.entries(changes.properties)
          .filter(([field]) => editFields.includes(field)));
      }
      const result = await selectedProvider(model, schema)({ system: request.system, messages: request.messages });
      return readMainChatResponse(new Response(JSON.stringify(result)));
    }
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error("Main chat is unavailable: ANTHROPIC_API_KEY is not configured.");
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify(buildMainChatRequest(messages, editMode)),
      signal: AbortSignal.timeout(120_000),
    });
    return readMainChatResponse(response);
  },
};
