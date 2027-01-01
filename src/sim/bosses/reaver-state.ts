/**
 * What is remembered about the mini-boss, and how hard it is to hurt. Apart from the rest of it
 * (reaver.ts) because damage goes through combat.ts, which that module's imports lead back to.
 */
import { DT } from "../constants.ts";
import type { Rng } from "../rng.ts";
import { scheduled } from "../scaling.ts";
import type { World } from "../types.ts";

/**
 * Seconds into the run, before jitter. Half past four is taken by the second swarm event and the
 * two-way split before it, so it comes once both are over and before the shrine that follows.
 */
const REAVER_AT = 294;
const JITTER = 4;
/** However hard the hit, about this many seconds of full damage make up its whole health. */
export const SECONDS_TO_KILL = 22;
/** Share of damage beyond that pace which still counts. */
const EXCESS_SHARE = 0.08;

/** The mini-boss of a normal run. The Reaver itself is an ordinary entry in the enemy pool. */
export interface MiniBoss {
  status: "waiting" | "warned" | "here" | "beaten" | "done";
  /** Tick it is due; once warned, the tick it arrives; once beaten, the tick it pays out. */
  due: number;
  /** What was last seen of the elite and swarm schedules, and the tick each last changed. */
  nextElite: number;
  eliteTick: number;
  swarms: number;
  swarmTick: number;
  /** Damage it can still take in full. */
  room: number;
  /** Which attack is next. */
  casts: number;
  /** Which way round it circles: 1 or -1. */
  spin: number;
  /** Where the noose is centred or the pounce will land, and where the pounce began. */
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  /** Direction of the saws, or of the noose's way out. */
  angle: number;
  /** How far the saws fly; for the noose, 1 if thrown under half health. */
  reach: number;
}

export function createMiniBoss(rng: Rng, bossAt: number): MiniBoss {
  return {
    status: "waiting",
    due: Math.round((scheduled(REAVER_AT, bossAt) + rng.range(-JITTER, JITTER)) / DT),
    nextElite: 0,
    eliteTick: -1e9,
    swarms: 0,
    swarmTick: -1e9,
    room: 0,
    casts: rng.int(3),
    spin: 1,
    x: 0,
    y: 0,
    fromX: 0,
    fromY: 0,
    angle: 0,
    reach: 0,
  };
}

/**
 * What a hit of `amount` really takes off it. Damage beyond its pace mostly glances off, so a
 * strong build still has to see its attacks, and a weak one is not slowed at all.
 */
export function reaverHit(world: World, amount: number): number {
  const mini = world.miniBoss;
  const full = Math.min(amount, mini.room);
  mini.room -= full;
  return full + (amount - full) * EXCESS_SHARE;
}
