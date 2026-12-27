// The atlas draws on a canvas, so this file needs the DOM types.
/// <reference lib="dom" />
import { expect, test, vi } from "vitest";

import { createAtlas } from "../src/render/art/atlas.ts";
import { enemyPose, PIECES, type Pose } from "../src/render/art/parts.ts";
import { HULLS, TRAILS } from "../src/render/art/ships.ts";
import { ENEMY_KINDS } from "../src/sim/enemies/enemy-core.ts";
import { SHIPS } from "../src/sim/meta/meta.ts";
import type { EnemyKind, EnemyPhase } from "../src/sim/types.ts";

const PHASES: EnemyPhase[] = [
  "chase",
  "windup",
  "lunge",
  "recover",
  "aim",
  "blinkWindup",
  "fuse",
  "pull",
  "vent",
  "stringing",
  "wire",
  "stoke",
  "march",
  "roll",
  "rebound",
];

function pose(kind: EnemyKind, phase: EnemyPhase, t: number, time = 0): Pose {
  const out: Pose = { sx: 0, sy: 0, partAngle: 0, partScale: 0 };
  enemyPose(out, kind, phase, t, time, 7);
  return out;
}

test("no motion draws an enemy smaller than it is", () => {
  for (const kind of Object.keys(ENEMY_KINDS) as EnemyKind[])
    for (const phase of PHASES)
      for (let step = 0; step <= 40; step++) {
        const p = pose(kind, phase, (step % 11) / 10, step * 0.13);
        expect(Math.min(p.sx, p.sy, p.partScale)).toBeGreaterThanOrEqual(1);
      }
});

test("a dart stretches into its lunge and a spitter opens its jaws before the shot", () => {
  expect(pose("dart", "windup", 1).sx).toBeGreaterThan(pose("dart", "windup", 0).sx);
  expect(pose("dart", "lunge", 0).sx).toBeGreaterThan(pose("dart", "windup", 1).sx);
  expect(pose("spitter", "chase", 0.5).partAngle).toBe(0);
  expect(pose("spitter", "aim", 1).partAngle).toBeGreaterThan(pose("spitter", "aim", 0.3).partAngle);
  expect(pose("spitter", "recover", 1).partAngle).toBe(0);
});

test("the pieces cover a texture exactly once", () => {
  expect(PIECES.reduce((area, [, , w, h]) => area + w * h, 0)).toBe(1);
});

test("every ship has a hull that covers its hit circle, inside its cell, and a trail", () => {
  for (const id of Object.keys(SHIPS) as (keyof typeof SHIPS)[]) {
    const { outline } = HULLS[id];
    const reach: number[] = [];
    for (let i = 0; i < outline.length; i += 2) reach.push(Math.hypot(outline[i], outline[i + 1]));
    expect(Math.max(...reach)).toBeGreaterThanOrEqual(1);
    // The cell is 128 pixels around a hull unit of 40.
    expect(Math.max(...outline.map(Math.abs))).toBeLessThanOrEqual(1.5);
    expect(TRAILS[id].strands.length).toBeLessThanOrEqual(2);
    expect(TRAILS[id].points).toBeLessThanOrEqual(18);
  }
});

vi.mock("pixi.js", () => ({
  CanvasSource: class {
    update(): void {}
  },
  Rectangle: class {
    x: number;
    y: number;
    width: number;
    height: number;
    constructor(x: number, y: number, width: number, height: number) {
      this.x = x;
      this.y = y;
      this.width = width;
      this.height = height;
    }
  },
  Texture: class {
    readonly frame: unknown;
    constructor(options: { frame?: unknown }) {
      this.frame = options.frame;
    }
  },
}));

test("every texture fits in the atlas", () => {
  // A canvas context that accepts any call and any property.
  const any: unknown = new Proxy(() => any, { get: () => any, set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => any }) });
  expect(() => createAtlas()).not.toThrow();
  vi.unstubAllGlobals();
});
