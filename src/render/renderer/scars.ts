/** The max health Scarred has taken, shown as a struck-out stub before the ship's health bar. */
import { airborne } from "../../sim/dash.ts";
import { scarShare } from "../../sim/stats.ts";
import type { World } from "../../sim/types.ts";
import { SOLID_SIZE } from "../art/metrics.ts";
import { bgr } from "../layer.ts";
import { BAR_BACK } from "./palette.ts";
import type { Scene } from "./scene.ts";
import { lerp } from "./view.ts";

/** Where the ship's health bar sits, as drawn with the ship. */
const BAR_WIDTH = 46;
const BAR_DROP = 2.2;
const SCAR = bgr(0x8c2f45);
const CUT = bgr(0xff6b81);

export function drawScars(scene: Scene, world: World, alpha: number): void {
  if (world.status === "lost" || world.scars === 0 || airborne(world)) return;
  const p = world.player;
  const lost = 1 - scarShare(world.scars);
  const length = Math.max(4, BAR_WIDTH * lost);
  const x = lerp(p.px, p.x, alpha) - BAR_WIDTH / 2 - 5 - length / 2;
  const y = lerp(p.py, p.y, alpha) + p.radius * BAR_DROP;
  const { solid } = scene.atlas;
  scene.top.push(solid, x, y, (length + 2) / SOLID_SIZE, 9 / SOLID_SIZE, 0, BAR_BACK, 0.85);
  scene.top.push(solid, x, y, length / SOLID_SIZE, 6 / SOLID_SIZE, 0, SCAR, 1);
  scene.top.push(solid, x, y, length / SOLID_SIZE, 1.5 / SOLID_SIZE, 0, CUT, 0.9);
}
