/**
 * The Space ability, one per ship. Spark dashes, Wisp blinks, Bastion leaps and lands in a
 * shockwave, and Mirage dashes a little way and leaves a decoy. All of it is plain state in world.dash, so a saved run resumes mid-move.
 */
import { clampToArena } from "./arena.ts";
import { damageEnemy } from "./combat.ts";
import { DT } from "./constants.ts";
import { placeDecoy } from "./decoy/decoy.ts";
import type { Decoy } from "./decoy/lure.ts";
import { MAX_ENEMY_RADIUS } from "./enemies/enemy-core.ts";
import type { ShipId } from "./meta/meta.ts";
import { ruleNow } from "./meta/threat.ts";
import { tearRift } from "./mythics/slipstream.ts";
import { RIFT } from "./mythics/tuning.ts";
import { hpScale } from "./scaling.ts";
import { dashThrough } from "./terrain/fuse.ts";
import { slamCharge } from "./traits/slam.ts";
import type { Enemy, World } from "./types.ts";

export interface DecoyState {
  /** Mirage's decoys, standing or just gone. */
  decoys: Decoy[];
}

/** The ship's Space ability. */
export interface DashState {
  /** Seconds until it can be used again. */
  cooldown: number;
  /** Ticks of movement left, and its velocity. */
  ticks: number;
  vx: number;
  vy: number;
  /** A leap came down this tick and its shockwave is due. */
  landed: boolean;
}

interface DashInfo {
  name: string;
  /** Seconds, counted from the press. */
  cooldown: number;
  /** World units covered. */
  distance: number;
  /** Ticks the move takes; 0 is a teleport. */
  ticks: number;
  /** Seconds the player can't be hurt. */
  invuln: number;
}

export const DASHES: Record<ShipId, DashInfo> = {
  spark: { name: "Dash", cooldown: 3.5, distance: 190, ticks: 10, invuln: 0.3 },
  wisp: { name: "Blink", cooldown: 4, distance: 230, ticks: 0, invuln: 0.35 },
  // Safe for the whole flight and a moment after, so the landing isn't a trap.
  bastion: { name: "Leap", cooldown: 6, distance: 210, ticks: 33, invuln: 0.8 },
  mirage: { name: "Decoy", cooldown: 7, distance: 150, ticks: 8, invuln: 0.35 },
};

/** Cooldown taken off per Workshop rank. */
const REFLEX_CUT = 0.07;
export const SLAM_RADIUS = 150;
/** Before time and difficulty scaling: enough to clear drifters. */
const SLAM_DAMAGE = 22;
const SLAM_KNOCKBACK = 70;

export function dashCooldown(world: World): number {
  // Runs saved before the upgrade existed have no rank for it.
  const full = DASHES[world.loadout.ship].cooldown * (1 - REFLEX_CUT * (world.loadout.ranks.reflex ?? 0));
  return world.mythics.includes("slipstream") ? full * RIFT.cooldown : full;
}

/** In the air over the swarm: shots pass underneath. */
export function airborne(world: World): boolean {
  return world.loadout.ship === "bastion" && world.dash.ticks > 0;
}

/** Starts and advances the move. True if it moved the player this tick, in place of walking. */
export function dashMove(world: World, pressed: boolean): boolean {
  const d = world.dash;
  const p = world.player;
  if (d.cooldown > 0) d.cooldown = Math.max(0, d.cooldown - DT);
  if (pressed && d.cooldown <= 0 && d.ticks <= 0) {
    const { ship } = world.loadout;
    const info = DASHES[ship];
    d.cooldown = dashCooldown(world);
    world.trait.zapped.length = 0;
    p.invuln = Math.max(p.invuln, info.invuln);
    const aimX = clampToArena(p.x + p.faceX * info.distance, p.radius);
    const aimY = clampToArena(p.y + p.faceY * info.distance, p.radius);
    const { x: tx, y: ty } = dashThrough(world, aimX, aimY);
    world.events.push("dash", p.x, p.y, 0, ship, tx, ty);
    tearRift(world, p.x, p.y, tx, ty);
    if (ship === "mirage") placeDecoy(world, p.x, p.y);
    if (info.ticks === 0) {
      // Teleport: nothing to interpolate.
      p.x = p.px = tx;
      p.y = p.py = ty;
      return true;
    }
    d.ticks = info.ticks;
    d.vx = (p.faceX * info.distance) / (info.ticks * DT);
    d.vy = (p.faceY * info.distance) / (info.ticks * DT);
  }
  if (d.ticks <= 0) return false;
  d.ticks--;
  world.trait.sweeping = world.loadout.ship === "spark";
  p.x = clampToArena(p.x + d.vx * DT, p.radius);
  p.y = clampToArena(p.y + d.vy * DT, p.radius);
  if (d.ticks === 0 && world.loadout.ship === "bastion") d.landed = true;
  return true;
}

/** True if the slam reached it. */
function slam(world: World, e: Enemy, damage: number): boolean {
  const { x, y } = world.player;
  const dx = e.x - x;
  const dy = e.y - y;
  const dist = Math.hypot(dx, dy);
  if (e.dead || dist > SLAM_RADIUS + e.radius) return false;
  const push = dist > 0 ? SLAM_KNOCKBACK / dist : 0;
  damageEnemy(world, e, damage, "dash", dx * push, dy * push);
  return true;
}

/** Lands the leap's shockwave. Needs this tick's enemy grid. */
export function updateDash(world: World): void {
  if (!world.dash.landed) return;
  world.dash.landed = false;
  const { grid, enemies, bosses, player } = world;
  world.events.push("land", player.x, player.y, SLAM_RADIUS);
  const damage = SLAM_DAMAGE * hpScale(world.time, world.rules.bossAt) * ruleNow(world, "enemyHp");
  const n = grid.query(player.x, player.y, SLAM_RADIUS + MAX_ENEMY_RADIUS);
  let hits = 0;
  for (let i = 0; i < n; i++) {
    const e = enemies.items[grid.found[i]];
    if (e.kind !== "boss" && slam(world, e, damage)) hits++;
  }
  // Too big for the grid query's margin.
  for (const boss of bosses) if (slam(world, boss, damage)) hits++;
  slamCharge(world, hits);
}
