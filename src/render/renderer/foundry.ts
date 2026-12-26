/** The Foundry's live floor, and the warnings of its enemies. */
import { WIRE_HALF_WIDTH } from "../../sim/enemies/foundry.ts";
import { PLATE_SIZE, plateX, plateY } from "../../sim/floor/plates.ts";
import type { Enemy, World } from "../../sim/types.ts";
import { SOLID_SIZE } from "../art/metrics.ts";
import { FOUNDRY_COLOR } from "./palette.ts";
import type { Scene } from "./scene.ts";

/** Room for every plate at once. */
export const FLOOR_PARTICLES = 1024;

/** Under everything else on the arena. */
export function drawFloor(scene: Scene, { floor }: World): void {
  if (!floor) return;
  for (let i = 0; i < floor.left.length; i++) {
    if (floor.left[i] <= 0) continue;
    const t = 1 - floor.left[i] / floor.full[i];
    const size = PLATE_SIZE / SOLID_SIZE;
    scene.floor.push(scene.atlas.solid, plateX(i), plateY(i), size, size, 0, FOUNDRY_COLOR, 0.1 + 0.25 * t);
  }
}

/** The way a dynamo's shots will go. */
export function drawVent(_scene: Scene, _e: Enemy, _x: number, _y: number, _t: number): void {}

/** A pylon's wire, first shown and then live. */
export function drawWire(scene: Scene, e: Enemy, x: number, y: number, t: number): void {
  const live = e.phase === "wire";
  const width = live ? WIRE_HALF_WIDTH * 2 : 2;
  scene.warnings.segment(scene.atlas.line, x, y, e.dirX, e.dirY, width, FOUNDRY_COLOR, live ? 1 : 0.3 + 0.5 * t);
}

/** The plate a stoker is about to charge. */
export function drawStoke(_scene: Scene, _e: Enemy, _x: number, _y: number, _t: number): void {}
