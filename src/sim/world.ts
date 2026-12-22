import { ARENA_HALF, MAX_BLADES, MAX_ENEMIES, MAX_GEMS, MAX_PICKUPS, MAX_RINGS, MAX_SHOTS } from './constants.ts';
import { EventQueue } from './events.ts';
import { SpatialGrid } from './grid.ts';
import { rulesFor } from './modifiers.ts';
import { Pool } from './pool.ts';
import { createRng } from './rng.ts';
import type { Enemy, ModifierId, Stats, World } from './types.ts';

export const BASE_STATS: Readonly<Stats> = {
  moveSpeed: 220,
  maxHp: 100,
  pickupRadius: 80,
  cooldownMul: 1,
  damageMul: 1,
  extraProjectiles: 0,
};

export function xpForLevel(level: number): number {
  return Math.floor(5 + (level - 1) * 5 + (level - 1) ** 2 * 0.5);
}

function createEnemy(): Enemy {
  return {
    id: 0, kind: 'drifter', x: 0, y: 0, px: 0, py: 0, radius: 0, hp: 0, maxHp: 0, speed: 0, damage: 0, xp: 0,
    flash: 0, phase: 'chase', phaseT: 0, phaseDur: 0, dirX: 1, dirY: 0, bladeCd: 0, dead: false,
  };
}

export function createWorld(seed: string, modifiers: readonly ModifierId[] = []): World {
  const rules = rulesFor(modifiers);
  const maxHp = Math.round(BASE_STATS.maxHp * rules.playerHp);
  return {
    seed,
    modifiers: [...modifiers],
    rules,
    buffs: { surge: 0, stasis: 0 },
    pickups: new Pool(MAX_PICKUPS, () => ({ x: 0, y: 0, px: 0, py: 0, kind: 'heal' as const, life: 0, dead: false })),
    rng: { spawn: createRng(seed, 'spawn'), offer: createRng(seed, 'offer'), boss: createRng(seed, 'boss'), supply: createRng(seed, 'supply'), drop: createRng(seed, 'drop'), rarity: createRng(seed, 'rarity') },
    tick: 0,
    time: 0,
    status: 'playing',
    player: {
      x: 0, y: 0, px: 0, py: 0, radius: 14, hp: maxHp, maxHp,
      level: 1, xp: 0, xpToNext: xpForLevel(1), invuln: 0, faceX: 1, faceY: 0,
    },
    stats: { ...BASE_STATS, maxHp },
    weapons: [{ id: 'arc', level: 1, boost: 1, timer: 0.5 }],
    passives: {},
    power: {},
    enemies: new Pool(MAX_ENEMIES, createEnemy),
    shots: new Pool(MAX_SHOTS, () => ({ x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, radius: 0, damage: 0, life: 0, dead: false })),
    gems: new Pool(MAX_GEMS, () => ({ x: 0, y: 0, px: 0, py: 0, value: 0, pulled: false, speed: 0, dead: false })),
    rings: new Pool(MAX_RINGS, () => ({ x: 0, y: 0, radius: 0, prevRadius: 0, maxRadius: 0, speed: 0, damage: 0, id: 0, hits: new Set<number>(), dead: false })),
    blades: new Pool(MAX_BLADES, () => ({ x: 0, y: 0, px: 0, py: 0, angle: 0 })),
    grid: new SpatialGrid(ARENA_HALF, 40, MAX_ENEMIES),
    events: new EventQueue(),
    offers: [],
    pendingLevels: 0,
    kills: 0,
    boss: null,
    bossSpawned: false,
    bossNova: false,
    spawnBudget: 0,
    nextId: 1,
    godMode: false,
  };
}
