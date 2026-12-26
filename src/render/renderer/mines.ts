/** Draws mines. A stand-in for now. */
import type { World } from "../../sim/types.ts";
import { MAX_MINES } from "../../sim/weapons/mine-state.ts";
import { WHITE } from "../layer.ts";
import type { Handler, Scene } from "./scene.ts";
import { lerp } from "./view.ts";

/** Most particles this takes in the additive `fx` layer and in the `gems` layer. */
export const MINE_PARTICLES = { fx: MAX_MINES, ground: MAX_MINES };

/** What its "fire" events look like, by the event's `kind`. */
export const MINE_EVENTS: Record<string, Handler> = {};

export function drawMines(scene: Scene, world: World, alpha: number): void {
  const { items, count } = world.mines;
  for (let i = 0; i < count; i++) {
    const m = items[i];
    scene.gems.push(scene.atlas.mines.body, lerp(m.px, m.x, alpha), lerp(m.py, m.y, alpha), 1, 1, 0, WHITE, 1);
  }
}
