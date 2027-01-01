/** Mirage's decoys: leaving one, exploding it, and the one its trait throws off by itself. */
import { clampToArena } from "../arena.ts";
import { damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import { strength } from "../mythics/strength.ts";
import { pushOut } from "../terrain/cover.ts";
import type { Enemy, World } from "../types.ts";
import type { Decoy } from "./lure.ts";
import { AFTERIMAGE, DECOY, TURN } from "./tuning.ts";

/** When the last enemy has turned back and a decoy can be forgotten. */
const GONE = -(TURN.seconds + TURN.stagger * TURN.steps);

export function placeDecoy(world: World, x: number, y: number): void {
  const { faceX, faceY } = world.player;
  world.decoys.push({ x, y, faceX, faceY, left: DECOY.life });
  world.events.push("decoy", x, y);
}

/** Which way the press is worst: the sum of the ways to the enemies close by, or behind the ship. */
function thickest({ player, enemies }: World): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const d = Math.hypot(dx, dy);
    if (e.dead || d === 0 || d > AFTERIMAGE.look) continue;
    x += dx / d;
    y += dy / d;
  }
  const length = Math.hypot(x, y);
  return length > 1e-6 ? { x: x / length, y: y / length } : { x: -player.faceX, y: -player.faceY };
}

/** Mirage's trait, on a hit that cost health. The ship may be standing still, so the decoy flies off it. */
export function shedAfterimage(world: World): void {
  const { trait, player } = world;
  if (world.loadout.ship !== "mirage" || trait.charge < 1) return;
  trait.charge = 0;
  const way = thickest(world);
  const at = {
    x: clampToArena(player.x + way.x * AFTERIMAGE.distance, player.radius),
    y: clampToArena(player.y + way.y * AFTERIMAGE.distance, player.radius),
  };
  pushOut(world.terrain, at, player.radius);
  placeDecoy(world, at.x, at.y);
}

function strike(world: World, decoy: Decoy, e: Enemy, damage: number): void {
  const dx = e.x - decoy.x;
  const dy = e.y - decoy.y;
  const dist = Math.hypot(dx, dy);
  if (e.dead || dist > DECOY.radius + e.radius) return;
  const push = dist > 0 ? DECOY.knockback / dist : 0;
  damageEnemy(world, e, damage, "decoy", dx * push, dy * push);
}

function explode(world: World, decoy: Decoy): void {
  const { grid, enemies, bosses } = world;
  world.events.push("decoyBurst", decoy.x, decoy.y, DECOY.radius);
  const damage = DECOY.damage * strength(world);
  const n = grid.query(decoy.x, decoy.y, DECOY.radius + MAX_ENEMY_RADIUS);
  // A hit can run queries of its own, which would overwrite what this one found.
  const found = Array.from(grid.found.subarray(0, n));
  for (const i of found) {
    const e = enemies.items[i];
    if (e.kind !== "boss") strike(world, decoy, e, damage);
  }
  // Too big for the grid query's margin.
  for (const boss of bosses) strike(world, decoy, boss, damage);
}

/** Runs the decoys down. Needs this tick's enemy grid. */
export function updateDecoys(world: World): void {
  const { decoys } = world;
  if (decoys.length === 0) return;
  for (const decoy of decoys) {
    const standing = decoy.left > 0;
    decoy.left -= DT;
    if (standing && decoy.left <= 0) explode(world, decoy);
  }
  world.decoys = decoys.filter((decoy) => decoy.left > GONE);
}
