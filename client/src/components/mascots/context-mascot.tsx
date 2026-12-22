import { useQuery } from "@tanstack/react-query";
import { defaultMascot, mascotFor, mascotTeamFor } from "@shared/mascots";
import type { Team } from "@shared/schema";
import { useAuth } from "@/lib/auth";
import { SpriteCanvas } from "./sprite-canvas";

// Views without a specific team use the signed-in viewer's first team in
// alphabetical order. An unassigned viewer gets the neutral original sprite.
export function ContextMascot({ pose = "rest", scale = 1, animate = false }: {
  pose?: string; scale?: number; animate?: boolean;
}) {
  const { user } = useAuth();
  const { data: teams, isLoading } = useQuery<Team[]>({ queryKey: ["/api/teams"], enabled: !!user });
  if (user && isLoading) return null;
  const team = mascotTeamFor(teams ?? [], user);
  return <SpriteCanvas mascot={team ? mascotFor(team) : defaultMascot(1)} pose={pose} scale={scale} animate={animate} />;
}
