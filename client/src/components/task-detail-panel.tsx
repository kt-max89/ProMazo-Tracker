import { useState, useEffect, useRef } from "react";
import { RemoteUpdateNotice, useRemoteUpdate } from "@/components/remote-update-notice";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Archive, X, AlertTriangle, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Form, FormControl, FormField, FormItem, FormLabel, FormMessage,
} from "@/components/ui/form";
import { Markdown as ReactMarkdown } from "@/components/markdown";
import type { Task, Project, Milestone, TaskComment, Sprint } from "@shared/schema";
import { TaskComments } from "@/components/task-comments";
import { TaskActivity } from "@/components/task-activity";
import { MultiUserSelect } from "@/components/multi-user-select";

type AppUser = { id: number; displayName: string; email: string; isActive: boolean };

const STATUSES = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "needs_review", label: "Needs review" },
  { value: "done", label: "Done" },
] as const;
type StatusValue = (typeof STATUSES)[number]["value"];

const SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL"] as const;
type SizeValue = (typeof SIZES)[number];

const taskFormSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  status: z.enum(["not_started", "in_progress", "needs_review", "done"]),
  isBlocked: z.boolean().optional(),
  blockedReason: z.string().optional(),
  size: z.enum(["XXS", "XS", "S", "M", "L", "XL", "XXL"]).nullable().optional(),
  dueDate: z.string().nullable().optional(),
  assigneeIds: z.array(z.number()).optional(),
  projectId: z.number().nullable(),
  milestoneId: z.number().nullable().optional(),
  sprintId: z.number().nullable().optional(),
}).refine(data => {
  if (data.isBlocked && !data.blockedReason?.trim()) return false;
  return true;
}, { message: "Blocked reason is required when the task is marked as blocked", path: ["blockedReason"] })
  .refine(data => {
    if (data.projectId != null && data.milestoneId == null) return false;
    return true;
  }, { message: "Milestone is required when a project is selected", path: ["milestoneId"] });

type TaskFormValues = z.infer<typeof taskFormSchema>;

function valuesFromTask(task: Task): TaskFormValues {
  return {
    title: task.title, description: task.description ?? "", status: task.status,
    isBlocked: task.isBlocked, blockedReason: task.blockedReason ?? "",
    size: task.size, dueDate: task.dueDate, assigneeIds: task.assigneeIds,
    projectId: task.projectId, milestoneId: task.milestoneId, sprintId: task.sprintId,
  };
}

export function TaskDetailPanel({
  task,
  onClose,
  onExpand,
}: {
  task: Task;
  onClose: () => void;
  onExpand?: () => void;
}) {
  const { toast } = useToast();
  const latestQuery = useQuery<Task>({
    queryKey: ["/api/tasks", task.id],
    queryFn: () => apiRequest("GET", `/api/tasks/${task.id}`).then(r => r.json()),
    initialData: task,
  });
  const latestTask = latestQuery.data ?? task;

  const { data: users = [] } = useQuery<AppUser[]>({ queryKey: ["/api/users"] });
  const { data: projects = [] } = useQuery<Project[]>({ queryKey: ["/api/projects"] });
  const { data: sprints = [] } = useQuery<Sprint[]>({ queryKey: ["/api/sprints"] });

  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      title: task.title ?? "",
      description: task.description ?? "",
      status: (task.status as StatusValue) ?? "not_started",
      isBlocked: task.isBlocked ?? false,
      blockedReason: task.blockedReason ?? "",
      size: task.size ?? null,
      dueDate: task.dueDate ?? null,
      assigneeIds: task.assigneeIds ?? [],
      projectId: task.projectId ?? null,
      milestoneId: task.milestoneId ?? null,
      sprintId: task.sprintId ?? null,
    },
  });

  const baselineId = useRef<number>();
  const remote = useRemoteUpdate(latestTask, form.formState.isDirty);
  // A remote update may refresh a clean form, but never a local draft.
  useEffect(() => {
    if (baselineId.current !== latestTask.id || !form.formState.isDirty) {
      form.reset(valuesFromTask(latestTask));
      setDescEditing(!latestTask.description);
      baselineId.current = latestTask.id;
    }
  }, [latestTask, form, form.formState.isDirty]);

  const watchIsBlocked = form.watch("isBlocked");
  const watchProjectId = form.watch("projectId");
  const [descEditing, setDescEditing] = useState(!task.description);

  const { data: milestones = [] } = useQuery<Milestone[]>({
    queryKey: ["/api/projects", watchProjectId, "milestones"],
    queryFn: () =>
      watchProjectId != null
        ? apiRequest("GET", `/api/projects/${watchProjectId}/milestones`).then(r => r.json())
        : Promise.resolve([]),
    enabled: watchProjectId != null,
  });

  const prevProjectId = form.getValues("projectId");
  useEffect(() => {
    if (watchProjectId !== prevProjectId) {
      form.setValue("milestoneId", null);
    }
  }, [watchProjectId]);

  const updateMutation = useMutation({
    mutationFn: (data: TaskFormValues) =>
      apiRequest("PATCH", `/api/tasks/${task.id}`, data).then(r => r.json()),
    onSuccess: (updated: Task) => {
      form.reset(valuesFromTask(updated));
      queryClient.setQueryData(["/api/tasks", updated.id], updated);
      queryClient.invalidateQueries({ queryKey: ["/api/tasks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tasks", task.id, "activity"] });
      toast({ title: "Task updated" });
      onClose();
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () =>
      apiRequest("POST", `/api/tasks/${task.id}/archive`).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tasks"] });
      toast({ title: "Task archived" });
      onClose();
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  function onSubmit(data: TaskFormValues) {
    updateMutation.mutate(data);
  }

  return (
    <div
      data-testid="task-detail-panel"
      className="flex flex-col h-full border-l bg-background"
    >
      {/* Panel header */}
      <div className="flex items-center justify-between px-5 py-3 border-b shrink-0">
        <div>
          <h2 className="font-semibold text-base">Edit task</h2>
          <p className="text-xs text-muted-foreground" data-testid="text-task-panel-id">
            Task #{task.id}
          </p>
          </div>
        <div className="flex items-center gap-1">
          {onExpand && (
            <button
              data-testid="button-expand-task"
              onClick={onExpand}
              className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
              aria-label="Open full task page"
              title="Open full task page"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}
          <button
            data-testid="button-close-task-panel"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
            aria-label="Close panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable form body */}
      <div className="flex-1 overflow-y-auto px-5 py-4">
        <RemoteUpdateNotice changed={remote.changed} reload={() => { form.reset(valuesFromTask(latestTask)); remote.accept(); }} />
        <Form {...form}>
          <form id="task-panel-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input data-testid="input-task-title" placeholder="Task title" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Project selector */}
            <FormField
              control={form.control}
              name="projectId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Project <span className="text-muted-foreground text-xs font-normal">(optional)</span></FormLabel>
                  <Select
                    onValueChange={v => {
                      field.onChange(v === "none" ? null : parseInt(v));
                      form.setValue("milestoneId", null);
                    }}
                    value={field.value != null ? String(field.value) : "none"}
                  >
                    <FormControl>
                      <SelectTrigger data-testid="select-task-project">
                        <SelectValue placeholder="Select a project" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">No project</SelectItem>
                      {projects.map(p => (
                        <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Milestone selector */}
            {watchProjectId != null && (
              <FormField
                control={form.control}
                name="milestoneId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Milestone <span className="text-destructive">*</span></FormLabel>
                    <Select
                      onValueChange={v => field.onChange(v === "none" ? null : parseInt(v))}
                      value={field.value != null ? String(field.value) : "none"}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="select-task-milestone">
                          <SelectValue placeholder="Select a milestone" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none" disabled>Select a milestone</SelectItem>
                        {milestones.length === 0 ? (
                          <SelectItem value="__empty__" disabled>No milestones — add one to the project first</SelectItem>
                        ) : (
                          milestones.map(m => (
                            <SelectItem key={m.id} value={String(m.id)}>{m.name}</SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="sprintId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Sprint <span className="text-muted-foreground text-xs font-normal">(optional)</span></FormLabel>
                  <Select
                    onValueChange={v => field.onChange(v === "backlog" ? null : parseInt(v))}
                    value={field.value != null ? String(field.value) : "backlog"}
                  >
                    <FormControl>
                      <SelectTrigger data-testid="select-task-sprint">
                        <SelectValue placeholder="Backlog" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="backlog">Backlog</SelectItem>
                      {sprints.map(sprint => (
                        <SelectItem key={sprint.id} value={String(sprint.id)}>
                          Sprint {sprint.number}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Status</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger data-testid="select-task-status">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {STATUSES.map(s => (
                        <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="isBlocked"
              render={({ field }) => (
                <FormItem
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                    field.value ? "border-red-500 bg-red-50 dark:bg-red-950/20" : ""
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {field.value && <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-500" />}
                    <FormLabel className="!mt-0">Blocked</FormLabel>
                  </div>
                  <FormControl>
                    <Switch
                      data-testid="switch-task-blocked"
                      checked={field.value ?? false}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            {watchIsBlocked && (
              <FormField
                control={form.control}
                name="blockedReason"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Blocked reason</FormLabel>
                    <FormControl>
                      <Input data-testid="input-blocked-reason" placeholder="Why is this blocked?" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="assigneeIds"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Assigned to</FormLabel>
                  <FormControl>
                    <MultiUserSelect
                      users={users}
                      value={field.value ?? []}
                      onChange={field.onChange}
                      testId="select-task-assignee"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="dueDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Due date <span className="text-muted-foreground text-xs font-normal">(optional)</span></FormLabel>
                  <FormControl>
                    <input
                      type="date"
                      data-testid="input-due-date"
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      value={field.value ?? ""}
                      onChange={e => field.onChange(e.target.value || null)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="size"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Size <span className="text-muted-foreground text-xs font-normal">(optional)</span></FormLabel>
                  <Select
                    onValueChange={v => field.onChange(v === "none" ? null : (v as SizeValue))}
                    value={field.value ?? "none"}
                  >
                    <FormControl>
                      <SelectTrigger data-testid="select-task-size">
                        <SelectValue placeholder="No size" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">No size</SelectItem>
                      {SIZES.map(s => (
                        <SelectItem key={s} value={s}>{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    {descEditing ? (
                      <Textarea
                        data-testid="input-task-description"
                        placeholder="Optional description (supports markdown)"
                        rows={8}
                        autoFocus={false}
                        {...field}
                        onBlur={() => {
                          field.onBlur();
                          if (field.value?.trim()) setDescEditing(false);
                        }}
                      />
                    ) : (
                      <div
                        data-testid="input-task-description"
                        onClick={() => setDescEditing(true)}
                        className="min-h-[9rem] cursor-text rounded-md border border-input bg-transparent px-3 py-2 text-sm prose prose-sm max-w-none dark:prose-invert prose-headings:mt-2 prose-headings:mb-1 prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 prose-strong:text-foreground"
                      >
                        <ReactMarkdown>{field.value || ""}</ReactMarkdown>
                      </div>
                    )}
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </form>
        </Form>

        <div className="mt-6 pt-4 border-t">
          <TaskComments taskId={task.id} />
        </div>
        <div className="mt-6 pt-4 border-t">
          <TaskActivity taskId={task.id} />
        </div>
      </div>

      {/* Footer actions */}
      <div className="shrink-0 border-t px-5 py-3 flex items-center gap-2 justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="button-archive-task"
          onClick={() => archiveMutation.mutate()}
          disabled={archiveMutation.isPending}
          className="text-muted-foreground"
        >
          <Archive className="w-3.5 h-3.5 mr-1.5" />
          Archive
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onClose} data-testid="button-cancel-task">
            Cancel
          </Button>
          <Button
            type="submit"
            form="task-panel-form"
            disabled={updateMutation.isPending}
            data-testid="button-submit-task"
          >
            {updateMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}
