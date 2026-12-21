import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { BookOpen, Compass, Flag, LogOut, Moon, PanelLeft, Settings, Sun } from "lucide-react";
import type { Sprint, Task, Team, TrackerSettings } from "@shared/schema";
import { mascotFor } from "@shared/mascots";
import { teamIdsFor } from "@shared/teamMembership";
import {
  HORIZONS, HORIZON_LABELS, TAG_LABELS, TRACK_LABELS, TRACKS, approvePlan, checkInDue, emptyQuestState, isPlanLocked,
  SKINS, SKIN_LABELS, buildRoad, itemsForHorizon, localDay, promazoItemsFromTasks, setupStatus, skinOf, submitCheckIn, toggleDone, updateDraftItem,
  type HorizonId, type SkinId,
} from "@shared/questLog";
import { AppSidebar } from "@/components/app-sidebar";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/components/theme-provider";
import { LivePresence } from "@/lib/live";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { QuestMap } from "@/components/quest-log/quest-map";
import { DemoNote, Eyebrow, QuestCheckIn, QuestDraft, QuestSetup, QuestTracks, Segmented } from "@/components/quest-log/quest-panels";
import { trackColor, useQuestState } from "@/lib/quest-log";

const HORIZON_OPTIONS = HORIZONS.map(value => ({ value, label: HORIZON_LABELS[value] }));

export default function QuestLogPage() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [, setLocation] = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [horizon, setHorizon] = useState<HorizonId>("week");
  const [checkInOpen, setCheckInOpen] = useState(false);
  // Redoing keeps the current plan until the new check-in is submitted (review bug 2).
  const [redoing, setRedoing] = useState(false);
  const { state, update, saveFailed } = useQuestState(user?.id);

  // ProMazo track: read-only from the existing API. Quest Log makes no writes.
  const tasks = useQuery<Task[]>({ queryKey: ["/api/tasks"] });
  const settings = useQuery<TrackerSettings>({ queryKey: ["/api/sprint-settings"] });
  const sprints = useQuery<Sprint[]>({ queryKey: ["/api/sprints"] });
  const teams = useQuery<Team[]>({ queryKey: ["/api/teams"] });

  const currentSprintId = settings.data?.currentSprintId ?? null;
  const sprintNumber = sprints.data?.find(sprint => sprint.id === currentSprintId)?.number;
  const sprintLabel = sprintNumber == null ? "Current sprint" : `Sprint ${sprintNumber}`;
  const sprintKey = currentSprintId == null ? "none" : String(currentSprintId);
  const promazo = user ? promazoItemsFromTasks(tasks.data ?? [], user.id, currentSprintId) : [];
  const myTeam = teams.data?.find(team => teamIdsFor(user).includes(team.id));
  const mascot = myTeam ? mascotFor(myTeam) : null;

  const locked = isPlanLocked(state);
  const plan = state.plans[sprintKey];
  const due = checkInDue(state, sprintKey);
  const setupGaps = locked ? [] : setupStatus(state).missing;
  const items = itemsForHorizon(state, horizon, sprintKey, promazo);
  // The vision zoom shows the year's goals as the last stretch of road before the vision itself.
  const road = buildRoad(locked ? [] : horizon === "vision" ? itemsForHorizon(state, "year", sprintKey, promazo) : items, horizon, sprintLabel);
  const skin = skinOf(state);
  const now = () => new Date().toISOString();

  const draftSection = plan && <QuestDraft plan={plan} promazo={promazo} sprintLabel={sprintLabel}
    onEdit={(id, change) => update(s => updateDraftItem(s, sprintKey, id, change))}
    onRemove={id => update(s => updateDraftItem(s, sprintKey, id, null))}
    onApprove={() => update(s => approvePlan(s, sprintKey, now()))}
    onToggleDone={id => update(s => toggleDone(s, id))}
    onRedo={() => { setRedoing(true); setCheckInOpen(true); }} />;

  return (
    <div className="min-h-[100dvh] flex bg-transparent" data-testid="quest-log-page">
      <AppSidebar open={sidebarOpen} onToggle={setSidebarOpen} activePage="quest-log" />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-card/95 border-b border-border px-3 py-2.5 sm:px-6 sm:py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {!sidebarOpen && (
              <button data-testid="button-open-sidebar" onClick={() => setSidebarOpen(true)} className="p-2 rounded-[2px] border border-border bg-card hover:bg-muted transition-colors shrink-0" title="Open sidebar">
                <PanelLeft className="w-4 h-4" />
              </button>
            )}
            <Compass className="w-4 h-4 text-brand shrink-0" />
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand leading-none mb-0.5">ProMazo / Planning</p>
              <h1 className="truncate font-display text-xl sm:text-2xl font-bold uppercase tracking-tight leading-none">
                Quest Log<span className="text-brand" aria-hidden="true">.</span>
              </h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hidden font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground sm:mr-1.5 sm:inline">{user?.displayName}</span>
            <button onClick={toggleTheme} className="rounded-[2px] border border-border bg-card p-1.5 hover:bg-muted transition-colors sm:p-2" title="Toggle theme">
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <Link href="/history"><button className="rounded-[2px] border border-border bg-card p-1.5 hover:bg-muted transition-colors sm:p-2" title="Citation History"><BookOpen className="w-4 h-4" /></button></Link>
            <Link href="/settings"><button className="rounded-[2px] border border-border bg-card p-1.5 hover:bg-muted transition-colors sm:p-2" title="Settings"><Settings className="w-4 h-4" /></button></Link>
            <button onClick={async () => { await logout(); setLocation("/auth"); }} className="rounded-[2px] border border-border bg-card p-1.5 hover:bg-muted transition-colors sm:p-2" title="Logout"><LogOut className="w-4 h-4" /></button>
            <LivePresence />
          </div>
        </header>

        <main className="flex-1 overflow-auto">
          <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
            {saveFailed && <p role="alert" className="rounded-[2px] border border-destructive bg-card p-3 text-sm text-destructive">This browser blocked local storage, so Quest Log changes won't be kept after you leave the page.</p>}

            {locked && <QuestSetup state={state} update={update} />}

            {!locked && due && !checkInOpen && <section className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-border border-l-[3px] border-l-brand bg-card p-4 sm:p-5" data-testid="quest-check-in-due">
              <div><Eyebrow>{sprintLabel} · new sprint</Eyebrow><p className="mt-1 text-sm">Your check-in is due. Two questions, then a draft plan to approve.</p></div>
              <Button size="sm" onClick={() => setCheckInOpen(true)} data-testid="quest-start-check-in">Start check-in</Button>
            </section>}
            {!locked && setupGaps.length > 0 && <p role="status" className="rounded-[2px] border border-dashed border-border bg-card p-3 text-sm" data-testid="quest-setup-gaps">
              Your plan stays open, but some destinations are empty: {setupGaps.join(", ")}. Add them back on the matching zoom level.
            </p>}
            {!locked && (due || redoing) && checkInOpen && <QuestCheckIn sprintLabel={sprintLabel}
              onCancel={redoing ? () => { setRedoing(false); setCheckInOpen(false); } : undefined}
              onSubmit={checkIn => { update(s => submitCheckIn(s, sprintKey, checkIn, promazo, now(), localDay())); setCheckInOpen(false); setRedoing(false); }} />}
            {!locked && plan?.status === "draft" && draftSection}

            <section className="rounded-[2px] border border-border bg-card p-4 sm:p-6" aria-labelledby="quest-map-heading">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Eyebrow>Your world · {sprintLabel}</Eyebrow>
                  <h2 id="quest-map-heading" className="mt-1 font-display text-xl font-bold uppercase tracking-tight">The map</h2>
                </div>
                <Segmented label="Map horizon" testId="quest-horizons" value={horizon} options={HORIZON_OPTIONS} onChange={setHorizon} />
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
                {TRACKS.map(track => <span key={track} className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5" style={{ background: trackColor(track) }} aria-hidden="true" />{TRACK_LABELS[track]}</span>)}
                <span>◆ {TAG_LABELS.main} · ■ {TAG_LABELS.want} · △ {TAG_LABELS.others} · ┄ Side quest</span>
                <label className="flex items-center gap-2 sm:ml-auto">Map style
                  <Select value={skin} onValueChange={value => update(s => ({ ...s, skin: value as SkinId }))}>
                    <SelectTrigger className="h-8 w-[150px] font-mono text-[11px] uppercase tracking-[0.04em]" aria-label="Map style" data-testid="quest-skin"><SelectValue /></SelectTrigger>
                    <SelectContent>{SKINS.map(id => <SelectItem key={id} value={id}>{SKIN_LABELS[id]}</SelectItem>)}</SelectContent>
                  </Select>
                </label>
              </div>
              <div className="mt-4 border border-border">
                <QuestMap road={road} horizon={horizon} skin={skin} vision={state.vision} mascot={mascot} locked={locked} />
              </div>
              {!locked && (horizon === "sprint" || horizon === "week") && plan?.status !== "approved" && <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">Your School and Personal sprint stops appear here once you approve this sprint's plan.</p>}
            </section>

            {!locked && <QuestTracks state={state} update={update} horizon={horizon} items={items} sprintKey={sprintKey} />}

            {!locked && plan?.status === "approved" && draftSection}

            <section className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-dashed border-border bg-card/85 p-4" data-testid="quest-team-relay">
              <div>
                <p className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em]"><Flag className="h-3.5 w-3.5 text-brand" />Team relay <DemoNote>Coming later</DemoNote></p>
                <p className="mt-1 text-sm text-muted-foreground">Team progress already lives in Team Journey.</p>
              </div>
              <Link href="/team-overview" className="font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-brand hover:underline">Open Team Journey →</Link>
            </section>

            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
              <span>School and Personal are saved in this browser only. ProMazo tasks are read from the tracker; Quest Log never changes them.</span>
              <AlertDialog>
                <AlertDialogTrigger asChild><Button variant="ghost" size="sm" data-testid="quest-reset">Reset Quest Log on this device</Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Reset Quest Log?</AlertDialogTitle>
                    <AlertDialogDescription>This deletes your vision, goals, check-ins and plans from this browser. It can't be undone. Your tracker tasks are not affected.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => update(() => emptyQuestState())}>Reset</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}
