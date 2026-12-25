import { cooldown, damageEnemy } from '../combat.ts';
import { DT } from '../constants.ts';
import type { World, WeaponState } from '../types.ts';

export const LENGTH = 620;
/** Angle between the extra beams Splitter adds. */
const FAN = 0.4;

export function lanceStats(level: number) {
  return { damage: 34 + 16 * (level - 1), width: 14 + 3 * level, cooldown: 2.4 - 0.18 * (level - 1) };
}

/** Direction of the closest enemy in reach, or null. */
function aim(world: World): number | null {
  const { x, y } = world.player;
  let best = LENGTH * LENGTH;
  let angle: number | null = null;
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (e.dead) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < best) {
      best = d;
      angle = Math.atan2(e.y - y, e.x - x);
    }
  }
  return angle;
}

/** A straight beam that goes through everything on its line. */
function fire(world: World, angle: number, damage: number, width: number): void {
  const { x, y } = world.player;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  world.events.push('beam', x, y, width, 'lance', x + dx * LENGTH, y + dy * LENGTH);
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (e.dead) continue;
    const along = Math.min(LENGTH, Math.max(0, (e.x - x) * dx + (e.y - y) * dy));
    if (Math.hypot(e.x - x - dx * along, e.y - y - dy * along) > e.radius + width) continue;
    damageEnemy(world, e, damage, 'lance', dx * 12, dy * 12);
  }
}

/** Daybreak: one full turn takes `ticks`; the cooldown runs from the start of a sweep. */
export const DAYBREAK = { damage: 90, width: 22, cooldown: 1.9, ticks: 48 };
/** Radians the beam turns per tick. */
export const DAYBREAK_TURN = (Math.PI * 2) / DAYBREAK.ticks;

/**
 * A beam turning around the player, striking each enemy as it passes over its centre.
 * Splitter adds evenly spaced beams, each weaker so the total grows gently.
 */
function sweep(world: World, weapon: WeaponState): void {
  if (!weapon.sweep) {
    if (weapon.timer > 0) return;
    const angle = aim(world);
    if (angle === null) {
      weapon.timer = 0.1;
      return;
    }
    weapon.sweep = DAYBREAK.ticks;
    // Just behind the nearest enemy, so it is struck first.
    weapon.sweepAngle = angle - DAYBREAK_TURN / 2;
    weapon.timer = Math.max(cooldown(world, DAYBREAK.cooldown), DAYBREAK.ticks * DT);
    world.events.push('fire', world.player.x, world.player.y, 0, 'lance');
  }
  const { x, y } = world.player;
  const from = weapon.sweepAngle!;
  const beams = 1 + world.stats.extraProjectiles;
  const spacing = (Math.PI * 2) / beams;
  const damage = (DAYBREAK.damage * weapon.boost) / Math.sqrt(beams);
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (e.dead) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const d = Math.hypot(dx, dy);
    if (d > LENGTH + e.radius) continue;
    // How far past the last beam behind it this enemy is.
    const past = (((Math.atan2(dy, dx) - from) % spacing) + spacing) % spacing;
    if (past >= DAYBREAK_TURN) continue;
    const k = d > 0 ? 8 / d : 0;
    damageEnemy(world, e, damage, 'lance', dx * k, dy * k);
  }
  weapon.sweepAngle = from + DAYBREAK_TURN;
  weapon.sweep--;
}

export function updateLance(world: World, weapon: WeaponState): void {
  if (weapon.evolved === 'daybreak') return sweep(world, weapon);
  if (weapon.timer > 0) return;
  const stats = lanceStats(weapon.level);
  const angle = aim(world);
  if (angle === null) {
    weapon.timer = 0.1;
    return;
  }
  const beams = 1 + world.stats.extraProjectiles;
  // Alternate either side of the aimed beam: 0, +1, -1, +2.
  for (let i = 0; i < beams; i++) {
    const side = i % 2 === 1 ? (i + 1) / 2 : -i / 2;
    fire(world, angle + side * FAN, stats.damage * weapon.boost, stats.width);
  }
  world.events.push('fire', world.player.x, world.player.y, 0, 'lance');
  weapon.timer = cooldown(world, stats.cooldown);
}
