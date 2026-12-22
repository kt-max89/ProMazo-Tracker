import "./quest-log.css";
import { useEffect, useRef, useState } from "react";
import type { Mascot } from "@shared/mascots";
import { HORIZON_LABELS, TRACK_LABELS, TRACK_LANDMARKS, TRACKS, type HorizonId, type QuestItem, type TrackId } from "@shared/questLog";
import { trackColor } from "@/lib/quest-log";
import { QuestSprite } from "./quest-sprite";

// World coordinates. The map is a top-down world: you start at the crossroads
// at the bottom and three trails run up to their landmarks.
const W = 1000;
const H = 760;
const START = { x: 500, y: 720 };
const JUNCTION_Y = 640;
const TRAIL_TOP = 110;
// School sits left of centre so its labels and Personal's never overlap.
const TRAIL_X: Record<TrackId, number> = { promazo: 150, school: 430, personal: 850 };
// How much of the world each horizon shows: nearer horizons crop to the stretch closest to you.
const VIEW_TOP: Record<HorizonId, number> = { vision: 0, year: 0, semester: 140, sprint: 260, week: 360 };
// ProMazo has the widest gap to the next trail, so its labels can run longer.
const LABEL_CHARS: Record<TrackId, number> = { promazo: 34, school: 24, personal: 24 };

const ink = "hsl(var(--foreground))";
const card = "hsl(var(--card))";
const muted = "hsl(var(--muted-foreground))";
const border = "hsl(var(--border))";

function trailPoints(track: TrackId): string {
  const x = TRAIL_X[track];
  return [[START.x, START.y], [START.x, JUNCTION_Y], [x, JUNCTION_Y], [x, TRAIL_TOP]].map(p => p.join(",")).join(" ");
}

function short(text: string, track: TrackId) {
  const max = LABEL_CHARS[track];
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function Marker({ item, x, y }: { item: QuestItem; x: number; y: number }) {
  const stroke = trackColor(item.track);
  const fill = item.done ? stroke : card;
  const dash = item.sideQuest ? "3 2" : undefined;
  if (item.tag === "main") return <rect x={x - 7} y={y - 7} width={14} height={14} fill={fill} stroke={stroke} strokeWidth={2.5} strokeDasharray={dash} transform={`rotate(45 ${x} ${y})`} />;
  if (item.tag === "want") return <circle cx={x} cy={y} r={7} fill={fill} stroke={stroke} strokeWidth={2.5} strokeDasharray={dash} />;
  return <path d={`M${x} ${y - 9} L${x + 9} ${y + 7} L${x - 9} ${y + 7}Z`} fill={fill} stroke={stroke} strokeWidth={2.5} strokeDasharray={dash} />;
}

function Tag({ x, y, text, track, anchor, dashed }: { x: number; y: number; text: string; track: TrackId; anchor: "start" | "end"; dashed?: boolean }) {
  const width = text.length * 6.7 + 14;
  const left = anchor === "end" ? x - width : x;
  return <g>
    <rect x={left} y={y - 10} width={width} height={19} fill={card} stroke={trackColor(track)} strokeWidth={1} strokeDasharray={dashed ? "3 2" : undefined} />
    <text x={left + 7} y={y + 3.5} className="quest-map-label" fill={ink}>{text}</text>
  </g>;
}

function Landmark({ track }: { track: TrackId }) {
  const x = TRAIL_X[track];
  const c = trackColor(track);
  const soft = trackColor(track, 0.15);
  const shape = track === "promazo"
    ? <g><rect x={x - 30} y={22} width={60} height={64} fill={soft} stroke={c} strokeWidth={2.5} />
        {[[-18, 34], [6, 34], [-18, 56], [6, 56]].map(([dx, y], i) => <rect key={i} x={x + dx} y={y} width={12} height={12} fill={i === 3 ? trackColor(track, 0.35) : c} />)}</g>
    : track === "school"
      ? <g><path d={`M${x - 38} 46 L${x} 18 L${x + 38} 46Z`} fill={soft} stroke={c} strokeWidth={2.5} />
          <rect x={x - 34} y={46} width={68} height={40} fill={soft} stroke={c} strokeWidth={2.5} />
          {[-24, -6, 12].map(dx => <rect key={dx} x={x + dx} y={52} width={8} height={34} fill={c} />)}</g>
      : <g><path d={`M${x - 40} 86 L${x} 24 L${x + 40} 86Z`} fill={soft} stroke={c} strokeWidth={2.5} />
          <path d={`M${x} 24 V8 H${x + 16} V16 H${x}`} fill={c} /></g>;
  return <g data-testid={`quest-landmark-${track}`}>
    {shape}
    <rect x={x - 62} y={88} width={124} height={22} fill={c} />
    <text x={x} y={103} textAnchor="middle" className="quest-map-label" fill="#fff">{TRACK_LANDMARKS[track]}</text>
  </g>;
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if ((line + " " + word).trim().length > width) { if (line) lines.push(line); line = word; }
    else line = `${line} ${word}`.trim();
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

function useAnimatedTop(target: number) {
  const [top, setTop] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { current.current = target; setTop(target); return; }
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 260);
      const eased = 1 - (1 - k) ** 3;
      current.current = from + (target - from) * eased;
      setTop(current.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return top;
}

export function QuestMap({ items, horizon, vision, mascot, locked }: {
  items: readonly QuestItem[]; horizon: HorizonId; vision: string; mascot?: Mascot | null; locked?: boolean;
}) {
  const top = useAnimatedTop(VIEW_TOP[horizon]);
  const viewH = H - top;
  const landmarksVisible = VIEW_TOP[horizon] < 100;
  const firstY = JUNCTION_Y - 30;
  const lastY = Math.max(VIEW_TOP[horizon] + 70, TRAIL_TOP + 40);
  const done = items.filter(item => item.done).length;

  const placed = TRACKS.flatMap(track => {
    const list = items.filter(item => item.track === track);
    const room = Math.max(1, Math.floor((firstY - lastY) / 34) + 1);
    const shown = list.length > room ? list.slice(0, room - 1) : list;
    const endY = list.length > shown.length ? lastY + 34 : lastY;
    // Spread stops evenly along the visible stretch of trail.
    const slot = (firstY - endY) / Math.max(shown.length, 1);
    const anchor: "start" | "end" = track === "personal" ? "end" : "start";
    const dir = anchor === "end" ? -1 : 1;
    const out = shown.map((item, i) => ({ item, x: TRAIL_X[track], y: firstY - slot * (i + 0.5), anchor, dir }));
    return { track, out, hidden: list.length - shown.length, anchor, dir };
  });

  return (
    <div className="relative" data-testid="quest-map">
      <svg viewBox={`0 ${top} ${W} ${viewH}`} className="block h-auto w-full" role="img"
        aria-label={`Quest map, ${HORIZON_LABELS[horizon]}: ${items.length} stops, ${done} done`}>
        <defs>
          <pattern id="quest-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0V20" fill="none" stroke={border} strokeOpacity={0.35} strokeWidth={1} />
          </pattern>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill="url(#quest-grid)" />

        {TRACKS.map(track => <polyline key={track} points={trailPoints(track)} fill="none" stroke={trackColor(track)} strokeWidth={8} strokeLinecap="square" strokeLinejoin="miter" />)}

        {landmarksVisible
          ? TRACKS.map(track => <Landmark key={track} track={track} />)
          : TRACKS.map(track => <Tag key={track} x={TRAIL_X[track] + (track === "personal" ? -10 : 10)} y={VIEW_TOP[horizon] + 20} text={`▲ To ${TRACK_LANDMARKS[track]}`} track={track} anchor={track === "personal" ? "end" : "start"} />)}

        {horizon === "vision" && <g data-testid="quest-map-vision">
          <rect x={270} y={260} width={460} height={130} fill={card} stroke={ink} strokeWidth={2} />
          <text x={290} y={286} className="quest-map-label" fill="hsl(var(--brand-accent))">Your long-term vision</text>
          {(vision.trim() ? wrap(vision, 52) : ["Add your vision in setup."]).map((line, i) =>
            <text key={i} x={290} y={316 + i * 20} className="quest-map-body" fill={ink}>{line}</text>)}
        </g>}

        {placed.map(({ track, out, hidden, anchor, dir }) => <g key={track} data-testid={`quest-trail-${track}`}>
          {out.map(({ item, x, y }) => {
            const sx = item.sideQuest ? x + dir * 46 : x;
            return <g key={item.id} data-testid="quest-map-stop">
              {item.sideQuest && <polyline points={`${x},${y} ${sx},${y}`} fill="none" stroke={trackColor(track)} strokeWidth={3} strokeDasharray="6 5" />}
              <Marker item={item} x={sx} y={y} />
              <Tag x={sx + dir * 16} y={y} anchor={anchor} track={track} dashed={item.sideQuest}
                text={short(`${item.sideQuest ? "Side quest · " : ""}${item.recruiting ? "Rec · " : ""}${item.title}`, track)} />
            </g>;
          })}
          {hidden > 0 && <Tag x={TRAIL_X[track] + dir * 16} y={lastY} anchor={anchor} track={track} text={`+${hidden} more in the list`} />}
        </g>)}

        <rect x={START.x - 30} y={START.y - 16} width={60} height={32} fill={ink} />
        <text x={START.x} y={START.y + 4} textAnchor="middle" className="quest-map-label" fill={card}>Start</text>
        <text x={16} y={H - 14} className="quest-map-label" fill={muted}>
          {`Zoom: ${HORIZON_LABELS[horizon]} · ${items.length} stop${items.length === 1 ? "" : "s"} · ${done} done`}
        </text>
      </svg>

      {/* Beside START, below the junction, so the mascot never covers a stop label. Hidden on phones, where the map is too small for it. */}
      <div className="pointer-events-none absolute hidden sm:block" style={{ left: `${((START.x - 40) / W) * 100}%`, bottom: `${((H - (START.y + 16)) / viewH) * 100}%`, transform: "translateX(-100%)" }}>
        <QuestSprite size={48} mascot={mascot} />
      </div>

      {locked && <div className="absolute inset-0 flex items-center justify-center bg-background/70 backdrop-blur-[1px]" data-testid="quest-map-locked">
        <p className="rounded-[2px] border border-border bg-card px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.08em]">
          Map locked · finish setup to plan your trails
        </p>
      </div>}

      <ul className="sr-only">
        {TRACKS.map(track => <li key={track}>{TRACK_LABELS[track]}: {items.filter(item => item.track === track).map(item => item.title).join(", ") || "nothing yet"}</li>)}
      </ul>
    </div>
  );
}
