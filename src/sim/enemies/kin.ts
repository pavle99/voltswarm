/**
 * The Rift's and the Foundry's own versions of the Drifter, Dart and Bulwark, each with one twist.
 * The Writher sways, the Skitter lunges in two hops and the Burrower splits the floor and surges
 * along the crack. The Roller puts on bursts of speed, the Piston rebounds from its lunge and the
 * Anvil's front plate softens hits. (dirX, dirY) is where a lunge or a roll goes, and for an
 * Anvil where its plate faces.
 */
import { DT } from "../constants.ts";
import type { DamageSource, Enemy, EnemyKind, World } from "../types.ts";
import { moveAlong, setPhase } from "./enemy-core.ts";

type Move = (world: World, e: Enemy, dx: number, dy: number, dist: number, speed: number) => void;

function walk(e: Enemy, dx: number, dy: number, dist: number, speed: number): void {
  if (dist > 2) moveAlong(e, dx / dist, dy / dist, speed);
}

function aim(e: Enemy, dx: number, dy: number, dist: number): void {
  e.dirX = dx / dist;
  e.dirY = dy / dist;
}

/** Sideways speed as a share of its walking speed, and how fast it swings, in radians a second. */
const SWAY = 1.1;
const SWAY_BEAT = 3.6;
/** It straightens up this close, so it does not swing past the player. */
const SWAY_FADE = 160;

const updateWrither: Move = (world, e, dx, dy, dist, speed) => {
  if (dist <= 2) return;
  const sway = Math.cos(world.time * SWAY_BEAT + e.id) * SWAY * Math.min(1, dist / SWAY_FADE);
  const nx = dx / dist;
  const ny = dy / dist;
  moveAlong(e, nx - ny * sway, ny + nx * sway, speed);
};

const HOP_RANGE = 250;
const HOP_SPEED = 520;
export const HOP_WINDUP = 0.55;
export const HOP_AGAIN = 0.3;
/** The two hops differ by a hair, which is how the first is told from the second. */
export const FIRST_HOP = 0.18;
const LAST_HOP = 0.17;

function hop(e: Enemy, dx: number, dy: number, dist: number): void {
  moveAlong(e, e.dirX, e.dirY, HOP_SPEED);
  if (e.phaseT > 0) return;
  if (e.phaseDur !== FIRST_HOP) return setPhase(e, "recover", 0.6);
  aim(e, dx, dy, dist);
  setPhase(e, "windup", HOP_AGAIN);
}

/** The walk towards a lunge: once ready and in range, it takes aim and winds up. */
function stalk(e: Enemy, dx: number, dy: number, dist: number, speed: number, range: number, windup: number): void {
  walk(e, dx, dy, dist, speed);
  if (e.phaseT > 0 || dist >= range) return;
  aim(e, dx, dy, dist);
  setPhase(e, "windup", windup);
}

const updateSkitter: Move = (_world, e, dx, dy, dist, speed) => {
  e.phaseT -= DT;
  switch (e.phase) {
    case "chase":
      stalk(e, dx, dy, dist, speed, HOP_RANGE, HOP_WINDUP);
      break;
    case "windup":
      if (e.phaseT <= 0) setPhase(e, "lunge", e.phaseDur === HOP_AGAIN ? LAST_HOP : FIRST_HOP);
      break;
    case "lunge":
      hop(e, dx, dy, dist);
      break;
    default:
      if (e.phaseT <= 0) setPhase(e, "chase", 1.3);
  }
};

interface Lunge {
  /** How near the player has to be, in pixels. */
  range: number;
  windup: number;
  seconds: number;
  speed: number;
  /** What follows it, and for how long. */
  next: "recover" | "rebound";
  after: number;
  /** Seconds of chasing before the next. */
  pause: number;
}

/** One telegraphed straight lunge. */
export const LUNGES = {
  piston: { range: 250, windup: 0.55, seconds: 0.24, speed: 720, next: "rebound", after: 0.22, pause: 1.3 },
  burrower: { range: 330, windup: 0.8, seconds: 0.5, speed: 230, next: "recover", after: 0.5, pause: 2.8 },
} as const satisfies Partial<Record<EnemyKind, Lunge>>;

/** Share of the lunge's speed a Piston is thrown back with. */
const REBOUND = 0.42;

function lunger(lunge: Lunge): Move {
  return (_world, e, dx, dy, dist, speed) => {
    e.phaseT -= DT;
    switch (e.phase) {
      case "chase":
        stalk(e, dx, dy, dist, speed, lunge.range, lunge.windup);
        break;
      case "windup":
        if (e.phaseT <= 0) setPhase(e, "lunge", lunge.seconds);
        break;
      case "lunge":
        moveAlong(e, e.dirX, e.dirY, lunge.speed);
        if (e.phaseT <= 0) setPhase(e, lunge.next, lunge.after);
        break;
      case "rebound":
        moveAlong(e, -e.dirX, -e.dirY, lunge.speed * REBOUND);
        if (e.phaseT <= 0) setPhase(e, "recover", 0.4);
        break;
      default:
        if (e.phaseT <= 0) setPhase(e, "chase", lunge.pause);
    }
  };
}

/** Its walking speed between bursts and during one, as multiples of its own. */
const ROLL_EASY = 0.65;
export const ROLL_BOOST = 2;
const ROLL_SECONDS = 0.6;
/** Seconds between bursts; spread by id so a pack does not move as one. */
const ROLL_PAUSE = 1.4;
const ROLL_SPREAD = 0.2;

const updateRoller: Move = (_world, e, dx, dy, dist, speed) => {
  e.phaseT -= DT;
  if (e.phase === "roll") {
    moveAlong(e, e.dirX, e.dirY, speed * ROLL_BOOST);
    if (e.phaseT <= 0) setPhase(e, "chase", ROLL_PAUSE + (e.id % 5) * ROLL_SPREAD);
    return;
  }
  walk(e, dx, dy, dist, speed * ROLL_EASY);
  if (e.phaseT > 0 || dist <= 2) return;
  aim(e, dx, dy, dist);
  setPhase(e, "roll", ROLL_SECONDS);
};

/** Radians a second the plate can turn, slow enough to be walked around up close. */
const PLATE_TURN = 0.8;
/** Cosine of half the arc the plate covers, and the share of a hit that gets through it. */
const PLATE_COVER = 0.5;
export const PLATE_SHARE = 0.6;

const updateAnvil: Move = (_world, e, dx, dy, dist, speed) => {
  const facing = Math.atan2(e.dirY, e.dirX);
  const off = Math.atan2(dy, dx) - facing;
  // The short way round.
  const turn = Math.atan2(Math.sin(off), Math.cos(off));
  const step = PLATE_TURN * (e.slow > 0 ? 0.5 : 1) * DT;
  const next = facing + Math.max(-step, Math.min(step, turn));
  e.dirX = Math.cos(next);
  e.dirY = Math.sin(next);
  walk(e, dx, dy, dist, speed);
};

/** Damage that does not come from a side: it takes no notice of a plate. */
const UNSTOPPED: ReadonlySet<DamageSource> = new Set(["bomb", "floor", "chain", "reactor"]);

/**
 * The share of a hit that gets through. A hit comes from where its push points away from, and one
 * with no push comes from the player.
 */
export function plateShare(world: World, e: Enemy, source: DamageSource, knockX: number, knockY: number): number {
  if (e.kind !== "anvil" || UNSTOPPED.has(source)) return 1;
  const pushed = knockX !== 0 || knockY !== 0;
  const x = pushed ? -knockX : world.player.x - e.x;
  const y = pushed ? -knockY : world.player.y - e.y;
  return x * e.dirX + y * e.dirY > PLATE_COVER * Math.hypot(x, y) ? PLATE_SHARE : 1;
}

export const KIN_MOVES: Partial<Record<EnemyKind, Move>> = {
  writher: updateWrither,
  skitter: updateSkitter,
  burrower: lunger(LUNGES.burrower),
  roller: updateRoller,
  piston: lunger(LUNGES.piston),
  anvil: updateAnvil,
};
