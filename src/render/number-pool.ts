/** Which damage numbers are on screen: hits close in time and place add up into one. Pure. */
import { QUIET_OUTER } from "./clarity.ts";

/** A ring: when full, a new number replaces the oldest, which caps the clutter. */
export const MAX_NUMBERS = 220;
export const NUMBER_LIFE = 0.6;
/** Seconds after a number appears during which later hits still add to it. */
export const MERGE_WINDOW = 0.3;
/** World units: hits in one square this size share a number. */
export const MERGE_CELL = 40;
/** The squares are bigger around the ship, so there are fewer numbers there. */
export const MERGE_CELL_NEAR = 88;
const MAX_VALUE = 99999;
/** A power of two, several times MAX_NUMBERS, so squares rarely collide. */
const SLOTS = 1024;

export type NumberStyle = "normal" | "surge" | "crit";

export interface DamageNumber {
  x: number;
  y: number;
  /** Not rounded, so small hits still add up. */
  value: number;
  life: number;
  style: NumberStyle;
  /** The square and kind it collects hits for. */
  cellX: number;
  cellY: number;
  group: number;
}

export class NumberPool {
  readonly items: DamageNumber[] = Array.from({ length: MAX_NUMBERS }, () => ({
    x: 0,
    y: 0,
    value: 0,
    life: 0,
    style: "normal",
    cellX: 0,
    cellY: 0,
    group: 0,
  }));
  private next = 0;
  /** The last number started in each hashed square. */
  private readonly slots = new Int16Array(SLOTS);
  private shipX = Infinity;
  private shipY = Infinity;

  focus(x: number, y: number): void {
    this.shipX = x;
    this.shipY = y;
  }

  add(x: number, y: number, value: number, style: NumberStyle): void {
    const near = (x - this.shipX) ** 2 + (y - this.shipY) ** 2 < QUIET_OUTER * QUIET_OUTER;
    const size = near ? MERGE_CELL_NEAR : MERGE_CELL;
    const cellX = Math.floor(x / size);
    const cellY = Math.floor(y / size);
    // Crits never add into ordinary numbers, or they would stop standing out.
    const group = (near ? 2 : 0) + (style === "crit" ? 1 : 0);
    const slot = (Math.imul(cellX, 73856093) ^ Math.imul(cellY, 19349663) ^ Math.imul(group, 83492791)) & (SLOTS - 1);

    const open = this.items[this.slots[slot]];
    if (
      open.life > NUMBER_LIFE - MERGE_WINDOW &&
      open.cellX === cellX &&
      open.cellY === cellY &&
      open.group === group
    ) {
      open.value = Math.min(MAX_VALUE, open.value + value);
      open.style = style;
      return;
    }

    const n = this.items[this.next];
    this.slots[slot] = this.next;
    this.next = (this.next + 1) % MAX_NUMBERS;
    // Jitter, so numbers from neighbouring squares don't print on top of each other.
    n.x = x + (Math.random() - 0.5) * 14;
    n.y = y - 8 + (Math.random() - 0.5) * 8;
    n.value = Math.min(MAX_VALUE, value);
    n.style = style;
    n.life = NUMBER_LIFE;
    n.cellX = cellX;
    n.cellY = cellY;
    n.group = group;
  }

  clear(): void {
    for (const n of this.items) n.life = 0;
  }
}
