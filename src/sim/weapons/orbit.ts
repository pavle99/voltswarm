import { cooldown, damageEnemy } from '../combat.ts';
import { DT, MAX_BLADES } from '../constants.ts';
import { MAX_ENEMY_RADIUS, touches } from '../enemies.ts';
import type { Enemy, World, WeaponState } from '../types.ts';

const BLADE_RADIUS = 14;
const SPIN = 3.2;

export function orbitStats(level: number) {
  return { damage: 9 + 3 * (level - 1), blades: 2 + Math.floor(level / 2), radius: 92 + 9 * level, rehit: 0.45 };
}

/** Maelstrom: the blades' radius swings by `swing` around `radius`, neighbours in opposite directions. */
export const MAELSTROM = { damage: 32, blades: 6, radius: 145, swing: 85, breathe: 2.6, rehit: 0.35, size: 20 };
/** Grinder: small, very fast blades hugging the ship. They hit hard and often, and destroy enemy shots. */
export const GRINDER = { damage: 26, blades: 6, radius: 58, rehit: 0.15, size: 22, spin: 9 };
/** How far Maelstrom drags what it cuts along its spin. */
const SWEEP = 16;

function hit(world: World, e: Enemy, damage: number, rehit: number, form: WeaponState['evolved']): void {
  e.bladeCd = cooldown(world, rehit);
  const dx = e.x - world.player.x;
  const dy = e.y - world.player.y;
  const d = Math.hypot(dx, dy) || 1;
  // Plain blades push outwards, Maelstrom carries enemies round with it, Grinder holds them in the teeth.
  if (form === 'maelstrom') damageEnemy(world, e, damage, 'orbit', (-dy / d) * SWEEP, (dx / d) * SWEEP);
  else if (form === 'grinder') damageEnemy(world, e, damage, 'orbit');
  else damageEnemy(world, e, damage, 'orbit', (dx / d) * 10, (dy / d) * 10);
}

/** Destroys enemy shots that reach the Grinder's outer edge. */
function blockShots(world: World): void {
  const { shots, player } = world;
  const reach = GRINDER.radius + GRINDER.size;
  for (let i = shots.count - 1; i >= 0; i--) {
    const s = shots.items[i];
    const min = reach + s.radius;
    if ((s.x - player.x) ** 2 + (s.y - player.y) ** 2 >= min * min) continue;
    world.events.push('block', s.x, s.y);
    shots.release(i);
  }
}

/** Blades circling the player, cutting whatever they touch. */
export function updateOrbit(world: World, weapon: WeaponState): void {
  const form = weapon.evolved;
  const maelstrom = form === 'maelstrom';
  const grinder = form === 'grinder';
  const stats = maelstrom ? MAELSTROM : grinder ? GRINDER : orbitStats(weapon.level);
  const size = maelstrom ? MAELSTROM.size : grinder ? GRINDER.size : BLADE_RADIUS;
  const spin = grinder ? GRINDER.spin : SPIN;
  const count = Math.min(MAX_BLADES, stats.blades + world.stats.extraProjectiles);
  const { blades, player, grid, enemies, boss } = world;
  const base = world.time * spin;
  const damage = stats.damage * weapon.boost;

  // A new blade has no previous position, so it must not interpolate from one.
  const before = blades.count;
  while (blades.count < count) blades.acquire();

  for (let i = 0; i < blades.count; i++) {
    const b = blades.items[i];
    b.angle = base + (i / count) * Math.PI * 2;
    b.px = b.x;
    b.py = b.y;
    const radius =
      stats.radius + (maelstrom ? MAELSTROM.swing * Math.sin(world.time * MAELSTROM.breathe + (i % 2) * Math.PI) : 0);
    b.x = player.x + Math.cos(b.angle) * radius;
    b.y = player.y + Math.sin(b.angle) * radius;
    if (i >= before) {
      b.px = b.x;
      b.py = b.y;
    }
    const n = grid.query(b.x, b.y, size + MAX_ENEMY_RADIUS);
    for (let k = 0; k < n; k++) {
      const e = enemies.items[grid.found[k]];
      if (!e.dead && e.bladeCd <= 0 && e.kind !== 'boss' && touches(e, b.x, b.y, size))
        hit(world, e, damage, stats.rehit, form);
    }
    if (boss && !boss.dead && boss.bladeCd <= 0 && touches(boss, b.x, b.y, size))
      hit(world, boss, damage, stats.rehit, form);
  }
  if (grinder) blockShots(world);
  if (weapon.timer <= 0) {
    // The hum, once per turn.
    world.events.push('fire', player.x, player.y, 0, 'orbit');
    weapon.timer = (Math.PI * 2) / spin - DT / 2;
  }
}
