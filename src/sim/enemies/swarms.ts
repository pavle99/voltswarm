/** Timed swarm events: each is announced, then strikes a moment later. */
import { ARENA_HALF, DT } from "../constants.ts";
import { ruleNow } from "../meta/threat.ts";
import type { Rng } from "../rng.ts";
import { hpScale, scheduled } from "../scaling.ts";
import { openWay } from "../terrain/cover.ts";
import type { Enemy, EnemyKind, World } from "../types.ts";
import { addEnemy, setPhase } from "./enemy-core.ts";
import { crowded } from "./spawner.ts";
import type { SwarmKind, SwarmState } from "./swarm-state.ts";

const SWARM_KINDS: readonly SwarmKind[] = ["ring", "wall", "rush"];
/** Seconds into the run, before jitter. All of them end well ahead of the boss. */
export const SWARM_TIMES: readonly number[] = [185, 275, 365, 455];
const JITTER = 8;
/** In endless one follows the other at this distance, in seconds. */
const ENDLESS_EVERY = 60;
const SWARM_WARNING = 2.5;

const RING_RADIUS = 900;
const RING_STOP = 110;
const RING_SPEED = 150;
/** Share of the ring left open. */
const RING_GAP = 1 / 5;
/** How far out the way through the gap has to be free of cover. */
const RING_GAP_REACH = 450;
const WALL_SPACING = 44;
const WALL_SPEED = 140;
const WALL_SECONDS = 10;
const RUSH_DARTS = 15;
const RUSH_SPEED = 330;
const RUSH_SECONDS = 4.5;
/** Start distances past the view: it is wider than it is tall. */
const FROM_SIDE = 1050;
const FROM_ABOVE = 650;

export function createSwarm(rng: Rng, bossAt: number): SwarmState {
  const first = rng.int(SWARM_KINDS.length);
  return { next: swarmTick(rng, 0, bossAt), count: 0, first, strikeAt: 0, kind: "ring", dirX: 1, dirY: 0 };
}

function swarmTick(rng: Rng, index: number, bossAt: number): number {
  return Math.round((scheduled(SWARM_TIMES[index], bossAt) + rng.range(-JITTER, JITTER)) / DT);
}

/** The tick of the event after the one that just came, or Infinity when that was the last. */
function nextSwarm(world: World): number {
  const { rng, swarm, tick, endless } = world;
  if (endless) return tick + Math.round((ENDLESS_EVERY + rng.swarm.range(-JITTER, JITTER)) / DT);
  return swarm.count < SWARM_TIMES.length ? swarmTick(rng.swarm, swarm.count, world.rules.bossAt) : swarm.next;
}

export function updateSwarms(world: World): void {
  const s = world.swarm;
  if (world.bossSpawned) {
    s.strikeAt = 0;
    return;
  }
  if (s.strikeAt > 0) {
    if (world.tick < s.strikeAt) return;
    s.strikeAt = 0;
    strike(world);
  } else if ((world.endless || s.count < SWARM_TIMES.length) && world.tick >= s.next) {
    // A run saved before swarms existed can be far past a time: that one is skipped.
    if (world.tick - s.next < 1 / DT) announce(world);
    s.count++;
    s.next = nextSwarm(world);
  }
}

/** Picks the direction now, so the warning can name it. */
function announce(world: World): void {
  const s = world.swarm;
  const { x, y } = world.player;
  s.kind = SWARM_KINDS[(s.first + s.count) % SWARM_KINDS.length]!;
  const roll = world.rng.swarm.int(4);
  s.dirX = [1, -1, 0, 0][roll]!;
  s.dirY = [0, 0, 1, -1][roll]!;
  // (dirX, dirY) is the side it comes from, or where the ring is open. Never pick a side with no room.
  if (x * s.dirX + y * s.dirY > ARENA_HALF - (s.dirX !== 0 ? FROM_SIDE : FROM_ABOVE)) {
    s.dirX = -s.dirX || 0;
    s.dirY = -s.dirY || 0;
  }
  s.strikeAt = world.tick + Math.round(SWARM_WARNING / DT);
  world.events.push("swarm", x, y, 0, s.kind);
}

function strike(world: World): void {
  const { kind, dirX, dirY } = world.swarm;
  const { x, y } = world.player;
  const distance = dirX !== 0 ? FROM_SIDE : FROM_ABOVE;
  const rate = ruleNow(world, "spawnRate");
  if (kind === "ring") {
    const count = Math.round((30 + world.time / 20) * rate);
    const gap = openWay(world, x, y, Math.atan2(dirY, dirX), RING_GAP_REACH);
    for (let i = 0; i < count; i++) {
      const a = gap + (RING_GAP / 2 + ((i + 0.5) / count) * (1 - RING_GAP)) * Math.PI * 2;
      march(
        world,
        "drifter",
        x + Math.cos(a) * RING_RADIUS,
        y + Math.sin(a) * RING_RADIUS,
        -Math.cos(a),
        -Math.sin(a),
        RING_SPEED,
        (RING_RADIUS - RING_STOP) / RING_SPEED,
      );
    }
  } else if (kind === "wall") {
    const count = Math.round((28 + world.time / 40) * rate);
    for (let i = 0; i < count; i++) {
      const along = (i - (count - 1) / 2) * WALL_SPACING;
      march(
        world,
        "drifter",
        x + dirX * distance - dirY * along,
        y + dirY * distance + dirX * along,
        -dirX,
        -dirY,
        WALL_SPEED,
        WALL_SECONDS,
      );
    }
  } else {
    const count = Math.round(RUSH_DARTS * rate);
    for (let i = 0; i < count; i++) {
      // A loose column, five abreast.
      const along = ((i % 5) - 2) * 40;
      const back = distance + Math.floor(i / 5) * 55;
      march(
        world,
        "dart",
        x + dirX * back - dirY * along,
        y + dirY * back + dirX * along,
        -dirX,
        -dirY,
        RUSH_SPEED,
        RUSH_SECONDS,
      );
    }
  }
}

/** Spawns an enemy that holds a straight course for a while before it starts chasing. */
function march(
  world: World,
  kind: EnemyKind,
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  speed: number,
  seconds: number,
): void {
  // Points outside the arena are dropped, not squeezed along the edge.
  if (Math.abs(x) > ARENA_HALF || Math.abs(y) > ARENA_HALF) return;
  if (world.endless && crowded(world)) return;
  const e: Enemy | null = addEnemy(world, kind, x, y, hpScale(world.time, world.rules.bossAt));
  if (!e) return;
  setPhase(e, "march", seconds);
  e.dirX = dirX;
  e.dirY = dirY;
  e.speed = speed * ruleNow(world, "enemySpeed");
}
