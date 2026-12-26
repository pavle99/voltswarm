/** Things that came apart: pieces of their own texture, flying outwards. Pooled, oldest overwritten. */
import { Rectangle, Texture } from "pixi.js";

import { PIECES } from "../art/parts.ts";
import type { Layer } from "../layer.ts";

export const MAX_DEBRIS = 192;

export interface Piece {
  texture: Texture;
  /** From the centre of the whole, in texture pixels. */
  dx: number;
  dy: number;
}

/** Sub-frames of an atlas texture, so pieces cost no atlas space. Make them once. */
export function cutPieces(whole: Texture): Piece[] {
  const { x, y, width, height } = whole.frame;
  return PIECES.map(([px, py, pw, ph]) => ({
    texture: new Texture({
      source: whole.source,
      frame: new Rectangle(x + px * width, y + py * height, pw * width, ph * height),
    }),
    dx: (px + pw / 2 - 0.5) * width,
    dy: (py + ph / 2 - 0.5) * height,
  }));
}

interface Flying {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  life: number;
}

/** Moves a spinning piece on by dt; `drag` is the share of its speed it keeps. */
export function drift(d: Flying, dt: number, drag: number): void {
  d.x += d.vx * dt;
  d.y += d.vy * dt;
  d.vx *= drag;
  d.vy *= drag;
  d.angle += d.spin * dt;
  d.life -= dt;
}

export class Debris {
  private readonly items = Array.from({ length: MAX_DEBRIS }, () => ({
    texture: null as Texture | null,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    spin: 0,
    scale: 0,
    life: 0,
    dur: 1,
  }));
  private next = 0;

  /** `angle` is the rotation the whole was drawn with. */
  break(
    pieces: readonly Piece[],
    x: number,
    y: number,
    scale: number,
    angle: number,
    speed: number,
    life: number,
  ): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const piece of pieces) {
      const d = this.items[this.next];
      this.next = (this.next + 1) % MAX_DEBRIS;
      const ox = (piece.dx * cos - piece.dy * sin) * scale;
      const oy = (piece.dx * sin + piece.dy * cos) * scale;
      const far = Math.hypot(ox, oy) || 1;
      const v = speed * (0.6 + Math.random() * 0.4);
      d.texture = piece.texture;
      d.x = x + ox;
      d.y = y + oy;
      d.vx = (ox / far) * v;
      d.vy = (oy / far) * v;
      d.angle = angle;
      d.spin = (Math.random() - 0.5) * 14;
      d.scale = scale;
      d.life = d.dur = life;
    }
  }

  clear(): void {
    for (const d of this.items) d.life = 0;
  }

  draw(dt: number, layer: Layer): void {
    const drag = Math.exp(-4 * dt);
    for (const d of this.items) {
      if (d.life <= 0 || !d.texture) continue;
      const k = d.life / d.dur;
      const scale = d.scale * (0.55 + 0.45 * k);
      layer.push(d.texture, d.x, d.y, scale, scale, d.angle, 0xffffff, Math.min(1, k * 1.6));
      drift(d, dt, drag);
    }
  }
}
