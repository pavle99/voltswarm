import { cooldown, damageEnemy } from '../combat.ts';
import type { World, WeaponState } from '../types.ts';

const LENGTH = 620;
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
    const e = world.enemies.items[i]!;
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
    const e = world.enemies.items[i]!;
    if (e.dead) continue;
    const along = Math.min(LENGTH, Math.max(0, (e.x - x) * dx + (e.y - y) * dy));
    if (Math.hypot(e.x - x - dx * along, e.y - y - dy * along) > e.radius + width) continue;
    damageEnemy(world, e, damage, 'lance', dx * 12, dy * 12);
  }
}

export function updateLance(world: World, weapon: WeaponState): void {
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
