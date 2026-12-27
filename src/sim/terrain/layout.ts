/**
 * Where the cover and the reactors stand, decided once from the run's seed. It has a random stream
 * of its own, so the same seed always gives the same map and no other roll moves.
 */
import { ARENA_HALF } from "../constants.ts";
import { PLATE_SIZE } from "../floor/plates.ts";
import { createRng, type Rng } from "../rng.ts";
import type { StageId } from "../types.ts";
import type { Cover, Terrain } from "./terrain-state.ts";

/** Nothing this close to where the run starts, or to the wall. Both measured to a cover's edge. */
export const START_CLEAR = 320;
export const WALL_CLEAR = 220;
/** The narrowest way between two covers: wide enough for any swarm. */
export const COVER_GAP = 260;
export const REACTOR_COUNT = 3;
/** Between two reactors, and from a reactor to the start, a wall and a cover's edge. */
const REACTOR_APART = 1000;
const REACTOR_START = 550;
const REACTOR_WALL = 300;
const REACTOR_COVER = 180;
const TRIES = 600;

interface Spot {
  x: number;
  y: number;
}

interface StageLayout {
  covers: number;
  cover(rng: Rng): Cover;
  reactor(rng: Rng): Spot;
}

const pick = <T>(rng: Rng, from: readonly T[]): T => from[rng.int(from.length)];

/** The Grid: blocks of one size on the floor's own major lines, and reactors between them. */
const GRID_LINES = [-1200, -400, 400, 1200];
const GRID_BETWEEN = [-800, 0, 800];
const GRID_BLOCK = 64;

/** Plate corners, where a pillar leaves every plate's edges open and its number readable. */
const CORNERS = Array.from({ length: 9 }, (_, i) => (i + 1) * PLATE_SIZE - ARENA_HALF);
const FOUNDRY_PILLAR = 46;

const RIFT_REACH = ARENA_HALF - WALL_CLEAR;

const anywhere = (rng: Rng): Spot => ({ x: rng.range(-RIFT_REACH, RIFT_REACH), y: rng.range(-RIFT_REACH, RIFT_REACH) });

const corner = (rng: Rng): Spot => ({ x: pick(rng, CORNERS), y: pick(rng, CORNERS) });

const LAYOUTS: Record<StageId, StageLayout> = {
  grid: {
    covers: 9,
    cover: (rng) => ({ x: pick(rng, GRID_LINES), y: pick(rng, GRID_LINES), radius: GRID_BLOCK }),
    reactor: (rng) => ({ x: pick(rng, GRID_BETWEEN), y: pick(rng, GRID_BETWEEN) }),
  },
  rift: {
    covers: 11,
    cover: (rng) => ({ ...anywhere(rng), radius: Math.round(rng.range(48, 84)) }),
    reactor: anywhere,
  },
  // The plates are the terrain here, so there is little of it.
  foundry: {
    covers: 5,
    cover: (rng) => ({ ...corner(rng), radius: FOUNDRY_PILLAR }),
    reactor: corner,
  },
};

const apart = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y);

const inside = (s: Spot, margin: number): boolean => Math.max(Math.abs(s.x), Math.abs(s.y)) <= ARENA_HALF - margin;

function coverFits(c: Cover, placed: readonly Cover[]): boolean {
  if (Math.hypot(c.x, c.y) - c.radius < START_CLEAR || !inside(c, WALL_CLEAR + c.radius)) return false;
  return placed.every((o) => apart(c, o) - c.radius - o.radius >= COVER_GAP);
}

function reactorFits(s: Spot, placed: readonly Spot[], cover: readonly Cover[]): boolean {
  if (Math.hypot(s.x, s.y) < REACTOR_START || !inside(s, REACTOR_WALL)) return false;
  if (placed.some((o) => apart(s, o) < REACTOR_APART)) return false;
  return cover.every((c) => apart(s, c) - c.radius >= REACTOR_COVER);
}

/** Up to `count` of what `draw` offers, keeping those that fit beside the ones already kept. */
function scatter<T>(count: number, draw: () => T, fits: (item: T, placed: readonly T[]) => boolean): T[] {
  const placed: T[] = [];
  for (let i = 0; i < TRIES && placed.length < count; i++) {
    const item = draw();
    if (fits(item, placed)) placed.push(item);
  }
  return placed;
}

export function createTerrain(seed: string, stage: StageId): Terrain {
  const rng = createRng(seed, "terrain");
  const layout = LAYOUTS[stage];
  const cover = scatter(layout.covers, () => layout.cover(rng), coverFits);
  // The reactors come second, so they make room for the cover.
  const spots = scatter(
    REACTOR_COUNT,
    () => layout.reactor(rng),
    (s, placed) => reactorFits(s, placed, cover),
  );
  return { cover, reactors: spots.map(({ x, y }) => ({ x, y, phase: "idle", charge: 0, timer: 0 })) };
}
