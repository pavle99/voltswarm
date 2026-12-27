import {
  noose,
  NOOSE_HALF_WIDTH,
  NOOSE_RADIUS,
  POUNCE_RADIUS,
  SAW_RADIUS,
  sawAt,
  sawCount,
} from "../../src/sim/bosses/reaver-attacks.ts";
/** How the bot reads the Reaver: the saws' paths, the noose's way out and where the pounce will land. */
import { findReaver } from "../../src/sim/bosses/reaver.ts";
import type { Enemy, World } from "../../src/sim/types.ts";

let reaver: Enemy | null = null;

export function lookAtReaver(world: World): void {
  reaver = findReaver(world);
}

/** Weapons only reach so far: the spot to walk to while it is out of range, or null. */
export function reaverOutOfReach(world: World): Enemy | null {
  const { player: p } = world;
  return reaver && Math.hypot(reaver.x - p.x, reaver.y - p.y) > 260 ? reaver : null;
}

/** Whether any blade passes within `reach` of (x, y) between `from` and `to` of its flight. */
function inSawPath(world: World, e: Enemy, x: number, y: number, from: number, to: number, reach: number): boolean {
  for (let i = 0; i < sawCount(e); i++) {
    for (let u = from; u <= to; u += 0.04) {
      const at = sawAt(e, world.miniBoss, i, u);
      if ((x - at.x) ** 2 + (y - at.y) ** 2 < reach * reach) return true;
    }
  }
  return false;
}

function sawDanger(world: World, e: Enemy, x: number, y: number, t: number): number {
  const reach = SAW_RADIUS + world.player.radius + 10;
  if (e.phase === "sawWindup") return inSawPath(world, e, x, y, 0.08, 1, reach) ? 30 : 0;
  const now = 1 - e.phaseT / e.phaseDur;
  const then = Math.min(1, now + (t + 0.1) / e.phaseDur);
  return inSawPath(world, e, x, y, now + Math.max(0, t - 0.2) / e.phaseDur, then, reach) ? 45 : 0;
}

/** Outside the way out, anywhere the wire has still to pass is bad, and worse the further round from it. */
function nooseDanger(world: World, e: Enemy, x: number, y: number, t: number): number {
  const mini = world.miniBoss;
  const { player: p } = world;
  const later = e.phase === "noose" ? { ...e, phaseT: Math.max(0, e.phaseT - t) } : e;
  const { radius, gap, half } = noose(later, mini);
  const d = Math.hypot(x - mini.x, y - mini.y);
  const off = Math.atan2(y - mini.y, x - mini.x) - gap;
  const round = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
  if (round < half * 0.6) return 0;
  const margin = NOOSE_HALF_WIDTH + p.radius;
  const inside = Math.hypot(p.x - mini.x, p.y - mini.y) < noose(e, mini).radius;
  const caught = inside ? d < NOOSE_RADIUS + margin : Math.abs(d - radius) < margin;
  return caught ? 22 + 10 * round : 0;
}

export function reaverDanger(world: World, x: number, y: number, t: number): number {
  const e = reaver;
  if (!e) return 0;
  switch (e.phase) {
    case "sawWindup":
    case "saws":
      return sawDanger(world, e, x, y, t);
    case "nooseWindup":
    case "noose":
      return nooseDanger(world, e, x, y, t);
    case "pounceWindup":
    case "pounce": {
      const { miniBoss: mini, player: p } = world;
      return Math.hypot(x - mini.x, y - mini.y) < POUNCE_RADIUS + p.radius + 12 ? 50 : 0;
    }
    default:
      return 0;
  }
}
