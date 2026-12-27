/** Draws Aegis, the Drones' third form, and Payload's bursts. */
import type { World } from "../../sim/types.ts";
import { MAX_DRONES, type Drone } from "../../sim/weapons/drone-state.ts";
import { MINE_BASE } from "../art/mine-textures.ts";
import { bgr, WHITE } from "../layer.ts";
import type { Handler, Scene } from "./scene.ts";
import { lerp } from "./view.ts";

/** Most particles this takes in the additive `fx` layer and in the `top` layer. */
export const DRONES_MASTERY_PARTICLES = { fx: MAX_DRONES, top: 0 };

const AEGIS_COLOR = bgr(0xb9a4ff);
/** The ring around an escort that is ready to catch a shot. */
const GUARD_RADIUS = 14;

/** What its "fire" events look like, by the event's `kind`. */
export const DRONES_MASTERY_EVENTS: Record<string, Handler> = {
  aegisram: ({ effects, view }, e) => {
    if (!view.visible(e.x, e.y, 40)) return;
    effects.spray(e.x, e.y, 3, Math.atan2(e.y2 - e.y, e.x2 - e.x), 300, 0.18, 2.6, AEGIS_COLOR);
    effects.pop(e.x, e.y, 16, 0.12, AEGIS_COLOR, view.flashed(0.5, 0.2));
  },
  // `value` is the radius.
  payloadblast: ({ effects, view }, e) => {
    if (!view.visible(e.x, e.y, e.value)) return;
    effects.wave(e.x, e.y, 8, e.value, 0.25, 4, AEGIS_COLOR);
    effects.burst(e.x, e.y, 5, 220, 0.22, 2.6, WHITE, true);
  },
};

/** A ring round every escort that is ready to catch a shot. */
function drawGuard(scene: Scene, d: Drone, alpha: number): void {
  const x = lerp(d.px, d.x, alpha);
  const y = lerp(d.py, d.y, alpha);
  if (!scene.view.visible(x, y, 40)) return;
  const scale = GUARD_RADIUS / MINE_BASE.ring;
  scene.fx.push(scene.atlas.mines.ring, x, y, scale, scale, 0, AEGIS_COLOR, 0.3);
}

const escorting = (world: World): boolean =>
  world.status !== "lost" && world.weapons.some((w) => w.id === "drones" && w.evolved === "aegis");

export function drawDronesMastery(scene: Scene, world: World, alpha: number): void {
  if (!escorting(world)) return;
  const { items, count } = world.drones;
  const { catching } = world.rigs.drones;
  for (let i = 0; i < count; i++) if (!(catching[i] > 0)) drawGuard(scene, items[i], alpha);
}
