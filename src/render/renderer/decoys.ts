import type { Decoy } from "../../sim/decoy/lure.ts";
/**
 * Mirage's decoys: a see-through, flickering copy of the ship with no halo and no health bar, a dashed
 * ring that runs out with its time, and on the ground how far its explosion will reach.
 */
import { DECOY } from "../../sim/decoy/tuning.ts";
import type { World } from "../../sim/types.ts";
import { BASE } from "../art/metrics.ts";
import { SHIP_SCALE } from "../art/ships.ts";
import { MAX_CIRCLE_SEGMENTS, WHITE } from "../layer.ts";
import { DECOY_COLOR, TAU, WARN_HOT } from "./palette.ts";
import type { Scene } from "./scene.ts";

/** Dashes in the countdown ring, and how far out it runs. */
const DASHES = 14;
const RING = 31;
/** Seconds before it blows that it swells and changes colour. */
const ABOUT_TO = 0.6;
/** One from the ability every few seconds and one from the trait: four is more than can stand. */
const MOST = 4;

export const DECOY_PARTICLES = { top: MOST * (DASHES * 2 + 4), fx: MOST * MAX_CIRCLE_SEGMENTS };

/** A dark dash under a bright one, so the ring reads over any enemy. */
function countdown(scene: Scene, x: number, y: number, share: number, color: number): void {
  const { line } = scene.atlas;
  const count = Math.ceil(DASHES * share);
  for (let i = 0; i < count; i++) {
    const from = -TAU / 4 + (i / DASHES) * TAU;
    const to = from + (0.65 / DASHES) * TAU;
    const x1 = x + Math.cos(from) * RING;
    const y1 = y + Math.sin(from) * RING;
    const x2 = x + Math.cos(to) * RING;
    const y2 = y + Math.sin(to) * RING;
    scene.top.segment(line, x1, y1, x2, y2, 6, 0, 0.7);
    scene.top.segment(line, x1, y1, x2, y2, 3.5, color, 1);
  }
}

function drawDecoy(scene: Scene, world: World, decoy: Decoy): void {
  const { atlas, top, view } = scene;
  const { x, y, left } = decoy;
  const share = left / DECOY.life;
  const ending = Math.max(0, 1 - left / ABOUT_TO);
  const color = ending > 0 && (left * 8) % 1 < 0.5 ? WARN_HOT : DECOY_COLOR;
  const scale = (world.player.radius / BASE.player) * SHIP_SCALE * (1 + 0.3 * ending);
  const angle = Math.atan2(decoy.faceY, decoy.faceX);
  const hull = atlas.ships[world.loadout.ship];
  // The copies either side shiver, unless flashing is off.
  const shiver = view.flashEnabled ? 4 + 2 * Math.sin(view.clock * 23) : 4;
  const shade = (world.player.radius * 2.6) / BASE.disc;
  top.push(atlas.disc, x, y, shade, shade, 0, 0, 0.6);
  top.push(hull, x - shiver, y, scale, scale, angle, DECOY_COLOR, 0.28);
  top.push(hull, x + shiver, y, scale, scale, angle, DECOY_COLOR, 0.28);
  top.push(hull, x, y, scale, scale, angle, WHITE, 0.5);
  countdown(scene, x, y, share, color);
  scene.fx.circle(atlas.line, x, y, DECOY.radius, 2.5, color, 0.1 + 0.4 * ending * ending);
}

export function drawDecoys(scene: Scene, world: World): void {
  for (const decoy of world.decoys) if (decoy.left > 0) drawDecoy(scene, world, decoy);
}
