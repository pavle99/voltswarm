import { DT } from './constants.ts';
import { dropChest } from './elites.ts';
import { splitCluster } from './foes.ts';
import { dropGem } from './gems.ts';
import { guardHit } from './guard.ts';
import { CHAIN_RADIUS, CHAIN_SHARE, SPARK_SHARE } from './mythics.ts';
import { maybeDrop } from './pickups.ts';
import type { DamageSource, Enemy, World } from './types.ts';

const HIT_FLASH = 0.09;

/** All player damage goes through here: flash, events, death and drops. */
export function damageEnemy(
  world: World,
  e: Enemy,
  baseDamage: number,
  source: DamageSource,
  knockX = 0,
  knockY = 0,
  canCrit = true,
): void {
  if (e.dead) return;
  // Its own stream, one roll per hit, so crits never shift spawns or offers.
  const crit = canCrit && world.rng.crit.next() < world.stats.critChance;
  let amount = baseDamage * world.stats.damageMul * (world.buffs.surge > 0 ? 2 : 1) * (crit ? world.stats.critMul : 1);
  if (e.kind === 'boss') {
    amount = guardHit(world, e, amount, source);
    if (amount <= 0) return;
  }
  // Overkill doesn't count.
  world.damageBy[source] = (world.damageBy[source] ?? 0) + Math.min(amount, Math.max(e.hp, 0));
  e.hp -= amount;
  if (crit && world.mythics.includes('conductor'))
    world.sparks.push({ x: e.x, y: e.y, damage: baseDamage * SPARK_SHARE, from: e.id });
  e.flash = HIT_FLASH;
  world.events.push(crit ? 'crit' : 'hit', e.x, e.y, amount, e.kind);
  if (e.kind !== 'boss') {
    // Heavy enemies barely budge.
    const give = e.elite
      ? 0.15
      : e.kind === 'bulwark'
        ? 0.25
        : e.kind === 'cluster' || e.kind === 'herald' || e.kind === 'siphon'
          ? 0.5
          : 1;
    e.x += knockX * give;
    e.y += knockY * give;
  }
  if (e.hp > 0) return;
  e.dead = true;
  world.kills++;
  if (e.kind !== 'boss' && world.mythics.includes('chain')) {
    world.blasts.push({ x: e.x, y: e.y, radius: CHAIN_RADIUS, damage: e.maxHp * CHAIN_SHARE, source: 'chain' });
  }
  world.events.push('kill', e.x, e.y, 0, e.kind);
  if (e.xp > 0) dropGem(world, e.x, e.y, e.xp);
  maybeDrop(world, e);
  if (e.elite) {
    world.eliteKills++;
    dropChest(world, e.x, e.y);
  }
}

/** Run at the end of a tick: the grid stores indexes into the enemy pool. */
export function removeDeadEnemies(world: World): void {
  const { enemies } = world;
  for (let i = enemies.count - 1; i >= 0; i--) {
    const e = enemies.items[i];
    if (!e.dead) continue;
    const { kind, x, y } = e;
    enemies.release(i);
    // Split only now: the shards go to the end of the pool, so no weapon or grid query sees them mid-tick.
    if (kind === 'cluster') splitCluster(world, x, y);
  }
}

export function cooldown(world: World, seconds: number): number {
  return Math.max(DT, seconds * world.stats.cooldownMul);
}
