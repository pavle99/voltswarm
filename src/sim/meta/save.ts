/**
 * A run in progress as plain data, so it can be stored and resumed exactly.
 * The grid and event queue are left out: the next tick rebuilds them.
 */
import { bossOf, enterFight } from "../bosses/fight.ts";
import type { BossGuard } from "../bosses/guard.ts";
import { SHRINE_SLOT } from "../constants.ts";
import { dropUnfitMods } from "../mods/choice.ts";
import type { Pool } from "../pool.ts";
import { computeStats } from "../stats.ts";
import { emptyTerrain } from "../terrain/terrain-state.ts";
import type { Boss, World } from "../types.ts";
import { MYTHIC_LEVELS } from "../upgrades/mythic-offer.ts";
import { createWorld } from "../world.ts";

/** Bump whenever World changes shape: older saves are then dropped. */
const VERSION = 9;

const POOLS = [
  "pickups",
  "enemies",
  "shots",
  "gems",
  "rings",
  "blades",
  "chests",
  "sites",
  "embers",
  "mines",
  "drones",
  "hooks",
] as const;
const STREAMS = [
  "spawn",
  "offer",
  "boss",
  "supply",
  "drop",
  "rarity",
  "crit",
  "mythic",
  "elite",
  "chest",
  "swarm",
  "site",
  "mods",
  "mini",
  "boons",
  "affix",
  "gem",
  "picks",
] as const;

/** Up to 0.18.1 a run had one boss at most, and the world kept its side of the fight. */
interface OneBoss {
  boss?: number;
  plain: { guard?: BossGuard; bossNova?: boolean };
}

/** Puts the bosses back on the list, from either kind of save. */
function restoreBosses(world: World, { bosses, boss = -1, plain }: SavedRun & OneBoss): void {
  const { items } = world.enemies;
  const old = world as World & OneBoss["plain"];
  delete old.guard;
  delete old.bossNova;
  if (bosses) world.bosses = bosses.map((at) => items[at] as Boss);
  else if (boss >= 0) {
    const { fight } = enterFight(world, items[boss], bossOf(world.loadout));
    Object.assign(fight, { guard: { ...fight.guard, ...plain.guard }, second: plain.bossNova });
  }
}

/**
 * Up to 0.18.1 a run listed its Mythics without slots. Once it has more than its levels have brought so far, a
 * shrine took part: the last of them gets the shrine's slot, like the last of four. A Phoenix whose successor
 * isn't chosen yet counts too, and the shrine's slot is its own only when nothing else can be in it.
 */
function placeMythics(world: World): void {
  const owned = world.mythics;
  const reached = world.player.level - world.pendingLevels;
  const brought = MYTHIC_LEVELS.filter((level) => level <= reached).length;
  const fromShrine = owned.length + (world.rebirth ? 1 : 0) > brought;
  const last = fromShrine ? owned.pop() : undefined;
  if (world.rebirth) world.rebirthSlot = fromShrine && !last ? SHRINE_SLOT : owned.length;
  if (!last) return;
  while (owned.length < SHRINE_SLOT) owned.push(null);
  owned.push(last);
}

/** The shape serializeRun writes. */
interface SavedRun {
  version: number;
  plain: Pick<World, "seed" | "modifiers" | "loadout"> & Partial<Pick<World, "rebirthSlot">>;
  banished: Parameters<World["banished"]["add"]>[0][];
  /** Where the bosses are in the pool of enemies. */
  bosses: number[];
  rng: number[];
  pools: object[][];
}

export function serializeRun(world: World): string {
  const {
    rng,
    rules,
    stats,
    grid,
    events,
    pickups,
    enemies,
    shots,
    gems,
    rings,
    blades,
    chests,
    sites,
    embers,
    mines,
    drones,
    hooks,
    banished,
    bosses,
    ...plain
  } = world;
  const pools = { pickups, enemies, shots, gems, rings, blades, chests, sites, embers, mines, drones, hooks };
  return JSON.stringify(
    {
      version: VERSION,
      plain,
      banished: [...banished],
      bosses: bosses.map((b) => enemies.items.indexOf(b)),
      rng: STREAMS.map((name) => rng[name].state),
      pools: POOLS.map((name) => pools[name].items.slice(0, pools[name].count)),
    },
    // Rings remember whom they hit in a Set.
    (_, value: unknown) => (value instanceof Set ? [...value] : value),
  );
}

/** The saved run, or null if the text isn't one this version can resume. */
export function restoreRun(text: string): World | null {
  try {
    const data = JSON.parse(text) as (SavedRun & OneBoss) | null;
    if (data?.version !== VERSION) return null;
    const { plain } = data;
    const world = createWorld(plain.seed, plain.modifiers, plain.loadout);
    // A run saved before the map had anything on it goes on without: a chest could lie where cover would be.
    const { queue, modState, player } = world;
    Object.assign(world, { terrain: emptyTerrain() }, plain);
    // A save from before one of these was kept goes on with it empty.
    world.queue = { ...queue, ...world.queue };
    world.modState = { ...modState, ...world.modState };
    world.player = { ...player, ...world.player };
    // A stream added since the save was made keeps its starting state.
    STREAMS.forEach((name, i) => {
      if (data.rng[i] !== undefined) world.rng[name].state = data.rng[i];
    });
    POOLS.forEach((name, i) => {
      const pool = world[name] as Pool<object>;
      // A pool added since the save was made starts empty.
      const saved = data.pools[i] ?? [];
      saved.forEach((item, at) => Object.assign(pool.items[at], item));
      pool.count = saved.length;
    });
    for (let i = 0; i < world.rings.count; i++) {
      const ring = world.rings.items[i];
      ring.hits = new Set(ring.hits);
    }
    world.banished = new Set(data.banished);
    restoreBosses(world, data);
    if (plain.rebirthSlot === undefined) placeMythics(world);
    world.stats = computeStats(world);
    // A run saved while more mods waited than the weapons can take.
    if (world.queue.hold) dropUnfitMods(world);
    return world;
  } catch {
    return null;
  }
}
