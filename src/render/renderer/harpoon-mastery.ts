/** Draws harpoon's third form and signature mod. */
import type { World } from "../../sim/types.ts";
import type { Handler, Scene } from "./scene.ts";

/** Most particles this takes in the additive `fx` layer and in the `top` layer. */
export const HARPOON_MASTERY_PARTICLES = { fx: 0, top: 0 };

/** What its "fire" events look like, by the event's `kind`. */
export const HARPOON_MASTERY_EVENTS: Record<string, Handler> = {};

export function drawHarpoonMastery(_scene: Scene, _world: World, _alpha: number): void {}
