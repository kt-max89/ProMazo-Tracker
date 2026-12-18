import { useState } from "react";
import { Link } from "wouter";
import { Check, Lock, Plus, X } from "lucide-react";
import {
  HORIZON_LABELS, TAG_LABELS, TAGS, TRACK_LABELS, TRACKS, finishSetup, newItemId, setupStatus,
  type BigDate, type Capacity, type CheckIn, type HorizonId, type QuestItem, type QuestState, type SprintPlan, type TagId, type TrackId,
} from "@shared/questLog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trackColor } from "@/lib/quest-log";

type Update = (change: (current: QuestState) => QuestState) => void;

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand">{children}</p>;
}

export function DemoNote({ children }: { children: React.ReactNode }) {
  return <span className="rounded-[2px] border border-dashed border-border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{children}</span>;
}

function TagGlyph({ tag, track, done }: { tag: TagId; track: TrackId; done?: boolean }) {
  const c = trackColor(track);
  const fill = done ? c : "transparent";
  return <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" className="shrink-0">
    {tag === "main" ? <rect x="2.5" y="2.5" width="7" height="7" transform="rotate(45 6 6)" fill={fill} stroke={c} strokeWidth="1.8" />
      : tag === "want" ? <circle cx="6" cy="6" r="4.2" fill={fill} stroke={c} strokeWidth="1.8" />
        : <path d="M6 1.5 L10.5 10 L1.5 10Z" fill={fill} stroke={c} strokeWidth="1.8" />}
  </svg>;
}

export function TagSelect({ value, onChange, label, disabled }: { value: TagId; onChange: (tag: TagId) => void; label: string; disabled?: boolean }) {
  return <Select value={value} onValueChange={next => onChange(next as TagId)} disabled={disabled}>
    <SelectTrigger className="h-8 w-[150px] font-mono text-[11px] uppercase tracking-[0.04em]" aria-label={label}><SelectValue /></SelectTrigger>
    <SelectContent>{TAGS.map(tag => <SelectItem key={tag} value={tag}>{TAG_LABELS[tag]}</SelectItem>)}</SelectContent>
  </Select>;
}

export function Segmented<T extends string>({ value, options, onChange, label, testId }: {
  value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void; label: string; testId?: string;
}) {
  return <div className="flex flex-wrap gap-1 rounded-[2px] border border-border bg-muted/35 p-1" role="group" aria-label={label} data-testid={testId}>
    {options.map(option => <Button key={option.value} type="button" size="sm" variant={value === option.value ? "default" : "ghost"}
      aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</Button>)}
  </div>;
}

function TrackHeading({ track, count, right }: { track: TrackId; count?: number; right?: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
    <h3 className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em]">
      <span className="inline-block h-2.5 w-2.5" style={{ background: trackColor(track) }} aria-hidden="true" />
      {TRACK_LABELS[track]}{count != null && <span className="text-muted-foreground">· {count}</span>}
    </h3>
    {right}
  </div>;
}

function AddItemForm({ track, onAdd, recruitingOn, testId }: {
  track: TrackId; onAdd: (title: string, tag: TagId, extra: { sideQuest: boolean; recruiting: boolean }) => void; recruitingOn: boolean; testId: string;
}) {
  const [title, setTitle] = useState("");
  const [tag, setTag] = useState<TagId>("main");
  const [sideQuest, setSideQuest] = useState(false);
  const [recruiting, setRecruiting] = useState(false);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    onAdd(title.trim().slice(0, 140), tag, { sideQuest, recruiting: track === "personal" && recruitingOn && recruiting });
    setTitle(""); setSideQuest(false); setRecruiting(false);
  }
  return <form onSubmit={submit} className="mt-3 space-y-2" data-testid={testId}>
    <div className="flex gap-2">
      <Input value={title} onChange={e => setTitle(e.target.value)} placeholder={`Add to ${TRACK_LABELS[track]}`} className="h-8 text-sm" aria-label={`New ${TRACK_LABELS[track]} item`} maxLength={140} />
      <Button type="submit" size="sm" variant="outline" disabled={!title.trim()} aria-label={`Add ${TRACK_LABELS[track]} item`}><Plus className="h-3.5 w-3.5" /></Button>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <TagSelect value={tag} onChange={setTag} label={`Tag for new ${TRACK_LABELS[track]} item`} />
      <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
        <Checkbox checked={sideQuest} onCheckedChange={v => setSideQuest(v === true)} />Side quest
      </label>
      {track === "personal" && recruitingOn && <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
        <Checkbox checked={recruiting} onCheckedChange={v => setRecruiting(v === true)} />Recruiting
      </label>}
    </div>
  </form>;
}

function ItemRow({ item, onTag, onRemove }: { item: QuestItem; onTag?: (tag: TagId) => void; onRemove?: () => void }) {
  return <li className="border-b border-border/70 py-2 last:border-b-0" data-testid="quest-item">
    <div className="flex min-w-0 items-start gap-2">
      <span className="mt-1"><TagGlyph tag={item.tag} track={item.track} done={item.done} /></span>
      <div className="min-w-0">
        {item.taskId != null
          ? <Link href={`/tasks/${item.taskId}`} className={`break-words text-sm font-medium hover:text-brand ${item.done ? "text-muted-foreground line-through" : ""}`}>{item.title}</Link>
          : <span className="break-words text-sm">{item.title}</span>}
        <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
          {[
            onTag ? null : TAG_LABELS[item.tag],
            item.fromTracker ? `Task #${item.taskId} · from tracker` : null,
            item.sideQuest ? "Side quest" : null,
            item.recruiting ? "Recruiting" : null,
          ].filter(Boolean).join(" · ")}
        </p>
      </div>
    </div>
    {(onTag || onRemove) && <div className="mt-1.5 flex items-center gap-1 pl-5">
      {onTag && <TagSelect value={item.tag} onChange={onTag} label={`Tag for ${item.title}`} />}
      {onRemove && <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={onRemove} aria-label={`Remove ${item.title}`}><X className="h-3.5 w-3.5" /></Button>}
    </div>}
  </li>;
}

// ---------------- setup ----------------
const SETUP_STEPS = ["Vision", "This year", "This semester"] as const;

export function QuestSetup({ state, update }: { state: QuestState; update: Update }) {
  const [step, setStep] = useState(0);
  const status = setupStatus(state);
  const horizon: HorizonId = step === 1 ? "year" : "semester";

  const addGoal = (track: TrackId, title: string, tag: TagId, extra: { sideQuest: boolean; recruiting: boolean }) =>
    update(s => ({ ...s, goals: [...s.goals, { id: newItemId("goal"), track, horizon: horizon as "year" | "semester", title, tag, ...extra }] }));
  const changeGoal = (id: string, tag: TagId) => update(s => ({ ...s, goals: s.goals.map(goal => goal.id === id ? { ...goal, tag } : goal) }));
  const removeGoal = (id: string) => update(s => ({ ...s, goals: s.goals.filter(goal => goal.id !== id) }));

  return <section className="rounded-[2px] border border-border border-l-[3px] border-l-brand bg-card p-4 sm:p-6" data-testid="quest-setup" aria-labelledby="quest-setup-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <Eyebrow>One-time setup · step {step + 1} / 3</Eyebrow>
        <h2 id="quest-setup-heading" className="mt-1 font-display text-xl font-bold uppercase tracking-tight">Set your destinations</h2>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">Your plan stays locked until this is done. School and Personal stay on this device; nothing here is sent to the tracker.</p>
      </div>
      <ol className="flex gap-1" aria-label="Setup steps">
        {SETUP_STEPS.map((label, i) => <li key={label}>
          <button type="button" onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined}
            className={`rounded-[2px] border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] ${i === step ? "border-brand bg-primary/10 text-brand" : "border-border text-muted-foreground hover:bg-muted"}`}>
            {i + 1}. {label}
          </button>
        </li>)}
      </ol>
    </div>

    {step === 0 ? <div className="mt-5 max-w-2xl">
      <label htmlFor="quest-vision" className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Long-term vision: where are all three trails heading?</label>
      <Textarea id="quest-vision" className="mt-2 min-h-[96px]" maxLength={600} value={state.vision}
        onChange={e => { const vision = e.target.value; update(s => ({ ...s, vision })); }}
        placeholder="e.g. Graduate with a consulting offer, a strong GPA and energy left for the people I care about." />
    </div> : <div className="mt-5 grid gap-4 md:grid-cols-3">
      {TRACKS.map(track => {
        const goals = state.goals.filter(goal => goal.track === track && goal.horizon === horizon);
        return <div key={track} className="rounded-[2px] border border-border p-3" data-testid={`quest-setup-${track}`}>
          <TrackHeading track={track} count={goals.length} right={track === "personal" ? <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
            <Switch checked={state.recruiting} onCheckedChange={on => update(s => ({ ...s, recruiting: on }))} aria-label="Recruiting add-on" />Recruiting
          </label> : undefined} />
          {goals.length === 0 ? <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">Add at least one {HORIZON_LABELS[horizon].toLowerCase()} goal</p>
            : <ul className="mt-1">{goals.map(goal => <ItemRow key={goal.id} item={goal} onTag={tag => changeGoal(goal.id, tag)} onRemove={() => removeGoal(goal.id)} />)}</ul>}
          <AddItemForm track={track} recruitingOn={state.recruiting} onAdd={(title, tag, extra) => addGoal(track, title, tag, extra)} testId={`quest-setup-add-${track}`} />
        </div>;
      })}
    </div>}

    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <p className="text-xs text-muted-foreground" data-testid="quest-setup-missing">
        {status.complete ? "Everything is in place." : `Still needed: ${status.missing.join(", ")}`}
      </p>
      <div className="flex gap-2">
        {step > 0 && <Button type="button" variant="outline" size="sm" onClick={() => setStep(step - 1)}>Back</Button>}
        {step < 2 ? <Button type="button" size="sm" onClick={() => setStep(step + 1)}>Next</Button>
          : <Button type="button" size="sm" disabled={!status.complete} onClick={() => update(finishSetup)} data-testid="quest-finish-setup">
            {status.complete ? <Check className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}Unlock my plan
          </Button>}
      </div>
    </div>
  </section>;
}

// ---------------- check-in ----------------
const CAPACITY_STEPS = [0, 25, 50, 75, 100].map(value => ({ value: String(value), label: `${value}%` }));

export function QuestCheckIn({ sprintLabel, onSubmit }: { sprintLabel: string; onSubmit: (checkIn: CheckIn) => void }) {
  const [capacity, setCapacity] = useState<Capacity>({ promazo: 50, school: 50, personal: 50 });
  const [dates, setDates] = useState<BigDate[]>([]);
  const [label, setLabel] = useState("");
  const [date, setDate] = useState("");
  function addDate(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date) || dates.length >= 12) return;
    setDates([...dates, { label: label.trim().slice(0, 80), date }].sort((a, b) => a.date.localeCompare(b.date)));
    setLabel(""); setDate("");
  }
  return <section className="rounded-[2px] border border-border border-l-[3px] border-l-brand bg-card p-4 sm:p-6" data-testid="quest-check-in" aria-labelledby="quest-check-in-heading">
    <Eyebrow>{sprintLabel} · start-of-sprint check-in</Eyebrow>
    <h2 id="quest-check-in-heading" className="mt-1 font-display text-xl font-bold uppercase tracking-tight">Two quick questions</h2>
    <div className="mt-5 grid gap-6 lg:grid-cols-2">
      <fieldset>
        <legend className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">1. How much room do you have for each track?</legend>
        <div className="mt-3 space-y-3">
          {TRACKS.map(track => <div key={track} className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.06em]">
              <span className="inline-block h-2.5 w-2.5" style={{ background: trackColor(track) }} aria-hidden="true" />{TRACK_LABELS[track]}
            </span>
            <Segmented label={`${TRACK_LABELS[track]} capacity`} testId={`quest-capacity-${track}`} value={String(capacity[track])} options={CAPACITY_STEPS}
              onChange={value => setCapacity({ ...capacity, [track]: Number(value) })} />
          </div>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">2. Big dates in the next 3 weeks</legend>
        <form onSubmit={addDate} className="mt-3 flex flex-wrap gap-2" data-testid="quest-big-date-form">
          <Input className="h-8 min-w-[160px] flex-1 text-sm" placeholder="e.g. Stats final" value={label} onChange={e => setLabel(e.target.value)} aria-label="Big date name" maxLength={80} />
          <Input className="h-8 w-[150px] text-sm" type="date" value={date} onChange={e => setDate(e.target.value)} aria-label="Big date" />
          <Button type="submit" size="sm" variant="outline" disabled={!label.trim() || !date}><Plus className="h-3.5 w-3.5" />Add</Button>
        </form>
        {dates.length === 0 ? <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">None added. That's fine.</p>
          : <ul className="mt-3 space-y-1">{dates.map((d, i) => <li key={`${d.date}-${i}`} className="flex items-center justify-between gap-2 border-b border-border/70 py-1.5 text-sm">
            <span><span className="mr-2 font-mono text-[11px] text-muted-foreground">{d.date}</span>{d.label}</span>
            <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label={`Remove ${d.label}`} onClick={() => setDates(dates.filter((_, j) => j !== i))}><X className="h-3.5 w-3.5" /></Button>
          </li>)}</ul>}
      </fieldset>
    </div>
    <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
      <span className="text-xs text-muted-foreground">Next you'll review a draft. Nothing is saved as your plan until you approve it.</span>
      <Button type="button" size="sm" data-testid="quest-draft-plan" onClick={() => onSubmit({ capacity, bigDates: dates, submittedAt: new Date().toISOString() })}>Draft my plan</Button>
    </div>
  </section>;
}

// ---------------- draft review ----------------
export function QuestDraft({ plan, promazo, sprintLabel, onTag, onRemove, onApprove, onRedo }: {
  plan: SprintPlan; promazo: readonly QuestItem[]; sprintLabel: string;
  onTag: (id: string, tag: TagId) => void; onRemove: (id: string) => void; onApprove: () => void; onRedo: () => void;
}) {
  const approved = plan.status === "approved";
  return <section className="rounded-[2px] border border-border bg-card p-4 sm:p-6" data-testid="quest-draft" aria-labelledby="quest-draft-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <Eyebrow>{sprintLabel} plan · {approved ? "approved on this device" : "draft"}</Eyebrow>
        <h2 id="quest-draft-heading" className="mt-1 font-display text-xl font-bold uppercase tracking-tight">{approved ? "Your sprint plan" : "Review your draft"}</h2>
      </div>
      <span className={`rounded-[2px] border px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] ${approved ? "border-primary/40 bg-primary/10 text-brand" : "border-border text-muted-foreground"}`} data-testid="quest-plan-status">
        {approved ? `Approved · ${new Date(plan.approvedAt!).toLocaleDateString()}` : "Draft · not approved"}
      </span>
    </div>

    {!approved && <div className="mt-4 space-y-2" aria-label="Planning notes">
      <div className="flex items-center gap-2"><DemoNote>Demo · canned replies, not live AI</DemoNote></div>
      {plan.notes.map((note, i) => <p key={i} className="max-w-2xl border-2 border-foreground bg-card px-3 py-2 font-mono text-[12px] leading-snug" data-testid="quest-demo-note">{note}</p>)}
    </div>}

    <div className="mt-5 grid gap-4 md:grid-cols-3">
      {TRACKS.map(track => {
        const list = track === "promazo" ? promazo : plan.items.filter(item => item.track === track);
        return <div key={track} className="rounded-[2px] border border-border p-3">
          <TrackHeading track={track} count={list.length} />
          {list.length === 0 ? <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">{track === "promazo" ? "No tracker tasks this sprint" : "Nothing planned"}</p>
            : <ul className="mt-1">{list.map(item => <ItemRow key={item.id} item={item}
              onTag={approved || track === "promazo" ? undefined : tag => onTag(item.id, tag)}
              onRemove={approved || track === "promazo" ? undefined : () => onRemove(item.id)} />)}</ul>}
          {track === "promazo" && <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">Read only · edit tasks in the tracker</p>}
        </div>;
      })}
    </div>

    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <span className="text-xs text-muted-foreground">{approved ? "Saved on this device only. Nothing was sent to the tracker." : "Approving saves this plan on this device. Nothing is sent to the tracker."}</span>
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onRedo} data-testid="quest-redo-check-in">Redo check-in</Button>
        {!approved && <Button type="button" size="sm" onClick={onApprove} data-testid="quest-approve"><Check className="h-3.5 w-3.5" />Approve plan</Button>}
      </div>
    </div>
  </section>;
}

// ---------------- tracks for the selected horizon ----------------
export function QuestTracks({ state, update, horizon, items }: { state: QuestState; update: Update; horizon: HorizonId; items: readonly QuestItem[] }) {
  if (horizon === "vision") {
    return <section className="rounded-[2px] border border-border bg-card p-4 sm:p-6" data-testid="quest-tracks">
      <Eyebrow>Long-term vision</Eyebrow>
      <label htmlFor="quest-vision-edit" className="sr-only">Long-term vision</label>
      <Textarea id="quest-vision-edit" className="mt-3 min-h-[80px]" maxLength={600} value={state.vision} onChange={e => { const vision = e.target.value; update(s => ({ ...s, vision })); }} />
    </section>;
  }
  const isGoal = horizon === "year" || horizon === "semester";
  const own = (item: QuestItem) => !item.fromTracker && (isGoal ? state.goals : state.items).some(x => x.id === item.id);
  const listKey = isGoal ? "goals" : "items";
  const add = (track: TrackId, title: string, tag: TagId, extra: { sideQuest: boolean; recruiting: boolean }) =>
    update(s => ({ ...s, [listKey]: [...s[listKey], { id: newItemId(listKey === "goals" ? "goal" : "item"), track, horizon: horizon as QuestItem["horizon"], title, tag, ...extra }] }));
  const setTag = (id: string, tag: TagId) => update(s => ({ ...s, [listKey]: s[listKey].map(x => x.id === id ? { ...x, tag } : x) }));
  const remove = (id: string) => update(s => ({ ...s, [listKey]: s[listKey].filter(x => x.id !== id) }));

  return <section className="grid gap-4 md:grid-cols-3" data-testid="quest-tracks" aria-label={`${HORIZON_LABELS[horizon]} by track`}>
    {TRACKS.map(track => {
      const list = items.filter(item => item.track === track);
      const canAdd = isGoal || track !== "promazo";
      return <div key={track} className="rounded-[2px] border border-border bg-card p-4" data-testid={`quest-track-${track}`}>
        <TrackHeading track={track} count={list.length} right={track === "personal" ? <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
          <Switch checked={state.recruiting} onCheckedChange={on => update(s => ({ ...s, recruiting: on }))} aria-label="Recruiting add-on" />Recruiting
        </label> : track === "promazo" && !isGoal ? <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">From tracker</span> : undefined} />
        {list.length === 0 ? <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">Nothing here yet</p>
          : <ul className="mt-1">{list.map(item => own(item)
            ? <ItemRow key={item.id} item={item} onTag={tag => setTag(item.id, tag)} onRemove={() => remove(item.id)} />
            : <ItemRow key={item.id} item={item} />)}</ul>}
        {canAdd && <AddItemForm track={track} recruitingOn={state.recruiting} onAdd={(title, tag, extra) => add(track, title, tag, extra)} testId={`quest-add-${track}`} />}
      </div>;
    })}
  </section>;
}
