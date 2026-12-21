import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, Flag } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { Project, Sprint, Task, Team, TrackerSettings } from "@shared/schema";
import { mascotFor } from "@shared/mascots";
import { buildTeamJourney, journeyPercent, type JourneyLane, type JourneyScope } from "@shared/teamJourney";
import { Button } from "@/components/ui/button";
import { SpriteCanvas } from "./sprite-canvas";
import "./team-journey.css";

const checkpoints = [0, 25, 50, 75, 100];
const statuses: Record<Task["status"], string> = {
  not_started: "Not started", in_progress: "In progress", needs_review: "Needs review", done: "Done",
};

function JourneyRow({ lane }: { lane: JourneyLane }) {
  const [expanded, setExpanded] = useState(false);
  const pct = journeyPercent(lane);
  const position = (lane.ratio ?? 0) * 100;
  const complete = lane.total > 0 && lane.done === lane.total;
  const taskListId = `journey-tasks-${lane.team.id}`;
  return (
    <div className="journey-row-group" data-testid={`team-journey-${lane.team.id}`}>
      <div className="journey-row">
        <div className="journey-team">
          <Link href={`/teams/${lane.team.id}`} className="break-words font-semibold text-sm hover:text-brand">{lane.team.name}</Link>
          <span className="block text-xs text-muted-foreground truncate" title={mascotFor(lane.team).name}>{mascotFor(lane.team).name}</span>
        </div>
        <div className="journey-track" role={pct == null ? undefined : "progressbar"} aria-label={`${lane.team.name} task completion`} aria-valuenow={pct ?? undefined} aria-valuemin={pct == null ? undefined : 0} aria-valuemax={pct == null ? undefined : 100} aria-valuetext={pct == null ? undefined : `${lane.done} of ${lane.total} tasks completed`}>
          <div className="journey-rail" aria-hidden="true">
            {checkpoints.map(point => <span className="journey-checkpoint" key={point} style={{ left: `${point}%` }} />)}
            <div className="journey-bar" />
            <div className="journey-fill" style={{ width: `${position}%` }} />
            <div className="journey-finish" />
            <div className="journey-runner" style={{ left: `${position}%` }} data-testid="journey-mascot-position">
              <SpriteCanvas mascot={mascotFor(lane.team)} scale={2} pose={complete ? "gradcap" : lane.total === 0 ? "sleep" : "rest"} />
              <span className={`journey-position-dot ${complete ? "journey-position-done" : ""}`} />
            </div>
          </div>
        </div>
        <div className="journey-score">
          <span className={`block text-lg font-bold tabular-nums ${complete ? "text-emerald-600 dark:text-emerald-400" : ""}`}>{pct == null ? "—" : `${pct}%`}</span>
          <button type="button" className="journey-detail-button text-xs text-muted-foreground hover:text-foreground" disabled={lane.total === 0} aria-expanded={expanded && lane.total > 0} aria-controls={expanded && lane.total > 0 ? taskListId : undefined} onClick={() => setExpanded(value => !value)} aria-label={`${expanded ? "Hide" : "View"} ${lane.team.name} tasks`}>
            {lane.total === 0 ? "No tasks" : <>{lane.done}/{lane.total} done <ChevronDown className={`h-3 w-3 transition-transform ${expanded ? "rotate-180" : ""}`}/></>}
          </button>
        </div>
      </div>
      {expanded && lane.total > 0 && <ul id={taskListId} className="journey-task-list">
        {lane.tasks.slice().sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || a.title.localeCompare(b.title)).map(task => <li key={task.id} className="flex items-center justify-between gap-2 border-t border-border py-2 text-xs">
          <Link href={`/tasks/${task.id}`} className="min-w-0 break-words hover:underline">{task.title}</Link>
          <span className={`shrink-0 ${task.status === "done" ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>{statuses[task.status]}</span>
        </li>)}
      </ul>}
    </div>
  );
}

export function TeamJourney() {
  const [selection, setSelection] = useState<"sprint" | "all">("sprint");
  const teams = useQuery<Team[]>({ queryKey: ["/api/teams"] });
  const projects = useQuery<Project[]>({ queryKey: ["/api/projects"] });
  const tasks = useQuery<Task[]>({ queryKey: ["/api/tasks"] });
  const settings = useQuery<TrackerSettings>({ queryKey: ["/api/sprint-settings"] });
  const sprints = useQuery<Sprint[]>({ queryKey: ["/api/sprints"] });
  const coreQueries = [teams, projects, tasks];
  const showSprint = selection === "sprint" && settings.data?.currentSprintId != null;
  const scope: JourneyScope = showSprint ? { kind: "sprint", sprintId: settings.data!.currentSprintId! } : { kind: "all" };
  const sprintNumber = sprints.data?.find(sprint => sprint.id === settings.data?.currentSprintId)?.number;
  const loading = coreQueries.some(query => query.isLoading) || (selection === "sprint" && settings.isLoading);
  const error = coreQueries.some(query => query.isError) || (selection === "sprint" && settings.isError);
  const journey = buildTeamJourney(teams.data ?? [], projects.data ?? [], tasks.data ?? [], scope);

  return <section className="team-journey rounded-[2px] border border-border bg-card p-4 sm:p-6" aria-labelledby="team-journey-heading" data-testid="team-journey">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h2 id="team-journey-heading" className="font-display text-xl font-bold uppercase tracking-tight flex items-center gap-2"><Flag className="h-4 w-4 text-brand" />Team journey</h2>
        <p className="mt-1 text-sm text-muted-foreground">Every completed task moves your team's mascot closer to the finish line.</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-1 rounded-[2px] border border-border bg-muted/35 p-1" role="group" aria-label="Journey task scope">
        <Button type="button" size="sm" variant={selection === "sprint" ? "default" : "ghost"} aria-pressed={selection === "sprint"} onClick={() => setSelection("sprint")}>{sprintNumber == null ? "Current sprint" : `Sprint ${sprintNumber}`}</Button>
        <Button type="button" size="sm" variant={selection === "all" ? "default" : "ghost"} aria-pressed={selection === "all"} onClick={() => setSelection("all")}>All tasks</Button>
      </div>
    </div>
    {loading ? <p className="mt-5 text-sm text-muted-foreground" role="status">Loading team progress…</p> : error ? <p className="mt-5 text-sm text-destructive" role="alert">Couldn’t load the team journey. <button className="underline" onClick={() => { coreQueries.forEach(query => void query.refetch()); if (selection === "sprint") void settings.refetch(); }}>Try again</button></p> : journey.lanes.length === 0 ? <p className="mt-5 text-sm text-muted-foreground">Create a team to start your journey.</p> : <>
      {selection === "sprint" && !showSprint && <p className="mt-4 text-xs text-muted-foreground">No current sprint selected. Showing all active tasks instead.</p>}
      <div className="journey-axis mt-6" aria-hidden="true">
        <div className="journey-axis-track">
          {checkpoints.map(point => <span key={point} style={{ left: `${point}%` }}>{point === 0 ? "Start" : point === 100 ? "100% · Finish" : `${point}%`}</span>)}
        </div>
      </div>
      <div className="journey-lanes" aria-label="Teams ordered by task completion">
        {journey.lanes.map(lane => <JourneyRow key={lane.team.id} lane={lane} />)}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Progress = completed tasks ÷ total active tasks for each team's linked projects. Shared projects count for each linked team.{journey.unassigned > 0 && ` ${journey.unassigned} task${journey.unassigned === 1 ? "" : "s"} without a team not included.`}</p>
    </>}
  </section>;
}
