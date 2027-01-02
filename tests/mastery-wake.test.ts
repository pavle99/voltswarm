import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { DT } from "../src/sim/constants.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import type { ModId } from "../src/sim/mods/info.ts";
import { step } from "../src/sim/step.ts";
import type { World } from "../src/sim/types.ts";
import { REKINDLE, rekindle } from "../src/sim/weapons/rekindle.ts";
import { inLoop, SNARE } from "../src/sim/weapons/snare.ts";
import { SETTLE } from "../src/sim/weapons/wake.ts";
import { dummy, emptyWorld, lost, seen } from "./mythic-world.ts";

function armed(mods: ModId[] = []): World {
  const w = emptyWorld();
  w.weapons = [{ id: "wake", level: 5, boost: 1, timer: 0, evolved: "snare", mods }];
  return w;
}

/** Walks `ticks` of a way given as a direction per tick. Returns how many loops went off. */
function walk(w: World, ticks: number, way: (i: number) => { x: number; y: number }): number {
  let loops = 0;
  for (let i = 0; i < ticks; i++) {
    w.events.clear();
    step(w, way(i));
    loops += seen(w, "fire", "snare");
  }
  return loops;
}

/** The way round a circle of this radius, starting at its lowest point. */
const round = (w: World, radius: number) => (i: number) => {
  const a = (i * w.stats.moveSpeed * DT) / radius;
  return { x: Math.cos(a), y: -Math.sin(a) };
};
const lap = (w: World, radius: number): number => Math.ceil((2 * Math.PI * radius) / (w.stats.moveSpeed * DT));

/** Straight stretches: a direction and how many ticks to hold it. */
function legs(w: World, ...path: [number, number, number][]): number {
  let loops = 0;
  for (const [x, y, ticks] of path) loops += walk(w, ticks, () => ({ x, y }));
  return loops;
}

test("a circle closes one loop, which detonates what is inside and nothing outside", () => {
  const w = armed();
  const inside = dummy(w, 0, -180);
  const outside = dummy(w, 0, -600);
  expect(walk(w, lap(w, 180) + 10, round(w, 180))).toBe(1);
  expect(lost(inside)).toBeGreaterThanOrEqual(SNARE.blast);
  expect(lost(outside)).toBe(0);
  expect(w.damageBy.wake).toBeGreaterThanOrEqual(SNARE.blast);
});

test("crossing an older stretch of the trail closes a loop", () => {
  const w = armed();
  const inside = dummy(w, 100, 100);
  // Right, down, left past the start, and up across the first stretch.
  expect(legs(w, [1, 0, 70], [0, 1, 55], [-1, 0, 70], [0, -1, 70])).toBe(1);
  expect(lost(inside)).toBeGreaterThanOrEqual(SNARE.blast);
});

test("jitter, a tight turn and doubling back close nothing", () => {
  const jitter = armed();
  expect(walk(jitter, 400, (i) => ({ x: i % 16 < 8 ? 1 : -1, y: 0 }))).toBe(0);
  const wiggle = armed();
  expect(walk(wiggle, 400, round(wiggle, 30))).toBe(0);
  const back = armed();
  expect(legs(back, [1, 0, 110], [0, 1, 12], [-1, 0, 110])).toBe(0);
});

test("a boss only partly inside a loop is hit", () => {
  const w = armed();
  const boss = dummy(w, 180, -180, 1e6, "boss");
  enterFight(w, boss, "core");
  w.bossSpawned = true;
  boss.phaseT = 1e9;
  w.bosses[0].fight.guard.room = 1e9;
  boss.radius = 60;
  // Its middle is outside the circle round (0, -180) of radius 140, but its body is not.
  walk(w, lap(w, 140) + 10, round(w, 140));
  expect(lost(boss)).toBeGreaterThan(0);
});

test("a blink breaks the loop", () => {
  const w = armed();
  w.loadout.ship = "wisp";
  const way = round(w, 180);
  expect(walk(w, lap(w, 180) + 10, (i) => ({ ...way(i), dash: i === 90 }))).toBe(0);
});

test("loops recharge, and Overload stretches it", () => {
  for (const [mods, rate] of [
    [[], 1],
    [["overload"], 0.85],
  ] as [ModId[], number][]) {
    const w = armed(mods);
    walk(w, lap(w, 180) + 5, round(w, 180));
    const left = w.rigs.wake.ready;
    walk(w, 10, () => ({ x: 0, y: 0 }));
    expect(left - w.rigs.wake.ready).toBeCloseTo(10 * DT * rate);
  }
});

test("Splitter lets a loop reach further", () => {
  const hit = (extra: number) => {
    const w = armed();
    w.stats.extraProjectiles = extra;
    const e = dummy(w, 180 + 75, -180);
    walk(w, lap(w, 180) + 10, round(w, 180));
    return lost(e) >= SNARE.blast;
  };
  expect(hit(0)).toBe(false);
  expect(hit(2)).toBe(true);
});

test.each(["echo", "cinders", "overload", "repulsor", "fracture", "chill", "splinter", "cull", "leech", "opener"])(
  "the loop works with %s",
  (mod) => {
    const w = armed([mod as ModId]);
    const e = dummy(w, 0, -180);
    expect(walk(w, lap(w, 180) + 30, round(w, 180))).toBe(1);
    expect(lost(e)).toBeGreaterThanOrEqual(SNARE.blast);
  },
);

test("Rekindle lights the trail round a kill, less each time, until it is spent", () => {
  const w = armed(["rekindle"]);
  walk(w, 60, () => ({ x: 1, y: 0 }));
  const ember = w.embers.items[2];
  const full = ember.full;
  let turns = 0;
  let burnt = 0;
  while (turns < 50) {
    ember.life = 0.01;
    const e = dummy(w, ember.x, ember.y, 1);
    e.dead = true;
    rekindle(w, w.weapons[0], e);
    if (ember.life === 0.01) break;
    burnt += ember.life;
    turns++;
  }
  expect(turns).toBeGreaterThan(1);
  expect(burnt).toBeLessThan((full * REKINDLE.share) / (1 - REKINDLE.share));
});

test("only a kill on the trail rekindles it", () => {
  const w = armed(["rekindle"]);
  walk(w, 60, () => ({ x: 1, y: 0 }));
  const ember = w.embers.items[2];
  ember.life = 0.5;
  const off = dummy(w, ember.x, ember.y + 300);
  off.dead = true;
  rekindle(w, w.weapons[0], off);
  expect(ember.life).toBe(0.5);
  const on = dummy(w, ember.x, ember.y, 1);
  walk(w, 30, () => ({ x: 0, y: 0 }));
  expect(on.dead).toBe(true);
  expect(ember.life).toBeGreaterThan(1);
});

test("a run saved in the middle of a loop carries on the same", () => {
  const w = armed(["rekindle"]);
  dummy(w, 0, -180);
  const way = round(w, 180);
  walk(w, 150, way);
  const copy = restoreRun(serializeRun(w))!;
  // Stats are worked out anew on restore, which would bring back the crits these tests turn off.
  copy.stats.critChance = 0;
  const rest = (i: number) => way(i + 150);
  const ticks = lap(w, 180) - 140;
  expect(walk(w, ticks, rest)).toBe(1);
  expect(walk(copy, ticks, rest)).toBe(1);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});

test("inside and outside a loop", () => {
  const square = [0, 0, 10, 0, 10, 10, 0, 10];
  expect(inLoop(square, 5, 5)).toBe(true);
  expect(inLoop(square, 15, 5)).toBe(false);
});

test("the circle round a standing ship goes off as a loop, lap after lap", () => {
  const w = armed();
  const pressed = dummy(w, 30, 0);
  expect(walk(w, 600, () => ({ x: 0, y: 0 }))).toBeGreaterThanOrEqual(4);
  expect(lost(pressed)).toBeGreaterThanOrEqual(4 * SNARE.blast);
});

test("stopping and flying on closes no loop between the trail and the circle", () => {
  const w = armed();
  // Out, stand long enough for the fire to leave the ship but not to come round, and on.
  expect(legs(w, [1, 0, 70], [0, 0, SETTLE + 20], [1, 0, 60])).toBe(0);
  expect(legs(w, [0, 0, SETTLE + 20], [0, -1, 60])).toBe(0);
});
