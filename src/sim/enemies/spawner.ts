import { ARENA_HALF, DT } from "../constants.ts";
import { BOSS_CALM, crowdTime, mixRoll, swarmShare, ticksSinceBoss } from "../endless.ts";
import { ruleNow } from "../meta/threat.ts";
import { createRng } from "../rng.ts";
import { hpScale, lateShare } from "../scaling.ts";
import type { EnemyKind, StageId, World } from "../types.ts";
import { addEnemy, mirrorInside } from "./enemy-core.ts";
import { pickFoundryKind } from "./foundry.ts";
import { pickRiftKind } from "./rift.ts";

/** Past the corner of the view up to roughly 21:9, so nothing pops into sight. */
const SPAWN_MIN = 1050;
const SPAWN_MAX = 1200;
/** The opening spawns arrive closer, so a run does not start on an empty screen. */
const OPENING_SECONDS = 12;
const OPENING_SCALE = 0.55;
/** Spawning pauses above this so a weak build is not buried forever. */
const MAX_ALIVE = 1100;
/** However many enemies a modifier asks for, the crowd stops growing here, short of the pool's limit. */
const MOST_ALIVE = 1750;
/** From this time on, a ring closes in every SURGE_EVERY seconds: drifters at first, with darts and bulwarks late. */
export const FIRST_SURGE = 120;
export const SURGE_EVERY = 45;
const SURGE_RADIUS = 1000;
/** How much denser the ring is by the time the boss arrives, and what share of it is then not drifters. */
const SURGE_LATE = 0.5;
const SURGE_DARTS = 0.3;
const SURGE_BULWARKS = 0.1;

/** Enemies per second at a given time. */
export function spawnRate(time: number): number {
  const minutes = time / 60;
  return 1.6 + minutes * 1.8 + minutes * minutes * 0.32;
}

/**
 * At most this many of these alive at once; a spawn past the cap is a drifter.
 * The first number holds until the late run, the second once the boss is due.
 */
const KIND_CAPS: Partial<Record<EnemyKind, readonly [number, number]>> = {
  spitter: [6, 16],
  herald: [3, 6],
  blinker: [6, 8],
  burster: [16, 48],
  siphon: [3, 7],
  dynamo: [12, 30],
  pylon: [4, 8],
  stoker: [2, 4],
};

/** Darts join after one minute, bulwarks after two and a half, then spitters (3:00), clusters (4:00) and heralds (5:00). From 4:00 on drifters steadily give way to them. */
export function pickKind(time: number, roll: number, stage: StageId = "grid", bossAt?: number): EnemyKind {
  if (stage === "rift") return pickRiftKind(time, roll, bossAt);
  if (stage === "foundry") return pickFoundryKind(time, roll, bossAt);
  const late = lateShare(time, bossAt);
  const dart = time < 60 ? 0 : Math.min(0.3, 0.1 + (time - 60) / 1200) + 0.1 * late;
  const bulwark = time < 150 ? 0 : Math.min(0.12, 0.02 + (time - 150) / 3000) + 0.06 * late;
  if (roll < bulwark) return "bulwark";
  if (roll < bulwark + dart) return "dart";
  const spitter = time < 180 ? 0 : Math.min(0.018, 0.008 + (time - 180) / 30000) + 0.05 * late;
  const cluster = time < 240 ? 0 : Math.min(0.03, 0.015 + (time - 240) / 20000) + 0.04 * late;
  const herald = time < 300 ? 0 : 0.005;
  let edge = bulwark + dart;
  if (roll < (edge += spitter)) return "spitter";
  if (roll < (edge += cluster)) return "cluster";
  if (roll < edge + herald) return "herald";
  return "drifter";
}

export function updateSpawner(world: World): void {
  world.spawnBudget += spawnRate(crowdTime(world)) * swarmShare(world) * ruleNow(world, "spawnRate") * DT;
  while (world.spawnBudget >= 1) {
    world.spawnBudget -= 1;
    spawnOne(world);
  }
  if (surgeDue(world)) surge(world);
}

function isSurgeTick(tick: number): boolean {
  const since = tick - FIRST_SURGE / DT;
  return since >= 0 && since % (SURGE_EVERY / DT) === 0;
}

/** One that falls in the calm after a boss comes at the end of it instead. */
function surgeDue(world: World): boolean {
  if (world.bossSpawned) return false;
  const since = ticksSinceBoss(world);
  const calm = Math.round(BOSS_CALM / DT);
  if (since === null || since > calm) return isSurgeTick(world.tick);
  if (since < calm) return false;
  for (let ago = 0; ago < calm; ago++) if (isSurgeTick(world.tick - ago)) return true;
  return false;
}

/** The kind of the ring's enemy `i`. The golden ratio spreads the tough ones evenly around it. */
function surgeKind(late: number, i: number): EnemyKind {
  const roll = (i * 0.618034) % 1;
  if (roll < SURGE_BULWARKS * late) return "bulwark";
  return roll < (SURGE_BULWARKS + SURGE_DARTS) * late ? "dart" : "drifter";
}

/** Encircles the player, so kiting in one direction is not enough. */
function surge(world: World): void {
  const late = lateShare(world.time, world.rules.bossAt);
  const count = Math.round((40 + crowdTime(world) / 6) * (1 + SURGE_LATE * late) * ruleNow(world, "spawnRate"));
  const offset = world.rng.spawn.range(0, Math.PI * 2);
  const { x, y } = world.player;
  for (let i = 0; i < count; i++) {
    const a = offset + (i / count) * Math.PI * 2;
    const ex = x + Math.cos(a) * SURGE_RADIUS;
    const ey = y + Math.sin(a) * SURGE_RADIUS;
    if (world.endless && crowded(world)) return;
    // Points outside the arena are skipped, which leaves the wall side open.
    if (Math.abs(ex) > ARENA_HALF || Math.abs(ey) > ARENA_HALF) continue;
    addEnemy(world, surgeKind(late, i), ex, ey, hpScale(world.time, world.rules.bossAt));
  }
}

/** As many alive as there may be. */
export const crowded = (world: World): boolean =>
  world.enemies.count >= Math.min(MAX_ALIVE * world.rules.spawnRate, MOST_ALIVE);

function spawnOne(world: World): void {
  // Always draw all three numbers so the sequence does not depend on pool state.
  const rng = world.rng.spawn;
  const angle = rng.range(0, Math.PI * 2);
  const dist = rng.range(SPAWN_MIN, SPAWN_MAX) * (world.time < OPENING_SECONDS ? OPENING_SCALE : 1);
  let kind = pickKind(world.time, rng.next() * mixRoll(world), world.loadout.stage, world.rules.bossAt);
  if (crowded(world)) return;
  if (atCap(world, kind)) kind = "drifter";
  const { x, y } = world.player;
  // Outside the arena: mirror to the other side of the player.
  const dx = mirrorInside(x, Math.cos(angle) * dist, ARENA_HALF);
  const dy = mirrorInside(y, Math.sin(angle) * dist, ARENA_HALF);
  addEnemy(world, kind, x + dx, y + dy, hpScale(world.time, world.rules.bossAt));
}

export function atCap(world: World, kind: EnemyKind): boolean {
  const cap = KIND_CAPS[kind];
  if (!cap) return false;
  let alive = 0;
  for (let i = 0; i < world.enemies.count; i++) if (world.enemies.items[i].kind === kind) alive++;
  return alive >= cap[0] + (cap[1] - cap[0]) * lateShare(world.time, world.rules.bossAt);
}

/** Upper bounds on the roll for the debug swarm's tough mix; anything above is a drifter. */
const STRESS_MIX: readonly (readonly [number, EnemyKind])[] = [
  [0.05, "bulwark"],
  [0.3, "dart"],
  [0.33, "cluster"],
  [0.34, "spitter"],
  [0.343, "herald"],
];

function stressKind(world: World, roll: number): EnemyKind {
  const { stage } = world.loadout;
  if (stage !== "grid") return pickKind(world.time + 300, roll, stage, world.rules.bossAt);
  return STRESS_MIX.find(([below]) => roll < below)?.[1] ?? "drifter";
}

/**
 * Debug: fills the view with tough enemies for performance checks, and makes the
 * player invulnerable. Uses its own RNG so the run's spawn stream is untouched.
 */
export function spawnStress(world: World, count: number): void {
  const rng = createRng(world.seed, `stress${world.tick}`);
  world.godMode = true;
  world.cheated = true;
  for (let i = 0; i < count; i++) {
    const kind = stressKind(world, rng.next());
    addEnemy(world, kind, world.player.x + rng.range(-750, 750), world.player.y + rng.range(-420, 420), 1000);
  }
}
