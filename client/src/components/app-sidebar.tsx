import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Link, useLocation } from "wouter";
import { Plus, Loader2, MessageSquare, Trash2, PanelLeftClose, LayoutList, UsersRound, UserCheck, Plug } from "lucide-react";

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
  activePage: "chat" | "tasks" | "team-overview" | "projects" | "my-tasks" | "connections";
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
    <aside className="w-64 border-r flex flex-col shrink-0 bg-card" data-testid="sidebar">
      <div className="p-3 border-b flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="flex-1 flex flex-col gap-1">
            <Link href="/my-tasks">
              <button
                data-testid="link-sidebar-my-tasks"
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activePage === "my-tasks"
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-muted text-foreground"
                }`}
              >
                <UserCheck className="w-4 h-4" />
                My tasks
              </button>
            </Link>
            <Link href="/tasks">
              <button
                data-testid="link-sidebar-tasks"
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activePage === "tasks"
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-muted text-foreground"
                }`}
              >
                <LayoutList className="w-4 h-4" />
                All tasks
              </button>
            </Link>
            <Link href="/team-overview">
              <button
                data-testid="link-sidebar-team-overview"
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activePage === "team-overview"
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-muted text-foreground"
                }`}
              >
                <UsersRound className="w-4 h-4" />
                Team overview
              </button>
            </Link>
            <Link
              href="/connections"
              data-testid="link-sidebar-connections"
              aria-current={activePage === "connections" ? "page" : undefined}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${activePage === "connections" ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"}`}
            >
              <Plug className="h-4 w-4" />
              Connections
            </Link>
          </div>
          <button
            data-testid="button-close-sidebar"
            onClick={() => onToggle(false)}
            className="p-2 rounded-lg hover:bg-muted transition-colors shrink-0 self-start mt-1"
            title="Close sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>
        <button
          data-testid="button-new-chat"
          onClick={handleNewChat}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
        >
          <Plus className="w-4 h-4" />
          New Chat
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {sessionsLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          </div>
        ) : sessions?.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-8">No conversations yet</p>
        ) : (
          sessions?.map(session => (
            <div
              key={session.id}
              data-testid={`session-item-${session.id}`}
              className={`group flex items-center gap-2 px-3 py-2 rounded-lg text-sm cursor-pointer transition-colors ${
                activePage === "chat" && activeSessionId === session.id
                  ? "bg-primary/10 text-primary"
                  : "hover:bg-muted text-foreground"
              }`}
            >
              <Link href={`/?session=${session.id}`} aria-current={activePage === "chat" && activeSessionId === session.id ? "page" : undefined} className="flex flex-1 min-w-0 items-center gap-2">
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 truncate">{session.title}</span>
              </Link>
              <button
                data-testid={`button-delete-session-${session.id}`}
                onClick={(e) => handleDeleteSession(e, session.id)}
                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-destructive/10 hover:text-destructive transition-all"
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
