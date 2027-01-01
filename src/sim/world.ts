import { createMiniBoss } from "./bosses/reaver-state.ts";
import {
  ARENA_HALF,
  FIRST_ELITE,
  MAX_BLADES,
  MAX_CHESTS,
  MAX_EMBERS,
  MAX_ENEMIES,
  MAX_GEMS,
  MAX_PICKUPS,
  MAX_RINGS,
  MAX_SHOTS,
  MAX_SITES,
} from "./constants.ts";
import { NO_AFFIX } from "./enemies/affix-info.ts";
import { createSwarm } from "./enemies/swarms.ts";
import { EventQueue } from "./events.ts";
import { createFloor } from "./floor/plates.ts";
import { SpatialGrid } from "./grid.ts";
import { xpForLevel } from "./loot/level-price.ts";
import { defaultLoadout, type Loadout } from "./meta/meta.ts";
import { rulesFor } from "./meta/modifiers.ts";
import type { ModifierPick } from "./meta/rules.ts";
import { applyThreat } from "./meta/threat.ts";
import { createModState } from "./mods/state.ts";
import { createMythicState } from "./mythics/state.ts";
import { createPassiveState } from "./passives/state.ts";
import { Pool } from "./pool.ts";
import { createRng } from "./rng.ts";
import { createSchedule } from "./sites.ts";
import { computeStats } from "./stats.ts";
import { createTerrain } from "./terrain/layout.ts";
import type { Enemy, World } from "./types.ts";
import { createBoonState } from "./upgrades/boon-info.ts";
import { createDrone, MAX_DRONES } from "./weapons/drone-state.ts";
import { createHook, MAX_HOOKS } from "./weapons/hook-state.ts";
import { createMine, MAX_MINES } from "./weapons/mine-state.ts";
import { createRigs } from "./weapons/rigs.ts";

function createEnemy(): Enemy {
  return {
    id: 0,
    kind: "drifter",
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    radius: 0,
    hp: 0,
    maxHp: 0,
    speed: 0,
    damage: 0,
    xp: 0,
    flash: 0,
    phase: "chase",
    phaseT: 0,
    phaseDur: 0,
    dirX: 1,
    dirY: 0,
    bladeCd: 0,
    elite: false,
    haste: 0,
    slow: 0,
    crackedUntil: 0,
    modHits: 0,
    salvageUntil: 0,
    shoveAt: 0,
    echo: 0,
    echoAt: 0,
    echoFrom: "",
    near: 0,
    fight: null,
    dead: false,
    coat: false,
    ...NO_AFFIX,
  };
}

export function createWorld(
  seed: string,
  modifiers: readonly ModifierPick[] = [],
  loadout: Loadout = defaultLoadout(),
): World {
  const rules = rulesFor(modifiers);
  applyThreat(rules, loadout.threat);
  const stats = computeStats({
    loadout,
    rules,
    power: {},
    passives: {},
    mythics: [],
    boons: createBoonState(),
    scars: 0,
  });
  const { maxHp } = stats;
  const swarmRng = createRng(seed, "swarm");
  const siteRng = createRng(seed, "site");
  const miniRng = createRng(seed, "mini");
  return {
    seed,
    daily: null,
    modifiers: [...modifiers],
    rules,
    scars: 0,
    loadout,
    // Every run gets one of each; the Workshop adds more.
    rerolls: 1 + loadout.ranks.reroll,
    banishes: 1 + loadout.ranks.banish,
    locks: 1 + loadout.ranks.lock,
    banished: new Set(),
    mythics: [],
    phoenixSpent: false,
    rebirth: false,
    rebirthSlot: null,
    mythicState: createMythicState(),
    modState: createModState(),
    amplified: {},
    carded: {},
    cached: {},
    boons: createBoonState(),
    blasts: [],
    sparks: [],
    cheated: false,
    buffs: { surge: 0, stasis: 0 },
    pickups: new Pool(MAX_PICKUPS, () => ({ x: 0, y: 0, px: 0, py: 0, kind: "heal" as const, life: 0, dead: false })),
    rng: {
      spawn: createRng(seed, "spawn"),
      offer: createRng(seed, "offer"),
      boss: createRng(seed, "boss"),
      supply: createRng(seed, "supply"),
      drop: createRng(seed, "drop"),
      gem: createRng(seed, "gem"),
      rarity: createRng(seed, "rarity"),
      crit: createRng(seed, "crit"),
      mythic: createRng(seed, "mythic"),
      elite: createRng(seed, "elite"),
      affix: createRng(seed, "affix"),
      chest: createRng(seed, "chest"),
      swarm: swarmRng,
      site: siteRng,
      mods: createRng(seed, "mods"),
      mini: miniRng,
      boons: createRng(seed, "boons"),
      picks: createRng(seed, "picks"),
    },
    miniBoss: createMiniBoss(miniRng, rules.bossAt),
    sites: new Pool(MAX_SITES, () => ({
      kind: "zone" as const,
      x: 0,
      y: 0,
      radius: 0,
      progress: 0,
      need: 0,
      life: 0,
      timer: 0,
      budget: 0,
      mythic: null,
      dead: false,
    })),
    siteSchedule: createSchedule(siteRng, rules.bossAt),
    swarm: createSwarm(swarmRng, rules.bossAt),
    tick: 0,
    time: 0,
    status: "playing",
    endless: null,
    player: {
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      radius: 14,
      hp: maxHp,
      maxHp,
      shield: 0,
      level: 1,
      xp: 0,
      xpToNext: xpForLevel(1),
      invuln: 0,
      faceX: 1,
      faceY: 0,
    },
    dash: { cooldown: 0, ticks: 0, vx: 0, vy: 0, landed: false },
    trait: { charge: 0, sweeping: false, zapped: [], bossRearm: 0 },
    decoys: [],
    passiveState: createPassiveState(),
    stats,
    weapons: [{ id: loadout.weapon, level: 1, boost: 1, timer: 0.5 }],
    passives: {},
    power: {},
    history: {},
    enemies: new Pool(MAX_ENEMIES, createEnemy),
    shots: new Pool(MAX_SHOTS, () => ({
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      vx: 0,
      vy: 0,
      radius: 0,
      damage: 0,
      life: 0,
      near: 0 as const,
      dead: false,
    })),
    gems: new Pool(MAX_GEMS, () => ({
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      value: 0,
      multiplier: 1,
      pulled: false,
      speed: 0,
      dead: false,
    })),
    rings: new Pool(MAX_RINGS, () => ({
      x: 0,
      y: 0,
      radius: 0,
      prevRadius: 0,
      maxRadius: 0,
      speed: 0,
      damage: 0,
      id: 0,
      hits: new Set<number>(),
      undertow: false,
      returning: false,
      dead: false,
    })),
    blades: new Pool(MAX_BLADES, () => ({ x: 0, y: 0, px: 0, py: 0, angle: 0 })),
    embers: new Pool(MAX_EMBERS, () => ({ x: 0, y: 0, fromX: 0, fromY: 0, width: 0, life: 0, full: 0 })),
    mines: new Pool(MAX_MINES, createMine),
    drones: new Pool(MAX_DRONES, createDrone),
    hooks: new Pool(MAX_HOOKS, createHook),
    grid: new SpatialGrid(ARENA_HALF, 40, MAX_ENEMIES),
    events: new EventQueue(),
    offers: [],
    held: [],
    pendingLevels: 0,
    pendingMods: 0,
    queue: { hold: false, pick: false, opening: false, shelved: false, keptLevel: false, banked: 0, counted: 0 },
    given: {},
    picked: { total: 0, last: [] },
    readyMods: [],
    rigs: createRigs(),
    chests: new Pool(MAX_CHESTS, () => ({ x: 0, y: 0, px: 0, py: 0, rich: false, size: 1, dead: false })),
    pendingChests: 0,
    chestSizes: [],
    reward: [],
    nextElite: FIRST_ELITE,
    eliteBlasts: [],
    kills: 0,
    eliteKills: 0,
    chestsOpened: 0,
    damageBy: {},
    bosses: [],
    floor: createFloor(loadout.stage),
    terrain: createTerrain(seed, loadout.stage),
    bossSpawned: false,
    spawnBudget: 0,
    nextId: 1,
    hits: [],
    godMode: false,
  };
}
