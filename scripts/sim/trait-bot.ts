/**
 * How the bot plays to its ship's trait. Spark dashes through packs, Wisp is bolder behind a
 * veil, Bastion wades into crowds and leaps onto them, Mirage leaves a decoy in a crowd. A person does all three better: Wisp's
 * near misses in particular are left to chance here.
 */
import { DASHES, SLAM_RADIUS } from "../../src/sim/dash.ts";
import { QUAKE } from "../../src/sim/traits/tuning.ts";
import type { Enemy, World } from "../../src/sim/types.ts";

interface Move {
  x: number;
  y: number;
}

/** The share of danger Wisp still minds while a veil is up. */
const VEILED = 0.7;
/** What each enemy in a quake's reach is worth to a healthy Bastion. */
const CROWD_PULL = 0.35;
/** Common enemies within `LURE_REACH` that make a decoy worth leaving. */
const LURE_PACK = 14;
const LURE_REACH = 200;
/** Enemies on the way that make a dash worth it, or under a landing that make a leap. */
const DASH_PACK = 2;
const LEAP_PACK = 7;

const healthy = ({ player }: World, share: number): boolean => player.hp > player.maxHp * share;

export const boldness = (world: World): number =>
  world.loadout.ship === "wisp" && world.trait.charge >= 1 ? VEILED : 1;

/** What a move is worth for the trait, beyond the danger and the goal. */
export function traitPull(world: World, move: Move, near: readonly Enemy[]): number {
  if (world.loadout.ship !== "bastion" || !healthy(world, 0.6)) return 0;
  const { player: p, stats } = world;
  const x = p.x + move.x * stats.moveSpeed * 0.35;
  const y = p.y + move.y * stats.moveSpeed * 0.35;
  let count = 0;
  for (const e of near) if (Math.hypot(e.x - x, e.y - y) - e.radius < QUAKE.reach) count++;
  return CROWD_PULL * Math.min(QUAKE.most, count);
}

/** How many enemies stand on the way of a dash along `move`, or under where a leap would land. */
function caught(world: World, move: Move, near: readonly Enemy[]): number {
  const { player: p, loadout } = world;
  const { distance } = DASHES[loadout.ship];
  const leap = loadout.ship === "bastion";
  let count = 0;
  for (const e of near) {
    const along = leap ? distance : Math.min(distance, Math.max(0, (e.x - p.x) * move.x + (e.y - p.y) * move.y));
    const off = Math.hypot(e.x - p.x - move.x * along, e.y - p.y - move.y * along);
    if (off < (leap ? SLAM_RADIUS : p.radius + 10 + e.radius)) count++;
  }
  return count;
}

/** Enemies close enough, and of the kind, that a decoy left here would take them off the ship. */
function crowded({ player: p }: World, near: readonly Enemy[]): boolean {
  let count = 0;
  for (const e of near) if (!e.elite && Math.hypot(e.x - p.x, e.y - p.y) < LURE_REACH) count++;
  return count >= LURE_PACK;
}

/** The safest heading to leave a decoy by, if there is a crowd worth leaving it in. */
function lure<M extends Move>(
  world: World,
  moves: readonly M[],
  near: readonly Enemy[],
  risk: (x: number, y: number) => number,
): M | null {
  if (!crowded(world, near)) return null;
  const { player: p } = world;
  const { distance } = DASHES.mirage;
  let best: M | null = null;
  let least = Infinity;
  for (const move of moves) {
    if (move.x === 0 && move.y === 0) continue;
    const at = risk(p.x + move.x * distance, p.y + move.y * distance);
    if (at >= least) continue;
    best = move;
    least = at;
  }
  return best;
}

/** The heading worth using the ability on to attack, or null. `risk` is how dangerous a far end is. */
export function attack<M extends Move>(
  world: World,
  moves: readonly M[],
  near: readonly Enemy[],
  risk: (x: number, y: number) => number,
): M | null {
  const { ship } = world.loadout;
  if (ship === "mirage") return lure(world, moves, near, risk);
  if (ship === "wisp" || !healthy(world, 0.5)) return null;
  const { player: p } = world;
  const { distance } = DASHES[ship];
  let best: M | null = null;
  let most = (ship === "bastion" ? LEAP_PACK : DASH_PACK) - 1;
  for (const move of moves) {
    if (move.x === 0 && move.y === 0) continue;
    const count = caught(world, move, near);
    if (count <= most || risk(p.x + move.x * distance, p.y + move.y * distance) >= 20) continue;
    best = move;
    most = count;
  }
  return best;
}
