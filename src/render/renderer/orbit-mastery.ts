/** Draws orbit's third form: the streak behind each thrown blade. Parry's sparks are plain "arc" and "block" events. */
import { MAX_BLADES } from "../../sim/constants.ts";
import type { World } from "../../sim/types.ts";
import { bgr } from "../layer.ts";
import type { Handler, Scene } from "./scene.ts";
import { lerp } from "./view.ts";

const STREAK_COLOR = bgr(0x6dff8a);
/** How many ticks of travel the streak trails behind. */
const STREAK = 3;

/** Most particles this takes in the additive `fx` layer and in the `top` layer. */
export const ORBIT_MASTERY_PARTICLES = { fx: MAX_BLADES, top: 0 };

/** What its "fire" events look like, by the event's `kind`. */
export const ORBIT_MASTERY_EVENTS: Record<string, Handler> = {};

export function drawOrbitMastery(scene: Scene, world: World, alpha: number): void {
  const { flights } = world.rigs.orbit;
  const { items, count } = world.blades;
  for (let i = 0; i < Math.min(count, flights.length); i++) {
    if (!flights[i].ticks) continue;
    const b = items[i];
    const x = lerp(b.px, b.x, alpha);
    const y = lerp(b.py, b.y, alpha);
    const fromX = x - (b.x - b.px) * STREAK;
    const fromY = y - (b.y - b.py) * STREAK;
    scene.fx.segment(scene.atlas.line, fromX, fromY, x, y, 7, STREAK_COLOR, 0.3);
  }
}
