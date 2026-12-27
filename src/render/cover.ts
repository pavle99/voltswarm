/** Cover, painted once per map: the Grid's blocks, the Rift's torn rock and the Foundry's tanks. */
import type { Graphics } from "pixi.js";

import type { Cover } from "../sim/terrain/terrain-state.ts";
import type { StageId } from "../sim/types.ts";

const TAU = Math.PI * 2;
/** How far the shadow falls down and to the right, which is what makes it read as standing up. */
const SHADOW = 12;
/** Darker than any floor. */
const SHADE = 0x02030a;

const ring = (c: Cover, points: number, turn: number, radius: (i: number) => number): number[] =>
  Array.from({ length: points }, (_, i) => {
    const a = turn + (i / points) * TAU;
    return [c.x + Math.cos(a) * radius(i), c.y + Math.sin(a) * radius(i)];
  }).flat();

const lower = (points: number[]): number[] => points.map((v) => v + SHADOW);

/** A clean eight-sided block with a lit edge. */
function block(g: Graphics, c: Cover): void {
  // The flat sides sit on the collision circle, the corners just outside it.
  const outer = ring(c, 8, Math.PI / 8, () => c.radius * 1.05);
  g.poly(lower(outer)).fill(SHADE);
  g.poly(outer).fill(0x141f45).stroke({ width: 4, color: 0x8a6bff });
  g.poly(ring(c, 8, Math.PI / 8, () => c.radius * 0.68))
    .fill(0x1b2a5c)
    .stroke({ width: 2, color: 0x7f9cff, alpha: 0.6 });
  const arm = c.radius * 0.24;
  g.moveTo(c.x - arm, c.y)
    .lineTo(c.x + arm, c.y)
    .moveTo(c.x, c.y - arm)
    .lineTo(c.x, c.y + arm)
    .stroke({ width: 3, color: 0x8a6bff, alpha: 0.8 });
}

/** A number from 0 to 1 that is always the same for the same place and index. */
const jitter = (c: Cover, i: number): number => {
  const v = Math.sin(c.x * 12.9898 + c.y * 78.233 + i * 37.719) * 43758.5453;
  return v - Math.floor(v);
};

/** A lump of torn rock with light showing through its splits. */
function rock(g: Graphics, c: Cover): void {
  const turn = jitter(c, 99) * TAU;
  // Every other point bites in, which is what makes it look torn.
  const outer = ring(c, 15, turn, (i) => c.radius * ((i % 2 ? 0.84 : 0.99) + 0.16 * jitter(c, i)));
  g.poly(lower(outer)).fill(SHADE);
  g.poly(outer).fill(0x10262b).stroke({ width: 4, color: 0x2a8f84 });
  g.poly(ring(c, 9, turn + 0.4, (i) => c.radius * (0.45 + 0.25 * jitter(c, i + 20)))).fill(0x17343a);
  for (let k = 0; k < 3; k++) {
    const a = turn + (k / 3) * TAU + jitter(c, k + 40);
    const bend = a + (jitter(c, k + 50) - 0.5) * 1.1;
    g.moveTo(c.x + Math.cos(a) * c.radius * 0.1, c.y + Math.sin(a) * c.radius * 0.1)
      .lineTo(c.x + Math.cos(bend) * c.radius * 0.5, c.y + Math.sin(bend) * c.radius * 0.5)
      .lineTo(c.x + Math.cos(a) * c.radius * 0.9, c.y + Math.sin(a) * c.radius * 0.9)
      .stroke({ width: 3, color: 0x2affc8, alpha: 0.75 });
  }
}

/** A round rusty tank seen from above, with a riveted lid. */
function tank(g: Graphics, c: Cover): void {
  g.circle(c.x + SHADOW, c.y + SHADOW, c.radius).fill(SHADE);
  g.circle(c.x, c.y, c.radius - 3)
    .fill(0x3a2318)
    .stroke({ width: 6, color: 0xa35a30 });
  g.circle(c.x, c.y, c.radius * 0.6)
    .fill(0x4a2d1d)
    .stroke({ width: 3, color: 0x7a4526 });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    g.circle(c.x + Math.cos(a) * c.radius * 0.78, c.y + Math.sin(a) * c.radius * 0.78, 3).fill(0xd9a066);
  }
  g.circle(c.x, c.y, c.radius * 0.16).fill(0xd9763a);
}

const PAINT: Record<StageId, (g: Graphics, c: Cover) => void> = { grid: block, rift: rock, foundry: tank };

export function paintCover(g: Graphics, stage: StageId, cover: readonly Cover[]): void {
  for (const c of cover) PAINT[stage](g, c);
}
