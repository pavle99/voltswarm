/** How the bot reads the Foundry: charging plates, wires, the shots a dynamo is about to let go, and the boss's arms. */
import { clampToArena } from "../../src/sim/arena.ts";
import { ARM_HALF_WIDTH, fromArms } from "../../src/sim/bosses/turbine.ts";
import { fromSegment, STOKED_SECONDS, VENT_SHOTS, WIRE_HALF_WIDTH } from "../../src/sim/enemies/foundry.ts";
import { PLATE_SIZE, plateAt, plateX, plateY } from "../../src/sim/floor/plates.ts";
import type { Enemy, World } from "../../src/sim/types.ts";

/** Enemies whose attack reaches further than the bot looks for the rest. */
const warning: Enemy[] = [];

export function lookAtFoundry(world: World): void {
  warning.length = 0;
  if (!world.floor) return;
  const { enemies } = world;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (!e.dead && (e.phase === "stringing" || e.phase === "wire" || e.phase === "vent" || e.phase === "stoke"))
      warning.push(e);
  }
}

/** Being on a plate that goes off in `left` seconds: worse the further in, so that there is always a way out to follow. */
function plateDanger(plate: number, x: number, y: number, left: number): number {
  const depth = PLATE_SIZE / 2 - Math.max(Math.abs(x - plateX(plate)), Math.abs(y - plateY(plate)));
  return ((12 + depth / 4) * 0.8) / Math.max(0.8, left);
}

function floorDanger(world: World, x: number, y: number, t: number): number {
  const plate = plateAt(x, y);
  const left = world.floor?.left[plate] ?? 0;
  if (left > 0) return plateDanger(plate, x, y, left - t);
  for (const e of warning)
    if (e.phase === "stoke" && plateAt(e.dirX, e.dirY) === plate)
      return plateDanger(plate, x, y, e.phaseT + STOKED_SECONDS - t);
  return 0;
}

function warningDanger(e: Enemy, x: number, y: number, r: number): number {
  if (e.phase === "wire" || e.phase === "stringing") {
    const off = fromSegment(x, y, e.x, e.y, e.dirX, e.dirY) - WIRE_HALF_WIDTH - r;
    if (off > 16) return 0;
    return e.phase === "wire" || e.phaseT < 0.3 ? 40 : 15;
  }
  if (e.phase !== "vent") return 0;
  const d = Math.hypot(x - e.x, y - e.y);
  if (d > 300) return 0;
  const step = (Math.PI * 2) / VENT_SHOTS;
  const turn = Math.atan2(y - e.y, x - e.x) - Math.atan2(e.dirY, e.dirX);
  const off = Math.abs(turn - Math.round(turn / step) * step) * d;
  return off < r + 10 ? 6 : 0;
}

function armsDanger(boss: Enemy, x: number, y: number, t: number, r: number): number {
  if (boss.phase !== "arms" && boss.phase !== "armsWindup") return 0;
  const off = fromArms(boss, x, y, t) - ARM_HALF_WIDTH - r;
  if (off < 12) return 60;
  // The middle between two arms is the place to be.
  return off < 90 ? (90 - off) / 6 : 0;
}

/** What the Foundry adds to the danger of being at (x, y) in `t` seconds. */
export function foundryDanger(world: World, aimX: number, aimY: number, t: number): number {
  const r = world.player.radius;
  // There is no way off a plate through the wall.
  const x = clampToArena(aimX, r);
  const y = clampToArena(aimY, r);
  let total = floorDanger(world, x, y, t);
  for (const e of warning) total += warningDanger(e, x, y, r);
  if (world.boss && !world.boss.dead) total += armsDanger(world.boss, x, y, t, r);
  return total;
}
