import { Particle, ParticleContainer, type BLEND_MODES, type Texture } from "pixi.js";

import { LINE_CORE, LINE_LENGTH } from "./art/metrics.ts";

/** 0xRRGGBB to the 0xBBGGRR order Particle.color stores. */
export function bgr(rgb: number): number {
  return ((rgb & 0xff) << 16) | (rgb & 0xff00) | (rgb >>> 16);
}

export const WHITE = 0xffffff;
export const MAX_CIRCLE_SEGMENTS = 96;

/**
 * A ParticleContainer with preallocated particles, refilled from scratch every frame:
 * begin(), push() per visible thing, end(). All textures must come from the one atlas.
 */
export class Layer {
  readonly view: ParticleContainer;
  private readonly all: Particle[];
  private count = 0;

  constructor(capacity: number, atlas: Texture, blendMode: BLEND_MODES = "normal") {
    this.all = Array.from({ length: capacity }, () => new Particle({ texture: atlas, anchorX: 0.5, anchorY: 0.5 }));
    this.view = new ParticleContainer({
      texture: atlas,
      dynamicProperties: { vertex: true, position: true, rotation: true, uvs: true, color: true },
    });
    this.view.blendMode = blendMode;
  }

  /** Fills to capacity with invisible particles so GPU buffers get their final size up front. */
  prewarm(): void {
    this.begin();
    for (const p of this.all) p.color = 0;
    this.count = this.all.length;
    this.end();
  }

  begin(): void {
    this.count = 0;
  }

  push(
    texture: Texture,
    x: number,
    y: number,
    scaleX: number,
    scaleY: number,
    rotation: number,
    color: number,
    alpha: number,
  ): void {
    if (this.count >= this.all.length) return;
    const p = this.all[this.count++];
    p.texture = texture;
    p.x = x;
    p.y = y;
    p.scaleX = scaleX;
    p.scaleY = scaleY;
    p.rotation = rotation;
    const a = alpha >= 1 ? 255 : alpha <= 0 ? 0 : (alpha * 255) | 0;
    p.color = (color | (a << 24)) >>> 0;
  }

  /** A glowing line segment of the given core width, using the atlas line texture. */
  segment(
    line: Texture,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    width: number,
    color: number,
    alpha: number,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.sqrt(dx * dx + dy * dy);
    this.push(
      line,
      x1 + dx / 2,
      y1 + dy / 2,
      length / LINE_LENGTH,
      width / LINE_CORE,
      Math.atan2(dy, dx),
      color,
      alpha,
    );
  }

  /** A polygonal ring built from line segments, so its width does not grow with its radius. */
  circle(line: Texture, x: number, y: number, radius: number, width: number, color: number, alpha: number): void {
    this.arc(line, x, y, radius, 0, Math.PI * 2, width, color, alpha);
  }

  /** Part of a ring, `turn` radians on from the angle `from`. */
  arc(
    line: Texture,
    x: number,
    y: number,
    radius: number,
    from: number,
    turn: number,
    width: number,
    color: number,
    alpha: number,
  ): void {
    const whole = Math.min(MAX_CIRCLE_SEGMENTS, Math.max(20, (radius / 6) | 0));
    const n = Math.ceil((whole * Math.min(turn, Math.PI * 2)) / (Math.PI * 2));
    let px = x + Math.cos(from) * radius;
    let py = y + Math.sin(from) * radius;
    for (let i = 1; i <= n; i++) {
      const a = from + (i / n) * turn;
      const nx = x + Math.cos(a) * radius;
      const ny = y + Math.sin(a) * radius;
      this.segment(line, px, py, nx, ny, width, color, alpha);
      px = nx;
      py = ny;
    }
  }

  end(): void {
    const children = this.view.particleChildren;
    while (children.length < this.count) children.push(this.all[children.length]);
    children.length = this.count;
  }
}
