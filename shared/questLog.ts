// Quest Log: a personal planner with three tracks (ProMazo, School, Personal).
// Only ProMazo reads from the tracker. School and Personal live in the
// browser's localStorage on this device, keyed by user id. Nothing here
// writes to the server.
import { z } from "zod";
import type { Task } from "./schema";

export const TRACKS = ["promazo", "school", "personal"] as const;
export type TrackId = (typeof TRACKS)[number];
export const TRACK_LABELS: Record<TrackId, string> = { promazo: "ProMazo", school: "School", personal: "Personal" };
export const TRACK_LANDMARKS: Record<TrackId, string> = { promazo: "ProMazo HQ", school: "The Library", personal: "The Summit" };

export const TAGS = ["main", "want", "others"] as const;
export type TagId = (typeof TAGS)[number];
export const TAG_LABELS: Record<TagId, string> = { main: "Main job", want: "Want to work on", others: "For others" };

// Ordered from far to near: each step is a closer map zoom.
export const HORIZONS = ["vision", "year", "semester", "sprint", "week"] as const;
export type HorizonId = (typeof HORIZONS)[number];
export const HORIZON_LABELS: Record<HorizonId, string> = {
  vision: "Long-term vision", year: "This year", semester: "This semester", sprint: "Current sprint", week: "This week",
};
export const GOAL_HORIZONS = ["year", "semester"] as const;

/** Map looks. Minimal is the default and follows the app's own theme; the others are opt-in. */
export const SKINS = ["minimal", "treasure", "blueprint", "stars"] as const;
export type SkinId = (typeof SKINS)[number];
export const SKIN_LABELS: Record<SkinId, string> = { minimal: "Minimal", treasure: "Treasure map", blueprint: "Blueprint", stars: "Constellation" };

/** Storage caps. The UI stops adding at these, and loading never drops a whole plan for passing them. */
export const LIMITS = { goals: 60, items: 200, planItems: 60, keptSprints: 6 } as const;

const itemSchema = z.object({
  id: z.string().min(1).max(64),
  track: z.enum(TRACKS),
  horizon: z.enum(["year", "semester", "sprint", "week"]),
  title: z.string().trim().min(1).max(140),
  tag: z.enum(TAGS),
  sideQuest: z.boolean().optional(),
  recruiting: z.boolean().optional(),
  done: z.boolean().optional(),
  taskId: z.number().int().optional(),
  /** Sprint an own sprint or week item was added in; unfinished ones carry over at the next check-in. */
  sprintKey: z.string().max(40).optional(),
  /** Due date (YYYY-MM-DD or ISO), copied from the tracker for ProMazo tasks. Orders stops on the road. */
  dueDate: z.string().max(40).optional(),
});
export type QuestItem = z.infer<typeof itemSchema> & { fromTracker?: boolean };

const capacitySchema = z.object({ promazo: z.number().min(0).max(100), school: z.number().min(0).max(100), personal: z.number().min(0).max(100) });
const bigDateSchema = z.object({ label: z.string().trim().min(1).max(80), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const checkInSchema = z.object({ capacity: capacitySchema, bigDates: z.array(bigDateSchema).max(12), submittedAt: z.string() });
const planSchema = z.object({
  status: z.enum(["draft", "approved"]),
  items: z.array(itemSchema).max(LIMITS.planItems),
  notes: z.array(z.string()).max(20),
  createdAt: z.string(),
  approvedAt: z.string().optional(),
});
export const questStateSchema = z.object({
  version: z.literal(1),
  vision: z.string().max(600),
  setupDone: z.boolean(),
  recruiting: z.boolean(),
  skin: z.enum(SKINS).optional(),
  goals: z.array(itemSchema).max(LIMITS.goals),
  items: z.array(itemSchema).max(LIMITS.items),
  checkIns: z.record(z.string(), checkInSchema),
  plans: z.record(z.string(), planSchema),
});
export type QuestState = z.infer<typeof questStateSchema>;
export type CheckIn = z.infer<typeof checkInSchema>;
export type BigDate = z.infer<typeof bigDateSchema>;
export type SprintPlan = z.infer<typeof planSchema>;
export type Capacity = z.infer<typeof capacitySchema>;

export function emptyQuestState(): QuestState {
  return { version: 1, vision: "", setupDone: false, recruiting: false, goals: [], items: [], checkIns: {}, plans: {} };
}

// ---------- storage (local device only) ----------
export type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export const storageKey = (userId: number) => `promazo.questLog.v1.user.${userId}`;

export const backupKey = (userId: number) => `${storageKey(userId)}.backup`;

function validList<T>(value: unknown, schema: z.ZodType<T>): T[] {
  return Array.isArray(value) ? value.flatMap(entry => { const r = schema.safeParse(entry); return r.success ? [r.data] : []; }) : [];
}

function validRecord<T>(value: unknown, schema: z.ZodType<T>): Record<string, T> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, T> = {};
  for (const [key, entry] of Object.entries(value)) { const r = schema.safeParse(entry); if (r.success) out[key] = r.data; }
  return out;
}

/** Keeps every valid part of a stored plan instead of discarding all of it when one part is invalid or over a cap. */
export function salvageQuestState(value: unknown): QuestState {
  const direct = questStateSchema.safeParse(value);
  if (direct.success) return direct.data;
  if (!value || typeof value !== "object" || (value as { version?: unknown }).version !== 1) return emptyQuestState();
  const raw = value as Record<string, unknown>;
  const plans = validRecord(raw.plans, z.object({ ...planSchema.shape, items: z.unknown(), notes: z.unknown() }).passthrough());
  return {
    version: 1,
    vision: typeof raw.vision === "string" ? raw.vision.slice(0, 600) : "",
    setupDone: raw.setupDone === true,
    recruiting: raw.recruiting === true,
    skin: (SKINS as readonly unknown[]).includes(raw.skin) ? raw.skin as SkinId : undefined,
    goals: validList(raw.goals, itemSchema).slice(0, LIMITS.goals),
    items: validList(raw.items, itemSchema).slice(-LIMITS.items),
    checkIns: validRecord(raw.checkIns, checkInSchema),
    plans: Object.fromEntries(Object.entries(plans).map(([key, plan]) => [key, {
      status: plan.status, createdAt: plan.createdAt, approvedAt: plan.approvedAt,
      items: validList(plan.items, itemSchema).slice(0, LIMITS.planItems),
      notes: (Array.isArray(plan.notes) ? plan.notes.filter((n): n is string => typeof n === "string") : []).slice(0, 20),
    }])),
  };
}

export function loadQuestState(store: KeyValueStore | undefined, userId: number): QuestState {
  if (!store) return emptyQuestState();
  let raw: string | null = null;
  try {
    raw = store.getItem(storageKey(userId));
    if (!raw) return emptyQuestState();
    const parsed = JSON.parse(raw);
    const direct = questStateSchema.safeParse(parsed);
    if (direct.success) return direct.data;
    // Keep the original next to the salvaged copy so nothing is lost if salvage misses something.
    try { store.setItem(backupKey(userId), raw); } catch { /* storage full: salvage still runs */ }
    return salvageQuestState(parsed);
  } catch {
    if (raw) { try { store.setItem(backupKey(userId), raw); } catch { /* ignore */ } }
    return emptyQuestState();
  }
}

export function saveQuestState(store: KeyValueStore | undefined, userId: number, state: QuestState): boolean {
  if (!store) return false;
  try {
    store.setItem(storageKey(userId), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

// ---------- setup ----------
export type SetupStatus = { complete: boolean; missing: string[] };

export function setupStatus(state: Pick<QuestState, "vision" | "goals">): SetupStatus {
  const missing: string[] = [];
  if (!state.vision.trim()) missing.push("Long-term vision");
  for (const horizon of GOAL_HORIZONS) {
    for (const track of TRACKS) {
      if (!state.goals.some(goal => goal.track === track && goal.horizon === horizon)) {
        missing.push(`${HORIZON_LABELS[horizon]} · ${TRACK_LABELS[track]}`);
      }
    }
  }
  return { complete: missing.length === 0, missing };
}

/**
 * The plan stays locked until setup is finished once. After that it never locks again:
 * clearing the vision or a track's last goal shows a warning (see setupStatus) but keeps the plan open.
 */
export function isPlanLocked(state: QuestState): boolean {
  return !state.setupDone;
}

export function finishSetup(state: QuestState): QuestState {
  if (!setupStatus(state).complete) return state;
  return { ...state, setupDone: true };
}

// ---------- ProMazo track from the tracker (read only) ----------
export function promazoItemsFromTasks(tasks: readonly Task[], userId: number, currentSprintId: number | null): QuestItem[] {
  return tasks
    .filter(task => !task.isArchived && task.assigneeIds.includes(userId))
    .filter(task => currentSprintId == null || task.sprintId === currentSprintId)
    .map(task => ({
      id: `task-${task.id}`,
      track: "promazo" as const,
      horizon: task.status === "in_progress" || task.status === "needs_review" ? "week" as const : "sprint" as const,
      title: task.title.slice(0, 140),
      tag: "main" as const,
      done: task.status === "done",
      taskId: task.id,
      ...(task.dueDate ? { dueDate: String(task.dueDate).slice(0, 40) } : {}),
      fromTracker: true,
    }));
}

// ---------- check-in and demo draft ----------
export function checkInDue(state: QuestState, sprintKey: string): boolean {
  return !isPlanLocked(state) && !state.checkIns[sprintKey];
}

/** How many sprint goals fit a capacity setting (0 to 100). */
export function slotsForCapacity(capacity: number): number {
  if (capacity <= 0) return 0;
  if (capacity <= 33) return 1;
  if (capacity <= 66) return 2;
  return 3;
}

/** Today's date in the browser's own time zone, as YYYY-MM-DD. Big dates are local dates too. */
export function localDay(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Whole days between two YYYY-MM-DD dates, both read the same way so time zones cancel out. */
function daysBetween(fromDay: string, toDay: string): number {
  return Math.round((Date.parse(toDay) - Date.parse(fromDay)) / 86_400_000);
}

/**
 * Builds a draft sprint plan with canned, rule-based "coach" notes.
 * This stands in for live AI and is labeled DEMO in the UI.
 */
export function buildDemoDraft(state: QuestState, checkIn: CheckIn, promazo: readonly QuestItem[], now: string, today: string = now.slice(0, 10)): SprintPlan {
  const items: QuestItem[] = [];
  const notes: string[] = [];
  for (const track of ["school", "personal"] as const) {
    const pool = state.goals.filter(goal => goal.track === track && goal.horizon === "semester")
      .filter(goal => state.recruiting || !goal.recruiting);
    const slots = Math.min(slotsForCapacity(checkIn.capacity[track]), pool.length);
    pool.slice(0, slots).forEach((goal, index) => {
      items.push({ ...goal, id: `draft-${track}-sprint-${index}`, horizon: "sprint", done: false });
      if (index === 0) items.push({ ...goal, id: `draft-${track}-week-0`, horizon: "week", title: `First step: ${goal.title}`.slice(0, 140), done: false });
    });
    if (checkIn.capacity[track] === 0) notes.push(`${TRACK_LABELS[track]} is set to 0%, so I left it out of this sprint.`);
    else if (pool.length > slots) notes.push(`${TRACK_LABELS[track]} has room for ${slots} of your ${pool.length} semester goals this sprint. The rest wait.`);
  }
  const open = promazo.filter(item => !item.done);
  if (open.length > 0 && slotsForCapacity(checkIn.capacity.promazo) < Math.min(open.length, 3)) {
    notes.push(`You have ${open.length} open tracker tasks but low ProMazo capacity. Raise it with your manager at the next standup.`);
  }
  for (const date of checkIn.bigDates) {
    const days = daysBetween(today, date.date);
    if (days >= 0 && days <= 21) notes.push(`${date.label} is in ${days} day${days === 1 ? "" : "s"}. Keep the week before it light.`);
  }
  if (notes.length === 0) notes.push("Capacity and goals line up. This draft keeps every semester goal moving.");
  return { status: "draft", items, notes, createdAt: now };
}

function keepRecent<T>(record: Record<string, T>, current: string): Record<string, T> {
  const keys = Object.keys(record).filter(key => key !== current).slice(-(LIMITS.keptSprints - 1));
  return Object.fromEntries([...keys, current].filter(key => key in record).map(key => [key, record[key]]));
}

/**
 * Submitting a check-in replaces this sprint's draft or plan. Own sprint and week items from earlier
 * sprints are tidied: finished ones are cleared, unfinished ones carry over into this sprint.
 */
export function submitCheckIn(state: QuestState, sprintKey: string, checkIn: CheckIn, promazo: readonly QuestItem[], now: string, today?: string): QuestState {
  if (isPlanLocked(state)) return state;
  const items = state.items.flatMap(item => {
    if (item.horizon !== "sprint" && item.horizon !== "week") return [item];
    if (item.sprintKey === sprintKey) return [item];
    return item.done ? [] : [{ ...item, horizon: "sprint" as const, sprintKey }];
  });
  return {
    ...state,
    items,
    checkIns: keepRecent({ ...state.checkIns, [sprintKey]: checkIn }, sprintKey),
    plans: keepRecent({ ...state.plans, [sprintKey]: buildDemoDraft(state, checkIn, promazo, now, today) }, sprintKey),
  };
}

/** Approving only marks the plan approved on this device. Nothing syncs. */
export function approvePlan(state: QuestState, sprintKey: string, now: string): QuestState {
  const plan = state.plans[sprintKey];
  if (!plan || plan.status !== "draft" || isPlanLocked(state)) return state;
  return { ...state, plans: { ...state.plans, [sprintKey]: { ...plan, status: "approved", approvedAt: now } } };
}

export function updateDraftItem(state: QuestState, sprintKey: string, id: string, change: Partial<Pick<QuestItem, "tag" | "title">> | null): QuestState {
  const plan = state.plans[sprintKey];
  if (!plan || plan.status !== "draft") return state;
  const items = change === null
    ? plan.items.filter(item => item.id !== id)
    : plan.items.map(item => (item.id === id ? { ...item, ...change } : item));
  return { ...state, plans: { ...state.plans, [sprintKey]: { ...plan, items } } };
}

/** Marks one of my own goals, items or approved-plan items done or not done. Tracker tasks are read only. */
export function toggleDone(state: QuestState, id: string): QuestState {
  const flip = (item: QuestItem) => (item.id === id && !item.fromTracker ? { ...item, done: !item.done } : item);
  return {
    ...state,
    goals: state.goals.map(flip),
    items: state.items.map(flip),
    plans: Object.fromEntries(Object.entries(state.plans).map(([key, plan]) => [key, { ...plan, items: plan.items.map(flip) }])),
  };
}

export function canAdd(state: QuestState, list: "goals" | "items"): boolean {
  return state[list].length < LIMITS[list];
}

// ---------- what each zoom shows ----------
export function itemsForHorizon(state: QuestState, horizon: HorizonId, sprintKey: string, promazo: readonly QuestItem[]): QuestItem[] {
  if (horizon === "vision") return [];
  const visible = (item: QuestItem) => state.recruiting || !item.recruiting;
  if (horizon === "year" || horizon === "semester") {
    return [...state.goals, ...state.items].filter(item => item.horizon === horizon && visible(item));
  }
  const plan = state.plans[sprintKey];
  const planned = plan?.status === "approved" ? plan.items : [];
  const own = state.items.filter(item => item.horizon === horizon && (item.sprintKey == null || item.sprintKey === sprintKey));
  const tracker = horizon === "week" ? promazo.filter(item => item.horizon === "week") : promazo;
  return [...tracker, ...planned.filter(item => item.horizon === horizon), ...own].filter(visible);
}

// ---------- the road ----------
export const skinOf = (state: Pick<QuestState, "skin">): SkinId => state.skin ?? "minimal";

const HORIZON_RANK: Record<QuestItem["horizon"], number> = { week: 0, sprint: 1, semester: 2, year: 3 };

/**
 * One road, one order: nearer horizon first, then due date (stops without one go after dated ones),
 * then the order the items were added. Sorting is stable, so equal stops keep their list order.
 */
export function orderStops(items: readonly QuestItem[]): QuestItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const h = HORIZON_RANK[a.item.horizon] - HORIZON_RANK[b.item.horizon];
      if (h !== 0) return h;
      const da = a.item.dueDate ? Date.parse(a.item.dueDate) : Number.POSITIVE_INFINITY;
      const db = b.item.dueDate ? Date.parse(b.item.dueDate) : Number.POSITIVE_INFINITY;
      if (da !== db) return da < db ? -1 : 1;
      return a.index - b.index;
    })
    .map(entry => entry.item);
}

export type Road = {
  /** Finished stops, behind the Fellow. */
  done: QuestItem[];
  /** Stops still ahead, in road order. The first three get a name on the map. */
  ahead: QuestItem[];
  /** Optional detours: they leave the road and rejoin it, and don't count toward the checkpoint. */
  sideQuests: QuestItem[];
  checkpoint: { label: string; done: number; total: number };
};

export function checkpointLabel(horizon: HorizonId, sprintLabel: string): string {
  return { week: "End of this week", sprint: `${sprintLabel} goal`, semester: "Semester goal", year: "Year goal", vision: "Long-term vision" }[horizon];
}

/** Lays one zoom level's items out as a single road ending at that horizon's checkpoint. */
export function buildRoad(items: readonly QuestItem[], horizon: HorizonId, sprintLabel: string): Road {
  const main = orderStops(items.filter(item => !item.sideQuest));
  const done = main.filter(item => item.done);
  return {
    done,
    ahead: main.filter(item => !item.done),
    sideQuests: orderStops(items.filter(item => item.sideQuest)),
    checkpoint: { label: checkpointLabel(horizon, sprintLabel), done: done.length, total: main.length },
  };
}

export function newItemId(prefix = "item"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
