import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X, Check } from "lucide-react";
import type { Project, Task, Team } from "@shared/schema";
import { mascotCast } from "@shared/mascots";
import { useAuth } from "@/lib/auth";
import { TASK_COMPLETION_EVENT } from "@/lib/task-celebration";
import { SpriteCanvas } from "./sprite-canvas";
import "./celebration.css";

export function TaskCelebration() {
  const { user } = useAuth();
  const teams = useQuery<Team[]>({ queryKey: ["/api/teams"], enabled: !!user });
  const projects = useQuery<Project[]>({ queryKey: ["/api/projects"], enabled: !!user });
  const [completion, setCompletion] = useState<{ task: Task; cast: ReturnType<typeof mascotCast>; stamp: number } | null>(null);
  useEffect(() => {
    if (!user) { setCompletion(null); return; }
    const listener = (event: Event) => {
      const task = (event as CustomEvent<Task>).detail;
      if (!task || task.status !== "done") return;
      setCompletion({ task, cast: mascotCast(task, projects.data ?? [], teams.data ?? [], user), stamp: performance.now() });
    };
    window.addEventListener(TASK_COMPLETION_EVENT, listener);
    return () => window.removeEventListener(TASK_COMPLETION_EVENT, listener);
  }, [user, teams.data, projects.data]);
  useEffect(() => {
    if (!completion) return;
    const timeout = setTimeout(() => setCompletion(null), 3700);
    return () => clearTimeout(timeout);
  }, [completion]);
  if (!user || !completion) return null;
  return (
    <div key={completion.stamp} className="mascot-celebration fixed bottom-4 right-4 sm:bottom-auto sm:top-4 z-[100] w-[min(460px,calc(100vw-2rem))] max-h-[48dvh] overflow-y-auto rounded-md border border-brand/40 bg-card p-4 shadow-2xl" data-testid="task-celebration">
      <button type="button" onClick={() => setCompletion(null)} className="absolute right-3 top-3 z-10 rounded p-1 text-muted-foreground hover:bg-muted" aria-label="Dismiss celebration"><X className="h-4 w-4" /></button>
      <div role="status" className="relative pr-7">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-brand"><Check className="h-4 w-4" /> Task complete</p>
        <h2 className="mt-1 break-words text-lg font-bold">Nice work!</h2>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{completion.task.title}</p>
      </div>
      <div className="relative mt-1 flex max-h-52 flex-wrap justify-center overflow-y-auto rounded bg-muted/35">
        <div className="mascot-confetti" aria-hidden="true">{Array.from({length: 15}, (_, i) => <i key={i} style={{left: `${(i * 29 + 5) % 98}%`, background: ["#b6a3ff", "#75d9b2", "#ffd16d", "#f795b2"][i % 4], animationDelay: `${(i % 4) * .14}s`}} />)}</div>
        {completion.cast.entries.map((entry, i) => <div key={entry.teamId ?? i} className={`flex min-w-0 flex-col items-center pb-2 ${completion.cast.entries.length > 4 ? "w-1/3" : "flex-1"}`}><SpriteCanvas mascot={entry.mascot} scale={completion.cast.entries.length > 3 ? 1 : 2} celebrating /><span className="max-w-full truncate px-1 text-[10px] text-muted-foreground">{entry.teamName ?? entry.mascot.name}</span></div>)}
      </div>
      {completion.cast.moreTeams > 0 && <p className="mt-2 text-center text-xs text-muted-foreground">+{completion.cast.moreTeams} more teams</p>}
    </div>
  );
}
