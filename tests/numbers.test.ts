import { expect, test } from "vitest";

import { QUIET_OUTER, shipFade } from "../src/render/clarity.ts";
import { MERGE_CELL, MERGE_WINDOW, NumberPool } from "../src/render/effects/number-pool.ts";

const live = (pool: NumberPool) => pool.items.filter((n) => n.life > 0);
const age = (pool: NumberPool, seconds: number): void => {
  for (const n of pool.items) n.life -= seconds;
};

test("hits close in time and place add up into one number", () => {
  const pool = new NumberPool();
  for (let i = 0; i < 10; i++) pool.add(5 + i, 5, 40, "normal");
  expect(live(pool).map((n) => n.value)).toEqual([400]);
  pool.add(5 + MERGE_CELL * 3, 5, 40, "normal");
  expect(live(pool)).toHaveLength(2);
});

test("a number stops collecting once its window is over", () => {
  const pool = new NumberPool();
  pool.add(5, 5, 10, "normal");
  age(pool, MERGE_WINDOW - 0.05);
  pool.add(5, 5, 10, "normal");
  age(pool, 0.1);
  pool.add(5, 5, 10, "normal");
  expect(live(pool).map((n) => n.value)).toEqual([20, 10]);
});

test("crits are counted apart, and surge joins ordinary hits", () => {
  const pool = new NumberPool();
  pool.add(5, 5, 10, "normal");
  pool.add(5, 5, 30, "crit");
  pool.add(5, 5, 20, "surge");
  pool.add(5, 5, 30, "crit");
  expect(live(pool).map((n) => [n.style, n.value])).toEqual([
    ["surge", 30],
    ["crit", 60],
  ]);
});

test("there are fewer numbers around the ship", () => {
  const pool = new NumberPool();
  pool.focus(0, 0);
  pool.add(5, 5, 10, "normal");
  pool.add(5 + MERGE_CELL, 5, 10, "normal");
  expect(live(pool)).toHaveLength(1);
  pool.clear();
  pool.add(805, 5, 10, "normal");
  pool.add(805 + MERGE_CELL, 5, 10, "normal");
  expect(live(pool)).toHaveLength(2);
});

test("things fade only near the ship", () => {
  expect(shipFade(0, 0, 0.3)).toBeCloseTo(0.3);
  expect(shipFade(QUIET_OUTER, 0, 0.3)).toBe(1);
  expect(shipFade(Infinity, Infinity, 0.3)).toBe(1);
  const middle = shipFade(110, 0, 0.3);
  expect(middle).toBeGreaterThan(0.3);
  expect(middle).toBeLessThan(1);
});
