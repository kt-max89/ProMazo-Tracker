import { z } from "zod";
import { teamIdsFor, type TeamMembership } from "./teamMembership";
import type { Team, Project, Task } from "./schema";

// A small, data-only subset of Mission Loop's validated sprite specification.
export const MASCOT_BASES = ["aris", "aisha", "ben", "mei", "sam", "evelyn", "david", "javier", "hanna", "kenji", "quill", "pip"] as const;
export const MASCOT_LABELS = ["Dr. Aris", "Aisha", "Ben", "Mei", "Sam", "Prof. Evelyn", "David", "Javier", "Hanna", "Kenji", "Det. Quill", "Intern Pip"] as const;
export const MASCOT_OUTFITS = ["labcoat", "suit", "hoodie", "sweater", "cardigan", "vest", "overalls", "jacket", "abaya", "trench", "tshirt"] as const;
export const MASCOT_HAIR = ["short", "tousled", "receding", "bob", "bigcurly", "long", "crop", "neat", "spiky"] as const;
export const MASCOT_OUTFIT_LABELS: Record<(typeof MASCOT_OUTFITS)[number], string> = {
  labcoat: "Lab coat", suit: "Suit", hoodie: "Hoodie", sweater: "Sweater",
  cardigan: "Cardigan", vest: "Vest", overalls: "Overalls", jacket: "Jacket",
  abaya: "Abaya", trench: "Trench coat", tshirt: "T-shirt",
};
export const MASCOT_HAIR_LABELS: Record<(typeof MASCOT_HAIR)[number], string> = {
  short: "Short", tousled: "Tousled", receding: "Receding", bob: "Bob",
  bigcurly: "Big curly", long: "Long", crop: "Crop", neat: "Neat", spiky: "Spiky",
};
export const MAX_CELEBRATION_MASCOTS = 6;

export function canCustomizeMascot(teamId: number, member: TeamMembership | null | undefined): boolean {
  return member?.teamIds?.includes(teamId) ?? false;
}

// Choose a real member/linked team deterministically for decorative poses.
export function mascotTeamFor<T extends Pick<Team, "id" | "name">>(teams: T[], member: TeamMembership | null | undefined): T | undefined {
  const ids = teamIdsFor(member);
  return teams.filter(team => ids.includes(team.id))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)[0];
}

export function resolveMascotPose(pose: string, actions: object): string {
  return Object.prototype.hasOwnProperty.call(actions, pose) ? pose : "rest";
}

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
): { entries: { mascot: Mascot; teamName?: string; teamId?: number }[]; moreTeams: number } {
  const project = projects.find(p => p.id === task.projectId);
  const linked = teamIdsFor(project);
  // The project determines its teams; unlinked tasks use the completing user's teams.
  const ids = linked.length ? linked : teamIdsFor(member);
  // Put the completing project teams first, then the rest alphabetically.
  const lead = new Set(ids);
  const ordered = teams.slice().sort((a, b) =>
    Number(lead.has(b.id)) - Number(lead.has(a.id)) || a.name.localeCompare(b.name) || a.id - b.id,
  );
  const cast: { mascot: Mascot; teamName?: string; teamId?: number }[] = ordered.slice(0, MAX_CELEBRATION_MASCOTS).map(team => ({
    mascot: mascotFor(team), teamName: team.name, teamId: team.id,
  }));
  // The tracker also works before the first team has been created.
  return { entries: cast.length ? cast : [{ mascot: defaultMascot(1) }], moreTeams: Math.max(0, ordered.length - cast.length) };
}

export function isTaskCompletion(from: string, to: string, archived: boolean): boolean {
  return from !== "done" && to === "done" && !archived;
}
