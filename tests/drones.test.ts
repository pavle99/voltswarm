import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { computeStats } from "../src/sim/stats.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, EnemyKind, EvolutionId, World } from "../src/sim/types.ts";
import { evolutionOffers, evolve, PATHS } from "../src/sim/upgrades/evolutions.ts";
import { MAX_DRONES } from "../src/sim/weapons/drone-state.ts";
import { droneStats, HIVE, WOLFPACK } from "../src/sim/weapons/drones.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

/** A world whose only weapon is the Drones, evolved if `path` is given, with no crits, spawns or extra drones. */
function armed(level: number, path?: EvolutionId): World {
  const w = createWorld("drones");
  w.weapons = [{ id: "drones", level, boost: 1, timer: 0 }];
  w.passives.splitter = 1;
  w.godMode = true;
  w.stats.critChance = 0;
  w.nextElite = w.swarm.next = 1e9;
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

function addBoss(w: World, x: number, y: number): Enemy {
  const boss = dummy(w, x, y, "boss", 1e9);
  enterFight(w, boss, "core");
  w.bossSpawned = true;
  boss.phaseT = 1e9;
  w.bosses[0].fight.guard.room = 1e9;
  return boss;
}

/** Runs without spawns, calling `each` after every tick. */
function run(w: World, ticks: number, each: () => void = () => {}, input = still): void {
  for (let i = 0; i < ticks; i++) {
    w.spawnBudget = -1e9;
    w.events.clear();
    step(w, { ...input });
    each();
  }
}

const flock = (w: World) => w.drones.items.slice(0, w.drones.count);
const out = (w: World) => flock(w).filter((d) => d.phase !== "docked");
const lost = (e: Enemy) => e.maxHp - e.hp;
const farthest = (w: World) => Math.max(...flock(w).map((d) => Math.hypot(d.x - w.player.x, d.y - w.player.y)));
const fired = (w: World, kind: string) =>
  w.events.items.slice(0, w.events.count).filter((e) => e.type === "fire" && e.kind === kind);

test("every level hits harder, flies longer and recharges faster, with more drones along the way", () => {
  for (let level = 2; level <= 5; level++) {
    const now = droneStats(level);
    const before = droneStats(level - 1);
    expect(now.damage > before.damage && now.flight > before.flight && now.recharge < before.recharge).toBe(true);
    expect(now.drones).toBeGreaterThanOrEqual(before.drones);
  }
  expect(droneStats(5).drones).toBeGreaterThan(droneStats(1).drones);
});

test("drones wait by the ship while nothing is in reach", () => {
  const w = armed(5);
  dummy(w, 900, 0);
  run(w, 120);
  expect(w.drones.count).toBe(droneStats(5).drones);
  expect(out(w)).toHaveLength(0);
  expect(farthest(w)).toBeLessThan(120);
});

test("they fly out to a far enemy, ram it, and come back to recharge", () => {
  const w = armed(1);
  const e = dummy(w, 300, 0);
  let far = 0;
  let homecomings = 0;
  let before = out(w).length;
  let bites = 0;
  run(w, 600, () => {
    far = Math.max(far, farthest(w));
    bites += fired(w, "dronebite").length;
    const now = out(w).length;
    if (now < before) homecomings++;
    before = now;
  });
  expect(far).toBeGreaterThan(260);
  expect(homecomings).toBeGreaterThan(1);
  expect(bites).toBeGreaterThan(3);
  expect(lost(e) / droneStats(1).damage).toBeCloseTo(Math.round(lost(e) / droneStats(1).damage));
  expect(w.damageBy.drones).toBeCloseTo(lost(e));
});

test("they reach enemies on every side of a ship that stands still", () => {
  const w = armed(5);
  const ring = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return dummy(w, Math.cos(a) * 250, Math.sin(a) * 250);
  });
  run(w, 600);
  expect(ring.every((e) => lost(e) > 0)).toBe(true);
});

test("no two go after the same enemy while others are free", () => {
  const w = armed(5);
  for (let i = 0; i < 12; i++) dummy(w, Math.cos(i) * 280, Math.sin(i) * 280);
  let shared = 0;
  let most = 0;
  run(w, 400, () => {
    const targets = flock(w).flatMap((d) => (d.target >= 0 ? [d.target] : []));
    most = Math.max(most, targets.length);
    if (new Set(targets).size < targets.length) shared++;
  });
  expect(most).toBeGreaterThan(2);
  expect(shared).toBe(0);
});

test("some drones are out nearly all the time", () => {
  const w = armed(1);
  for (let i = 0; i < 12; i++) dummy(w, Math.cos(i) * 250, Math.sin(i) * 250);
  run(w, 60);
  let idle = 0;
  run(w, 900, () => {
    if (out(w).length === 0) idle++;
  });
  expect(idle).toBeLessThan(180);
});

test("they turn in curves, not on the spot", () => {
  const w = armed(5);
  for (let i = 0; i < 12; i++) dummy(w, Math.cos(i) * 250, Math.sin(i) * 250);
  let sharpest = 0;
  let angles: number[] = [];
  run(w, 400, () => {
    const now = flock(w).map((d) => (d.phase === "out" && d.chase > 0.05 ? d.angle : NaN));
    now.forEach((a, i) => {
      if (Math.abs(a - angles[i]) < Math.PI) sharpest = Math.max(sharpest, Math.abs(a - angles[i]));
    });
    angles = now;
  });
  expect(sharpest).toBeGreaterThan(0);
  expect(sharpest).toBeLessThan(0.6);
});

test("Splitter and Twin Core add drones, in every form and within the pool", () => {
  for (const path of [undefined, ...PATHS.drones]) {
    const flown = (extra: number) => {
      const w = armed(5, path);
      w.stats.extraProjectiles = extra;
      run(w, 1);
      return w.drones.count;
    };
    expect(flown(1)).toBe(flown(0) + 1);
    expect(flown(5)).toBe(flown(0) + 5);
    expect(flown(500)).toBe(MAX_DRONES);
  }
});

test("a target that vanishes is dropped for another", () => {
  const w = armed(1);
  const first = dummy(w, 200, 0);
  run(w, 5);
  expect(flock(w).some((d) => d.target === first.id)).toBe(true);
  first.dead = true;
  const second = dummy(w, -200, 0);
  run(w, 240);
  expect(lost(second)).toBeGreaterThan(0);
  expect(flock(w).some((d) => d.target === first.id)).toBe(false);
});

test("they keep up with the ship through blinks and never wander off", () => {
  for (const path of [undefined, ...PATHS.drones]) {
    const w = armed(5, path);
    w.loadout.ship = "wisp";
    w.stats.moveSpeed = 420;
    for (let i = 0; i < 200; i++) dummy(w, Math.cos(i) * i * 7, Math.sin(i) * i * 7, "drifter");
    let far = 0;
    for (let i = 0; i < 900; i++) {
      w.dash.cooldown = i % 60 ? 1 : 0;
      run(w, 1, () => {}, { x: Math.sin(i / 90), y: Math.cos(i / 90), dash: i % 60 === 0 } as typeof still);
      far = Math.max(far, farthest(w));
    }
    expect(far).toBeLessThan(900);
    // Everyone is back soon after there is nothing left to hunt.
    for (let i = 0; i < w.enemies.count; i++) w.enemies.items[i].dead = true;
    run(w, 240);
    expect(out(w)).toHaveLength(0);
  }
});

test("they fly through the boss, a bite for each pass", () => {
  for (const path of [undefined, ...PATHS.drones]) {
    const w = armed(5, path);
    w.stats.extraProjectiles = 0;
    const boss = addBoss(w, 260, 0);
    let bites = 0;
    let before = 0;
    run(w, 300, () => {
      if (lost(boss) > before) bites++;
      before = lost(boss);
    });
    expect(bites).toBeGreaterThan(5);
    // Never more than one bite of each drone per third of a second.
    expect(bites).toBeLessThan((300 / 60) * 3 * w.drones.count);
  }
});

test("the Drones evolve with Splitter, crowd path first", () => {
  const w = armed(5);
  expect(evolutionOffers(w).map((o) => o.id)).toStrictEqual([...PATHS.drones]);
  w.passives = {};
  expect(evolutionOffers(w)).toStrictEqual([]);
});

/** Damage to a crowd and to one tough enemy in it, over ten seconds. */
function trial(path?: EvolutionId): { tough: number; crowd: number } {
  const w = armed(5, path);
  const tough = dummy(w, 150, 0, "bulwark", 1e8);
  const crowd = Array.from({ length: 60 }, (_, i) =>
    dummy(w, Math.cos(i * 2.4) * (80 + i * 4), Math.sin(i * 2.4) * (80 + i * 4), "drifter"),
  );
  run(w, 600);
  return { tough: lost(tough), crowd: crowd.reduce((sum, e) => sum + lost(e), 0) };
}

test("Hive is a big, busy cloud that tears through a crowd", () => {
  expect(HIVE.drones).toBeGreaterThan(2 * droneStats(5).drones);
  const hive = trial("hive");
  expect(hive.crowd).toBeGreaterThan(1.5 * trial().crowd);
  expect(hive.crowd).toBeGreaterThan(trial("wolfpack").crowd);
  const w = armed(5, "hive");
  for (let i = 0; i < 40; i++) dummy(w, Math.cos(i) * 200, Math.sin(i) * 200);
  run(w, 300);
  let flying = 0;
  run(w, 300, () => (flying += out(w).length / w.drones.count));
  expect(flying / 300).toBeGreaterThan(0.7);
});

test("Wolfpack stays on the toughest enemy", () => {
  const pack = trial("wolfpack");
  expect(pack.tough).toBeGreaterThan(3 * trial("hive").tough);
  expect(pack.tough).toBeGreaterThan(3 * trial().tough);
  expect(pack.crowd).toBeGreaterThan(0);
});

test("Wolfpack bites harder the longer it hunts one enemy, up to a limit, and starts over on the next", () => {
  const w = armed(5, "wolfpack");
  const first = dummy(w, 150, 0);
  const bites: number[] = [];
  let before = 0;
  run(w, 900, () => {
    // Two drones may bite in one tick, so only the ramp's direction is compared.
    if (lost(first) > before) bites.push(lost(first) - before);
    before = lost(first);
  });
  const top = WOLFPACK.damage * (1 + WOLFPACK.step * WOLFPACK.most);
  expect(bites[0]).toBeCloseTo(WOLFPACK.damage);
  expect(Math.min(...bites.slice(-10))).toBeCloseTo(top);
  first.dead = true;
  const second = dummy(w, -150, 0);
  let fresh = 0;
  run(w, 200, () => (fresh ||= lost(second)));
  expect(fresh).toBeGreaterThan(0);
  expect(fresh).toBeLessThan(top);
});

test("Wolfpack leaves everything for the boss", () => {
  const w = armed(5, "wolfpack");
  const tough = dummy(w, 200, 0, "bulwark", 2e9);
  run(w, 60);
  expect(w.weapons[0].target).toBe(tough.id);
  const boss = addBoss(w, -260, 0);
  run(w, 300);
  expect(w.weapons[0].target).toBe(boss.id);
  expect(lost(boss)).toBeGreaterThan(0);
});

test("a run resumes exactly with drones in flight, in every form", () => {
  for (const path of [undefined, ...PATHS.drones]) {
    const w = armed(5, path);
    // Stats are worked out again on loading, which would undo a forced crit chance.
    w.stats = computeStats(w);
    const wander = (world: World, ticks: number) => {
      for (let i = 0; i < ticks; i++) step(world, { x: Math.sin(world.tick / 40), y: Math.cos(world.tick / 40) });
    };
    for (let i = 0; i < 150; i++) dummy(w, Math.cos(i) * (40 + i * 2), Math.sin(i) * (40 + i * 2), "drifter", 200);
    wander(w, 50);
    expect(out(w).length).toBeGreaterThan(0);
    const copy = restoreRun(serializeRun(w))!;
    expect(copy.drones.count).toBe(w.drones.count);
    wander(w, 200);
    wander(copy, 200);
    expect(w.damageBy.drones).toBeGreaterThan(0);
    expect(serializeRun(copy)).toBe(serializeRun(w));
  }
});
