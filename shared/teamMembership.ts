export type TeamMembership = { teamId?: number | null; teamIds?: readonly number[] };

// An explicitly empty array means no membership; only old clients use teamId.
export function teamIdsFor(user: TeamMembership | null | undefined): number[] {
  return Array.from(new Set(user?.teamIds ?? (user?.teamId == null ? [] : [user.teamId]))).sort((a, b) => a - b);
}

export function sharesTeam(left: TeamMembership, right: TeamMembership): boolean {
  const ids = new Set(teamIdsFor(left));
  return teamIdsFor(right).some(id => ids.has(id));
}
