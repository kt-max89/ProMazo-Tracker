import type { Mascot } from "@shared/mascots";
import { SpriteCanvas } from "@/components/mascots/sprite-canvas";

// Simple 8 x 12 pixel figure used when the Fellow has no team mascot.
const FIGURE = [
  "..hhhh..",
  ".hhhhhh.",
  ".hffffh.",
  ".fefeff.",
  "..ffff..",
  "..bbbb..",
  ".bbbbbb.",
  "fbbbbbbf",
  "..bbbb..",
  "..l..l..",
  "..l..l..",
  ".kk..kk.",
];
const PALETTE: Record<string, string> = {
  h: "#3b2a20", f: "#d9a27a", e: "#17161c", b: "hsl(264 57% 48%)", l: "#2b2f45", k: "#17161c",
};

/**
 * Walker shown on the Quest Log map.
 *
 * With a `mascot` it draws the team mascot through the shared SpriteCanvas
 * (merged in PR #9). Without one it draws a placeholder pixel figure.
 * `spriteId` is reserved for a future per-Fellow avatar: when one exists,
 * resolve it to a Mascot spec and pass it as `mascot`; no other change is needed here.
 */
export function QuestSprite({ spriteId, size = 48, mascot }: { spriteId?: string; size?: number; mascot?: Mascot | null }) {
  if (mascot) {
    const scale = Math.max(1, Math.round(size / 60));
    return <span data-testid="quest-sprite" data-sprite={spriteId ?? "team-mascot"}><SpriteCanvas mascot={mascot} scale={scale} /></span>;
  }
  const px = size / FIGURE.length;
  return (
    <svg data-testid="quest-sprite" data-sprite={spriteId ?? "placeholder"} width={px * 8} height={size} viewBox="0 0 8 12" shapeRendering="crispEdges" aria-hidden="true">
      {FIGURE.flatMap((row, y) => row.split("").map((cell, x) => PALETTE[cell]
        ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={PALETTE[cell]} />
        : null))}
    </svg>
  );
}
