import type { Atlas } from './atlas.ts';
import { DIGIT_ADVANCE } from './atlas.ts';
import { bgr, type Layer } from './layer.ts';

/** A ring: when full, a new number replaces the oldest, which caps the clutter. */
const MAX_NUMBERS = 220;
/** Five digits and the crit mark. */
const MAX_GLYPHS = 6;
const MARK = 10;
const LIFE = 0.6;
const RISE = 46;
const HEIGHT = 15;

export const NUMBER_PARTICLES = MAX_NUMBERS * MAX_GLYPHS;

const NORMAL = bgr(0xffffff);
const SURGE = bgr(0xffd35c);
const CRIT = bgr(0xff5ce1);

export type NumberStyle = 'normal' | 'surge' | 'crit';

const STYLES: Record<NumberStyle, { color: number; size: number }> = {
  normal: { color: NORMAL, size: 1 },
  surge: { color: SURGE, size: 1.35 },
  crit: { color: CRIT, size: 1.6 },
};

/** Floating damage numbers, drawn from the digit glyphs in the atlas. */
export class DamageNumbers {
  private readonly items = Array.from({ length: MAX_NUMBERS }, () => ({
    x: 0,
    y: 0,
    value: 0,
    life: 0,
    style: 'normal' as NumberStyle,
  }));
  private next = 0;
  private readonly digits = new Uint8Array(MAX_GLYPHS);

  add(x: number, y: number, value: number, style: NumberStyle): void {
    const n = this.items[this.next];
    this.next = (this.next + 1) % MAX_NUMBERS;
    // Jitter, so repeated hits on one spot don't print on top of each other.
    n.x = x + (Math.random() - 0.5) * 22;
    n.y = y - 8 + (Math.random() - 0.5) * 8;
    n.value = Math.min(99999, Math.max(1, Math.round(value)));
    n.style = style;
    n.life = LIFE;
  }

  clear(): void {
    for (const n of this.items) n.life = 0;
  }

  draw(dt: number, layer: Layer, atlas: Atlas): void {
    for (const n of this.items) {
      if (n.life <= 0) continue;
      const k = n.life / LIFE;
      let count = 0;
      // Filled back to front, so the mark goes in first.
      if (n.style === 'crit') this.digits[count++] = MARK;
      for (let v = n.value; v > 0; v = (v / 10) | 0) this.digits[count++] = v % 10;
      const { color, size } = STYLES[n.style];
      // Pops in slightly larger, then settles.
      const scale = ((HEIGHT * size) / atlas.digits[0].height) * (1 + 0.4 * Math.max(0, k - 0.75) * 4);
      const advance = DIGIT_ADVANCE * scale;
      const y = n.y - RISE * (1 - k * k);
      let x = n.x - (advance * (count - 1)) / 2;
      for (let i = count - 1; i >= 0; i--) {
        layer.push(atlas.digits[this.digits[i]], x, y, scale, scale, 0, color, Math.min(1, k * 2.5));
        x += advance;
      }
      n.life -= dt;
    }
  }
}
