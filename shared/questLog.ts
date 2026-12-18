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
});
export type QuestItem = z.infer<typeof itemSchema> & { fromTracker?: boolean };

const capacitySchema = z.object({ promazo: z.number().min(0).max(100), school: z.number().min(0).max(100), personal: z.number().min(0).max(100) });
const bigDateSchema = z.object({ label: z.string().trim().min(1).max(80), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const checkInSchema = z.object({ capacity: capacitySchema, bigDates: z.array(bigDateSchema).max(12), submittedAt: z.string() });
const planSchema = z.object({
  status: z.enum(["draft", "approved"]),
  items: z.array(itemSchema).max(60),
  notes: z.array(z.string()).max(20),
  createdAt: z.string(),
  approvedAt: z.string().optional(),
});
export const questStateSchema = z.object({
  version: z.literal(1),
  vision: z.string().max(600),
  setupDone: z.boolean(),
  recruiting: z.boolean(),
  goals: z.array(itemSchema).max(60),
  items: z.array(itemSchema).max(200),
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

export function loadQuestState(store: KeyValueStore | undefined, userId: number): QuestState {
  if (!store) return emptyQuestState();
  try {
    const raw = store.getItem(storageKey(userId));
    if (!raw) return emptyQuestState();
    const parsed = questStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : emptyQuestState();
  } catch {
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

/** The plan stays locked until setup is finished and confirmed. */
export function isPlanLocked(state: QuestState): boolean {
  return !state.setupDone || !setupStatus(state).complete;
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

function daysBetween(fromIso: string, toDate: string): number {
  const from = Date.parse(fromIso.slice(0, 10));
  const to = Date.parse(toDate);
  return Math.round((to - from) / 86_400_000);
}

/**
 * Builds a draft sprint plan with canned, rule-based "coach" notes.
 * This stands in for live AI and is labeled DEMO in the UI.
 */
export function buildDemoDraft(state: QuestState, checkIn: CheckIn, promazo: readonly QuestItem[], now: string): SprintPlan {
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
    const days = daysBetween(now, date.date);
    if (days >= 0 && days <= 21) notes.push(`${date.label} is in ${days} day${days === 1 ? "" : "s"}. Keep the week before it light.`);
  }
  if (notes.length === 0) notes.push("Capacity and goals line up. This draft keeps every semester goal moving.");
  return { status: "draft", items, notes, createdAt: now };
}

export function submitCheckIn(state: QuestState, sprintKey: string, checkIn: CheckIn, promazo: readonly QuestItem[], now: string): QuestState {
  if (isPlanLocked(state)) return state;
  return {
    ...state,
    checkIns: { ...state.checkIns, [sprintKey]: checkIn },
    plans: { ...state.plans, [sprintKey]: buildDemoDraft(state, checkIn, promazo, now) },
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

// ---------- what each zoom shows ----------
export function itemsForHorizon(state: QuestState, horizon: HorizonId, sprintKey: string, promazo: readonly QuestItem[]): QuestItem[] {
  if (horizon === "vision") return [];
  const visible = (item: QuestItem) => state.recruiting || !item.recruiting;
  if (horizon === "year" || horizon === "semester") {
    return [...state.goals, ...state.items].filter(item => item.horizon === horizon && visible(item));
  }
  const plan = state.plans[sprintKey];
  const planned = plan?.status === "approved" ? plan.items : [];
  const own = state.items.filter(item => item.horizon === horizon);
  const tracker = horizon === "week" ? promazo.filter(item => item.horizon === "week") : promazo;
  return [...tracker, ...planned.filter(item => item.horizon === horizon), ...own].filter(visible);
}

export function newItemId(prefix = "item"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
