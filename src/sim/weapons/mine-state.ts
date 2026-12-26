/** One mine of the Mines weapon. Plain numbers, strings and booleans only: saved runs store it as it is. */
import type { Body } from "../types.ts";

/** Room for the fullest Minefield. When it is full, the oldest mine goes off to make way. */
export const MAX_MINES = 128;

/**
 * air: thrown, on its way down. arm: lying dormant. live: armed and looking for enemies.
 * lit: set off by a blast next to it, about to go. leap: a Limpet charge jumping to its host. stuck: riding it.
 * blast: gone off, kept a moment so it can be drawn. gone: to be removed at the end of the update.
 */
export type MinePhase = "air" | "arm" | "live" | "lit" | "leap" | "stuck" | "blast" | "gone";

export interface Mine extends Body {
  phase: MinePhase;
  /** Seconds left in the phase, and its full length. */
  t: number;
  full: number;
  /** Tick it was thrown. */
  born: number;
  damage: number;
  /** Radius of its blast. */
  blast: number;
  /** Where the throw or leap began. */
  fromX: number;
  fromY: number;
  /** Where a throw lands, or where a live mine is creeping. */
  toX: number;
  toY: number;
  /** A live mine that senses an enemy. */
  hunting: boolean;
  /** Ticks until it looks around again. */
  look: number;
  /** Limpet: id of the enemy it is on or leaping to, else -1. Where it sits on it, and leaps after the first. */
  host: number;
  offX: number;
  offY: number;
  hops: number;
}

export const createMine = (): Mine => ({
  x: 0,
  y: 0,
  px: 0,
  py: 0,
  phase: "gone",
  t: 0,
  full: 1,
  born: 0,
  damage: 0,
  blast: 0,
  fromX: 0,
  fromY: 0,
  toX: 0,
  toY: 0,
  hunting: false,
  look: 0,
  host: -1,
  offX: 0,
  offY: 0,
  hops: 0,
});

export function enterPhase(m: Mine, phase: MinePhase, seconds: number): void {
  m.phase = phase;
  m.t = m.full = seconds;
}

/** Moves a flying mine along its way to (x, y). Its height is only drawn. */
export function fly(m: Mine, x: number, y: number): void {
  const k = Math.min(1, 1 - m.t / m.full);
  m.x = m.fromX + (x - m.fromX) * k;
  m.y = m.fromY + (y - m.fromY) * k;
}
