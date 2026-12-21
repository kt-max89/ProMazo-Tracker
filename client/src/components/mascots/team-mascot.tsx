import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { Team } from "@shared/schema";
import { MASCOT_BASES, MASCOT_LABELS, MASCOT_OUTFITS, MASCOT_HAIR, MASCOT_OUTFIT_LABELS, MASCOT_HAIR_LABELS, canCustomizeMascot, mascotFor, mascotSchema, type Mascot } from "@shared/mascots";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { SpriteCanvas } from "./sprite-canvas";

const fieldClass = "mt-1 h-9 w-full rounded-[2px] border border-border bg-background px-2 text-sm";
export function TeamMascot({ team }: { team: Team }) {
  const { user } = useAuth();
  const canEdit = canCustomizeMascot(team.id, user);
  const current = mascotFor(team);
  const [draft, setDraft] = useState<Mascot | null>(null);
  const [dancing, setDancing] = useState(0);
  useEffect(() => { if (!canEdit) setDraft(null); }, [canEdit]);
  const { toast } = useToast();
  const save = useMutation({
    mutationFn: (mascot: Mascot | null) => apiRequest("PATCH", `/api/teams/${team.id}/mascot`, { mascot }).then(r => r.json() as Promise<Team>),
    onSuccess: updated => {
      queryClient.setQueryData(["/api/teams", team.id], updated);
      queryClient.setQueryData<Team[]>(["/api/teams"], old => old?.map(t => t.id === updated.id ? updated : t));
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      setDraft(null);
      toast({ title: "Team mascot saved" });
    },
    onError: (error: Error) => toast({ title: "Could not save mascot", description: error.message, variant: "destructive" }),
  });
  const shown = canEdit && draft ? draft : current;
  const valid = mascotSchema.safeParse(shown);
  return (
    <section className="rounded-[2px] border border-border bg-card p-5" aria-label="Team mascot">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-[120px] w-[100px] shrink-0 items-center justify-center rounded-[2px] border border-border bg-muted/40">
          <SpriteCanvas key={dancing} mascot={valid.success ? valid.data : current} celebrating={dancing !== 0} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-brand">Team mascot</p>
          <h2 className="mt-1 break-words text-xl font-bold">{shown.name || current.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">Your team's pixel cheerleader.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {canEdit && !draft && <Button variant="outline" size="sm" onClick={() => { setDraft({ ...current }); setDancing(0); }}>Customize</Button>}
            <Button variant="ghost" size="sm" onClick={() => setDancing(n => n + 1)}>Preview dance</Button>
          </div>
          {!canEdit && <p className="mt-2 text-xs text-muted-foreground">Join this team to customize its mascot.</p>}
        </div>
      </div>
      {canEdit && draft && <form className="mt-5 space-y-4 border-t border-border pt-4" onSubmit={e => { e.preventDefault(); if (canEdit && valid.success) save.mutate(valid.data); }}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium">Name<input className={fieldClass} maxLength={24} required value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
          <label className="text-xs font-medium">Character<select className={fieldClass} value={draft.base} onChange={e => setDraft({ ...draft, base: e.target.value as Mascot["base"] })}>{MASCOT_BASES.map((base, i) => <option key={base} value={base}>{MASCOT_LABELS[i]}</option>)}</select></label>
          <label className="text-xs font-medium">Outfit<select className={fieldClass} value={draft.outfit ?? ""} onChange={e => setDraft({ ...draft, outfit: (e.target.value || undefined) as Mascot["outfit"] })}><option value="">Original</option>{MASCOT_OUTFITS.map(outfit => <option key={outfit} value={outfit}>{MASCOT_OUTFIT_LABELS[outfit]}</option>)}</select></label>
          <label className="text-xs font-medium">Hair style<select className={fieldClass} value={draft.style ?? ""} onChange={e => setDraft({ ...draft, style: (e.target.value || undefined) as Mascot["style"] })}><option value="">Original</option>{MASCOT_HAIR.map(style => <option key={style} value={style}>{MASCOT_HAIR_LABELS[style]}</option>)}</select></label>
          <label className="text-xs font-medium">Skin tone<select className={fieldClass} value={draft.skin ?? ""} onChange={e => setDraft({ ...draft, skin: e.target.value === "" ? undefined : Number(e.target.value) })}><option value="">Original</option>{Array.from({ length: 8 }, (_, i) => <option key={i} value={i}>Tone {i + 1}</option>)}</select></label>
          <div className="grid grid-cols-2 gap-3">{(["hair", "top"] as const).map(key => <MascotColorField key={key} label={key === "hair" ? "Hair color" : "Clothing color"} value={draft[key]} onChange={value => setDraft({ ...draft, [key]: value })} />)}</div>
        </div>
        {!valid.success && <p role="alert" className="text-sm text-destructive">{valid.error.issues[0]?.message}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={save.isPending || !valid.success}>{save.isPending ? "Saving…" : "Save mascot"}</Button>
          <Button type="button" size="sm" variant="ghost" disabled={save.isPending} onClick={() => { setDraft(null); setDancing(0); }}>Cancel</Button>
          <Button type="button" size="sm" variant="ghost" disabled={save.isPending} onClick={() => save.mutate(null)}>Reset to default</Button>
        </div>
      </form>}
    </section>
  );
}


// An unset color is not a swatch. Keep the picker draft separate until explicitly
// applied, so opening/cancelling it never changes the original character.
function MascotColorField({ label, value, onChange }: { label: string; value?: string; onChange: (value?: string) => void }) {
  const [pending, setPending] = useState<string | null>(null);
  return <div className="min-w-0 space-y-1 text-xs font-medium">
    <p>{label}</p>
    {value ? <>
      <input aria-label={label} type="color" className={fieldClass} value={value} onChange={e => onChange(e.target.value)} />
      <button type="button" className="text-muted-foreground underline" aria-label={`Use original ${label.toLowerCase()}`} onClick={() => { setPending(null); onChange(undefined); }}>Original</button>
    </> : <>
      <p className="text-muted-foreground">Original</p>
      {pending === null ? <Button type="button" variant="outline" size="sm" aria-label={`Choose ${label.toLowerCase()}`} onClick={() => setPending("#000000")}>Choose color</Button> : <>
        <input aria-label={`Choose ${label.toLowerCase()}`} type="color" className={fieldClass} value={pending} onChange={e => setPending(e.target.value)} />
        <div className="flex flex-wrap gap-1">
          <Button type="button" size="sm" onClick={() => { onChange(pending); setPending(null); }}>Use color</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setPending(null)}>Cancel</Button>
        </div>
      </>}
    </>}
  </div>;
}
