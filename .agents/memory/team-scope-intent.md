---
name: Team scope intent
description: Product boundaries for teams, membership, and shared tracker features.
---

Teams are an organizational filter, not an authorization boundary. Users must retain authenticated access to every project and task regardless of team membership. Shared posts, reflections, and the current sprint remain tracker-wide.

**Why:** The user requested self-service membership and project grouping, without owners, invitations, approvals, or private projects. Multiple team membership supersedes the original single-team requirement.

**How to apply:** Future team features must not introduce team-dependent access checks or silently reinterpret global sprint/feed/reflection data as team-specific. Ask before expanding these product boundaries.

Users may belong to multiple teams simultaneously. Joining or creating a team must retain other memberships; leaving targets only that team. Team-based personalization includes the union of all memberships and de-duplicates shared projects and people.

**Why:** The user explicitly requested implementation of multiple team memberships throughout the app.

**How to apply:** Apply multi-team semantics to rosters, filters, and automatic sprint context. Chat creation assignment eligibility uses any shared team, without restricting normal task assignment or project access.

Chat should automatically receive current-sprint plans for the user's team projects on their first question, while read tools remain available for sprint plans and overviews of every project.

**Why:** The user explicitly requested team-specific starting context and project-wide read access for any user; personalization must not become an access restriction.

**How to apply:** Use team membership to choose automatic context only. Do not require same-team membership for explicit project overview or sprint-plan lookups.

Refresh automatic chat context on follow-up questions rather than retaining a permanent first-message snapshot.

**Why:** Team membership, the shared current sprint, and saved plans can change during a chat. A snapshot would keep giving outdated priorities despite newer saved work.

**How to apply:** Keep automatic context bounded and explicitly disclose omissions; preserve targeted, project-wide reads as the way to retrieve more detail. Missing current plans must not fall back to older sprint plans.