/** Draws the Wrecking Ball, the Harpoon's third form, and Powder Keg's blasts. */
import type { World } from "../../sim/types.ts";
import { ploughRadius } from "../../sim/weapons/harpoon-hits.ts";
import { MAX_HOOKS, type Hook } from "../../sim/weapons/hook-state.ts";
import { WRECKER } from "../../sim/weapons/wrecker.ts";
import { BASE } from "../art/metrics.ts";
import { MINE_BASE } from "../art/mine-textures.ts";
import { bgr, WHITE } from "../layer.ts";
import type { Handler, Scene } from "./scene.ts";
import { lerp } from "./view.ts";

/** Most particles this takes in the additive `fx` layer and in the `top` layer. */
export const HARPOON_MASTERY_PARTICLES = { fx: MAX_HOOKS * 3, top: 0 };

const COLD_COLOR = bgr(0xc4d2ff);
const KEG_COLOR = bgr(0xffc27a);

/** What its "fire" events look like, by the event's `kind`. */
export const HARPOON_MASTERY_EVENTS: Record<string, Handler> = {
  wrecker: ({ effects }, e) => {
    effects.spray(e.x, e.y, 3, Math.atan2(e.y2 - e.y, e.x2 - e.x), 260, 0.18, 2.2, COLD_COLOR);
  },
  // `value` is how far the ball hits; (x2, y2) is the ship.
  wreckerhit: ({ effects, view }, e) => {
    if (!view.visible(e.x, e.y, e.value)) return;
    effects.spray(e.x, e.y, 2, Math.atan2(e.y - e.y2, e.x - e.x2), 300, 0.18, 2.6, COLD_COLOR);
  },
  // `value` is the radius.
  kegblast: ({ effects, view }, e) => {
    if (!view.visible(e.x, e.y, e.value)) return;
    effects.wave(e.x, e.y, 12, e.value, 0.3, 7, KEG_COLOR);
    effects.burst(e.x, e.y, 10, 300, 0.3, 3.2, KEG_COLOR, true);
    effects.pop(e.x, e.y, e.value * 0.5, 0.14, WHITE, view.flashed(0.4, 0.15));
  },
};

/** A rim round the ball as wide as what it hits, and a short smear where it has just been. */
function drawBall(scene: Scene, h: Hook, alpha: number): void {
  const x = lerp(h.px, h.x, alpha);
  const y = lerp(h.py, h.y, alpha);
  const radius = ploughRadius(h.size) + WRECKER.wide;
  if (!scene.view.visible(x, y, radius * 2)) return;
  const { atlas, fx } = scene;
  const ring = radius / MINE_BASE.ring;
  const glow = (radius * 1.3) / BASE.glow;
  fx.push(atlas.glow, x, y, glow, glow, 0, COLD_COLOR, 0.14);
  fx.push(atlas.mines.ring, x, y, ring, ring, 0, COLD_COLOR, 0.28);
  // Three ticks' worth of where it came from.
  fx.segment(atlas.line, x - (h.x - h.px) * 3, y - (h.y - h.py) * 3, x, y, radius, COLD_COLOR, 0.12);
}

const towing = (world: World): boolean =>
  world.status !== "lost" && world.weapons.some((w) => w.id === "harpoon" && w.evolved === "wrecker");

export function drawHarpoonMastery(scene: Scene, world: World, alpha: number): void {
  if (!towing(world)) return;
  const { items, count } = world.hooks;
  for (let i = 0; i < count; i++) if (items[i].size > 0) drawBall(scene, items[i], alpha);
}
