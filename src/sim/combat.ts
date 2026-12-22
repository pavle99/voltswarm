import { DT } from './constants.ts';
import { dropGem } from './gems.ts';
import { maybeDrop } from './pickups.ts';
import type { Enemy, World } from './types.ts';

const HIT_FLASH = 0.09;

/** All player damage goes through here: flash, events, death and drops. */
export function damageEnemy(world: World, e: Enemy, baseDamage: number, knockX = 0, knockY = 0, canCrit = true): void {
  if (e.dead) return;
  // Its own stream, one roll per hit, so crits never shift spawns or offers.
  const crit = canCrit && world.rng.crit.next() < world.stats.critChance;
  const amount = baseDamage * world.stats.damageMul * (world.buffs.surge > 0 ? 2 : 1) * (crit ? world.stats.critMul : 1);
  e.hp -= amount;
  e.flash = HIT_FLASH;
  world.events.push(crit ? 'crit' : 'hit', e.x, e.y, amount, e.kind);
  if (e.kind !== 'boss') {
    // Heavy enemies barely budge.
    const give = e.kind === 'bulwark' ? 0.25 : 1;
    e.x += knockX * give;
    e.y += knockY * give;
  }
  if (e.hp > 0) return;
  e.dead = true;
  world.kills++;
  world.events.push('kill', e.x, e.y, 0, e.kind);
  if (e.xp > 0) dropGem(world, e.x, e.y, e.xp);
  maybeDrop(world, e);
}

/** Run at the end of a tick: the grid stores indexes into the enemy pool. */
export function removeDeadEnemies(world: World): void {
  const { enemies } = world;
  for (let i = enemies.count - 1; i >= 0; i--) if (enemies.items[i]!.dead) enemies.release(i);
}

export function cooldown(world: World, seconds: number): number {
  return Math.max(DT, seconds * world.stats.cooldownMul);
}
