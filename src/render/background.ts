import { Container, Graphics, Texture, TilingSprite } from "pixi.js";

import { ARENA_HALF } from "../sim/constants.ts";
import { createRng } from "../sim/rng.ts";
import type { StageId } from "../sim/types.ts";
import { foundryFloor } from "./foundry-backdrop.ts";

const GRID = 100;
const MAJOR = GRID * 4;
const TILE = 512;
/** How far past the arena edge the darkening reaches; beyond any camera view. */
const OUTSIDE = 4000;

const HEX = 90;
const FISSURES = 26;

const inArena = (x: number, y: number): boolean => Math.abs(x) <= ARENA_HALF && Math.abs(y) <= ARENA_HALF;

/** Three edges of the cell at (cx, cy): the neighbours supply the rest. */
function hexEdges(g: Graphics, corners: readonly (readonly [number, number])[], cx: number, cy: number): void {
  for (let i = 0; i < 3; i++) {
    const [ax, ay] = corners[i];
    const [bx, by] = corners[i + 1];
    if (inArena(cx + ax, cy + ay) && inArena(cx + bx, cy + by)) g.moveTo(cx + ax, cy + ay).lineTo(cx + bx, cy + by);
  }
}

/** A lattice of hexagons, each shared edge drawn once. */
function lattice(g: Graphics): void {
  const w = Math.sqrt(3) * HEX;
  const half = ARENA_HALF;
  const corners = [0, 1, 2, 3].map((i) => {
    const a = -Math.PI / 6 + (i * Math.PI) / 3;
    return [Math.cos(a) * HEX, Math.sin(a) * HEX] as const;
  });
  for (let row = 0, cy = -half; cy < half + HEX; row++, cy += HEX * 1.5) {
    for (let cx = -half + (row % 2) * (w / 2); cx < half + w; cx += w) hexEdges(g, corners, cx, cy);
  }
  g.stroke({ width: 2, color: 0x12433f, alpha: 0.6 });
}

/** One wandering crack, as x, y pairs. */
function crack(rng: ReturnType<typeof createRng>): number[] {
  let x = rng.range(-ARENA_HALF, ARENA_HALF);
  let y = rng.range(-ARENA_HALF, ARENA_HALF);
  let angle = rng.range(0, Math.PI * 2);
  const points = [x, y];
  for (let k = 0; k < 7; k++) {
    angle += rng.range(-0.8, 0.8);
    const step = rng.range(30, 90);
    x = Math.min(ARENA_HALF, Math.max(-ARENA_HALF, x + Math.cos(angle) * step));
    y = Math.min(ARENA_HALF, Math.max(-ARENA_HALF, y + Math.sin(angle) * step));
    points.push(x, y);
  }
  return points;
}

function trace(g: Graphics, points: readonly number[]): void {
  g.moveTo(points[0], points[1]);
  for (let k = 2; k < points.length; k += 2) g.lineTo(points[k], points[k + 1]);
}

/** Jagged cracks across the floor, the same every time. */
function fissures(g: Graphics): void {
  const rng = createRng("rift", "arena");
  const cracks = Array.from({ length: FISSURES }, () => crack(rng));
  for (const [width, alpha] of [
    [14, 0.07],
    [3, 0.45],
  ] as const) {
    for (const points of cracks) trace(g, points);
    g.stroke({ width, color: 0x2affc8, alpha });
  }
}

/** The grid's thin lines, then its major ones over them. */
const GRID_STROKES = [
  { major: false, color: 0x1c2750, alpha: 0.5 },
  { major: true, color: 0x2c3a72, alpha: 0.75 },
] as const;

function gridLines(g: Graphics, major: boolean): void {
  for (let v = -ARENA_HALF + GRID; v < ARENA_HALF; v += GRID) {
    if (((v + ARENA_HALF) % MAJOR === 0) !== major) continue;
    g.moveTo(v, -ARENA_HALF).lineTo(v, ARENA_HALF);
    g.moveTo(-ARENA_HALF, v).lineTo(ARENA_HALF, v);
  }
}

/** A cross where major lines meet. */
function crosses(g: Graphics): void {
  for (let x = -ARENA_HALF + MAJOR; x < ARENA_HALF; x += MAJOR) {
    for (let y = -ARENA_HALF + MAJOR; y < ARENA_HALF; y += MAJOR) {
      g.moveTo(x - 9, y).lineTo(x + 9, y);
      g.moveTo(x, y - 9).lineTo(x, y + 9);
    }
  }
  g.stroke({ width: 3, color: 0x5668b8, alpha: 0.7 });
}

function squares(g: Graphics): void {
  for (const { major, color, alpha } of GRID_STROKES) {
    gridLines(g, major);
    g.stroke({ width: 2, color, alpha });
  }
  crosses(g);
}

/** What differs between the stages' backdrops. */
export const BACKDROPS: Record<StageId, { clear: number; outside: number; border: number }> = {
  grid: { clear: 0x070a17, outside: 0x020308, border: 0x8a6bff },
  rift: { clear: 0x04100f, outside: 0x010605, border: 0x2affc8 },
  foundry: { clear: 0x120a08, outside: 0x070302, border: 0xd9763a },
};

const FLOORS: Record<StageId, (g: Graphics) => void> = {
  grid: squares,
  rift: (g) => {
    lattice(g);
    fissures(g);
  },
  foundry: foundryFloor,
};

/** Arena floor and border, in world coordinates. Built once; only the camera moves it. */
export function createArena(stage: StageId): Graphics {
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
  g.fill({ color: BACKDROPS[stage].outside, alpha: 0.85 });

  FLOORS[stage](g);

  const border = [
    [44, 0.05],
    [24, 0.1],
    [12, 0.3],
    [4, 1],
  ] as const;
  for (const [width, alpha] of border) {
    g.rect(-ARENA_HALF, -ARENA_HALF, size, size).stroke({ width, color: BACKDROPS[stage].border, alpha });
  }
  return g;
}

function canvas2d(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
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
  texture.source.addressMode = "repeat";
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

/** Colours of the parallax: soft clouds, far specks and near ones. */
const SKIES: Record<StageId, { clouds: string[]; dim: string[]; bright: string[] }> = {
  grid: {
    clouds: ["rgba(70,40,170,0.16)", "rgba(20,90,150,0.13)", "rgba(130,30,110,0.09)"],
    dim: ["rgba(150,170,255,0.45)", "rgba(200,200,255,0.3)"],
    bright: ["rgba(120,220,255,0.55)", "rgba(190,150,255,0.5)"],
  },
  rift: {
    clouds: ["rgba(10,130,100,0.16)", "rgba(20,80,80,0.15)", "rgba(150,90,20,0.08)"],
    dim: ["rgba(130,255,215,0.4)", "rgba(200,255,235,0.25)"],
    bright: ["rgba(90,255,200,0.55)", "rgba(255,200,110,0.45)"],
  },
  // Furnace glow and embers.
  foundry: {
    clouds: ["rgba(190,70,20,0.2)", "rgba(120,40,20,0.18)", "rgba(200,120,30,0.1)"],
    dim: ["rgba(255,150,80,0.4)", "rgba(255,200,140,0.25)"],
    bright: ["rgba(255,130,50,0.55)", "rgba(255,190,90,0.45)"],
  },
};

/** Two screen-space layers that scroll slower than the world, behind the grid. */
export class Parallax {
  readonly view = new Container();
  private readonly far: TilingSprite;
  private readonly near: TilingSprite;

  constructor(stage: StageId) {
    const sky = SKIES[stage];
    const clouds = scatter(9, 70, 190, sky.clouds);
    const dim = scatter(90, 0.6, 1.3, sky.dim);
    const bright = scatter(26, 1, 2.2, sky.bright);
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
        g.addColorStop(1, "rgba(0,0,0,0)");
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
