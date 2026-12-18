import { z } from "zod";
import { teamIdsFor, type TeamMembership } from "./teamMembership";
import type { Team, Project, Task } from "./schema";

// A small, data-only subset of Mission Loop's validated sprite specification.
export const MASCOT_BASES = ["aris", "aisha", "ben", "mei", "sam", "evelyn", "david", "javier", "hanna", "kenji", "quill", "pip"] as const;
export const MASCOT_LABELS = ["Dr. Aris", "Aisha", "Ben", "Mei", "Sam", "Prof. Evelyn", "David", "Javier", "Hanna", "Kenji", "Det. Quill", "Intern Pip"] as const;
export const MASCOT_OUTFITS = ["labcoat", "suit", "hoodie", "sweater", "cardigan", "vest", "overalls", "jacket", "abaya", "trench", "tshirt"] as const;
export const MASCOT_HAIR = ["short", "tousled", "receding", "bob", "bigcurly", "long", "crop", "neat", "spiky"] as const;
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit color");
export const mascotSchema = z.object({
  base: z.enum(MASCOT_BASES),
  name: z.string().trim().regex(new RegExp("^[\\p{L}\\p{N} .'\\-]{1,24}$", "u"), "Enter a name of 1–24 letters, numbers, spaces or simple punctuation"),
  outfit: z.enum(MASCOT_OUTFITS).optional(),
  style: z.enum(MASCOT_HAIR).optional(),
  skin: z.number().int().min(0).max(7).optional(),
  hair: color.optional(),
  top: color.optional(),
}).strict();
export type Mascot = z.infer<typeof mascotSchema>;
export const updateTeamMascotSchema = z.object({ mascot: mascotSchema.nullable() }).strict();
export function defaultMascot(id: number): Mascot {
  const i = ((id - 1) % MASCOT_BASES.length + MASCOT_BASES.length) % MASCOT_BASES.length;
  return { base: MASCOT_BASES[i], name: MASCOT_LABELS[i] };
}
export function mascotFor(team: Pick<Team, "id" | "mascot">): Mascot {
  return team.mascot ?? defaultMascot(team.id);
}

export function mascotCast(
  task: Pick<Task, "projectId">,
  projects: Pick<Project, "id" | "teamId" | "teamIds">[],
  teams: Pick<Team, "id" | "name" | "mascot">[],
  member: TeamMembership,
): { mascot: Mascot; teamName?: string }[] {
  const project = projects.find(p => p.id === task.projectId);
  const linked = teamIdsFor(project);
  // The project determines its teams; unlinked tasks use the completing user's teams.
  const ids = linked.length ? linked : teamIdsFor(member);
  const selected = ids.map(id => teams.find(team => team.id === id)).filter((team): team is NonNullable<typeof team> => Boolean(team));
  const cast: { mascot: Mascot; teamName?: string }[] = selected.map(team => ({ mascot: mascotFor(team), teamName: team.name }));
  if (!cast.length) cast.push({ mascot: defaultMascot(1) });
  // A single team's mascot leads the celebration alongside two sprite friends.
  const used = new Set(cast.map(item => item.mascot.base));
  for (let i = 0; cast.length < 3 && i < MASCOT_BASES.length; i++) {
    if (!used.has(MASCOT_BASES[i])) cast.push({ mascot: defaultMascot(i + 1) });
  }
  return cast.slice(0, 4);
}

export function isTaskCompletion(from: string, to: string, archived: boolean): boolean {
  return from !== "done" && to === "done" && !archived;
}
