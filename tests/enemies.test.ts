import { expect, test } from "vitest";

import { spawnStress } from "../src/sim/enemies/spawner.ts";
import { SpatialGrid } from "../src/sim/grid.ts";
import { Pool } from "../src/sim/pool.ts";
import { step } from "../src/sim/step.ts";
import { createWorld } from "../src/sim/world.ts";

test("pool recycles released objects without allocating", () => {
  const pool = new Pool(2, () => ({ n: 0 }));
  const a = pool.acquire()!;
  const b = pool.acquire()!;
  expect(pool.acquire()).toBe(null);
  pool.release(0);
  expect(pool.items[0]).toBe(b);
  expect(pool.acquire()).toBe(a);
});

test("grid query returns everything inside the circle", () => {
  const grid = new SpatialGrid(100, 10, 8);
  grid.insert(0, 0, 0);
  grid.insert(1, 14, 0);
  grid.insert(2, 90, 90);
  grid.insert(3, 500, 500); // outside the area: clamped to a corner cell
  const n = grid.query(0, 0, 15);
  const found = [...grid.found.subarray(0, n)].toSorted((a, b) => a - b);
  expect(found).toStrictEqual([0, 1]);
  expect(grid.query(95, 95, 4)).toBeGreaterThanOrEqual(1);
});

test("enemies spawn out of view and close in on the player", () => {
  const w = createWorld("chase");
  w.weapons.length = 0;
  w.godMode = true;
  while (w.enemies.count === 0) step(w, { x: 0, y: 0 });
  const e = w.enemies.items[0];
  const before = Math.hypot(e.x, e.y);
  expect(before).toBeGreaterThan(500);
  for (let i = 0; i < 120; i++) step(w, { x: 0, y: 0 });
  expect(Math.hypot(e.x, e.y)).toBeLessThan(before - 100);
});

test("a seed reproduces the spawn sequence", () => {
  const run = () => {
    const w = createWorld("repeat");
    w.godMode = true;
    for (let i = 0; i < 900; i++) step(w, { x: 0, y: 0 });
    return w.enemies.items.slice(0, w.enemies.count).map((e) => `${e.kind}:${e.x.toFixed(3)},${e.y.toFixed(3)}`);
  };
  expect(run()).toStrictEqual(run());
});

test("stress spawn adds enemies and protects the player", () => {
  const w = createWorld("stress");
  spawnStress(w, 2000);
  expect(w.enemies.count).toBe(2000);
  for (let i = 0; i < 120; i++) step(w, { x: 0, y: 0 });
  expect(w.player.hp).toBe(w.player.maxHp);
});
