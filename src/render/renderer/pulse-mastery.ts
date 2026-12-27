/** Draws pulse's third form: the mark where the next ring will start. Harvest shows in the gems it sets flying. */
import { cooldown } from "../../sim/combat.ts";
import type { World, WeaponState } from "../../sim/types.ts";
import { AFTERSHOCK } from "../../sim/weapons/aftershock.ts";
import { BASE } from "../art/metrics.ts";
import { bgr } from "../layer.ts";
import type { Handler, Scene } from "./scene.ts";

const MARK_COLOR = bgr(0x9a7dff);
const MARK_RADIUS = 16;

/** Most particles this takes in the additive `fx` layer and in the `top` layer. */
export const PULSE_MASTERY_PARTICLES = { fx: 24, top: 0 };

/** What its "fire" events look like, by the event's `kind`. */
export const PULSE_MASTERY_EVENTS: Record<string, Handler> = {
  aftershock: (scene, e) => {
    if (!scene.view.visible(e.x, e.y, e.value)) return;
    scene.effects.pop(e.x, e.y, 46, 0.22, MARK_COLOR, scene.view.flashed(0.7, 0.25));
  },
};

/** Faint, and brighter as the next ring comes due. */
function drawMark(scene: Scene, world: World, weapon: WeaponState): void {
  const [x, y] = world.rigs.pulse.trail;
  if (y === undefined) return;
  const charged = Math.min(1, Math.max(0, 1 - weapon.timer / cooldown(world, AFTERSHOCK.cooldown)));
  const size = (MARK_RADIUS * 2) / BASE.glow;
  scene.fx.push(scene.atlas.glow, x, y, size, size, 0, MARK_COLOR, 0.15 + 0.35 * charged);
  scene.fx.circle(scene.atlas.line, x, y, MARK_RADIUS, 2, MARK_COLOR, 0.2 + 0.4 * charged);
}

export function drawPulseMastery(scene: Scene, world: World, _alpha: number): void {
  if (world.status === "lost") return;
  for (const w of world.weapons) if (w.evolved === "aftershock") drawMark(scene, world, w);
}
