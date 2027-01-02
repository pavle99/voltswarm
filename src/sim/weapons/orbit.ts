import { cooldown, damageEnemy } from "../combat.ts";
import { DT, MAX_BLADES } from "../constants.ts";
import { MAX_ENEMY_RADIUS, touches } from "../enemies/enemy-core.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { updateBoomerang } from "./boomerang.ts";
import { parry, spark } from "./orbit-parry.ts";

const BLADE_RADIUS = 14;
const SPIN = 3.2;
/** How far a plain blade throws what it cuts outwards. */
const PUSH = 20;

export function orbitStats(level: number) {
  return { damage: 28 + 12 * (level - 1), blades: 3 + Math.floor(level / 2), radius: 100 + 14 * level, rehit: 0.4 };
}

/** Maelstrom: the blades' radius swings by `swing` around `radius`, neighbours in opposite directions. */
export const MAELSTROM = { damage: 68, blades: 6, radius: 160, swing: 95, breathe: 2.6, rehit: 0.35, size: 28 };
/** Grinder: small, very fast blades hugging the ship. They hit hard and often, and destroy enemy shots. */
export const GRINDER = { damage: 80, blades: 7, radius: 72, rehit: 0.15, size: 32, spin: 9 };
/** How far Maelstrom drags what it cuts along its spin. */
const SWEEP = 16;

function hit(world: World, e: Enemy, damage: number, rehit: number, form: WeaponState["evolved"]): void {
  e.bladeCd = cooldown(world, rehit);
  const dx = e.x - world.player.x;
  const dy = e.y - world.player.y;
  const d = Math.hypot(dx, dy) || 1;
  // Plain blades push outwards, Maelstrom carries enemies round with it, Grinder holds them in the teeth.
  if (form === "maelstrom") damageEnemy(world, e, damage, "orbit", (-dy / d) * SWEEP, (dx / d) * SWEEP);
  else if (form === "grinder") damageEnemy(world, e, damage, "orbit");
  else damageEnemy(world, e, damage, "orbit", (dx / d) * PUSH, (dy / d) * PUSH);
}

/** Destroys enemy shots that reach the Grinder's outer edge. */
function blockShots(world: World, weapon: WeaponState, damage: number): void {
  const { shots, player } = world;
  const reach = GRINDER.radius + GRINDER.size;
  for (let i = shots.count - 1; i >= 0; i--) {
    const s = shots.items[i];
    const { x, y } = s;
    const min = reach + s.radius;
    if ((s.x - player.x) ** 2 + (s.y - player.y) ** 2 >= min * min) continue;
    world.events.push("block", x, y);
    shots.release(i);
    spark(world, weapon, x, y, damage);
  }
}

function formStats(form: WeaponState["evolved"], level: number) {
  if (form === "maelstrom") return MAELSTROM;
  return form === "grinder" ? GRINDER : orbitStats(level);
}

function bladeSize(form: WeaponState["evolved"]): number {
  if (form === "maelstrom") return MAELSTROM.size;
  return form === "grinder" ? GRINDER.size : BLADE_RADIUS;
}

/** How far Maelstrom's blade `i` is from `radius` right now. */
function breathe(world: World, form: WeaponState["evolved"], i: number): number {
  return form === "maelstrom" ? MAELSTROM.swing * Math.sin(world.time * MAELSTROM.breathe + (i % 2) * Math.PI) : 0;
}

/** Whether a blade at (x, y) touches this enemy and may hit it again. */
function cuts(e: Enemy, x: number, y: number, size: number): boolean {
  return !e.dead && e.bladeCd <= 0 && touches(e, x, y, size);
}

/** Hits every enemy the blade at (x, y) touches and may hit again. */
function cut(
  world: World,
  x: number,
  y: number,
  size: number,
  damage: number,
  rehit: number,
  form: WeaponState["evolved"],
): void {
  const { grid, enemies, bosses } = world;
  const n = grid.query(x, y, size + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.kind !== "boss" && cuts(e, x, y, size)) hit(world, e, damage, rehit, form);
  }
  for (const boss of bosses) if (cuts(boss, x, y, size)) hit(world, boss, damage, rehit, form);
}

/** Blades circling the player, cutting whatever they touch. */
export function updateOrbit(world: World, weapon: WeaponState): void {
  if (weapon.evolved === "boomerang") return updateBoomerang(world, weapon);
  const form = weapon.evolved;
  const grinder = form === "grinder";
  const stats = formStats(form, weapon.level);
  const size = bladeSize(form);
  const spin = grinder ? GRINDER.spin : SPIN;
  const count = Math.min(MAX_BLADES, stats.blades + world.stats.extraProjectiles);
  const { blades, player } = world;
  const base = world.time * spin;
  const damage = stats.damage * weapon.boost;

  // A new blade has no previous position, so it must not interpolate from one.
  const before = blades.count;
  // Twin Core can be swapped away, and its blades with it.
  blades.count = Math.min(before, count);
  while (blades.count < count) blades.acquire();

  for (let i = 0; i < blades.count; i++) {
    const b = blades.items[i];
    b.angle = base + (i / count) * Math.PI * 2;
    b.px = b.x;
    b.py = b.y;
    const radius = stats.radius + breathe(world, form, i);
    b.x = player.x + Math.cos(b.angle) * radius;
    b.y = player.y + Math.sin(b.angle) * radius;
    if (i >= before) {
      b.px = b.x;
      b.py = b.y;
    }
    cut(world, b.x, b.y, size, damage, stats.rehit, form);
  }
  if (grinder) blockShots(world, weapon, damage);
  else parry(world, weapon, size, damage);
  if (weapon.timer <= 0) {
    // The hum, once per turn.
    world.events.push("fire", player.x, player.y, 0, "orbit");
    weapon.timer = (Math.PI * 2) / spin - DT / 2;
  }
}
