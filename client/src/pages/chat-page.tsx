import { ContextMascot } from "@/components/mascots/context-mascot";
import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { LivePresence } from "@/lib/live";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Send, FileText, BookOpen, LogOut, Zap, Settings, Loader2, Sun, Moon, PanelLeft, ListTodo, PlusCircle, X, ChevronLeft, ChevronRight, FolderKanban, Users } from "lucide-react";
import { useLocation, useSearch, Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { useTheme } from "@/components/theme-provider";
import { Markdown as ReactMarkdown } from "@/components/markdown";
import { AppSidebar } from "@/components/app-sidebar";
import { ChatModelPicker, useChatModel } from "@/components/chat-model-picker";
import type { Sprint, TrackerSettings } from "@shared/schema";
import { eligibleProposalUsers, legacyProposalAssignment, type AssignmentUser } from "@shared/proposalAssignments";
import { ProposalAssigneeSelect } from "@/components/proposal-assignee-select";
import { TaskEditProposalReview } from "@/components/task-edit-proposal-review";
import type { TaskEditProposal } from "@shared/taskEdits";
import type { Task } from "@shared/schema";
import { ClarifyingQuestions } from "@/components/clarifying-questions";
import {
  formatQuestionResponse, questionResponseSchema,
  type QuestionResponseInput, type QuestionSet,
} from "@shared/clarifyingQuestion";

type Citation = {
  documentId: number;
  documentTitle: string;
  chunkId: number;
  chunkText: string;
  similarity: number;
};

type ToolUsed = "SEE_TASKS" | "READ_DOCS" | "SEE_PROJECTS" | "SEE_TEAM" | "READ_PROJECT_CONTEXT" | "PREPARE_TASK_EDIT" | "TEAM_SPRINT_PLANS" | "NO_TOOL";

type Message = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  toolsUsed?: ToolUsed[];
  /** Clarifying questions the agent asked at the end of this message. */
  questions?: QuestionSet;
};

type ChatSession = {
  id: number;
  userId: number;
  title: string;
  createdAt: string;
  updatedAt: string;
};

type ProposedTaskDraft = {
  title: string;
  description?: string;
  assignedToName?: string;
  assigneeIds?: number[];
  projectName?: string;
  milestoneName?: string;
  dueDate?: string;
  size?: string;
  sprintId?: number | null;
};

type ValidatedProposal = {
  proposalId: string;
  type: "create_task";
  tasks: ProposedTaskDraft[];
};

const TASK_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL"] as const;

const fieldClass =
  "w-full text-sm border border-input rounded-[2px] px-3 py-2 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50";

function ProposalModal({
  proposal,
  onNotYet,
  onCreateTasks,
  isCreating,
}: {
  proposal: ValidatedProposal;
  onNotYet: () => void;
  onCreateTasks: (tasks: ProposedTaskDraft[]) => void;
  isCreating: boolean;
}) {
  const [editedTasks, setEditedTasks] = useState<ProposedTaskDraft[]>(() =>
    proposal.tasks.map((t) => ({ ...t }))
  );
  const [currentIndex, setCurrentIndex] = useState(0);

  const { user } = useAuth();
  const directory = useQuery<AssignmentUser[]>({
    queryKey: ["/api/users"], refetchOnMount: "always", refetchInterval: 30_000,
  });
  const users = directory.data;
  // The directory snapshot includes the reviewer's fresh membership too.
  const reviewer = users?.find(member => member.id === user?.id);
  const eligible = eligibleProposalUsers(users ?? [], reviewer);
  const eligibleIds = new Set(eligible.map(member => member.id));
  const [assignmentWarnings, setAssignmentWarnings] = useState<Record<number, string>>({});
  const labels = useRef(new Map<number, string>());
  users?.forEach(member => labels.current.set(member.id, member.displayName));
  useEffect(() => {
    void directory.refetch();
  }, [user?.teamIds?.join(",")]);
  useEffect(() => {
    if (!users || directory.isFetching || directory.isError) return;
    if (editedTasks.every(draft => draft.assigneeIds !== undefined)) return;
    const warnings: Record<number, string> = {};
    const resolutions = editedTasks.map((draft, index) => {
      const resolved = draft.assigneeIds === undefined
        ? legacyProposalAssignment(draft.assignedToName, users, reviewer)
        : { ids: draft.assigneeIds };
      if (resolved.warning) warnings[index] = resolved.warning;
      return resolved.ids;
    });
    setEditedTasks(previous => previous.map((draft, index) =>
      draft.assigneeIds === undefined ? { ...draft, assigneeIds: resolutions[index] } : draft));
    setAssignmentWarnings(previous => ({ ...previous, ...warnings }));
  }, [users, directory.isFetching, directory.isError, reviewer, editedTasks]);
  const { data: projects } = useQuery<any[]>({ queryKey: ["/api/projects"] });
  const { data: allMilestones } = useQuery<any[]>({ queryKey: ["/api/milestones"] });
  const { data: sprints = [] } = useQuery<Sprint[]>({ queryKey: ["/api/sprints"] });
  const { data: sprintSettings } = useQuery<TrackerSettings>({ queryKey: ["/api/sprint-settings"] });

  const task = editedTasks[currentIndex];
  const total = editedTasks.length;

  useEffect(() => {
    if (sprintSettings?.currentSprintId == null) return;
    setEditedTasks(prev => prev.map(task =>
      task.sprintId === undefined ? { ...task, sprintId: sprintSettings.currentSprintId } : task,
    ));
  }, [sprintSettings?.currentSprintId]);

  function updateCurrent(field: keyof ProposedTaskDraft, value: string | number | null) {
    setEditedTasks((prev) =>
      prev.map((t, i) => {
        if (i !== currentIndex) return t;
        const updated = { ...t, [field]: value === "" ? undefined : value };
        if (field === "projectName") updated.milestoneName = undefined;
        return updated;
      })
    );
  }

  const milestonesForProject = (() => {
    if (!allMilestones) return [];
    if (!task.projectName || !projects) return [];
    const proj = projects.find((p) => p.name === task.projectName);
    if (!proj) return [];
    return allMilestones.filter((m: any) => m.projectId === proj.id);
  })();

  const invalidTasks = editedTasks.flatMap((draft, index) =>
    draft.assigneeIds?.some(id => !eligibleIds.has(id)) ? [index + 1] : []);
  const canCreate = !directory.isFetching && !directory.isError && !!users &&
    invalidTasks.length === 0 && editedTasks.every(t => t.title.trim().length > 0 && t.assigneeIds !== undefined);

  function changeAssignees(ids: number[]) {
    setEditedTasks(previous => previous.map((draft, index) =>
      index === currentIndex ? { ...draft, assigneeIds: ids } : draft));
    setAssignmentWarnings(previous => ({ ...previous, [currentIndex]: "" }));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      data-testid="proposal-modal"
    >
      <div className="bg-card border border-border rounded-[2px] w-full max-w-lg flex flex-col max-h-[90vh]">

        {/* ── Header ── */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <PlusCircle className="w-4 h-4 text-brand shrink-0" />
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-brand">Task proposal</p>
              <h2 className="font-display text-lg font-bold uppercase tracking-tight leading-tight">
                {total === 1 ? "Proposed Task" : `Proposed Tasks`}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {total > 1 && (
              <>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.06em] border border-border bg-muted/50 px-1.5 py-0.5 rounded-[2px] text-muted-foreground mr-1 tabular-nums">
                  {currentIndex + 1} / {total}
                </span>
                <button
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  disabled={currentIndex === 0 || isCreating}
                  className="p-1.5 rounded-[2px] border border-border hover:bg-muted transition-colors disabled:opacity-30"
                  aria-label="Previous task"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setCurrentIndex((i) => Math.min(total - 1, i + 1))}
                  disabled={currentIndex === total - 1 || isCreating}
                  className="p-1.5 rounded-[2px] border border-border hover:bg-muted transition-colors disabled:opacity-30"
                  aria-label="Next task"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              data-testid="button-close-proposal"
              onClick={onNotYet}
              disabled={isCreating}
              className="p-1.5 rounded-[2px] border border-border hover:bg-muted transition-colors ml-1 disabled:opacity-50"
              aria-label="Close"
            >
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* ── Scrollable form body ── */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5" data-testid={`proposal-row-${currentIndex}`}>

          {/* Title */}
          <div className="space-y-1.5">
            <label className="font-mono text-[10px] font-bold text-muted-foreground uppercase tracking-[0.08em]">
              Title <span className="text-destructive">*</span>
            </label>
            <input
              data-testid={`proposal-row-${currentIndex}-title`}
              className={fieldClass}
              value={task.title}
              onChange={(e) => updateCurrent("title", e.target.value)}
              disabled={isCreating}
              placeholder="Task title"
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="font-mono text-[10px] font-bold text-muted-foreground uppercase tracking-[0.08em]">
              Description
            </label>
            <textarea
              data-testid={`proposal-row-${currentIndex}-description`}
              className={`${fieldClass} resize-none`}
              rows={6}
              value={task.description ?? ""}
              onChange={(e) => updateCurrent("description", e.target.value)}
              disabled={isCreating}
              placeholder="Add a description…"
            />
          </div>

          {/* Project + Milestone */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="font-mono text-[10px] font-bold text-muted-foreground uppercase tracking-[0.08em]">Project</label>
              <select
                data-testid={`proposal-row-${currentIndex}-project`}
                className={fieldClass}
                value={task.projectName ?? ""}
                onChange={(e) => updateCurrent("projectName", e.target.value)}
                disabled={isCreating}
              >
                <option value="">— none —</option>
                {projects?.map((p: any) => (
                  <option key={p.id} value={p.name}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="font-mono text-[10px] font-bold text-muted-foreground uppercase tracking-[0.08em]">Milestone</label>
              <select
                data-testid={`proposal-row-${currentIndex}-milestone`}
                className={fieldClass}
                value={task.milestoneName ?? ""}
                onChange={(e) => updateCurrent("milestoneName", e.target.value)}
                disabled={isCreating || milestonesForProject.length === 0}
              >
                <option value="">— none —</option>
                {milestonesForProject.map((m: any) => (
                  <option key={m.id} value={m.name}>{m.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Assignment + planning fields */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="font-mono text-[10px] font-bold text-muted-foreground uppercase tracking-[0.08em]">Assigned To</label>
              <ProposalAssigneeSelect
                users={directory.isError ? [] : eligible}
                selected={task.assigneeIds ?? []}
                labels={labels.current}
                onChange={changeAssignees}
                onOpen={() => { void directory.refetch(); }}
                disabled={isCreating}
                testId={`proposal-row-${currentIndex}-assignee`}
              />
              <div className="text-xs space-y-1" aria-live="polite">
                {directory.isFetching && <p className="text-muted-foreground">Loading current team members…</p>}
                {directory.isError && <p role="alert" className="text-destructive">Could not load team members. Your selections are preserved. <button type="button" className="underline font-mono font-bold" onClick={() => { void directory.refetch(); }}>Retry</button></p>}
                {users && !directory.isFetching && !(reviewer?.teamIds ?? (reviewer?.teamId == null ? [] : [reviewer.teamId])).length && <p className="text-muted-foreground">You are not on a team. Join a team to assign people, or leave this task unassigned.</p>}
                {assignmentWarnings[currentIndex] && <p className="text-muted-foreground">{assignmentWarnings[currentIndex]}</p>}
                {(task.assigneeIds ?? []).some(id => !eligibleIds.has(id)) && !directory.isFetching && !directory.isError &&
                  <p role="alert" className="text-destructive">A selected person is no longer an active member of your team. Remove that selection or choose another team member.</p>}
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="font-mono text-[10px] font-bold text-muted-foreground uppercase tracking-[0.08em]">Due Date</label>
              <input
                type="date"
                data-testid={`proposal-row-${currentIndex}-duedate`}
                className={fieldClass}
                value={task.dueDate ?? ""}
                onChange={(e) => updateCurrent("dueDate", e.target.value)}
                disabled={isCreating}
              />
            </div>
            <div className="space-y-1.5">
              <label className="font-mono text-[10px] font-bold text-muted-foreground uppercase tracking-[0.08em]">Sprint</label>
              <select
                data-testid={`proposal-row-${currentIndex}-sprint`}
                className={fieldClass}
                value={task.sprintId ?? "backlog"}
                onChange={(e) => updateCurrent(
                  "sprintId",
                  e.target.value === "backlog" ? null : Number(e.target.value),
                )}
                disabled={isCreating}
              >
                <option value="backlog">Backlog</option>
                {sprints.map((sprint) => (
                  <option key={sprint.id} value={sprint.id}>Sprint {sprint.number}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="font-mono text-[10px] font-bold text-muted-foreground uppercase tracking-[0.08em]">Size</label>
              <select
                data-testid={`proposal-row-${currentIndex}-size`}
                className={fieldClass}
                value={task.size ?? ""}
                onChange={(e) => updateCurrent("size", e.target.value)}
                disabled={isCreating}
              >
                <option value="">— none —</option>
                {TASK_SIZES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* ── Footer ── */}
        {invalidTasks.length > 0 && !directory.isFetching && !directory.isError &&
          <p role="alert" className="px-6 pb-2 text-xs text-destructive">Check assignments on task(s) {invalidTasks.join(", ")} before creating.</p>}
        <div className="flex items-center justify-between px-6 py-4 border-t border-border shrink-0">
          {/* Square indicators for multiple tasks */}
          {total > 1 ? (
            <div className="flex items-center gap-1.5">
              {editedTasks.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrentIndex(i)}
                  disabled={isCreating}
                  className={`w-2.5 h-2.5 rounded-[1px] transition-colors ${
                    i === currentIndex ? "bg-primary" : "bg-muted-foreground/30 hover:bg-muted-foreground/50"
                  }`}
                  aria-label={`Go to task ${i + 1}`}
                />
              ))}
            </div>
          ) : (
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
              Review and edit before creating.
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              data-testid="button-proposal-not-yet"
              onClick={onNotYet}
              disabled={isCreating}
              className="px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em] rounded-[2px] border border-border bg-background hover:bg-muted transition-colors disabled:opacity-50"
            >
              Not Yet
            </button>
            <button
              data-testid="button-proposal-create"
              onClick={() => onCreateTasks(editedTasks)}
              disabled={isCreating || !canCreate}
              className="px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em] rounded-[2px] bg-primary text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-2"
            >
              {isCreating
                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                : <PlusCircle className="w-3.5 h-3.5" />}
              {total === 1 ? "Create Task" : `Create ${total} Tasks`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ChatPage() {
  const { user, logout } = useAuth();
  const chatModel = useChatModel(user?.id);
  const [query, setQuery] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [pendingProposal, setPendingProposal] = useState<ValidatedProposal | null>(null);
  const [pendingEditProposal, setPendingEditProposal] = useState<TaskEditProposal | null>(null);
  const [isCreatingTasks, setIsCreatingTasks] = useState(false);
  const [, setLocation] = useLocation();
  const search = useSearch();
  const requestedSession = new URLSearchParams(search).get("session");
  const requestedSessionId = requestedSession === null ? null : Number(requestedSession);
  const [activation, setActivation] = useState<"ready" | "loading" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const adoptedSession = useRef<number | null>(null);
  const conversationGeneration = useRef(0);
  const renderedConversation = conversationGeneration.current;
  const canSend = activation === "ready" && activeSessionId === requestedSessionId && !!chatModel.id;
  const { toast } = useToast();
  const { theme, toggleTheme } = useTheme();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const requestGeneration = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => () => {
    conversationGeneration.current++;
    requestGeneration.current++;
    activeRequest.current?.abort();
  }, []);

  function cancelPendingRequest() {
    requestGeneration.current++;
    activeRequest.current?.abort();
    activeRequest.current = null;
    setIsStreaming(false);
  }

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;

    function resize() {
      // Reset first so deletion and programmatic clearing can shrink the draft.
      input!.style.height = "auto";
      // A wrapped placeholder is not draft content, even in a narrow layout.
      if (!input!.value) return;
      const style = getComputedStyle(input!);
      const borders = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
      input!.style.height = `${input!.scrollHeight + borders}px`;
    }

    resize();
    let width: number | undefined;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width !== width) {
        width = entry.contentRect.width;
        resize();
      }
    });
    observer.observe(input);
    // Also recompute when the viewport-height-based cap changes.
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [query]);

  const { data: documents } = useQuery<any[]>({
    queryKey: ["/api/documents"],
  });

  const deleteSessionMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/chat-sessions/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/chat-sessions"] });
    },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function loadSession(sessionId: number) {
    cancelPendingRequest();
    setActivation("loading");
    setLoadError("");
    const generation = requestGeneration.current;
    const controller = new AbortController();
    activeRequest.current = controller;
    try {
      const res = await fetch(`/api/chat-sessions/${sessionId}`, { credentials: "include", signal: controller.signal });
      if (!res.ok) throw new Error(res.status === 404 || res.status === 403
        ? "This conversation is missing or you no longer have access. Retry or start a new chat."
        : "Could not load this conversation. Please retry.");
      const data = await res.json();
      if (generation !== requestGeneration.current) return;
      setActiveSessionId(sessionId);
      setActivation("ready");
      setMessages(data.messages.map((m: any) => ({
        role: m.role,
        content: m.content,
        citations: [],
      })));
    } catch (err: any) {
      if (generation !== requestGeneration.current || controller.signal.aborted) return;
      setActivation("error");
      setLoadError(err.message);
    } finally {
      if (generation === requestGeneration.current) activeRequest.current = null;
    }
  }

  function resetConversation() {
    // Late history loads and model responses belong to the previous chat.
    cancelPendingRequest();
    conversationGeneration.current++;
    adoptedSession.current = null;
    setIsCreatingTasks(false);
    setActivation("ready");
    setLoadError("");
    setActiveSessionId(null);
    setMessages([]);
    setQuery("");
    setPendingProposal(null);
    setPendingEditProposal(null);
  }

  useLayoutEffect(() => {
    // The row created for the first turn is not a conversation switch.
    if (adoptedSession.current !== null && adoptedSession.current === requestedSessionId) {
      adoptedSession.current = null;
      return;
    }
    resetConversation();
    if (requestedSession !== null) {
      if (!Number.isSafeInteger(requestedSessionId) || requestedSessionId! <= 0) {
        setActivation("error");
        setLoadError("Invalid conversation link. Choose a saved conversation or start a new chat.");
      } else {
        void loadSession(requestedSessionId!);
      }
    }
  }, [requestedSession]);

  function startNewChat() {
    resetConversation();
    setLocation("/");
  }

  async function handleDeleteSession(e: React.MouseEvent, sessionId: number) {
    e.stopPropagation();
    if (sessionId === requestedSessionId) {
      startNewChat();
    }
    deleteSessionMutation.mutate(sessionId);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim() || isStreaming || !canSend) return;
    const userMessage = query.trim();
    setQuery("");
    await sendChat({ query: userMessage }, userMessage);
  }

  // Answers (or "Skip all") to the agent's clarifying questions go to the
  // server structured; the visible user bubble uses the same text the server
  // stores, so history matches after a reload.
  async function handleQuestionResponse(response: QuestionResponseInput) {
    if (isStreaming || !canSend) return;
    const parsed = questionResponseSchema.safeParse(response);
    if (!parsed.success) return;
    await sendChat({ questionResponse: response }, formatQuestionResponse(parsed.data));
  }

  async function sendChat(
    payload: { query: string } | { questionResponse: QuestionResponseInput },
    userMessage: string,
  ) {
    activeRequest.current?.abort();
    const generation = ++requestGeneration.current;
    const controller = new AbortController();
    activeRequest.current = controller;

    setMessages(prev => [...prev, { role: "user", content: userMessage }]);
    setIsStreaming(true);

    let currentSessionId = activeSessionId;

    try {
      if (!currentSessionId) {
        const title = userMessage.slice(0, 60) + (userMessage.length > 60 ? "..." : "");
        const res = await apiRequest("POST", "/api/chat-sessions", { title });
        const session = await res.json();
        queryClient.invalidateQueries({ queryKey: ["/api/chat-sessions"] });
        if (generation !== requestGeneration.current) return;
        currentSessionId = session.id;
        setActiveSessionId(session.id);
        adoptedSession.current = session.id;
        setLocation(`/?session=${session.id}`, { replace: true });
      }

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify({ ...payload, sessionId: currentSessionId, modelId: chatModel.id }),
      });
      if (generation !== requestGeneration.current) return;

      if (!response.ok) {
        const err = await response.json();
        if (generation !== requestGeneration.current) return;
        if ([400, 403, 404].includes(response.status)) {
          setActivation("error");
          setLoadError(err.message);
        }
        throw new Error(err.message);
      }

      if (response.headers.get("content-type")?.includes("application/json")) {
        const data = await response.json();
        if (generation !== requestGeneration.current) return;
        setMessages(prev => [...prev, { role: "assistant", content: data.answer, citations: [] }]);
        setIsStreaming(false);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      let assistantContent = "";
      let citations: Citation[] = [];

      setMessages(prev => [...prev, { role: "assistant", content: "", citations: [] }]);

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (generation !== requestGeneration.current) return;
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.type === "route") {
              const toolUsed = parsed.data as ToolUsed;
              setMessages(prev => {
                const updated = [...prev];
                const current = updated[updated.length - 1];
                const toolsUsed = current.toolsUsed ?? [];
                updated[updated.length - 1] = {
                  ...current,
                  toolsUsed: [...toolsUsed, toolUsed],
                };
                return updated;
              });
            } else if (parsed.type === "citations") {
              citations = parsed.data;
              setMessages(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = { ...updated[updated.length - 1], citations };
                return updated;
              });
            } else if (parsed.type === "token") {
              assistantContent += parsed.data;
              setMessages(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = { ...updated[updated.length - 1], content: assistantContent };
                return updated;
              });
            } else if (parsed.type === "questions") {
              const questions = parsed.data as QuestionSet;
              setMessages(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = { ...updated[updated.length - 1], questions };
                return updated;
              });
            } else if (parsed.type === "task_proposal") {
              setPendingProposal(parsed.data as ValidatedProposal);
            } else if (parsed.type === "task_edit_proposal") {
              setPendingEditProposal(parsed.data as TaskEditProposal);
            } else if (parsed.type === "error") {
              throw new Error(parsed.data);
            }
          } catch (parseErr) {
            if (!(parseErr instanceof SyntaxError)) throw parseErr;
          }
        }
      }
    } catch (err: any) {
      if (generation !== requestGeneration.current || controller.signal.aborted) return;
      toast({
        title: "Error",
        description: err.message || "Failed to get answer",
        variant: "destructive",
      });
      setMessages(prev => {
        if (prev[prev.length - 1]?.role === "assistant" && !prev[prev.length - 1]?.content) {
          return prev.slice(0, -1);
        }
        return prev;
      });
    } finally {
      if (generation === requestGeneration.current) {
        activeRequest.current = null;
        setIsStreaming(false);
      }
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  }

  function handleNotYet() {
    setPendingProposal(null);
    setMessages(prev => [
      ...prev,
      {
        role: "assistant",
        content: "Okay, I didn't create them. What should be refined: the task names, descriptions, assignment, or which tasks to include?",
      },
    ]);
  }

  async function handleCreateTasks(editedTasks: ProposedTaskDraft[]) {
    if (!pendingProposal || isCreatingTasks) return;
    const conversation = conversationGeneration.current;
    setIsCreatingTasks(true);
    try {
      const res = await apiRequest("POST", "/api/task-proposals/approve", {
        tasks: editedTasks,
      });
      const data = await res.json();
      queryClient.invalidateQueries({ queryKey: ["/api/tasks"] });
      if (conversation !== conversationGeneration.current) return;
      setPendingProposal(null);
      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          content: `Created ${data.created} task${data.created === 1 ? "" : "s"}.`,
        },
      ]);
    } catch (err: any) {
      if (conversation !== conversationGeneration.current) return;
      void queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      void queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      toast({
        title: "Error creating tasks",
        description: err.message || "Failed to create tasks",
        variant: "destructive",
      });
    } finally {
      if (conversation === conversationGeneration.current) setIsCreatingTasks(false);
    }
  }

  return (
    <div className="h-screen flex bg-transparent" data-testid="chat-page">
      {pendingProposal && (
        <ProposalModal
          proposal={pendingProposal}
          onNotYet={handleNotYet}
          onCreateTasks={handleCreateTasks}
          isCreating={isCreatingTasks}
        />
      )}
      {pendingEditProposal && (
        <TaskEditProposalReview
          proposal={pendingEditProposal}
          onClose={() => setPendingEditProposal(null)}
          onApproved={(task: Task) => {
            if (renderedConversation !== conversationGeneration.current) return;
            setPendingEditProposal(null);
            setMessages(prev => [...prev, {
              role: "assistant",
              content: `Updated task #${task.id}: ${task.title}.`,
            }]);
          }}
        />
      )}

      <AppSidebar
        open={sidebarOpen}
        onToggle={setSidebarOpen}
        activePage="chat"
        activeSessionId={requestedSessionId}
        onDeleteSession={handleDeleteSession}
        onNewChat={startNewChat}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <header data-testid="page-header" className="bg-card/95 border-b border-border px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 shrink-0 min-w-0">
          <div data-testid="header-title-group" className="flex min-w-0 flex-1 items-center gap-3">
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
            <Zap className="w-4 h-4 text-brand shrink-0" />
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand leading-none mb-0.5">
                ProMazo / AI Workspace
              </p>
              <h1 className="min-w-0 break-words font-display text-xl sm:text-2xl font-bold uppercase tracking-tight leading-none">
                ProMazo Task Tracker<span className="text-brand">.</span>
              </h1>
            </div>
          </div>
          <div data-testid="header-account-group" className="ml-auto flex max-w-full min-w-0 flex-wrap items-center justify-end gap-1.5">
            <span className="hidden sm:inline min-w-0 max-w-40 break-words text-right font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground mr-1.5" data-testid="text-user-name">
              {user?.displayName}
            </span>
            <button
              data-testid="button-toggle-theme"
              aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
              onClick={toggleTheme}
              className="shrink-0 p-2 rounded-[2px] border border-border bg-card hover:bg-muted transition-colors"
              title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            >
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <Link href="/settings">
              <button data-testid="link-settings" className="p-2 rounded-[2px] border border-border bg-card hover:bg-muted transition-colors" title="Settings">
                <Settings className="w-4 h-4" />
              </button>
            </Link>
            <Link href="/history">
              <button data-testid="link-history" className="p-2 rounded-[2px] border border-border bg-card hover:bg-muted transition-colors" title="Citation History">
                <BookOpen className="w-4 h-4" />
              </button>
            </Link>
            <button
              data-testid="button-logout"
              onClick={async () => { await logout(); setLocation("/auth"); }}
              className="p-2 rounded-[2px] border border-border bg-card hover:bg-muted transition-colors"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
            <LivePresence />
          </div>
        </header>

        <div className="flex-1 min-h-0 min-w-0 overflow-y-auto px-4 sm:px-6 py-6">
          <div className="w-full min-w-0 space-y-5" data-testid="chat-transcript">
            {activation === "loading" && (
              <p role="status" data-testid="chat-loading" className="inline-flex items-center gap-2 rounded-[2px] border border-border bg-card px-3 py-2 font-mono text-xs uppercase tracking-[0.06em] text-muted-foreground">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" />Loading conversation…
              </p>
            )}
            {activation === "error" && (
              <div role="alert" data-testid="chat-load-error" className="rounded-[2px] border border-[#eb6b7e] bg-card p-4 space-y-3">
                <p className="text-sm">{loadError}</p>
                <div className="flex gap-4">
                  {Number.isSafeInteger(requestedSessionId) && requestedSessionId! > 0 && (
                    <button className="font-mono text-xs font-bold uppercase tracking-[0.06em] underline" onClick={() => void loadSession(requestedSessionId!)}>Retry</button>
                  )}
                  <button className="font-mono text-xs font-bold uppercase tracking-[0.06em] underline" onClick={startNewChat}>Start new chat</button>
                </div>
              </div>
            )}
            {activation === "ready" && messages.length === 0 && (
              <div className="max-w-xl mx-auto my-12 rounded-[2px] border border-border border-l-[3px] border-l-brand bg-card px-6 py-8">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand mb-2">
                  ProMazo / Assistant Ready
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight mb-2" data-testid="text-welcome">
                  Ask a question
                </h2>
                <p className="text-muted-foreground text-sm leading-relaxed">
                  Get help with tasks, projects, teammates, sprints, updates, reflections, and relevant documents.
                </p>
              </div>
            )}

            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={msg.role === "user"
                  ? "min-w-0 max-w-[85%] bg-primary text-primary-foreground rounded-[2px] px-4 py-3"
                  : "w-full min-w-0 space-y-3"}
                >
                  {msg.role === "user" ? (
                    <div className="text-sm" data-testid={`text-user-message-${i}`}><ReactMarkdown className="prose-invert prose-pre:bg-primary-foreground/15 prose-pre:border-primary-foreground/25 [&_*]:text-inherit">{msg.content}</ReactMarkdown></div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
                        <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-brand">
                          {isStreaming && i === messages.length - 1 && <ContextMascot pose="typing" />}
                          ProMazo Assistant
                        </span>
                        {msg.toolsUsed?.some(tool => tool !== "NO_TOOL") && (
                          <div className="flex flex-wrap items-center gap-1.5" role="status" aria-live="polite" data-testid={`tool-indicator-${i}`}>
                            {msg.toolsUsed.filter(tool => tool !== "NO_TOOL").map((tool, lookupIndex) => (
                              <span key={`${tool}-${lookupIndex}`} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border border-border bg-card text-muted-foreground font-mono text-[10px] font-bold uppercase tracking-[0.05em]">
                                {tool === "SEE_TASKS" && <ListTodo className="w-3 h-3" />}
                                {tool === "PREPARE_TASK_EDIT" && <ListTodo className="w-3 h-3" />}
                                {tool === "SEE_PROJECTS" && <FolderKanban className="w-3 h-3" />}
                                {(tool === "READ_PROJECT_CONTEXT" || tool === "TEAM_SPRINT_PLANS") && <BookOpen className="w-3 h-3" />}
                                {tool === "SEE_TEAM" && <Users className="w-3 h-3" />}
                                {tool === "READ_DOCS" && <FileText className="w-3 h-3" />}
                                {tool === "SEE_TASKS" && "Searching tasks"}
                                {tool === "PREPARE_TASK_EDIT" && "Task edit lookup"}
                                {tool === "SEE_PROJECTS" && "Searching projects"}
                                {tool === "READ_PROJECT_CONTEXT" && "Plans & overviews"}
                                {tool === "TEAM_SPRINT_PLANS" && "Team sprint plans"}
                                {tool === "SEE_TEAM" && "Team"}
                                {tool === "READ_DOCS" && "Documents"}
                                {msg.toolsUsed!.slice(0, lookupIndex).includes(tool) && " (again)"}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="w-full min-w-0">
                        {msg.content ? (
                          <div className="text-sm leading-relaxed max-w-none" data-testid={`text-assistant-message-${i}`}>
                            <ReactMarkdown variant="assistant">{msg.content}</ReactMarkdown>
                          </div>
                        ) : (isStreaming && i === messages.length - 1 ? (
                          <span className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.06em] text-muted-foreground">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" /> Thinking...
                          </span>
                        ) : null)}
                      </div>
                      {msg.questions && (
                        <ClarifyingQuestions
                          // Remount per question set so drafts never leak between sets.
                          key={msg.questions.questionSetId}
                          questionSet={msg.questions}
                          active={i === messages.length - 1}
                          disabled={isStreaming}
                          onRespond={handleQuestionResponse}
                          testIdPrefix={`message-${i}`}
                        />
                      )}
                      {msg.citations && msg.citations.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border/60">
                          {msg.citations.map((cit, ci) => (
                            <div
                              key={ci}
                              data-testid={`citation-${i}-${ci}`}
                              className="group relative inline-flex items-center gap-1.5 px-2 py-1 rounded-[2px] border border-border bg-card font-mono text-[10px] font-bold uppercase tracking-[0.04em] text-muted-foreground hover:bg-muted cursor-default transition-colors"
                              title={cit.chunkText}
                            >
                              <FileText className="w-3 h-3 text-brand shrink-0" />
                              <span className="text-foreground">[{ci + 1}]</span>
                              <span className="max-w-[150px] truncate">{cit.documentTitle}</span>
                              <span className="opacity-70">{Math.round(cit.similarity * 100)}%</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        </div>

        <div className="bg-card/95 border-t border-border px-4 sm:px-6 py-3.5 shrink-0 min-w-0">
          <ChatModelPicker model={chatModel} disabled={isStreaming} />
          <form onSubmit={handleSubmit} className="w-full relative">
            <textarea
              data-testid="input-query"
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about tasks, projects, people, sprints, or documents..."
              rows={1}
              className="block w-full min-h-[46px] max-h-[max(46px,min(240px,30dvh))] overflow-y-auto resize-none rounded-[2px] border border-input bg-background px-3.5 py-3 pr-12 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              disabled={isStreaming || !canSend}
            />
            <button
              data-testid="button-send"
              type="submit"
              disabled={isStreaming || !query.trim() || !canSend}
              className="absolute right-2 bottom-2 p-2 rounded-[2px] bg-primary text-primary-foreground disabled:opacity-40 hover:opacity-90 transition-opacity"
            >
              {isStreaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>
          <p className="text-center font-mono text-[10px] uppercase tracking-[0.05em] text-muted-foreground mt-2">
            Answers may use live workspace data and relevant documents. Verify important decisions with your team.
          </p>
        </div>
      </div>
    </div>
  );
}
