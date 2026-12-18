import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Link, useLocation } from "wouter";
import { Plus, Loader2, MessageSquare, Trash2, PanelLeftClose, LayoutList, UsersRound, UserCheck, Settings, Compass } from "lucide-react";

type ChatSession = {
  id: number;
  userId: number;
  title: string;
  createdAt: string;
  updatedAt: string;
};

interface AppSidebarProps {
  open: boolean;
  onToggle: (open: boolean) => void;
  activePage: "chat" | "tasks" | "team-overview" | "quest-log" | "projects" | "my-tasks" | "settings";
  activeSessionId?: number | null;
  onDeleteSession?: (e: React.MouseEvent, id: number) => void;
  onNewChat?: () => void;
}

export function AppSidebar({
  open,
  onToggle,
  activePage,
  activeSessionId,
  onDeleteSession,
  onNewChat,
}: AppSidebarProps) {
  const [, navigate] = useLocation();

  const { data: sessions, isLoading: sessionsLoading } = useQuery<ChatSession[]>({
    queryKey: ["/api/chat-sessions"],
  });

  const deleteSessionMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/chat-sessions/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/chat-sessions"] });
    },
  });

  if (!open) return null;

  function handleDeleteSession(e: React.MouseEvent, id: number) {
    e.stopPropagation();
    if (onDeleteSession) {
      onDeleteSession(e, id);
    } else {
      deleteSessionMutation.mutate(id);
    }
  }

  function handleNewChat() {
    if (activePage !== "chat") {
      navigate("/");
    } else {
      onNewChat?.();
    }
  }

  return (
    <aside className="w-64 border-r border-sidebar-border flex flex-col shrink-0 bg-sidebar" data-testid="sidebar">
      <div className="p-3 border-b border-sidebar-border flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Workspace
          </span>
          <button
            data-testid="button-close-sidebar"
            onClick={() => onToggle(false)}
            className="p-1.5 rounded-[2px] border border-border bg-card text-foreground hover:border-brand transition-colors shrink-0"
            title="Close sidebar"
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
          </button>
        </div>

        <nav className="flex flex-col gap-0.5 -mx-3" aria-label="Workspace navigation">
          <Link href="/my-tasks">
            <button
              data-testid="link-sidebar-my-tasks"
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-none border-l-[3px] text-sm transition-colors ${
                activePage === "my-tasks"
                  ? "border-brand bg-primary/10 text-brand font-semibold"
                  : "border-transparent hover:bg-accent/60 text-foreground font-medium"
              }`}
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              My tasks
            </button>
          </Link>
          <Link href="/tasks">
            <button
              data-testid="link-sidebar-tasks"
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-none border-l-[3px] text-sm transition-colors ${
                activePage === "tasks"
                  ? "border-brand bg-primary/10 text-brand font-semibold"
                  : "border-transparent hover:bg-accent/60 text-foreground font-medium"
              }`}
            >
              <LayoutList className="w-4 h-4 shrink-0" />
              All tasks
            </button>
          </Link>
          <Link href="/team-overview">
            <button
              data-testid="link-sidebar-team-overview"
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-none border-l-[3px] text-sm transition-colors ${
                activePage === "team-overview"
                  ? "border-brand bg-primary/10 text-brand font-semibold"
                  : "border-transparent hover:bg-accent/60 text-foreground font-medium"
              }`}
            >
              <UsersRound className="w-4 h-4 shrink-0" />
              Team overview
            </button>
          </Link>
          <Link href="/quest-log">
            <button
              data-testid="link-sidebar-quest-log"
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-none border-l-[3px] text-sm transition-colors ${
                activePage === "quest-log"
                  ? "border-brand bg-primary/10 text-brand font-semibold"
                  : "border-transparent hover:bg-accent/60 text-foreground font-medium"
              }`}
            >
              <Compass className="w-4 h-4 shrink-0" />
              Quest log
              <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">Optional</span>
            </button>
          </Link>
          <Link
            href="/settings"
            data-testid="link-sidebar-settings"
            aria-current={activePage === "settings" ? "page" : undefined}
            className={`flex w-full items-center gap-2.5 rounded-none border-l-[3px] px-3 py-2 text-sm transition-colors ${
              activePage === "settings"
                ? "border-brand bg-primary/10 text-brand font-semibold"
                : "border-transparent text-foreground font-medium hover:bg-accent/60"
            }`}
          >
            <Settings className="h-4 w-4 shrink-0" />
            Settings
          </Link>
        </nav>

        <button
          data-testid="button-new-chat"
          onClick={handleNewChat}
          className="flex items-center justify-center gap-2 px-3 py-2 rounded-[2px] border border-primary bg-primary text-primary-foreground font-mono text-xs font-semibold uppercase tracking-[0.05em] hover:opacity-90 transition-opacity"
        >
          <Plus className="w-4 h-4" />
          New Chat
        </button>
      </div>

      <div className="px-3 pt-3 pb-1.5">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Recent Chats
        </span>
      </div>

      <div className="flex-1 overflow-y-auto pb-2 space-y-0.5">
        {sessionsLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          </div>
        ) : sessions?.length === 0 ? (
          <p className="font-mono text-[11px] uppercase tracking-[0.04em] text-muted-foreground text-center py-8 px-3">
            No conversations yet
          </p>
        ) : (
          sessions?.map(session => (
            <div
              key={session.id}
              data-testid={`session-item-${session.id}`}
              className={`group flex items-center gap-2 px-3 py-2 rounded-none border-l-[3px] text-sm cursor-pointer transition-colors ${
                activePage === "chat" && activeSessionId === session.id
                  ? "border-brand bg-primary/10 text-brand font-medium"
                  : "border-transparent hover:bg-accent/60 text-foreground"
              }`}
            >
              <Link href={`/?session=${session.id}`} aria-current={activePage === "chat" && activeSessionId === session.id ? "page" : undefined} className="flex flex-1 min-w-0 items-center gap-2">
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 truncate">{session.title}</span>
              </Link>
              <button
                data-testid={`button-delete-session-${session.id}`}
                onClick={(e) => handleDeleteSession(e, session.id)}
                className="opacity-0 group-hover:opacity-100 p-1 rounded-[2px] hover:bg-destructive/10 hover:text-destructive transition-all"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
