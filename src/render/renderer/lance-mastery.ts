/** Draws lance's third form and signature mod. */
import type { World } from "../../sim/types.ts";
import { AFTERGLOW } from "../../sim/weapons/lance-afterglow.ts";
import { bgr } from "../layer.ts";
import type { Handler, Scene } from "./scene.ts";

const EMBER_COLOR = bgr(0x35ffb0);

/** Most particles this takes in the additive `fx` layer and in the `top` layer. */
export const LANCE_MASTERY_PARTICLES = { fx: AFTERGLOW.most * 2, top: 0 };

/** What its "fire" events look like, by the event's `kind`. Prism's legs are "beam" events, drawn already. */
export const LANCE_MASTERY_EVENTS: Record<string, Handler> = {};

/** The burning ground: a wide faint smear with a thin flickering line down it, both dying out. */
export function drawLanceMastery(scene: Scene, world: World, _alpha: number): void {
  if (world.status === "lost") return;
  const { line } = scene.atlas;
  for (const b of world.rigs.lance.burns) {
    const k = b.ticks / AFTERGLOW.ticks;
    const flicker = 0.75 + 0.25 * Math.sin(scene.view.clock * 23 + b.x);
    scene.fx.segment(line, b.x, b.y, b.x2, b.y2, b.width * 1.6, EMBER_COLOR, 0.1 * k);
    scene.fx.segment(line, b.x, b.y, b.x2, b.y2, 3, EMBER_COLOR, 0.4 * k * flicker);
  }
}
