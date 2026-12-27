/** Draws wake's third form and signature mod: the ground a Snare's loop takes in, and trail lit again. */
import type { World } from "../../sim/types.ts";
import { inLoop, LOOP_FLASH } from "../../sim/weapons/snare.ts";
import { BASE } from "../art/metrics.ts";
import { bgr, WHITE } from "../layer.ts";
import { SNARE_COLOR } from "./embers.ts";
import type { Handler, Scene } from "./scene.ts";

/** Most line pieces in a loop's outline, and patches of light inside it. */
const EDGE = 96;
const FILL = 90;
/** How far apart the patches lie in a small loop. Bigger loops spread them out. */
const SPACING = 52;
const REKINDLE_COLOR = bgr(0xffb04a);

/** Most particles this takes in the additive `fx` layer and in the `top` layer. */
export const WAKE_MASTERY_PARTICLES = { fx: EDGE * 2 + FILL, top: 0 };

/** What its "fire" events look like, by the event's `kind`. */
export const WAKE_MASTERY_EVENTS: Record<string, Handler> = {
  snare: ({ effects, view }, e) => {
    effects.burst(e.x, e.y, 24, 360, 0.4, 4, SNARE_COLOR, true);
    view.jolt(0.2);
  },
  rekindle: ({ effects, view }, e) => {
    if (view.visible(e.x, e.y, e.value)) effects.burst(e.x, e.y, 4, 160, 0.3, 3, REKINDLE_COLOR, true);
  },
};

function bounds(loop: readonly number[]): [number, number, number, number] {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < loop.length; i += 2) {
    left = Math.min(left, loop[i]);
    right = Math.max(right, loop[i]);
    top = Math.min(top, loop[i + 1]);
    bottom = Math.max(bottom, loop[i + 1]);
  }
  return [left, top, right, bottom];
}

/** One patch of light, if it is inside the loop and in view. Returns how many it drew. */
function patch(
  scene: Scene,
  loop: readonly number[],
  x: number,
  y: number,
  gap: number,
  size: number,
  alpha: number,
): number {
  if (!inLoop(loop, x, y) || !scene.view.visible(x, y, gap)) return 0;
  scene.fx.push(scene.atlas.glow, x, y, size, size, 0, SNARE_COLOR, alpha);
  return 1;
}

/** An even scatter of light over the inside of the loop. */
function fill(scene: Scene, loop: readonly number[], alpha: number): void {
  const [left, top, right, bottom] = bounds(loop);
  const gap = Math.max(SPACING, Math.sqrt(((right - left) * (bottom - top)) / FILL));
  const size = (gap * 1.1) / BASE.glow;
  let spare = FILL;
  for (let y = top + gap / 2; y < bottom; y += gap)
    for (let x = left + gap / 2; x < right && spare > 0; x += gap) spare -= patch(scene, loop, x, y, gap, size, alpha);
}

function outline(scene: Scene, loop: readonly number[], width: number, alpha: number): void {
  const points = loop.length / 2;
  const step = Math.max(1, Math.ceil(points / EDGE));
  const { line } = scene.atlas;
  for (let i = 0; i < points; i += step) {
    // The last piece reaches back to the start and closes it.
    const j = i + step < points ? i + step : 0;
    const [ax, ay, bx, by] = [loop[i * 2], loop[i * 2 + 1], loop[j * 2], loop[j * 2 + 1]];
    scene.fx.segment(line, ax, ay, bx, by, width, SNARE_COLOR, alpha);
    scene.fx.segment(line, ax, ay, bx, by, width * 0.35, WHITE, alpha);
  }
}

export function drawWakeMastery(scene: Scene, world: World, _alpha: number): void {
  const { loop, flash } = world.rigs.wake;
  if (flash <= 0) return;
  const left = Math.min(1, flash / LOOP_FLASH);
  fill(scene, loop, scene.view.flashed(0.4, 0.16) * left);
  outline(scene, loop, 6 + 12 * left, scene.view.flashed(0.95, 0.5) * left);
}
