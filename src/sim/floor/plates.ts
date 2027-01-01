/**
 * The Foundry's floor: square plates, each wired to one of four circuits. A plate that has been
 * charged discharges when its time is up, whoever charged it: the floor's own rhythm, a Stoker
 * or the boss. What the discharge does is in discharge.ts.
 */
import { ARENA_HALF } from "../constants.ts";
import type { StageId, World } from "../types.ts";

/** Plates along each side of the arena. */
export const PLATE_COLS = 10;
export const PLATE_SIZE = (ARENA_HALF * 2) / PLATE_COLS;
export const CIRCUITS = 4;
/** A run starts with a moment to look at the floor. */
const FIRST_BEAT = 8;

/** What the floor remembers between ticks. */
export interface Floor {
  /** Seconds until each plate discharges, 0 while it is idle, and how long it was charged for. */
  left: number[];
  full: number[];
  /** Seconds until the next circuit starts charging, and which one that is. */
  next: number;
  circuit: number;
}

export function createFloor(stage: StageId): Floor | null {
  if (stage !== "foundry") return null;
  const idle = (): number[] => Array.from({ length: PLATE_COLS * PLATE_COLS }, () => 0);
  return { left: idle(), full: idle(), next: FIRST_BEAT, circuit: 0 };
}

const cell = (v: number): number => Math.min(PLATE_COLS - 1, Math.max(0, Math.floor((v + ARENA_HALF) / PLATE_SIZE)));

export const plateAt = (x: number, y: number): number => cell(y) * PLATE_COLS + cell(x);
export const plateX = (plate: number): number => ((plate % PLATE_COLS) + 0.5) * PLATE_SIZE - ARENA_HALF;
export const plateY = (plate: number): number => (Math.floor(plate / PLATE_COLS) + 0.5) * PLATE_SIZE - ARENA_HALF;

/** 0 to 3. No two plates of a circuit touch, not even at a corner, so there is always a way off. */
export const circuitOf = (plate: number): number =>
  ((plate % PLATE_COLS) + 2 * Math.floor(plate / PLATE_COLS)) % CIRCUITS;

/** Which half of the checkerboard a plate belongs to. */
export const sideOf = (plate: number): number => ((plate % PLATE_COLS) + Math.floor(plate / PLATE_COLS)) % 2;

/** A boss is playing the whole floor, so nobody else can charge a plate. */
export const floorTaken = (world: World): boolean => world.bosses.some((b) => b.phase === "board" && !b.dead);

/** Starts a plate's countdown. One already charging keeps its own. */
export function chargePlate(floor: Floor, plate: number, seconds: number): void {
  if (floor.left[plate] > 0) return;
  floor.left[plate] = floor.full[plate] = seconds;
}

/** Cuts the power to every plate without a discharge. */
export function cutPower(floor: Floor): void {
  floor.left.fill(0);
}
