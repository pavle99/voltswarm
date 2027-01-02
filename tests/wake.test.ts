import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { DT, MAX_EMBERS } from "../src/sim/constants.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { computeStats } from "../src/sim/stats.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, EnemyKind, EvolutionId, World } from "../src/sim/types.ts";
import { evolutionOffers, evolve, PATHS } from "../src/sim/upgrades/evolutions.ts";
import { updateWeapons } from "../src/sim/weapons/update.ts";
import { AFTERBURNER, LIVEWIRE, RING, SETTLE, wakeStats } from "../src/sim/weapons/wake.ts";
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

const embersOf = (w: World) => w.embers.items.slice(0, w.embers.count);

test("flying lays a trail behind the ship, and it burns out", () => {
  const w = armed(1);
  run(w, 30, right);
  expect(w.embers.count).toBeGreaterThan(3);
  expect(embersOf(w).every((m) => m.y === 0 && m.x <= w.player.x)).toBe(true);
  expect(embersOf(w).every((m) => m.life <= wakeStats(1).life)).toBe(true);
});

test("the fire of a standing ship runs out from it and circles it, one lap at a time", () => {
  const w = armed(5, "livewire");
  run(w, SETTLE);
  expect(w.embers.count).toBe(0);
  run(w, 600);
  const ring = embersOf(w);
  expect(ring.every((m) => Math.hypot(m.x, m.y) < RING + 1)).toBe(true);
  // All round it: no stretch of the circle is left unlit.
  const angles = ring.map((m) => Math.atan2(m.y, m.x)).toSorted((a, b) => a - b);
  const gaps = angles.map((a, i) => (i ? a - angles[i - 1] : a + 2 * Math.PI - angles[angles.length - 1]));
  expect(Math.max(...gaps)).toBeLessThan(0.5);
  // Old laps don't pile up under the new one, long as Livewire burns.
  expect(w.embers.count).toBeLessThan((2 * Math.PI * RING) / 18 + 6);
});

test("the circle burns what presses against a standing ship, in every form", () => {
  for (const path of [undefined, ...PATHS.wake]) {
    const w = armed(path ? 5 : 1, path);
    const pressed = [0, 2, 4].map((a) => dummy(w, Math.cos(a) * 30, Math.sin(a) * 30, "drifter"));
    for (const e of pressed) e.radius = 10;
    run(w, 240);
    expect(pressed.every((e) => lost(e) > 0)).toBe(true);
  }
});

test("a short stop while steering lays nothing of its own", () => {
  const w = armed(5);
  run(w, 30, right);
  const laid = w.embers.count;
  run(w, SETTLE);
  expect(w.embers.count).toBe(laid);
  run(w, 30, right);
  expect(embersOf(w).every((m) => m.y === 0)).toBe(true);
});

test("stopping and flying on leaves no long line and no gap", () => {
  const w = armed(5, "livewire");
  const longest = () => Math.max(...embersOf(w).map((m) => Math.hypot(m.x - m.fromX, m.y - m.fromY)));
  run(w, 40, right);
  const stop = w.player.x;
  run(w, 100);
  run(w, 40, right);
  expect(longest()).toBeLessThan(25);
  // The trail picks up again from where the ship stood.
  expect(embersOf(w).some((m) => m.fromX === stop && m.fromY === 0 && m.x > stop && m.y === 0)).toBe(true);
});

test("a blink from the circle starts the fire anew at the ship", () => {
  const w = armed(5, "livewire");
  w.loadout.ship = "wisp";
  run(w, 100);
  step(w, { x: 0, y: 0, dash: true });
  const at = w.player.x;
  expect(at).toBeGreaterThan(100);
  run(w, 100);
  expect(embersOf(w).every((m) => Math.hypot(m.x - m.fromX, m.y - m.fromY) < 25)).toBe(true);
  expect(embersOf(w).some((m) => Math.hypot(m.x - at, m.y) < RING + 1)).toBe(true);
});

test("a run saved in the circle resumes exactly", () => {
  const w = armed(5, "livewire");
  w.stats = computeStats(w);
  run(w, 70);
  expect(w.embers.count).toBeGreaterThan(0);
  const copy = restoreRun(serializeRun(w))!;
  run(w, 90);
  run(copy, 90);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});

test("the trail burns what stands on it once per interval, and nothing beside it", () => {
  const w = armed(5);
  const on = dummy(w, 60, 0);
  const beside = dummy(w, 60, 500);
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

test("every level is longer lasting, wider and stronger, with more sparks", () => {
  for (let level = 2; level <= 5; level++) {
    const now = wakeStats(level);
    const before = wakeStats(level - 1);
    expect(now.life > before.life && now.width > before.width && now.damage > before.damage).toBe(true);
    expect(now.sparks).toBeGreaterThan(before.sparks);
  }
});

/** A trail laid well before any enemy arrives, and one round of sparks from it. */
function sparked(w: World, place: () => Enemy[]): Enemy[] {
  trail(w, 40);
  const enemies = place();
  const { x, y } = w.player;
  // Standing still from here on, so the trail stays as it is.
  run(w, 30);
  expect([w.player.x, w.player.y]).toStrictEqual([x, y]);
  return enemies.filter((e) => lost(e) > 0);
}

test("sparks jump from the trail to enemies near it, for less than standing in it", () => {
  const w = armed(5);
  const [near] = sparked(w, () => [dummy(w, 60, 150), dummy(w, 60, 600)]);
  const { damage, spark, width } = wakeStats(5);
  expect(150 - near.radius).toBeGreaterThan(width);
  expect(near.y).toBeCloseTo(150, -1);
  expect(Math.abs((lost(near) / (damage * spark)) % 1)).toBeLessThan(0.1);
  expect(lost(near)).toBeLessThan((damage * 0.5) / wakeStats(5).rehit);
});

test("a round of sparks starts at the trail and hits as many enemies as it has sparks", () => {
  const w = armed(5);
  w.stats.extraProjectiles = 1;
  trail(w, 40);
  for (let i = 0; i < 30; i++) dummy(w, 20 + i * 4, i % 2 ? 160 : -160);
  let jumps: { x: number; y: number }[] = [];
  for (let i = 0; i < 60 && jumps.length === 0; i++) {
    w.events.clear();
    step(w, { ...still });
    jumps = w.events.items.slice(0, w.events.count).filter((e) => e.type === "arc" && e.kind === "wake");
  }
  expect(jumps).toHaveLength(wakeStats(5).sparks + 1);
  const embers = w.embers.items.slice(0, w.embers.count).map((m) => `${m.x},${m.y}`);
  expect(jumps.every((e) => embers.includes(`${e.x},${e.y}`))).toBe(true);
});

test("sparks reach the boss", () => {
  const w = armed(5);
  trail(w, 40);
  const boss = dummy(w, 60, 220, "boss");
  enterFight(w, boss, "core");
  w.bossSpawned = true;
  boss.phaseT = 1e9;
  w.bosses[0].fight.guard.room = 1e9;
  for (let i = 0; i < 40; i++) updateWeapons(w);
  expect(lost(boss)).toBeGreaterThan(0);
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
  const near = dummy(w, 100, -500);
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
  enterFight(w, boss, "core");
  w.bossSpawned = true;
  boss.phaseT = 1e9;
  w.bosses[0].fight.guard.room = 1e9;
  run(w, 12, right);
  updateWeapons(w);
  expect(lost(boss)).toBeGreaterThan(0);
  // Only a spark.
  expect(lost(tough)).toBeLessThan(AFTERBURNER.damage / 2);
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
