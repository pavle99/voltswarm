/**
 * A run in progress as plain data, so it can be stored and resumed exactly.
 * The grid and event queue are left out: the next tick rebuilds them.
 */
import { dropUnfitMods } from "../mods/choice.ts";
import type { Pool } from "../pool.ts";
import { computeStats } from "../stats.ts";
import { emptyTerrain } from "../terrain/terrain-state.ts";
import type { World } from "../types.ts";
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

/** The shape serializeRun writes. */
interface SavedRun {
  version: number;
  plain: Pick<World, "seed" | "modifiers" | "loadout">;
  banished: Parameters<World["banished"]["add"]>[0][];
  boss: number;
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
    boss,
    ...plain
  } = world;
  const pools = { pickups, enemies, shots, gems, rings, blades, chests, sites, embers, mines, drones, hooks };
  const bossAt = boss ? enemies.items.indexOf(boss) : -1;
  return JSON.stringify(
    {
      version: VERSION,
      plain,
      banished: [...banished],
      boss: bossAt < enemies.count ? bossAt : -1,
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
    const data = JSON.parse(text) as SavedRun | null;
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
    world.boss = data.boss >= 0 ? world.enemies.items[data.boss] : null;
    world.stats = computeStats(world);
    // A run saved while more mods waited than the weapons can take.
    if (world.queue.hold) dropUnfitMods(world);
    return world;
  } catch {
    return null;
  }
}
