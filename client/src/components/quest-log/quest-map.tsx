import "./quest-log.css";
import { useMemo, useState, type ReactNode } from "react";
import type { Mascot } from "@shared/mascots";
import {
  HORIZON_LABELS, TAG_LABELS, TRACK_LABELS, TRACKS,
  type HorizonId, type QuestItem, type Road, type SkinId, type TrackId,
} from "@shared/questLog";
import { trackColor } from "@/lib/quest-log";
import { QuestSprite } from "./quest-sprite";

// One road, drawn once. A skin only changes how the ground, road, stops and labels look.
const W = 760;
const H = 320;
const RY = 170; // the road's height on the map
const X0 = 48; // start of the road
const CP = 660; // the checkpoint at the end of this zoom level
const MAX_AHEAD = 9;
const MAX_DONE = 3;
const LABELLED = 3; // only the next 3 stops show a name; the rest show details on hover or focus
const LABEL_CHARS = 26;

type Palette = { card: string; ink: string; quiet: string; line: string; brand: string; stream: (track: TrackId) => string };
type Skin = {
  palette: Palette;
  wobble?: (x: number) => number;
  ground: () => ReactNode;
  road: (wob: (x: number) => number, stopXs: number[]) => ReactNode;
  stop: (item: QuestItem, x: number, y: number) => ReactNode;
  label: (x: number, y: number, text: string, colour: string) => ReactNode;
  start: () => ReactNode;
  you: (x: number, y: number) => ReactNode;
  checkpoint: (text: string) => ReactNode;
  card: { fill: string; stroke: string };
};

function seeded(seed: number) {
  let n = seed;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
}

const mono = (x: number, y: number, text: string, fill: string, anchor: "start" | "middle" | "end" = "start", key?: string) =>
  <text key={key} x={x} y={y} textAnchor={anchor} className="quest-map-label" fill={fill}>{text}</text>;

const short = (text: string) => (text.length > LABEL_CHARS ? `${text.slice(0, LABEL_CHARS - 1)}…` : text);

function tagShape(item: QuestItem, x: number, y: number, colour: string, fill: string, size = 7, dashed = false) {
  const dash = dashed ? "3 2" : undefined;
  if (item.tag === "main") return <rect x={x - size} y={y - size} width={size * 2} height={size * 2} transform={`rotate(45 ${x} ${y})`} fill={fill} stroke={colour} strokeWidth={2.5} strokeDasharray={dash} />;
  if (item.tag === "want") return <rect x={x - size} y={y - size} width={size * 2} height={size * 2} fill={fill} stroke={colour} strokeWidth={2.5} strokeDasharray={dash} />;
  return <path d={`M${x} ${y - size - 2}L${x + size + 2} ${y + size}L${x - size - 2} ${y + size}Z`} fill={fill} stroke={colour} strokeWidth={2.5} strokeDasharray={dash} />;
}

function boxedLabel(x: number, y: number, text: string, colour: string, fill: string, ink: string) {
  const width = text.length * 7 + 18;
  return <g>
    <rect x={x} y={y - 14} width={width} height={21} fill={fill} stroke={colour} />
    <text x={x + 9} y={y + 1} className="quest-map-label" fill={ink}>{text}</text>
  </g>;
}

// ---------------- skins ----------------
function makeSkin(id: SkinId): Skin {
  if (id === "minimal") {
    // Built only from the app's own tokens, so it follows light and dark mode.
    const p: Palette = {
      card: "hsl(var(--card))", ink: "hsl(var(--foreground))", quiet: "hsl(var(--muted-foreground))",
      line: "hsl(var(--border))", brand: "hsl(var(--brand-accent))", stream: track => trackColor(track),
    };
    return {
      palette: p,
      ground: () => <>
        <defs><pattern id="quest-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke={p.line} strokeOpacity={0.35} /></pattern></defs>
        <rect width={W} height={H} fill="url(#quest-grid)" />
      </>,
      road: () => <>
        <line x1={X0} y1={RY} x2={CP} y2={RY} stroke={p.ink} strokeWidth={4} />
        <line x1={CP} y1={RY} x2={738} y2={RY} stroke={p.ink} strokeWidth={4} strokeDasharray="4 6" opacity={0.45} />
      </>,
      stop: (item, x, y) => tagShape(item, x, y, p.stream(item.track), item.done ? p.stream(item.track) : p.card, 7, !!item.sideQuest),
      label: (x, y, text, colour) => boxedLabel(x, y, text, colour, p.card, p.ink),
      start: () => <rect x={X0 - 9} y={RY - 9} width={18} height={18} fill={p.ink} />,
      you: (x, y) => <g>
        <rect x={x - 11} y={y - 11} width={22} height={22} fill={p.brand} /><rect x={x - 4} y={y - 4} width={8} height={8} fill={p.card} />
        <rect x={x - 19} y={y + 22} width={38} height={18} fill={p.brand} />{mono(x, y + 35, "YOU", "#fff", "middle")}
      </g>,
      checkpoint: text => <g>
        <rect x={CP - 13} y={RY - 13} width={26} height={26} fill={p.card} stroke={p.ink} strokeWidth={3} /><rect x={CP - 5} y={RY - 5} width={10} height={10} fill={p.ink} />
        <rect x={CP - text.length * 3.6 - 10} y={RY + 24} width={text.length * 7.2 + 20} height={22} fill={p.ink} />{mono(CP, RY + 39, text, p.card, "middle")}
      </g>,
      card: { fill: p.card, stroke: p.ink },
    };
  }
  if (id === "blueprint") {
    const colours: Record<TrackId, string> = { promazo: "#7fb6ff", school: "#7fe0b8", personal: "#ffb38a" };
    const p: Palette = { card: "#123a6b", ink: "#eaf2ff", quiet: "#9cb9de", line: "rgba(255,255,255,.5)", brand: "#ffffff", stream: t => colours[t] };
    return {
      palette: p,
      ground: () => <>
        <defs>
          <pattern id="quest-bp-fine" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="rgba(255,255,255,.08)" /></pattern>
          <pattern id="quest-bp-major" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="rgba(255,255,255,.16)" /></pattern>
        </defs>
        <rect width={W} height={H} fill={p.card} /><rect width={W} height={H} fill="url(#quest-bp-fine)" /><rect width={W} height={H} fill="url(#quest-bp-major)" />
        <rect x={8} y={8} width={W - 16} height={H - 16} fill="none" stroke={p.line} />
        <rect x={16} y={16} width={186} height={46} fill={p.card} stroke={p.line} /><line x1={16} y1={39} x2={202} y2={39} stroke={p.line} />
        {mono(26, 32, "QUEST LOG · ROUTE PLAN", "#fff")}{mono(26, 55, "DRAWN TO YOUR PLAN", p.quiet)}
      </>,
      road: () => <>
        <line x1={X0} y1={RY - 4} x2={CP} y2={RY - 4} stroke={p.ink} strokeWidth={1.5} /><line x1={X0} y1={RY + 4} x2={CP} y2={RY + 4} stroke={p.ink} strokeWidth={1.5} />
        <line x1={CP} y1={RY} x2={738} y2={RY} stroke={p.ink} strokeWidth={1.2} strokeDasharray="8 4 2 4" />
        <line x1={X0} y1={292} x2={CP} y2={292} stroke={p.quiet} /><line x1={X0} y1={286} x2={X0} y2={298} stroke={p.quiet} /><line x1={CP} y1={286} x2={CP} y2={298} stroke={p.quiet} />
        {mono((X0 + CP) / 2, 284, "ONE ZOOM LEVEL", p.quiet, "middle")}
      </>,
      stop: (item, x, y) => {
        const c = p.stream(item.track);
        return <g>
          <circle cx={x} cy={y} r={9} fill={p.card} stroke={c} strokeWidth={2} strokeDasharray={item.sideQuest ? "3 2" : undefined} />
          {item.done ? <circle cx={x} cy={y} r={4.5} fill={c} />
            : item.tag === "main" ? <path d={`M${x - 4} ${y}H${x + 4}M${x} ${y - 4}V${y + 4}`} stroke={c} strokeWidth={1.5} />
              : item.tag === "others" ? <path d={`M${x} ${y - 4}L${x + 4} ${y + 3}L${x - 4} ${y + 3}Z`} fill={c} /> : null}
        </g>;
      },
      label: (x, y, text, colour) => boxedLabel(x, y, text, colour, p.card, p.ink),
      start: () => <line x1={X0 - 8} y1={RY - 14} x2={X0 - 8} y2={RY + 14} stroke={p.ink} strokeWidth={2} />,
      you: (x, y) => <g>
        <circle cx={x} cy={y} r={13} fill={p.card} stroke="#fff" strokeWidth={2} /><path d={`M${x - 18} ${y}H${x + 18}M${x} ${y - 18}V${y + 18}`} stroke="#fff" />
        {mono(x, y + 34, "YOU ARE HERE", "#fff", "middle")}
      </g>,
      checkpoint: text => <g>
        <rect x={CP - 13} y={RY - 13} width={26} height={26} fill={p.card} stroke="#fff" strokeWidth={2} />
        <path d={`M${CP - 13} ${RY - 13}L${CP + 13} ${RY + 13}M${CP + 13} ${RY - 13}L${CP - 13} ${RY + 13}`} stroke="#fff" />
        {mono(CP, RY - 22, text, "#fff", "middle")}
      </g>,
      card: { fill: p.card, stroke: "#fff" },
    };
  }
  if (id === "stars") {
    const colours: Record<TrackId, string> = { promazo: "#8fb8ff", school: "#8ff0c6", personal: "#ffbf94" };
    const p: Palette = { card: "#100e1a", ink: "#efeaff", quiet: "#9d96b8", line: "#5a5280", brand: "#c9b6ff", stream: t => colours[t] };
    const rnd = seeded(5);
    const sky = Array.from({ length: 160 }, () => ({ x: rnd() * W, y: rnd() * H, r: rnd() < 0.9 ? 0.7 : 1.4, o: 0.25 + rnd() * 0.5 }));
    const wobble = (x: number) => Math.round(Math.sin(x / 37) * 14);
    return {
      palette: p,
      wobble,
      ground: () => <>
        <rect width={W} height={H} fill={p.card} />
        {sky.map((dot, i) => <circle key={i} cx={dot.x} cy={dot.y} r={dot.r} fill="#fff" opacity={dot.o} />)}
      </>,
      road: (wob, xs) => {
        const pts = [X0, ...xs, CP].sort((a, b) => a - b).map(x => `${x},${RY + wob(x)}`).join(" ");
        return <>
          <polyline points={pts} fill="none" stroke="#cfc6ff" strokeOpacity={0.45} strokeWidth={1.2} />
          <line x1={CP} y1={RY + wob(CP)} x2={738} y2={RY - 20} stroke="#cfc6ff" strokeOpacity={0.25} strokeDasharray="2 5" />
        </>;
      },
      stop: (item, x, y) => {
        const c = p.stream(item.track), r = item.done ? 6 : 4;
        return <g>
          <circle cx={x} cy={y} r={r + 7} fill={c} opacity={item.done ? 0.25 : 0.12} />
          <path d={`M${x} ${y - r - 6}L${x + 2} ${y - 2}L${x + r + 6} ${y}L${x + 2} ${y + 2}L${x} ${y + r + 6}L${x - 2} ${y + 2}L${x - r - 6} ${y}L${x - 2} ${y - 2}Z`} fill={c} />
        </g>;
      },
      label: (x, y, text, colour) => <g>
        <text x={x} y={y} className="quest-map-label" fill={p.ink}>{text}</text>
        <line x1={x} y1={y + 5} x2={x + text.length * 6.6} y2={y + 5} stroke={colour} strokeOpacity={0.8} />
      </g>,
      start: () => <circle cx={X0} cy={RY + wobble(X0)} r={3} fill="#fff" />,
      you: (x, y) => <g>
        <circle cx={x} cy={y} r={11} fill="none" stroke={p.brand} strokeWidth={1.5} /><circle cx={x} cy={y} r={3.5} fill={p.brand} />
        {mono(x, y + 34, "YOU", p.brand, "middle")}
      </g>,
      checkpoint: text => <g>
        <circle cx={CP} cy={RY + wobble(CP)} r={16} fill="none" stroke="#fff" strokeOpacity={0.7} />
        <circle cx={CP} cy={RY + wobble(CP)} r={22} fill="none" stroke="#fff" strokeOpacity={0.25} />
        <circle cx={CP} cy={RY + wobble(CP)} r={5} fill="#fff" />
        {mono(CP, RY + wobble(CP) + 40, text, p.ink, "middle")}
      </g>,
      card: { fill: "#1c1930", stroke: p.line },
    };
  }
  // treasure map
  const colours: Record<TrackId, string> = { promazo: "#2f5f9e", school: "#2f7a55", personal: "#b4532a" };
  const p: Palette = { card: "#efe1c0", ink: "#3b2a18", quiet: "#7a6244", line: "#3b2a18", brand: "#6c35c0", stream: t => colours[t] };
  const rnd = seeded(5);
  const stains = Array.from({ length: 14 }, () => ({ x: rnd() * W, y: rnd() * H, rx: 20 + rnd() * 60, ry: 10 + rnd() * 30 }));
  const hills = Array.from({ length: 9 }, () => ({ x: 120 + rnd() * 520, y: rnd() < 0.5 ? 18 + rnd() * 14 : 284 + rnd() * 12 }));
  return {
    palette: p,
    ground: () => <>
      <rect width={W} height={H} fill={p.card} />
      {stains.map((st, i) => <ellipse key={i} cx={st.x} cy={st.y} rx={st.rx} ry={st.ry} fill="#d9c79c" opacity={0.35} />)}
      <rect x={6} y={6} width={W - 12} height={H - 12} fill="none" stroke={p.ink} strokeWidth={2} />
      <rect x={11} y={11} width={W - 22} height={H - 22} fill="none" stroke={p.ink} strokeWidth={0.8} />
      <g stroke={p.ink} fill="none"><circle cx={60} cy={60} r={20} /><path d="M60 30L65 60L60 90L55 60Z" fill={p.ink} /><path d="M30 60L60 55L90 60L60 65Z" /></g>
      <text x={60} y={26} textAnchor="middle" className="quest-map-display" fill={p.ink}>N</text>
      {hills.map((h, i) => <path key={i} d={`M${h.x} ${h.y + 8}l7 -14l7 14z`} fill="none" stroke={p.quiet} strokeWidth={1.2} />)}
    </>,
    road: () => <>
      <path d={`M${X0} ${RY}${Array.from({ length: 12 }, (_, i) => `Q${X0 + 25 + i * 51} ${RY + (i % 2 ? 9 : -9)} ${X0 + 51 * (i + 1)} ${RY}`).join("")}`} fill="none" stroke={p.ink} strokeWidth={2.5} strokeDasharray="7 6" />
      <line x1={CP + 16} y1={RY} x2={738} y2={RY} stroke={p.ink} strokeWidth={2} strokeDasharray="2 6" opacity={0.6} />
    </>,
    stop: (item, x, y) => {
      const c = p.stream(item.track);
      return <g>
        <circle cx={x} cy={y} r={9} fill={item.done ? c : p.card} stroke={c} strokeWidth={2.5} strokeDasharray={item.sideQuest ? "3 2" : undefined} />
        {!item.done && tagShape(item, x, y, c, c, 3)}
      </g>;
    },
    label: (x, y, text, colour) => <g>
      <text x={x} y={y} className="quest-map-display" fill={p.ink}>{text}</text>
      <line x1={x} y1={y + 4} x2={x + text.length * 6.6} y2={y + 4} stroke={colour} strokeWidth={2} />
    </g>,
    start: () => null,
    you: (x, y) => <g>
      <path d={`M${x} ${y - 22}L${x + 9} ${y - 4}H${x - 9}Z`} fill={p.brand} /><circle cx={x} cy={y} r={6} fill={p.brand} stroke={p.card} strokeWidth={2} />
      {mono(x, y + 30, "YOU", p.brand, "middle")}
    </g>,
    checkpoint: text => <g>
      <path d={`M${CP - 13} ${RY - 13}L${CP + 13} ${RY + 13}M${CP + 13} ${RY - 13}L${CP - 13} ${RY + 13}`} stroke="#a3271f" strokeWidth={5} strokeLinecap="round" />
      <text x={CP} y={RY + 38} textAnchor="middle" className="quest-map-display" fill={p.ink}>{text}</text>
    </g>,
    card: { fill: "#f6ebd0", stroke: p.ink },
  };
}

function wrap(text: string, width: number, lines: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (`${line} ${word}`.trim().length > width) { if (line) out.push(line); line = word; } else line = `${line} ${word}`.trim();
  }
  if (line) out.push(line);
  return out.length > lines ? [...out.slice(0, lines - 1), `${out[lines - 1].slice(0, width - 1)}…`] : out;
}

export function QuestMap({ road, horizon, skin, vision, mascot, locked }: {
  road: Road; horizon: HorizonId; skin: SkinId; vision: string; mascot?: Mascot | null; locked?: boolean;
}) {
  const s = useMemo(() => makeSkin(skin), [skin]);
  const wob = s.wobble ?? (() => 0);
  const [active, setActive] = useState<string | null>(null);

  // Lay the stops out along the road: finished ones behind you, then you, then what is ahead.
  const done = road.done.slice(-MAX_DONE);
  const hiddenDone = road.done.length - done.length;
  const doneXs = done.map((_, i) => X0 + 46 + i * 40);
  const youX = (doneXs.at(-1) ?? X0) + 46;
  const ahead = road.ahead.slice(0, MAX_AHEAD);
  const hiddenAhead = road.ahead.length - ahead.length;
  // With side quests, the last stretch before the checkpoint is kept free for the detour.
  const hasDetour = road.sideQuests.length > 0;
  const span = (hasDetour ? CP - 190 : CP - 60) - (youX + 50);
  const aheadXs = ahead.map((_, i) => (ahead.length === 1 ? youX + 50 : youX + 50 + (span * i) / (ahead.length - 1)));
  const sq = road.sideQuests.slice(0, 3);
  // The detour leaves and rejoins the road in that reserved stretch, clear of the checkpoint's label.
  const sqX0 = CP - 170, sqX1 = CP - 105;
  const placed = [
    ...done.map((item, i) => ({ item, x: doneXs[i], y: RY + wob(doneXs[i]) })),
    ...ahead.map((item, i) => ({ item, x: aheadXs[i], y: RY + wob(aheadXs[i]) })),
    ...sq.map((item, i) => { const x = sqX0 + ((i + 1) * (sqX1 - sqX0)) / (sq.length + 1); return { item, x, y: RY + 52 }; }),
  ];
  const activeStop = placed.find(stop => stop.item.id === active);
  const cpText = `${road.checkpoint.label} · ${road.checkpoint.done}/${road.checkpoint.total}`.toUpperCase();
  const labelFor = (item: QuestItem) => short(`${item.recruiting ? "Rec · " : ""}${item.title}`).toUpperCase();
  const empty = placed.length === 0;

  return (
    <div className="relative" data-testid="quest-map" data-skin={skin}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img"
        aria-label={`Quest map, ${HORIZON_LABELS[horizon]}: ${road.ahead.length} stops ahead, ${road.checkpoint.done} of ${road.checkpoint.total} done`}>
        {s.ground()}
        {s.road(wob, [...doneXs, ...aheadXs])}
        {sq.length > 0 && <path data-testid="quest-map-detour" d={`M${sqX0} ${RY + wob(sqX0)}C${sqX0} ${RY + 70} ${sqX1} ${RY + 70} ${sqX1} ${RY + wob(sqX1)}`}
          fill="none" stroke={s.palette.stream(sq[0].track)} strokeWidth={2} strokeDasharray="5 4" />}
        {s.start()}

        {horizon === "vision" && vision.trim() && <g data-testid="quest-map-vision">
          {wrap(vision, 54, 2).map((line, i) => mono(230, 34 + i * 16, line.toUpperCase(), s.palette.quiet, "start", `v${i}`))}
        </g>}

        {placed.map(({ item, x, y }) => {
          const aheadIndex = ahead.indexOf(item);
          const named = aheadIndex >= 0 && aheadIndex < LABELLED;
          const sideNamed = sq[0] === item;
          const colour = s.palette.stream(item.track);
          const ly = aheadIndex === 2 ? y - 82 : aheadIndex === 1 ? y + 52 : y - 46;
          return <g key={item.id} data-testid="quest-map-stop" tabIndex={0} role="button"
            aria-label={`${item.title}, ${TRACK_LABELS[item.track]}, ${TAG_LABELS[item.tag]}${item.done ? ", done" : ""}${item.sideQuest ? ", side quest" : ""}`}
            onMouseEnter={() => setActive(item.id)} onMouseLeave={() => setActive(a => (a === item.id ? null : a))}
            onFocus={() => setActive(item.id)} onBlur={() => setActive(a => (a === item.id ? null : a))}
            style={{ outline: "none", cursor: "default" }}>
            <circle cx={x} cy={y} r={16} fill="transparent" />
            {s.stop(item, x, y)}
            {named && <g data-testid="quest-map-name">
              <line x1={x} y1={aheadIndex === 1 ? y + 12 : y - 12} x2={x} y2={aheadIndex === 1 ? ly - 14 : ly + 8} stroke={colour} strokeWidth={1.5} />
              {s.label(x, ly, labelFor(item), colour)}
            </g>}
            {sideNamed && <g data-testid="quest-map-name">{s.label(sqX0 - 40, y + 44, short(`Side quest · ${item.title}`).toUpperCase(), colour)}</g>}
            {active === item.id && <rect x={x - 15} y={y - 15} width={30} height={30} fill="none" stroke={s.palette.brand} strokeWidth={1.5} strokeDasharray="3 2" />}
          </g>;
        })}

        {s.checkpoint(cpText)}
        {s.you(youX, RY + wob(youX))}
        {hiddenDone > 0 && mono(X0, RY + 62, `+${hiddenDone} MORE DONE`, s.palette.quiet)}
        {hiddenAhead > 0 && mono(CP - 20, RY - 52, `+${hiddenAhead} MORE IN THE LIST`, s.palette.quiet, "end")}
        {empty && mono(W / 2, RY - 30, "NOTHING ON THIS STRETCH YET", s.palette.quiet, "middle")}

        {activeStop && (() => {
          const { item, x, y } = activeStop;
          const cardX = Math.min(Math.max(x - 60, 12), W - 226);
          const lines = [
            item.title.slice(0, 26),
            `${TRACK_LABELS[item.track]} · ${TAG_LABELS[item.tag]}`,
            item.fromTracker ? `Task #${item.taskId} · from tracker` : item.done ? "Done" : HORIZON_LABELS[item.horizon],
          ];
          return <g data-testid="quest-map-hover" pointerEvents="none">
            <line x1={x} y1={y - 15} x2={x} y2={104} stroke={s.card.stroke} strokeDasharray="2 3" />
            <rect x={cardX} y={46} width={214} height={58} fill={s.card.fill} stroke={s.card.stroke} strokeWidth={1.5} />
            {lines.map((line, i) => mono(cardX + 10, 66 + i * 15, line.toUpperCase(), i === 0 ? s.palette.ink : s.palette.quiet, "start", `h${i}`))}
          </g>;
        })()}
      </svg>

      {/* The team mascot stands just above "you"; hidden on phones, where the map is too small for it. */}
      <div className="pointer-events-none absolute hidden sm:block" style={{ left: `${(youX / W) * 100}%`, bottom: `${((H - (RY + wob(youX) - 26)) / H) * 100}%`, transform: "translateX(-50%)" }}>
        <QuestSprite size={40} mascot={mascot} />
      </div>

      {locked && <div className="absolute inset-0 flex items-center justify-center bg-background/70 backdrop-blur-[1px]" data-testid="quest-map-locked">
        <p className="rounded-[2px] border border-border bg-card px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.08em]">
          Map locked · finish setup to plan your road
        </p>
      </div>}

      <ul className="sr-only">
        {TRACKS.map(track => <li key={track}>{TRACK_LABELS[track]}: {placed.filter(stop => stop.item.track === track).map(stop => stop.item.title).join(", ") || "nothing here"}</li>)}
      </ul>
    </div>
  );
}
