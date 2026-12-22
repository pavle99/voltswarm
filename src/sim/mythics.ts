/** Mythic upgrades: one of each per run, and each changes how the run plays. */
import { damageEnemy } from './combat.ts';
import type { MythicId, World } from './types.ts';

export const MYTHIC_INFO: Record<MythicId, { name: string; description: string }> = {
  chain: { name: 'Chain Reaction', description: 'Destroyed enemies explode, and those kills explode too.' },
  conductor: { name: 'Conductor', description: 'Critical hits arc lightning to two more enemies.' },
  phoenix: { name: 'Phoenix Core', description: 'Once, rise from destruction at full HP and blast the swarm.' },
  twin: { name: 'Twin Core', description: 'Two more Arc jumps, Orbit blades, Pulse rings and Lance beams.' },
  reactor: { name: 'Glass Reactor', description: '2.5× damage, but half your max HP.' },
};

export const MYTHIC_IDS = Object.keys(MYTHIC_INFO) as MythicId[];

/** Chance per dealt card, and the level from which one can turn up. */
export const MYTHIC_CHANCE = 0.012;
export const MYTHIC_MIN_LEVEL = 5;

/** A chain explosion does this share of the dead enemy's max HP. */
export const CHAIN_SHARE = 0.4;
export const CHAIN_RADIUS = 75;
/** A conducted arc does this share of the hit's base damage. */
export const SPARK_SHARE = 0.6;
const SPARK_RANGE = 170;
const SPARK_TARGETS = 2;
const PHOENIX_RADIUS = 420;
const PHOENIX_DAMAGE = 400;

/** Saves the player from a killing blow, once. The blast follows at the end of the tick. */
export function tryRevive(world: World): boolean {
  if (world.phoenixSpent || !world.mythics.includes('phoenix')) return false;
  const p = world.player;
  world.phoenixSpent = true;
  p.hp = p.maxHp;
  p.invuln = 2.5;
  world.blasts.push({ x: p.x, y: p.y, radius: PHOENIX_RADIUS, damage: PHOENIX_DAMAGE, source: 'phoenix' });
  world.events.push('revive', p.x, p.y);
  return true;
}

/**
 * Lands the explosions and arcs queued this tick. They wait until now because hits happen
 * while a weapon is still walking the grid's query results, which a new query would overwrite.
 */
export function updateMythics(world: World): void {
  const { blasts, sparks, grid, enemies, boss } = world;
  // Both lists can grow while being walked; each enemy dies only once, so it ends.
  for (let i = 0; i < blasts.length; i++) {
    const b = blasts[i]!;
    world.events.push('blast', b.x, b.y, b.radius);
    const n = grid.query(b.x, b.y, b.radius);
    for (let k = 0; k < n; k++) {
      const e = enemies.items[grid.found[k]!]!;
      if (e.kind !== 'boss' && !e.dead && Math.hypot(e.x - b.x, e.y - b.y) <= b.radius + e.radius) {
        damageEnemy(world, e, b.damage, b.source, 0, 0, false);
      }
    }
    if (boss && !boss.dead && Math.hypot(boss.x - b.x, boss.y - b.y) <= b.radius + boss.radius) {
      damageEnemy(world, boss, b.damage, b.source, 0, 0, false);
    }
  }
  blasts.length = 0;

  for (const s of sparks) {
    const n = grid.query(s.x, s.y, SPARK_RANGE);
    let left = SPARK_TARGETS;
    for (let k = 0; k < n && left > 0; k++) {
      const e = enemies.items[grid.found[k]!]!;
      if (e.dead || e.id === s.from || Math.hypot(e.x - s.x, e.y - s.y) > SPARK_RANGE) continue;
      left--;
      world.events.push('arc', s.x, s.y, 0, 'arc', e.x, e.y);
      damageEnemy(world, e, s.damage, 'conductor', 0, 0, false);
    }
  }
  sparks.length = 0;
}
