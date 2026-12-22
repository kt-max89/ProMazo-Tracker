import { useState, useRef, useEffect } from "react";
import { mascotFor, mascotTeamFor } from "@shared/mascots";
import { SpriteCanvas } from "@/components/mascots/sprite-canvas";
import { TeamJourney } from "@/components/mascots/team-journey";
import { teamIdsFor } from "@shared/teamMembership";
import { LivePresence } from "@/lib/live";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Markdown as ReactMarkdown } from "@/components/markdown";
import { Link, useLocation } from "wouter";
import {
  BookOpen,
  FolderOpen,
  Loader2,
  LogOut,
  Moon,
  Pin,
  PanelLeft,
  Plus,
  Settings,
  Sun,
  UsersRound,
  Zap,
  ClipboardCheck,
  Trash2,
  ChevronRight,
  LockKeyhole,
} from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/components/theme-provider";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Project, SprintReflection, TeamPost, Team, ReflectionAccess } from "@shared/schema";
import type { Sprint, TrackerSettings } from "@shared/schema";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ReflectionDialog } from "@/components/reflection-dialog";
import { ReflectionDetailDialog } from "@/components/reflection-detail-dialog";
import { ReflectionsTable } from "@/components/reflections-table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const POST_MASCOT_LIMIT = 5;

type TeamProject = Project & { teamIds?: number[]; teamId?: number | null };
type TeamMember = { id: number; displayName: string; teamId: number | null; teamIds?: number[] };

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function TeamOverviewPage() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [showAll, setShowAll] = useState(false);
  const [body, setBody] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const addUpdateRef = useRef<HTMLButtonElement>(null);
  const restoreComposerFocus = useRef(false);
  const [reflectionOpen, setReflectionOpen] = useState(false);
  const [initialReflectionSprintId, setInitialReflectionSprintId] = useState<number | undefined>();
  const [selectedReflection, setSelectedReflection] = useState<SprintReflection | null>(null);
  const [postToDelete, setPostToDelete] = useState<TeamPost | null>(null);
  const [teamName, setTeamName] = useState("");
  const [wizardStep, setWizardStep] = useState<0 | 1 | 2>(0);
  const [selectedProjectIds, setSelectedProjectIds] = useState<number[]>([]);

  const postsQuery = useQuery<TeamPost[]>({
    queryKey: ["/api/team-posts", showAll],
    queryFn: () => apiRequest("GET", `/api/team-posts${showAll ? "?all=true" : ""}`).then(r => r.json()),
  });
  const projectsQuery = useQuery<TeamProject[]>({
    queryKey: ["/api/projects"],
  });
  const teamsQuery = useQuery<Team[]>({ queryKey: ["/api/teams"] });
  const membersQuery = useQuery<TeamMember[]>({
    queryKey: ["/api/users"],
  });
  const sprintsQuery = useQuery<Sprint[]>({ queryKey: ["/api/sprints"] });
  const sprintSettingsQuery = useQuery<TrackerSettings>({ queryKey: ["/api/sprint-settings"] });
  const membershipMutation = useMutation({
    mutationFn: (membership: { teamId: number; action: "join" | "leave" }) => apiRequest("PATCH", "/api/teams/membership", membership).then(r => r.json()),
    onSuccess: (updated: any) => {
      queryClient.setQueryData(["/api/auth/me"], updated);
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tasks"] });
      toast({ title: "Team membership updated" });
    },
    onError: (err: any) => toast({ title: "Could not update membership", description: err.message, variant: "destructive" }),
  });
  const createTeamMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/teams", { name: teamName.trim(), projectIds: selectedProjectIds }).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tasks"] });
      setTeamName(""); setSelectedProjectIds([]); setWizardStep(0);
      toast({ title: "Team workspace created" });
    },
    onError: (err: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({ title: "Could not create team", description: err.message, variant: "destructive" });
    },
  });
  const currentSprintMutation = useMutation({
    mutationFn: (sprintId: number) => apiRequest("PATCH", "/api/sprint-settings/current", { sprintId }).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sprint-settings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/sprints"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tasks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tasks", "archived"] });
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      queryClient.invalidateQueries({ queryKey: ["/api/reflections"] });
      toast({ title: "Current sprint updated" });
    },
    onError: (err: any) => toast({ title: "Could not update current sprint", description: err.message, variant: "destructive" }),
  });
  const nextSprintMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/sprints/next").then(r => r.json() as Promise<Sprint>),
    onSuccess: (sprint) => {
      queryClient.invalidateQueries({ queryKey: ["/api/sprints"] });
      queryClient.invalidateQueries({ queryKey: ["/api/milestones"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tasks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tasks", "archived"] });
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      queryClient.invalidateQueries({ queryKey: ["/api/reflections"] });
      toast({ title: `Sprint ${sprint.number} added` });
    },
    onError: (err: any) => toast({ title: "Could not create sprint", description: err.message, variant: "destructive" }),
  });
  const reflectionsQuery = useQuery<SprintReflection[]>({
    queryKey: ["/api/reflections/recent"],
  });
  const reflectionAccessQuery = useQuery<ReflectionAccess[]>({
    queryKey: ["/api/reflections/access"],
  });
  const currentSprintAccess = reflectionAccessQuery.data?.find(item => item.sprintId === sprintSettingsQuery.data?.currentSprintId);

  const createMutation = useMutation({
    mutationFn: (postBody: string) =>
      apiRequest("POST", "/api/team-posts", { body: postBody }).then(r => r.json()),
    onSuccess: () => {
      setBody("");
      setComposerOpen(false);
      restoreComposerFocus.current = true;
      queryClient.invalidateQueries({ queryKey: ["/api/team-posts"] });
      toast({ title: "Post published" });
    },
    onError: (err: any) => {
      toast({ title: "Could not publish post", description: err.message, variant: "destructive" });
    },
  });

  useEffect(() => {
    if (restoreComposerFocus.current && !composerOpen && !createMutation.isPending) {
      addUpdateRef.current?.focus();
      restoreComposerFocus.current = false;
    }
  }, [composerOpen, createMutation.isPending]);

  const pinMutation = useMutation({
    mutationFn: (id: number) =>
      apiRequest("POST", `/api/team-posts/${id}/pin`).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/team-posts"] });
    },
    onError: (err: any) => {
      toast({ title: "Could not update pin", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiRequest("DELETE", `/api/team-posts/${id}`).then(r => r.json()),
    onSuccess: () => {
      setPostToDelete(null);
      queryClient.invalidateQueries({ queryKey: ["/api/team-posts"] });
      toast({ title: "Post deleted" });
    },
    onError: (err: any) => {
      toast({ title: "Could not delete post", description: err.message, variant: "destructive" });
    },
  });

  function submitPost(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || createMutation.isPending) return;
    createMutation.mutate(trimmed);
  }

  return (
    <div className="min-h-[100dvh] flex bg-transparent" data-testid="team-overview-page">
      <AppSidebar open={sidebarOpen} onToggle={setSidebarOpen} activePage="team-overview" />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-card/95 border-b border-border px-3 py-2.5 sm:px-6 sm:py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {!sidebarOpen && (
              <button
                data-testid="button-open-sidebar"
                onClick={() => setSidebarOpen(true)}
                className="p-2 rounded-[2px] border border-border bg-card hover:bg-muted transition-colors shrink-0"
                title="Open sidebar"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
            )}
            <UsersRound className="w-4 h-4 text-brand shrink-0" />
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand leading-none mb-0.5">
                ProMazo / Organization
              </p>
              <h1 className="truncate font-display text-xl sm:text-2xl font-bold uppercase tracking-tight leading-none">
                Team Overview<span className="text-brand" aria-hidden="true">.</span>
              </h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hidden font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground sm:mr-1.5 sm:inline">{user?.displayName}</span>
            <button onClick={toggleTheme} className="rounded-[2px] border border-border bg-card p-1.5 hover:bg-muted transition-colors sm:p-2" title="Toggle theme">
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <Link href="/history">
              <button className="rounded-[2px] border border-border bg-card p-1.5 hover:bg-muted transition-colors sm:p-2" title="Citation History">
                <BookOpen className="w-4 h-4" />
              </button>
            </Link>
            <Link href="/settings">
              <button className="rounded-[2px] border border-border bg-card p-1.5 hover:bg-muted transition-colors sm:p-2" title="Settings">
                <Settings className="w-4 h-4" />
              </button>
            </Link>
            <button
              onClick={async () => { await logout(); setLocation("/auth"); }}
              className="rounded-[2px] border border-border bg-card p-1.5 hover:bg-muted transition-colors sm:p-2"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
            <LivePresence />
          </div>
        </header>

        <main className="flex-1 overflow-auto">
          <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-8 space-y-8">
            <section className="rounded-[2px] border border-border border-l-[3px] border-l-brand bg-card p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div><p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand">Shared tracker setting</p><h2 className="mt-1 font-display text-xl font-bold uppercase tracking-tight">Current sprint</h2></div>
                <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                  <Select disabled={sprintSettingsQuery.isLoading||sprintSettingsQuery.isError||currentSprintMutation.isPending||(sprintsQuery.data?.length??0)===0} value={sprintSettingsQuery.data?.currentSprintId != null ? String(sprintSettingsQuery.data.currentSprintId) : undefined} onValueChange={value => {
                    const id = Number(value); const sprint = sprintsQuery.data?.find(item => item.id === id);
                    if (sprint && id !== sprintSettingsQuery.data?.currentSprintId && window.confirm(`Set Sprint ${sprint.number} as the current sprint for everyone?`)) currentSprintMutation.mutate(id);
                  }}>
                    <SelectTrigger className="w-40" aria-label="Current sprint">{currentSprintMutation.isPending?<span className="text-xs text-muted-foreground">Updating…</span>:<SelectValue placeholder={sprintSettingsQuery.isLoading||sprintsQuery.isLoading?"Loading…":"Select sprint"}/>}</SelectTrigger>
                    <SelectContent>{(sprintsQuery.data ?? []).map(sprint=><SelectItem key={sprint.id} value={String(sprint.id)}>Sprint {sprint.number}</SelectItem>)}</SelectContent>
                  </Select>
                  {sprintsQuery.isError && <Button size="sm" variant="ghost" onClick={()=>sprintsQuery.refetch()}>Retry sprints</Button>}
                  {sprintSettingsQuery.isError && <Button size="sm" variant="ghost" onClick={()=>sprintSettingsQuery.refetch()}>Retry sprint settings</Button>}
                  <Button variant="outline" size="sm" onClick={()=>nextSprintMutation.mutate()} disabled={nextSprintMutation.isPending}>
                    {nextSprintMutation.isPending?<Loader2 className="mr-1.5 h-4 w-4 animate-spin"/>:<Plus className="mr-1.5 h-4 w-4"/>}
                    Add Sprint {(sprintsQuery.data?.[sprintsQuery.data.length-1]?.number ?? 67)+1}
                  </Button>
                </div>
              </div>
            </section>
            <TeamJourney />
            <section className="rounded-[2px] border border-border bg-card p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div><p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand">Shared workspace</p><h2 className="mt-1 font-display text-xl font-bold uppercase tracking-tight">Teams</h2><p className="mt-1 text-sm text-muted-foreground">Organize projects and colleagues. Every workspace remains visible to everyone.</p></div>
                <Button size="sm" onClick={()=>{setTeamName("");setSelectedProjectIds([]);setWizardStep(1);}}><Plus className="mr-1.5 h-4 w-4"/>Create team</Button>
              </div>
              {teamsQuery.isLoading ? (
                <div className="mt-5 h-20 animate-pulse rounded-[2px] bg-muted" />
              ) : teamsQuery.isError ? (
                <div className="mt-5 rounded-[2px] border border-[#eb6b7e] bg-[#eb6b7e]/10 p-4 text-sm text-destructive">
                  Couldn’t load teams. <button className="underline" onClick={() => teamsQuery.refetch()}>Retry</button>
                </div>
              ) : (teamsQuery.data?.length ?? 0) === 0 ? (
                <div className="mt-5 rounded-[2px] border border-dashed border-border p-5 text-sm text-muted-foreground">
                  No teams yet. Start a workspace for a group of colleagues.
                </div>
              ) : (
                <div className="mt-5 divide-y divide-border rounded-[2px] border border-border">
                  {teamsQuery.data?.map(team => {
                    const members = (membersQuery.data ?? [])
                      .filter(member => teamIdsFor(member).includes(team.id))
                      .sort((a, b) => a.displayName.localeCompare(b.displayName) || a.id - b.id);
                    return (
                      <div key={team.id} className="flex flex-wrap items-start gap-3 px-4 py-3.5" data-testid={`team-row-${team.id}`}>
                        <SpriteCanvas mascot={mascotFor(team)} scale={1} />
                        <div className="min-w-0 flex-1">
                           <Link href={`/teams/${team.id}`} className="inline-flex items-center gap-1 break-words font-semibold hover:text-brand">{team.name}<ChevronRight className="h-3.5 w-3.5"/></Link>
                           <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground mt-0.5">Open workspace · {projectsQuery.data?.filter(project => (project.teamIds ?? (project.teamId == null ? [] : [project.teamId])).includes(team.id)).length ?? 0} projects</p>
                          <div className="mt-2 text-sm" data-testid={`team-members-${team.id}`}>
                            {membersQuery.isLoading ? (
                              <p className="text-muted-foreground">Loading members…</p>
                            ) : membersQuery.isError ? (
                              <p className="text-destructive">
                                Couldn’t load members. <button className="underline" onClick={() => membersQuery.refetch()}>Retry</button>
                              </p>
                            ) : (
                              <>
                                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
                                  {members.length} {members.length === 1 ? "member" : "members"}
                                </p>
                                {members.length === 0 ? (
                                  <p className="mt-1 text-muted-foreground text-xs">No members yet.</p>
                                ) : (
                                  <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label={`${team.name} members`}>
                                    {members.map(member => (
                                      <li key={member.id} className="max-w-full break-words rounded-[2px] border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px]">
                                        {member.displayName}
                                        {member.id === user?.id && <span className="text-muted-foreground"> (you)</span>}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                        {teamIdsFor(user).includes(team.id) ? (
                          <div className="flex items-center gap-2">
                            <span className="rounded-[2px] border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-brand">Your team</span>
                            <Button size="sm" variant="ghost" aria-label={`Leave ${team.name}`} disabled={membershipMutation.isPending} onClick={() => membershipMutation.mutate({ teamId: team.id, action: "leave" })}>Leave team</Button>
                          </div>
                        ) : (
                          <Button size="sm" variant="outline" aria-label={`Join ${team.name}`} disabled={membershipMutation.isPending} onClick={() => membershipMutation.mutate({ teamId: team.id, action: "join" })}>
                            Join team
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {teamIdsFor(user).length > 0 && <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4"><span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Your teams</span>{teamsQuery.data?.filter(team => teamIdsFor(user).includes(team.id)).map(team => <Link key={team.id} href={`/teams/${team.id}`} className="font-medium text-sm text-brand hover:underline">{team.name}</Link>)}</div>}
               {wizardStep > 0 && <div className="mt-5 rounded-[2px] border border-border bg-muted/20 p-4 sm:p-5">
                 <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-brand">Create team · {wizardStep === 1 ? "1 / 2" : "2 / 2"}</p>
                 {wizardStep === 1 ? <div className="mt-3 space-y-4">
                   <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Team name<Input autoFocus className="mt-2 font-sans text-sm normal-case tracking-normal" value={teamName} onChange={e=>setTeamName(e.target.value)} placeholder="e.g. Platform delivery" onKeyDown={e=>{if(e.key==="Enter"&&teamName.trim())setWizardStep(2);}}/></label>
                   <div className="flex justify-end gap-2"><Button variant="ghost" onClick={()=>setWizardStep(0)}>Cancel</Button><Button disabled={!teamName.trim()} onClick={()=>setWizardStep(2)}>Continue</Button></div>
                 </div> : <div className="mt-3 space-y-4">
                   <fieldset disabled={createTeamMutation.isPending}>
                     <legend className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Link projects (optional)</legend>
                     <p className="mt-1 text-sm text-muted-foreground">Projects already linked to other teams can be shared here. Their other links and tasks stay unchanged.</p>
                     {projectsQuery.isLoading ? <p className="mt-3 text-sm text-muted-foreground">Loading projects…</p> : projectsQuery.isError ? <p className="mt-3 text-sm text-destructive">Projects couldn’t be loaded. <button className="underline" onClick={()=>projectsQuery.refetch()}>Retry</button></p> : <div className="mt-3 max-h-48 space-y-1 overflow-auto rounded-[2px] border border-border bg-background p-2">
                       {(projectsQuery.data??[]).length === 0 ? <p className="p-3 text-sm text-muted-foreground">No projects yet. You can add projects later.</p> : (projectsQuery.data??[]).map(project=><label key={project.id} className="flex cursor-pointer items-center gap-3 rounded-[2px] px-3 py-2 text-sm hover:bg-muted"><input type="checkbox" checked={selectedProjectIds.includes(project.id)} onChange={e=>setSelectedProjectIds(ids=>e.target.checked?[...ids,project.id]:ids.filter(id=>id!==project.id))}/><span className="break-words">{project.name}</span></label>)}
                     </div>}
                   </fieldset>
                   <div className="flex flex-wrap justify-between gap-2"><Button variant="ghost" disabled={createTeamMutation.isPending} onClick={()=>setWizardStep(1)}>Back</Button><div className="flex gap-2"><Button variant="ghost" disabled={createTeamMutation.isPending} onClick={()=>setWizardStep(0)}>Cancel</Button><Button disabled={createTeamMutation.isPending||projectsQuery.isLoading||projectsQuery.isError} onClick={()=>createTeamMutation.mutate()}>{createTeamMutation.isPending?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:null}Create team</Button></div></div>
                 </div>}
               </div>}
            </section>
            <section className="space-y-3" aria-labelledby="team-updates-heading">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand">Broadcast</p>
                  <h2 id="team-updates-heading" className="font-display text-xl font-bold uppercase tracking-tight">Team updates</h2>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {showAll && (
                    <button
                      className="font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-brand hover:underline"
                      onClick={() => setShowAll(false)}
                      data-testid="button-show-fewer-posts"
                    >
                      Show fewer
                    </button>
                  )}
                  <Button
                    ref={addUpdateRef}
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-expanded={composerOpen}
                    aria-controls="team-update-composer"
                    data-testid="button-add-team-update"
                    disabled={createMutation.isPending}
                    onClick={() => setComposerOpen(open => !open)}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Add an update
                  </Button>
                </div>
              </div>
              {composerOpen && (
                <form id="team-update-composer" onSubmit={submitPost} className="rounded-[2px] border border-border border-l-[3px] border-l-brand bg-card p-4 space-y-3">
                  <div>
                    <h3 id="team-update-composer-heading" className="font-display text-lg font-bold uppercase tracking-tight">What’s happening?</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      Share a Markdown update with the whole team.
                    </p>
                  </div>
                  <Textarea
                    autoFocus
                    aria-labelledby="team-update-composer-heading"
                    data-testid="input-team-post"
                    value={body}
                    onChange={e => setBody(e.target.value)}
                    placeholder="Share an update… Markdown is supported."
                    rows={4}
                    disabled={createMutation.isPending}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">Posts are shared with everyone on the team.</span>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!body.trim() || createMutation.isPending}
                      data-testid="button-publish-team-post"
                    >
                      {createMutation.isPending
                        ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                        : <Plus className="w-3.5 h-3.5 mr-1.5" />}
                      Publish
                    </Button>
                  </div>
                </form>
              )}
              {postsQuery.isLoading ? (
                <div className="flex items-center justify-center py-10 text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin text-brand" />
                </div>
              ) : postsQuery.isError ? (
                <div className="rounded-[2px] border border-[#eb6b7e] bg-[#eb6b7e]/10 p-5 text-sm text-destructive">
                  We couldn’t load team updates. Please refresh and try again.
                </div>
              ) : postsQuery.data?.length === 0 ? (
                <div className="rounded-[2px] border border-dashed border-border bg-card/85 p-8 text-center font-mono text-xs uppercase tracking-[0.06em] text-muted-foreground">
                  No team updates yet. Be the first to share one.
                </div>
              ) : (
                <div className="space-y-3">
                  {postsQuery.data?.map((post, index) => {
                    const author = membersQuery.data?.find(member => member.id === post.authorId);
                    // Posts are global; label current membership, never imply a post belongs to a team.
                    const authorTeam = index < POST_MASCOT_LIMIT ? mascotTeamFor(teamsQuery.data ?? [], author) : undefined;
                    return (
                      <article key={post.id} className="rounded-[2px] border border-border bg-card p-5" data-testid={`team-post-${post.id}`}>
                        <div className="flex items-start justify-between gap-4 mb-3 pb-2.5 border-b border-border/60">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">{post.authorName ?? "Deleted user"}</p>
                            {authorTeam && <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><SpriteCanvas mascot={mascotFor(authorTeam)} scale={1} /><span>Member of {authorTeam.name}</span></div>}
                            <time dateTime={post.createdAt} className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
                              {formatDateTime(post.createdAt)}
                            </time>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => pinMutation.mutate(post.id)}
                              disabled={pinMutation.isPending}
                              className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.06em] transition-colors ${
                                post.pinned
                                  ? "border-primary/40 bg-primary/10 text-brand"
                                  : "border-border text-muted-foreground hover:bg-muted"
                              }`}
                              title={post.pinned ? "Unpin post" : "Pin post"}
                              aria-label={post.pinned ? "Unpin post" : "Pin post"}
                              data-testid={`button-pin-team-post-${post.id}`}
                            >
                              <Pin className={`w-3 h-3 ${post.pinned ? "fill-current" : ""}`} />
                              {post.pinned ? "Pinned" : "Pin"}
                            </button>
                            {post.authorId === user?.id && (
                              <button
                                onClick={() => setPostToDelete(post)}
                                disabled={deleteMutation.isPending}
                                className="inline-flex items-center rounded-[2px] border border-transparent p-1.5 text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive transition-colors"
                                title="Delete post"
                                aria-label="Delete your post"
                                data-testid={`button-delete-team-post-${post.id}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="prose prose-sm max-w-none dark:prose-invert">
                          <ReactMarkdown>{post.body}</ReactMarkdown>
                        </div>
                      </article>
                    );
                  })}
                  {!showAll && postsQuery.data?.length === 5 && (
                    <button
                      className="w-full rounded-[2px] border border-dashed border-border bg-card/85 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-brand hover:bg-muted/50 transition-colors"
                      onClick={() => setShowAll(true)}
                      data-testid="button-show-all-posts"
                    >
                      Show all posts
                    </button>
                  )}
                </div>
              )}
            </section>

            <section className="space-y-3" aria-labelledby="projects-heading">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand">Portfolio</p>
                  <h2 id="projects-heading" className="font-display text-xl font-bold uppercase tracking-tight">Projects</h2>
                </div>
                <Link href="/projects">
                  <Button variant="outline" size="sm">Open Projects workspace</Button>
                </Link>
              </div>
              {projectsQuery.isLoading || teamsQuery.isLoading ? (
                <div className="flex items-center justify-center py-8 text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin text-brand" />
                </div>
              ) : projectsQuery.isError || teamsQuery.isError ? (
                <div className="rounded-[2px] border border-[#eb6b7e] bg-[#eb6b7e]/10 p-5 text-sm text-destructive">
                  We couldn’t load project assignments. <button className="underline" onClick={() => { projectsQuery.refetch(); teamsQuery.refetch(); }}>Try again</button>
                </div>
              ) : projectsQuery.data?.length === 0 ? (
                <div className="rounded-[2px] border border-dashed border-border bg-card/85 p-6 text-center font-mono text-xs uppercase tracking-[0.06em] text-muted-foreground">
                  No projects yet. Open the Projects workspace to create one.
                </div>
              ) : (
                <div className="space-y-4">
                  {[...(teamsQuery.data ?? []).map(team => ({ id: team.id as number | null, name: team.name })), { id: null, name: "Unassigned" }]
                    .filter(group => projectsQuery.data?.some(project => group.id == null
                      ? (project.teamIds ?? (project.teamId == null ? [] : [project.teamId])).length === 0
                      : project.teamIds?.includes(group.id) || (project.teamIds == null && project.teamId === group.id)))
                    .map(group => (
                    <div key={group.id ?? "unassigned"} className="overflow-hidden rounded-[2px] border border-border bg-card">
                      <h3 className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em]">
                        {group.id == null ? group.name : <Link href={`/teams/${group.id}`} className="hover:text-brand">{group.name}</Link>}
                        {group.id != null && <Link href={`/teams/${group.id}`} className="text-[10px] text-brand hover:underline">Manage team</Link>}
                      </h3>
                      <div className="divide-y divide-border">
                  {projectsQuery.data?.filter(project => group.id == null
                    ? (project.teamIds ?? (project.teamId == null ? [] : [project.teamId])).length === 0
                    : project.teamIds?.includes(group.id) || (project.teamIds == null && project.teamId === group.id)).map(project => (
                    <Link
                      key={project.id}
                      href={`/projects/${project.id}`}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors"
                    >
                      <FolderOpen className="w-4 h-4 text-brand shrink-0" />
                      <span className="font-medium text-sm truncate">{project.name}</span>
                      {project.description && (
                        <div className="text-xs text-muted-foreground min-w-0 ml-auto"><ReactMarkdown>{project.description || ""}</ReactMarkdown></div>
                      )}
                    </Link>
                  ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3" aria-labelledby="reflections-heading">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand">Retrospective</p>
                  <h2 id="reflections-heading" className="font-display text-xl font-bold uppercase tracking-tight flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-brand" />
                    Sprint reflections
                  </h2>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    Review recent sprint learnings and share your own.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link href="/reflections">
                    <Button variant="outline" size="sm">See all reflections</Button>
                  </Link>
                  <Button size="sm" onClick={() => setReflectionOpen(true)} data-testid="button-add-reflection">
                    <Plus className="h-3.5 w-3.5 mr-1.5" />
                    Add reflection
                  </Button>
                </div>
              </div>
              {reflectionAccessQuery.isError && (
                <div className="rounded-[2px] border border-[#eb6b7e] bg-[#eb6b7e]/10 px-4 py-3 text-sm text-destructive">
                  Couldn’t load reflection access. <button className="underline" onClick={() => reflectionAccessQuery.refetch()}>Retry</button>
                </div>
              )}
              {currentSprintAccess && (
                <div className="flex flex-col gap-3 rounded-[2px] border border-border bg-card px-4 py-3 sm:flex-row sm:items-center" data-testid="current-sprint-reflection-access">
                  <div className="flex items-start gap-2">
                    {!currentSprintAccess.canRead && user?.role !== "admin" && <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                    <div>
                      <p className="font-mono text-[11px] font-bold uppercase tracking-[0.06em]">Sprint {currentSprintAccess.sprintNumber} access</p>
                      <p className="text-sm text-muted-foreground">
                        {!currentSprintAccess.submitted
                          ? currentSprintAccess.canRead || user?.role === "admin"
                            ? "No reflection submitted for you in this sprint."
                            : "Submit your reflection for this sprint before viewing other people's reflections."
                          : !currentSprintAccess.canRead && user?.role !== "admin"
                            ? "Sprint reflections are locked for your account."
                            : "Sprint reflections are available to read."}
                      </p>
                    </div>
                  </div>
                  {!currentSprintAccess.submitted && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="sm:ml-auto"
                      onClick={() => {
                        setInitialReflectionSprintId(currentSprintAccess.sprintId);
                        setReflectionOpen(true);
                      }}
                      data-testid={`button-submit-current-reflection-${currentSprintAccess.sprintId}`}
                    >
                      <Plus className="mr-1.5 h-3.5 w-3.5" />Submit Sprint {currentSprintAccess.sprintNumber} reflection
                    </Button>
                  )}
                </div>
              )}
              {reflectionsQuery.isLoading ? (
                <div className="flex items-center justify-center py-10 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin text-brand" />
                </div>
              ) : reflectionsQuery.isError ? (
                <div className="rounded-[2px] border border-[#eb6b7e] bg-[#eb6b7e]/10 p-5 text-sm text-destructive">
                  We couldn’t load sprint reflections. Please refresh and try again.
                </div>
              ) : reflectionsQuery.data?.length === 0 ? (
                <div className="rounded-[2px] border border-dashed border-border bg-card/85 p-8 text-center font-mono text-xs uppercase tracking-[0.06em] text-muted-foreground">
                  No sprint reflections yet. Submit the first one.
                </div>
              ) : (
                <ReflectionsTable
                  reflections={reflectionsQuery.data ?? []}
                  onSelect={setSelectedReflection}
                />
              )}
            </section>
          </div>
        </main>
      </div>
      <ReflectionDialog
        open={reflectionOpen}
        initialSprintId={initialReflectionSprintId ?? sprintSettingsQuery.data?.currentSprintId ?? undefined}
        onClose={() => setReflectionOpen(false)}
      />
      <ReflectionDetailDialog
        reflection={selectedReflection}
        onClose={() => setSelectedReflection(null)}
      />
      <AlertDialog open={postToDelete != null} onOpenChange={open => !open && setPostToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this team update?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes your post from Team Overview. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => postToDelete && deleteMutation.mutate(postToDelete.id)}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete-team-post"
            >
              {deleteMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Delete post
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
