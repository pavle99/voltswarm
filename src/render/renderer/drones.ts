/** Draws drones. A stand-in for now. */
import type { World } from "../../sim/types.ts";
import { MAX_DRONES } from "../../sim/weapons/drone-state.ts";
import { WHITE } from "../layer.ts";
import type { Handler, Scene } from "./scene.ts";
import { lerp } from "./view.ts";

/** Most particles this takes in the additive `fx` layer and in the `top` layer. */
export const DRONE_PARTICLES = { fx: MAX_DRONES, top: MAX_DRONES };

/** What its "fire" events look like, by the event's `kind`. */
export const DRONE_EVENTS: Record<string, Handler> = {};

export function drawDrones(scene: Scene, world: World, alpha: number): void {
  const { items, count } = world.drones;
  for (let i = 0; i < count; i++) {
    const m = items[i];
    scene.top.push(scene.atlas.drones.body, lerp(m.px, m.x, alpha), lerp(m.py, m.y, alpha), 1, 1, 0, WHITE, 1);
  }
}
