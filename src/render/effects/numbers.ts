import type { Atlas } from "../art/atlas.ts";
import { DIGIT_ADVANCE } from "../art/metrics.ts";
import { shipFade } from "../clarity.ts";
import { bgr, type Layer } from "../layer.ts";
import { CRIT_MARKS, MAX_NUMBERS, NUMBER_LIFE, NumberPool, type NumberStyle } from "./number-pool.ts";

/** Six digits and up to three crit marks. */
const MAX_GLYPHS = 9;
const MARK = 10;
const RISE = 46;
const HEIGHT = 15;
/** Opacity of a number on top of the ship; crits keep more of theirs. */
const NEAR_ALPHA = 0.3;
const NEAR_CRIT_ALPHA = 0.7;

export const NUMBER_PARTICLES = MAX_NUMBERS * MAX_GLYPHS;

const NORMAL = bgr(0xffffff);
const SURGE = bgr(0xffd35c);
const CRIT = bgr(0xff5ce1);
const DOUBLE_CRIT = bgr(0xff8a1f);
const TRIPLE_CRIT = bgr(0xff3b3b);

const STYLES: Record<NumberStyle, { color: number; size: number }> = {
  normal: { color: NORMAL, size: 1 },
  surge: { color: SURGE, size: 1.35 },
  crit: { color: CRIT, size: 1.6 },
  crit2: { color: DOUBLE_CRIT, size: 1.95 },
  crit3: { color: TRIPLE_CRIT, size: 2.3 },
};

/** Floating damage numbers, drawn from the digit glyphs in the atlas. */
export class DamageNumbers {
  private readonly pool = new NumberPool();
  private readonly digits = new Uint8Array(MAX_GLYPHS);
  private shipX = Infinity;
  private shipY = Infinity;

  /** Where the ship is; numbers merge more and fade around it. */
  focus(x: number, y: number): void {
    this.shipX = x;
    this.shipY = y;
    this.pool.focus(x, y);
  }

  add(x: number, y: number, value: number, style: NumberStyle): void {
    this.pool.add(x, y, value, style);
  }

  clear(): void {
    this.pool.clear();
  }

  draw(dt: number, layer: Layer, atlas: Atlas): void {
    for (const n of this.pool.items) {
      if (n.life <= 0) continue;
      this.drawNumber(n, layer, atlas);
      n.life -= dt;
    }
  }

  /** Writes the glyphs of a number into `digits`, back to front, and returns how many. */
  private spell(value: number, style: NumberStyle): number {
    let count = 0;
    // Filled back to front, so the marks go in first.
    for (let i = 0; i < CRIT_MARKS[style]; i++) this.digits[count++] = MARK;
    for (let v = Math.max(1, Math.round(value)); v > 0; v = (v / 10) | 0) this.digits[count++] = v % 10;
    return count;
  }

  private drawNumber(n: DamageNumbers["pool"]["items"][number], layer: Layer, atlas: Atlas): void {
    const k = n.life / NUMBER_LIFE;
    const count = this.spell(n.value, n.style);
    const { color, size } = STYLES[n.style];
    // Pops in slightly larger, then settles.
    const scale = ((HEIGHT * size) / atlas.digits[0].height) * (1 + 0.4 * Math.max(0, k - 0.75) * 4);
    const advance = DIGIT_ADVANCE * scale;
    const y = n.y - RISE * (1 - k * k);
    const fade = shipFade(n.x - this.shipX, y - this.shipY, CRIT_MARKS[n.style] ? NEAR_CRIT_ALPHA : NEAR_ALPHA);
    const alpha = Math.min(1, k * 2.5) * fade;
    let x = n.x - (advance * (count - 1)) / 2;
    for (let i = count - 1; i >= 0; i--) {
      layer.push(atlas.digits[this.digits[i]], x, y, scale, scale, 0, color, alpha);
      x += advance;
    }
  }
}
