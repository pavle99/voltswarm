import { Container, Graphics, Texture, TilingSprite } from 'pixi.js';

import { ARENA_HALF } from '../sim/constants.ts';

const GRID = 100;
const MAJOR = GRID * 4;
const TILE = 512;
/** How far past the arena edge the darkening reaches; beyond any camera view. */
const OUTSIDE = 4000;

/** Arena grid and border, in world coordinates. Built once; only the camera moves it. */
export function createArena(): Graphics {
  const g = new Graphics();
  const size = ARENA_HALF * 2;

  // Darken everything outside the arena.
  const outer = ARENA_HALF + OUTSIDE;
  g.rect(-outer, -outer, outer * 2, OUTSIDE);
  g.rect(-outer, ARENA_HALF, outer * 2, OUTSIDE);
  g.rect(-outer, -ARENA_HALF, OUTSIDE, size);
  g.rect(ARENA_HALF, -ARENA_HALF, OUTSIDE, size);
  // Pixi's Graphics.fill, which the rule mistakes for Array#fill.
  // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type
  g.fill({ color: 0x020308, alpha: 0.85 });

  for (const major of [false, true]) {
    for (let v = -ARENA_HALF + GRID; v < ARENA_HALF; v += GRID) {
      if (((v + ARENA_HALF) % MAJOR === 0) !== major) continue;
      g.moveTo(v, -ARENA_HALF).lineTo(v, ARENA_HALF);
      g.moveTo(-ARENA_HALF, v).lineTo(ARENA_HALF, v);
    }
    g.stroke({ width: 2, color: major ? 0x2c3a72 : 0x1c2750, alpha: major ? 0.75 : 0.5 });
  }

  for (let x = -ARENA_HALF + MAJOR; x < ARENA_HALF; x += MAJOR) {
    for (let y = -ARENA_HALF + MAJOR; y < ARENA_HALF; y += MAJOR) {
      g.moveTo(x - 9, y).lineTo(x + 9, y);
      g.moveTo(x, y - 9).lineTo(x, y + 9);
    }
  }
  g.stroke({ width: 3, color: 0x5668b8, alpha: 0.7 });

  const border = [
    [44, 0.05],
    [24, 0.1],
    [12, 0.3],
    [4, 1],
  ] as const;
  for (const [width, alpha] of border) {
    g.rect(-ARENA_HALF, -ARENA_HALF, size, size).stroke({ width, color: 0x8a6bff, alpha });
  }
  return g;
}

function canvas2d(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [canvas, ctx];
}

/** A tileable texture: draw() is repeated at all nine offsets so shapes wrap across edges. */
function tile(draw: (ctx: CanvasRenderingContext2D) => void): Texture {
  const [canvas, ctx] = canvas2d(TILE);
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      ctx.save();
      ctx.translate(x * TILE, y * TILE);
      draw(ctx);
      ctx.restore();
    }
  }
  const texture = Texture.from(canvas);
  texture.source.addressMode = 'repeat';
  return texture;
}

interface Dot {
  x: number;
  y: number;
  r: number;
  color: string;
}

function scatter(count: number, minR: number, maxR: number, colors: readonly string[]): Dot[] {
  return Array.from({ length: count }, (_, i) => ({
    x: Math.random() * TILE,
    y: Math.random() * TILE,
    r: minR + Math.random() * (maxR - minR),
    color: colors[i % colors.length],
  }));
}

/** Two screen-space layers that scroll slower than the world, behind the grid. */
export class Parallax {
  readonly view = new Container();
  private readonly far: TilingSprite;
  private readonly near: TilingSprite;

  constructor() {
    const clouds = scatter(9, 70, 190, ['rgba(70,40,170,0.16)', 'rgba(20,90,150,0.13)', 'rgba(130,30,110,0.09)']);
    const dim = scatter(90, 0.6, 1.3, ['rgba(150,170,255,0.45)', 'rgba(200,200,255,0.3)']);
    const bright = scatter(26, 1, 2.2, ['rgba(120,220,255,0.55)', 'rgba(190,150,255,0.5)']);
    const dots = (ctx: CanvasRenderingContext2D, list: readonly Dot[]): void => {
      for (const d of list) {
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const farTexture = tile((ctx) => {
      for (const c of clouds) {
        const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
        g.addColorStop(0, c.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(c.x - c.r, c.y - c.r, c.r * 2, c.r * 2);
      }
      dots(ctx, dim);
    });
    const nearTexture = tile((ctx) => dots(ctx, bright));
    this.far = new TilingSprite({ texture: farTexture, width: 1, height: 1 });
    this.near = new TilingSprite({ texture: nearTexture, width: 1, height: 1 });
    this.view.addChild(this.far, this.near);
  }

  update(width: number, height: number, camX: number, camY: number, scale: number): void {
    this.scroll(this.far, width, height, camX, camY, scale, 0.2);
    this.scroll(this.near, width, height, camX, camY, scale, 0.45);
  }

  private scroll(
    s: TilingSprite,
    width: number,
    height: number,
    camX: number,
    camY: number,
    scale: number,
    depth: number,
  ): void {
    s.width = width;
    s.height = height;
    s.tileScale.set(scale * 1.5);
    s.tilePosition.set(-camX * depth * scale, -camY * depth * scale);
  }
}

/** Full-screen radial tint, clear in the middle. Stretched to the window by the caller. */
export function vignetteTexture(rgb: string, inner: number, alpha: number): Texture {
  const [canvas, ctx] = canvas2d(256);
  const g = ctx.createRadialGradient(128, 128, inner, 128, 128, 182);
  g.addColorStop(0, `rgba(${rgb},0)`);
  g.addColorStop(1, `rgba(${rgb},${alpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return Texture.from(canvas);
}
