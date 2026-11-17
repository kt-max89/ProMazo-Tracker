import { z } from "zod";
import { LOOKUP_TOOLS, parseLookup } from "../lookupTools";
import { runSeeTasksTool } from "../seeTasksTool";
import { runSeeProjectsTool } from "../seeProjectsTool";
import { runSeeTeamTool } from "../seeTeamTool";
import { runReadDocsTool } from "../readDocsTool";
import { runProjectKnowledgeTool } from "../projectKnowledgeTool";
import { listProjects } from "../projectService";
import { listMilestones } from "../milestoneService";
import { storage } from "../storage";
import { listTasks, getTask, createTask, updateTask, archiveTask, restoreTask } from "../taskService";
import { listCommentsByTaskId, createComment } from "../commentService";
import { listTaskActivity } from "../taskActivityService";
import { listTeams } from "../teamService";
import { listSprints, getTrackerSettings } from "../sprintService";
import { listPresence } from "../live";
import { taskEditChangesSchema, effectiveTaskEditChanges } from "../../shared/taskEdits";
import { validateTaskEditReferences } from "../taskEditService";
import type { Task, User } from "../../shared/schema";

const id = z.number().int().positive().safe();
const paging = { offset: z.number().int().min(0).max(100000).default(0), limit: id.max(50).default(20) };
const writeKey = z.string().min(8).max(100).regex(/^[a-zA-Z0-9_-]+$/);
export const extraSchemas = {
  get_current_user: z.object({}).strict(),
  get_task: z.object({ taskId: id, contentOffset: z.number().int().min(0).default(0) }).strict(),
  list_archived_tasks: z.object(paging).strict(),
  list_task_comments: z.object({ taskId: id, ...paging }).strict(),
  list_task_activity: z.object({ taskId: id, ...paging }).strict(),
  list_teams: z.object(paging).strict(), list_sprints: z.object(paging).strict(),
  get_current_sprint: z.object({}).strict(), get_presence: z.object({}).strict(),
  create_task: z.object({ idempotencyKey: writeKey, task: taskEditChangesSchema.refine(t => !!t.title, "Title is required") }).strict(),
  update_task: z.object({ idempotencyKey: writeKey, taskId: id, changes: taskEditChangesSchema }).strict(),
  add_task_comment: z.object({ idempotencyKey: writeKey, taskId: id, body: z.string().trim().min(1).max(20000) }).strict(),
  archive_task: z.object({ idempotencyKey: writeKey, taskId: id }).strict(),
  restore_task: z.object({ idempotencyKey: writeKey, taskId: id }).strict(),
};
export const writeTools = new Set(["create_task", "update_task", "add_task_comment", "archive_task", "restore_task"]);
const descriptions: Record<string,string> = {
  get_current_user: "Read the authenticated connection owner's current userId and displayName. Use for references to me or myself; takes no arguments.",
  get_task: "Read an existing task by its canonical ID. Long descriptions use contentOffset.",
  list_archived_tasks: "List archived tasks with canonical IDs. Use offset to continue.",
  list_task_comments: "Read task comments attributed to their authors.",
  list_task_activity: "Read shared durable task change history.",
  list_teams: "List teams and their IDs. Membership does not restrict project access.",
  list_sprints: "List sprint database IDs and display numbers.",
  get_current_sprint: "Read the tracker-wide currently selected sprint.",
  get_presence: "Read safe browser and MCP activity indicators, never private queries.",
  create_task: "Create a task as the connected member. Requires write grant. Use one stable idempotencyKey per intended operation; reuse it only for exact retries.",
  update_task: "Update one existing task as the connected member. Only specified fields change. Read get_task first. Requires write grant and stable idempotencyKey.",
  add_task_comment: "Add a comment as the connected member. Requires write grant and stable idempotencyKey.",
  archive_task: "Archive one task without deleting its history. Requires write grant and stable idempotencyKey.",
  restore_task: "Restore one archived task. Requires write grant and stable idempotencyKey.",
};
// JSON schemas are protocol descriptions; authoritative Zod validation runs for
// every call, including unknown/spoofed actor fields.
const intSchema = { type: "integer", minimum: 1 };
const editable = {
  title: { type: "string", minLength: 1 }, description: { type: ["string", "null"] },
  status: { type: "string", enum: ["not_started","in_progress","needs_review","done"] },
  isBlocked: { type: "boolean" }, blockedReason: { type: ["string","null"] },
  size: { type: ["string","null"], enum: ["XXS","XS","S","M","L","XL","XXL",null] },
  dueDate: { type: ["string","null"], description: "Real YYYY-MM-DD date, or null to clear." },
  assigneeIds: { type: "array", items: intSchema, uniqueItems: true },
  projectId: { type: ["integer","null"] }, milestoneId: { type: ["integer","null"] }, sprintId: { type: ["integer","null"] },
};
export const MCP_TOOLS = [
  ...LOOKUP_TOOLS.map(t => ({ name: t.name, description: t.description,
    inputSchema: t.input_schema, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } })),
  ...Object.keys(extraSchemas).map(name => {
    const properties: Record<string,unknown> = {}, required: string[] = [];
    if (name.includes("task") && !["create_task", "list_archived_tasks"].includes(name)) {
      properties.taskId = intSchema; required.push("taskId");
    }
    if (name.startsWith("list_")) Object.assign(properties, { offset: { type: "integer", minimum: 0 }, limit: { type: "integer", minimum: 1, maximum: 50 } });
    if (name === "get_task") properties.contentOffset = { type: "integer", minimum: 0 };
    if (writeTools.has(name)) { properties.idempotencyKey = { type: "string", minLength: 8, maxLength: 100 }; required.push("idempotencyKey"); }
    if (name === "create_task" || name === "update_task") {
      const field = name === "create_task" ? "task" : "changes";
      properties[field] = { type: "object", properties: editable, additionalProperties: false, ...(field === "task" ? { required: ["title"] } : {}) };
      required.push(field);
    }
    if (name === "add_task_comment") { properties.body = { type: "string", minLength: 1, maxLength: 20000 }; required.push("body"); }
    return { name, description: descriptions[name], inputSchema: { type: "object", properties, required, additionalProperties: false },
      annotations: { readOnlyHint: !writeTools.has(name), destructiveHint: name === "archive_task" || name === "update_task", idempotentHint: true, openWorldHint: false } };
  }),
];
export function page<T>(rows: T[], offset = 0, limit = 20) {
  const items: T[] = [];
  let chars = 0;
  for (const row of rows.slice(offset, offset + limit)) {
    const size = JSON.stringify(row).length;
    if (chars + size > 40000 && items.length) break;
    if (size > 40000) throw new Error("A record exceeds the output limit. Read its detail by ID.");
    items.push(row); chars += size;
  }
  return { items, total: rows.length, partial: offset > 0 || offset + items.length < rows.length,
    nextOffset: offset + items.length < rows.length ? offset + items.length : null };
}
function boundedText(content: string) {
  return { content: content.slice(0, 40000), partial: content.length > 40000,
    ...(content.length > 40000 ? { notice: "Partial result. Narrow the query or use detail/continuation tools." } : {}) };
}
export function parseTool(name: string, input: unknown): any {
  if (Object.hasOwn(extraSchemas, name)) {
    const parsed: any = extraSchemas[name as keyof typeof extraSchemas].parse(input);
    const fields=parsed.task ?? parsed.changes;
    if (fields && ((fields.title?.length ?? 0)>1000 || (fields.description?.length ?? 0)>50000 || (fields.blockedReason?.length ?? 0)>4000)) {
      throw new Error("Task text exceeds the MCP field limit. Use shorter text.");
    }
    return parsed;
  }
  return parseLookup(name, input).args;
}
export async function executeTool(name: string, args: any, user: User): Promise<any> {
  switch (name) {
    case "get_current_user": return { userId: user.id, displayName: user.displayName };
    case "see_tasks": {
      const result = await runSeeTasksTool(args);
      return { ...result, ...boundedText(result.content),
        partial: args.mode !== "summary" && result.tasks.length < Object.values(result.counts).reduce((a,b)=>a+b,0),
        notice: "Filtered discovery is limited to 20 tasks; narrow filters or use get_task by ID." };
    }
    case "see_projects": {
      const [result, projects, milestones] = await Promise.all([runSeeProjectsTool(args), listProjects(), listMilestones()]);
      const matches = projects.filter(p => (args.projectId == null || p.id === args.projectId) &&
        (!args.query || `${p.name} ${p.description}`.toLowerCase().includes(args.query.toLowerCase())));
      return { ...boundedText(result.content), projects: page(matches.map(p => ({ id:p.id,title:p.name,
        milestones: milestones.filter(m=>m.projectId===p.id).map(m=>({id:m.id,title:m.name})) })),0,args.limit ?? 10) };
    }
    case "see_team": {
      const result = await runSeeTeamTool(args,storage,user);
      const people = (await storage.getAllUsers()).filter(u=>!args.person || u.displayName.toLowerCase().includes(args.person.toLowerCase()));
      return { ...boundedText(result.content), references:result.references,partial:true, people: args.include?.includes("people") ? page(people.map(u=>({id:u.id,displayName:u.displayName,role:u.role,teamIds:u.teamIds})),0,args.limit ?? 5) : undefined,
        notice: "Team sections are bounded; narrow by person, query or sprint for omitted records." };
    }
    case "read_docs": {
      const result = await runReadDocsTool(args,user);
      return { ...boundedText(result.contextText), chunks: page(result.chunks,0,args.limit ?? 5) };
    }
    case "read_project_context": return boundedText((await runProjectKnowledgeTool(args)).content);
    case "get_task": {
      const task = await getTask(args.taskId);
      if (!task) throw new Error("Task not found.");
      const description = task.description;
      const offset = args.contentOffset;
      return { ...task, description: description?.slice(offset,offset+20000) ?? null,
        descriptionOffset:offset,descriptionLength:description?.length ?? 0,
        partial: !!description && (offset > 0 || offset+20000<description.length),
        nextContentOffset: description && offset+20000<description.length ? offset+20000 : null };
    }
    case "list_archived_tasks": return page((await listTasks({archived:true})).sort((a,b)=>a.id-b.id).map(({description,...task})=>task),args.offset,args.limit);
    case "list_task_comments": if (!await getTask(args.taskId)) throw new Error("Task not found."); return page(await listCommentsByTaskId(args.taskId),args.offset,args.limit);
    case "list_task_activity": { const rows = await listTaskActivity(args.taskId); if (!rows) throw new Error("Task not found."); return page(rows,args.offset,args.limit); }
    case "list_teams": return page((await listTeams()).map(({socialContract,...t})=>t),args.offset,args.limit);
    case "list_sprints": return page(await listSprints(),args.offset,args.limit);
    case "get_current_sprint": { const settings = await getTrackerSettings(); return { currentSprint: (await listSprints()).find(s=>s.id===settings.currentSprintId) ?? null }; }
    case "get_presence": return { people: await listPresence() };
    case "create_task": {
      const task = args.task;
      await validateTaskEditReferences({ isArchived:false,isBlocked:false,blockedReason:null,assigneeIds:[],projectId:null,milestoneId:null } as unknown as Task, task,storage);
      const saved = await createTask({ ...task, createdBy:user.id });
      return { taskId:saved.id, title:saved.title };
    }
    case "update_task": {
      const task = await getTask(args.taskId); if (!task) throw new Error("Task not found.");
      const changes = effectiveTaskEditChanges(args.changes);
      await validateTaskEditReferences(task,changes,storage);
      const saved = await updateTask(task.id,changes,user.id);
      return { taskId:saved.id,title:saved.title };
    }
    case "add_task_comment": { const saved = await createComment({ taskId:args.taskId,authorId:user.id,body:args.body }); return { taskId:saved.taskId,commentId:saved.id }; }
    case "archive_task": { const task = await archiveTask(args.taskId,user.id); return {taskId:task.id,isArchived:task.isArchived}; }
    case "restore_task": {
      const current=await getTask(args.taskId); if(!current) throw new Error("Task not found.");
      const task = current.isArchived ? await restoreTask(args.taskId,user.id) : current;
      return {taskId:task.id,isArchived:task.isArchived};
    }
    default: throw new Error("Unknown tool.");
  }
}
