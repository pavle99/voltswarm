/** The player's numbers: base values, then ship, Workshop ranks and passives. */
import { SHIPS, type Loadout } from './meta.ts';
import type { PassiveId, Rules, Stats, World } from './types.ts';

export const BASE_STATS: Readonly<Stats> = {
  moveSpeed: 220,
  maxHp: 100,
  pickupRadius: 80,
  cooldownMul: 1,
  damageMul: 1,
  extraProjectiles: 0,
};

/** Applied on top of any HP gained, so ship, Hull and Fragile scale it alike. */
export function hpMultiplier(loadout: Loadout, rules: Rules): number {
  return (1 + 0.05 * loadout.ranks.hull) * SHIPS[loadout.ship].hp * rules.playerHp;
}

export function computeStats(world: Pick<World, 'loadout' | 'rules' | 'power' | 'passives'>): Stats {
  const { loadout, rules } = world;
  const { ranks } = loadout;
  const power = (id: PassiveId) => world.power[id] ?? 0;
  return {
    moveSpeed: BASE_STATS.moveSpeed * SHIPS[loadout.ship].speed * (1 + 0.02 * ranks.drive) * (1 + 0.08 * power('thrusters')),
    maxHp: Math.round((BASE_STATS.maxHp + 20 * power('plating')) * hpMultiplier(loadout, rules)),
    pickupRadius: BASE_STATS.pickupRadius * (1 + 0.1 * ranks.collector) * (1 + 0.4 * power('magnet')),
    cooldownMul: BASE_STATS.cooldownMul * 0.92 ** power('capacitor'),
    damageMul: BASE_STATS.damageMul * (1 + 0.03 * ranks.coils) * (1 + 0.12 * power('overcharge')),
    extraProjectiles: world.passives.splitter ?? 0,
  };
}
