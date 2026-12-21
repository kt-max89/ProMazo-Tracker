import { useEffect, useRef, useState } from "react";
import { resolveMascotPose, type Mascot } from "@shared/mascots";

type Renderer = {
  ACTIONS: Record<string, unknown>;
  renderSprite: (canvas: HTMLCanvasElement, sprite: unknown, options: {
    scale: number; action: string; t: number; seed: number; effects: boolean;
  }) => { ok: boolean; errors: string[] };
};
type SpriteWindow = Window & { Researchers?: Renderer; RESEARCHER_BACKS?: unknown };
let loading: Promise<Renderer> | undefined;

function loadRenderer(): Promise<Renderer> {
  const host = window as SpriteWindow;
  if (host.Researchers) return Promise.resolve(host.Researchers);
  if (!loading) {
    loading = (async () => {
      const response = await fetch("/mascots/backs.json");
      if (!response.ok) throw new Error("Mascot assets unavailable");
      host.RESEARCHER_BACKS = await response.json();
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/mascots/researchers.js";
        script.onload = () => resolve();
        script.onerror = () => { script.remove(); reject(new Error("Mascot renderer unavailable")); };
        document.head.appendChild(script);
      });
      if (!host.Researchers) throw new Error("Mascot renderer did not initialize");
      return host.Researchers;
    })().catch(error => { loading = undefined; throw error; });
  }
  return loading;
}

export function SpriteCanvas({ mascot, scale = 2, celebrating = false, pose = "rest", animate = false }: {
  mascot: Mascot; scale?: number; celebrating?: boolean; pose?: string; animate?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const specKey = JSON.stringify(mascot);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    setFailed(false);
    const spec = JSON.parse(specKey) as Mascot;
    const { skin, ...rest } = spec;
    const sprite = { ...rest, ...(skin === undefined ? {} : { skin: [skin] }) };
    const seed = Array.from(spec.name).reduce((n, letter) => (n * 31 + letter.charCodeAt(0)) >>> 0, 7);
    loadRenderer().then(renderer => {
      if (!active || !ref.current) return;
      const action = resolveMascotPose(celebrating ? "dance" : pose, renderer.ACTIONS);
      const restingPose = celebrating ? "rest" : action;
      const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const shouldAnimate = (celebrating || animate) && action !== "rest" && !motion.matches;
      const start = performance.now();
      let finished = false;
      const draw = () => {
        if (!active || !ref.current) return;
        try {
          const elapsed = (performance.now() - start) / 1000;
          if (shouldAnimate && (elapsed >= 3.2 || motion.matches)) { finished = true; if (timer) clearInterval(timer); }
          const result = renderer.renderSprite(ref.current, sprite, {
            scale, action: shouldAnimate && !finished ? action : restingPose,
            t: shouldAnimate && !finished ? elapsed : 0.5,
            seed, effects: shouldAnimate && !finished,
          });
          if (!result.ok) throw new Error(result.errors.join("; "));
        } catch {
          finished = true;
          if (timer) clearInterval(timer);
          setFailed(true);
        }
      };
      draw();
      if (shouldAnimate && !finished) timer = setInterval(draw, 1000 / 12);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (timer) clearInterval(timer); };
  }, [specKey, scale, celebrating, pose, animate]);
  return (
    <span aria-hidden="true" className="relative inline-flex shrink-0 items-center justify-center" style={{ width: 44 * scale, height: 60 * scale }}>
      <canvas ref={ref} width={44 * scale} height={60 * scale} style={{ imageRendering: "pixelated", visibility: failed ? "hidden" : "visible", maxWidth: "100%" }} />
      {failed && <span className="absolute text-2xl text-brand">✦</span>}
    </span>
  );
}
