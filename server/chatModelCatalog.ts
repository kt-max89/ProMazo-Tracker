import { ChatConfigurationError } from "./claudeProvider";
import { providerFetch, type ChatModel } from "./selectedChatProvider";

// Explicit capability-vetted definitions, never a blanket allowlist of IDs from discovery.
export const MODEL_DEFINITIONS: ChatModel[] = [
  { id: "claude-sonnet-4-6", provider: "anthropic", name: "Claude Sonnet 4.6" },
  { id: "claude-sonnet-5-5", provider: "anthropic", name: "Claude Sonnet 5.5" },
  { id: "claude-haiku-4-5-20251001", provider: "anthropic", name: "Claude Haiku 4.5" },
  { id: "claude-opus-4-6", provider: "anthropic", name: "Claude Opus 4.6" },
  { id: "gpt-4.1", provider: "openai", name: "GPT-4.1" },
  { id: "gpt-4.1-mini", provider: "openai", name: "GPT-4.1 mini" },
  { id: "gpt-4o-mini", provider: "openai", name: "GPT-4o mini" },
  { id: "gpt-5.4-mini", provider: "openai", name: "GPT-5.4 mini" },
];
export type ModelCatalog = { models: ChatModel[]; defaultId: string | null; warnings: string[] };
let cached: { until: number; value: ModelCatalog } | undefined;
let pending: Promise<ModelCatalog> | undefined;
export async function discoverCatalog(fetcher = providerFetch): Promise<ModelCatalog> {
  const warnings: string[] = [];
  const groups = await Promise.all((["anthropic", "openai"] as const).map(async provider => {
    try {
      const data = await fetcher(provider, "models?limit=100");
      if (!Array.isArray(data.data)) throw Error("Invalid discovery");
      const ids = new Set(data.data.map((m: any) => m.id));
      return MODEL_DEFINITIONS.filter(m => m.provider === provider && ids.has(m.id));
    } catch {
      warnings.push(`${provider} models could not be loaded. Retry shortly or contact an admin.`);
      return [];
    }
  }));
  const models = groups.flat();
  return { models, defaultId: models[0]?.id ?? null, warnings };
}
export function getChatModelCatalog(): Promise<ModelCatalog> {
  if (cached && cached.until > Date.now()) return Promise.resolve(cached.value);
  return pending ??= discoverCatalog().then(value => {
    cached = { value, until: Date.now() + (value.warnings.length ? 30_000 : 300_000) };
    return value;
  }).finally(() => { pending = undefined; });
}
export async function resolveChatModel(id: unknown): Promise<ChatModel> {
  const catalog = await getChatModelCatalog();
  const model = catalog.models.find(m => m.id === (id === undefined ? catalog.defaultId : id));
  if (!model) throw new ChatConfigurationError("This chat model is unavailable. Refresh the model list and choose an available model.");
  return { ...model };
}
