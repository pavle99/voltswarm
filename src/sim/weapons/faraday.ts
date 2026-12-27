/**
 * Faraday Cage, arc's third form: a ring of lightning around the ship. Everything inside is struck
 * again and again, and enemy shots that reach it burn up. Nothing outside it can be hurt.
 */
import { cooldown, damageEnemy } from "../combat.ts";
import { anchored, touches } from "../enemies/enemy-core.ts";
import { eachNear } from "../near.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { ground } from "./arc-grounding.ts";

export const FARADAY = { damage: 70, radius: 160, cooldown: 0.3, perExtra: 14, bolts: 14 };

/** Splitter and Twin Core widen the cage. */
export const cageRadius = (world: World): number => FARADAY.radius + FARADAY.perExtra * world.stats.extraProjectiles;

function burnShots(world: World, radius: number): void {
  const { shots, player } = world;
  for (let i = shots.count - 1; i >= 0; i--) {
    const s = shots.items[i];
    const min = radius + s.radius;
    if ((s.x - player.x) ** 2 + (s.y - player.y) ** 2 >= min * min) continue;
    world.events.push("block", s.x, s.y);
    shots.release(i);
  }
}

/** A bolt from the cage's wall to the enemy, for the look of it. */
function drawBolt(world: World, e: Enemy, radius: number): void {
  const { x, y } = world.player;
  const angle = Math.atan2(e.y - y, e.x - x);
  world.events.push("arc", x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, 0, "faraday", e.x, e.y);
}

/** Strikes everything in the cage. Grounding takes the one the charge reaches last: the farthest out. */
function discharge(world: World, weapon: WeaponState, radius: number): number {
  const { x, y } = world.player;
  const damage = FARADAY.damage * weapon.boost;
  let struck = 0;
  let last: Enemy | null = null;
  let farthest = -1;
  eachNear(world, x, y, radius, (e) => {
    if (e.dead || !touches(e, x, y, radius)) return;
    if (struck === 0) {
      world.events.push("fire", x, y, radius, "faraday");
      world.events.push("fire", e.x, e.y, 0, "faradayhit");
    }
    if (struck++ < FARADAY.bolts) drawBolt(world, e, radius);
    damageEnemy(world, e, damage, "arc");
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (!e.dead && !anchored(e) && d > farthest) [last, farthest] = [e, d];
  });
  ground(world, weapon, last);
  return struck;
}

export function updateFaraday(world: World, weapon: WeaponState): void {
  const radius = cageRadius(world);
  burnShots(world, radius);
  if (weapon.timer > 0) return;
  // Nothing inside: strike as soon as something steps in.
  weapon.timer = discharge(world, weapon, radius) > 0 ? cooldown(world, FARADAY.cooldown) : 0.05;
}
