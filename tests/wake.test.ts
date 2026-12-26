import { expect, test } from "vitest";

import { DT, MAX_EMBERS } from "../src/sim/constants.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { computeStats } from "../src/sim/stats.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, EnemyKind, EvolutionId, World } from "../src/sim/types.ts";
import { evolutionOffers, evolve, PATHS } from "../src/sim/upgrades/evolutions.ts";
import { updateWeapons } from "../src/sim/weapons/update.ts";
import { AFTERBURNER, LIVEWIRE, wakeStats } from "../src/sim/weapons/wake.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };
const right = { x: 1, y: 0 };

/** A world whose only weapon is the Wake, evolved if `path` is given, and no crits. */
function armed(level: number, path?: EvolutionId): World {
  const w = createWorld("wake");
  w.weapons = [{ id: "wake", level, boost: 1, timer: 0 }];
  w.passives.thrusters = 1;
  w.godMode = true;
  w.stats.critChance = 0;
  if (path && !evolve(w, path)) throw new Error(`could not evolve into ${path}`);
  return w;
}

/** An enemy that stands still and survives. */
function dummy(w: World, x: number, y: number, kind: EnemyKind = "bulwark", hp = 1e6): Enemy {
  const e = addEnemy(w, kind, x, y)!;
  e.speed = 0;
  e.hp = e.maxHp = hp;
  return e;
}

const run = (w: World, ticks: number, input = still) => {
  for (let i = 0; i < ticks; i++) step(w, { ...input });
};

/** Walks right from the origin, leaving a trail. */
const trail = (w: World, ticks = 60) => run(w, ticks, right);

const lost = (e: Enemy) => Math.round(e.maxHp - e.hp);

test("only moving lays a trail, and it burns out", () => {
  const w = armed(1);
  run(w, 60);
  expect(w.embers.count).toBe(0);
  run(w, 30, right);
  expect(w.embers.count).toBeGreaterThan(3);
  run(w, Math.ceil(wakeStats(1).life / DT) + 1);
  expect(w.embers.count).toBe(0);
});

test("the trail burns what stands on it once per interval, and nothing beside it", () => {
  const w = armed(5);
  const on = dummy(w, 60, 0);
  const beside = dummy(w, 60, 120);
  trail(w, 30);
  const before = lost(on);
  const seconds = 1.2;
  run(w, Math.round(seconds / DT));
  const { damage, rehit } = wakeStats(5);
  const burns = (lost(on) - before) / damage;
  expect(Math.abs(burns - seconds / rehit)).toBeLessThanOrEqual(1);
  expect(Number.isInteger(burns)).toBe(true);
  expect(lost(beside)).toBe(0);
  expect(w.damageBy.wake).toBe(lost(on));
});

test("every level is longer lasting, wider and stronger", () => {
  for (let level = 2; level <= 5; level++) {
    const now = wakeStats(level);
    const before = wakeStats(level - 1);
    expect(now.life > before.life && now.width > before.width && now.damage > before.damage).toBe(true);
  }
});

test("Splitter widens the trail", () => {
  const width = (extra: number) => {
    const w = armed(3);
    w.stats.extraProjectiles = extra;
    trail(w, 20);
    return w.embers.items[0].width;
  };
  expect(width(0)).toBe(wakeStats(3).width);
  expect(width(2)).toBeGreaterThan(width(1));
  expect(width(1)).toBeGreaterThan(width(0));
});

test("a blink breaks the trail", () => {
  const w = armed(1);
  w.loadout.ship = "wisp";
  run(w, 20, right);
  step(w, { x: 1, y: 0, dash: true });
  run(w, 20, right);
  for (let i = 0; i < w.embers.count; i++) {
    const m = w.embers.items[i];
    expect(Math.hypot(m.x - m.fromX, m.y - m.fromY)).toBeLessThan(60);
  }
});

test("the longest trail at a very high speed fits its pool", () => {
  const w = armed(5, "livewire");
  w.stats.moveSpeed = 600;
  for (let i = 0; i < 900; i++) step(w, { x: Math.sin(i / 60), y: Math.cos(i / 60) });
  expect(w.embers.count).toBeGreaterThan(100);
  expect(w.embers.count).toBeLessThan(MAX_EMBERS);
});

test("the Wake evolves with Thrusters, crowd path first", () => {
  const w = armed(5);
  expect(evolutionOffers(w).map((o) => o.id)).toStrictEqual([...PATHS.wake]);
  w.passives = {};
  expect(evolutionOffers(w)).toStrictEqual([]);
});

test("Livewire stays far longer, covers more ground and burns a whole crowd", () => {
  expect(LIVEWIRE.life).toBeGreaterThan(wakeStats(5).life);
  expect(LIVEWIRE.width).toBeGreaterThan(wakeStats(5).width);
  const w = armed(5, "livewire");
  // Far enough apart that they don't push each other off it.
  const crowd = Array.from({ length: 10 }, (_, i) => dummy(w, 10 + (i % 5) * 50, i < 5 ? -40 : 40, "drifter"));
  trail(w);
  run(w, 60);
  expect(crowd.every((e) => lost(e) >= LIVEWIRE.damage)).toBe(true);
});

test("Afterburner crushes the toughest enemy near it and splashes what it touches", () => {
  const w = armed(5, "afterburner");
  const tough = dummy(w, 100, 150, "bulwark", 2e6);
  const touched = dummy(w, 100, 0);
  const near = dummy(w, 100, -150);
  trail(w, 30);
  const strikes = lost(tough) / AFTERBURNER.damage;
  expect(strikes).toBeGreaterThanOrEqual(1);
  expect(Number.isInteger(strikes)).toBe(true);
  expect(lost(touched)).toBeGreaterThan(0);
  expect(lost(touched)).toBeLessThan(lost(tough));
  expect(lost(near)).toBe(0);
});

test("Afterburner goes for the boss first", () => {
  const w = armed(5, "afterburner");
  const tough = dummy(w, 100, 120, "bulwark", 1e9);
  const boss = dummy(w, 100, -200, "boss");
  w.boss = boss;
  w.bossSpawned = true;
  boss.phaseT = 1e9;
  w.guard.room = 1e9;
  run(w, 12, right);
  updateWeapons(w);
  expect(lost(boss)).toBeGreaterThan(0);
  expect(lost(tough)).toBe(0);
});

test("a run resumes exactly with a live trail, in every form", () => {
  for (const path of [undefined, ...PATHS.wake]) {
    const w = armed(5, path);
    // Stats are worked out again on loading, which would undo a forced crit chance.
    w.stats = computeStats(w);
    const wander = (world: World, ticks: number) => {
      for (let i = 0; i < ticks; i++) step(world, { x: Math.sin(world.tick / 40), y: Math.cos(world.tick / 40) });
    };
    for (let i = 0; i < 150; i++) dummy(w, Math.cos(i) * (40 + i * 2), Math.sin(i) * (40 + i * 2), "drifter", 200);
    wander(w, 50);
    expect(w.embers.count).toBeGreaterThan(0);
    const copy = restoreRun(serializeRun(w))!;
    expect(copy.embers.count).toBe(w.embers.count);
    wander(w, 120);
    wander(copy, 120);
    expect(w.damageBy.wake).toBeGreaterThan(0);
    expect(serializeRun(copy)).toBe(serializeRun(w));
  }
});
