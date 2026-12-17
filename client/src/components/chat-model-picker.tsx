import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
type Catalog = { models: { id: string; name: string; provider: string }[]; defaultId: string | null; warnings: string[] };
export function useChatModel(userId: number | undefined) {
  const catalog = useQuery<Catalog>({ queryKey: ["/api/chat-models"], staleTime: 300_000, enabled: !!userId });
  const [preference, setPreference] = useState<{ userId: number; id: string } | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!userId || !catalog.data || !catalog.data.models.length) return;
    let saved: string | null = null;
    try { saved = localStorage.getItem(`chat-model:${userId}`); } catch { /* storage may be blocked */ }
    const valid = catalog.data.models.some(m => m.id === saved);
    const id = valid ? saved! : catalog.data.defaultId!;
    setPreference({ userId, id });
    setNotice(saved && !valid ? "Your previous model is unavailable. The available default has been selected." : "");
    // Keep an unavailable stored choice until the user explicitly chooses a
    // replacement, so repeated effects/reloads cannot hide the reset notice.
  }, [userId, catalog.data]);
  const id = preference && preference.userId === userId && catalog.data?.models.some(m => m.id === preference.id) ? preference.id : "";
  function select(id: string) {
    if (!userId) return;
    setPreference({ userId, id }); setNotice("");
    try { localStorage.setItem(`chat-model:${userId}`, id); } catch { setNotice("Browser storage is unavailable; this choice will not persist after reload."); }
  }
  return { catalog, id, select, notice };
}
export function ChatModelPicker({ model, disabled }: { model: ReturnType<typeof useChatModel>; disabled: boolean }) {
  return <div className="w-full mb-3 text-xs space-y-1.5">
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="chat-model" className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Chat model</label>
      <select id="chat-model" data-testid="chat-model" value={model.id} onChange={e => model.select(e.target.value)}
        disabled={disabled || !model.id || model.catalog.isFetching}
        aria-describedby="chat-model-help" className="block w-full sm:w-auto sm:min-w-[220px] sm:max-w-xs rounded-[2px] border border-input bg-card px-2.5 py-1.5 font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50">
        {!model.id && <option value="">{model.catalog.isFetching ? "Loading models…" : "No models available"}</option>}
        {["openai", "anthropic"].map(provider => <optgroup key={provider} label={provider === "openai" ? "OpenAI" : "Anthropic"}>
          {model.catalog.data?.models.filter(m => m.provider === provider).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </optgroup>)}
      </select>
    </div>
    <p id="chat-model-help" className="text-[11px] text-muted-foreground">Applies to subsequent answers and task drafts, not historical replies. Internal routing, titles, and search embeddings are unchanged.</p>
    {model.notice && <p role="status" className="rounded-[2px] border border-primary/30 bg-primary/5 px-2.5 py-1.5 font-mono text-[11px] text-foreground">{model.notice}</p>}
    {(model.catalog.isError || !!model.catalog.data?.warnings.length || !model.catalog.data?.models.length) && !model.catalog.isFetching &&
      <p role="alert" className="rounded-[2px] border border-destructive/40 bg-destructive/5 px-2.5 py-1.5 text-xs text-destructive">{model.catalog.data?.warnings.join(" ") || "Could not load chat models."}{" "}
        <button type="button" disabled={disabled} className="font-mono font-bold uppercase tracking-[0.06em] underline" onClick={() => void model.catalog.refetch()}>Retry model list</button></p>}
  </div>;
}
