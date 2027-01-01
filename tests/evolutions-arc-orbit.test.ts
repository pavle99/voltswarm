import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { computeStats } from "../src/sim/stats.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, EvolutionId, WeaponId, World } from "../src/sim/types.ts";
import { EVOLUTION_PASSIVE, evolve } from "../src/sim/upgrades/evolutions.ts";
import { STORM } from "../src/sim/weapons/arc.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

function evolved(weapon: WeaponId, id: EvolutionId): World {
  const w = createWorld(id);
  w.weapons = [{ id: weapon, level: 5, boost: 1, timer: 0 }];
  w.passives[EVOLUTION_PASSIVE[weapon]] = 1;
  w.godMode = true;
  w.nextElite = 1e9;
  evolve(w, id);
  w.stats.critChance = 0;
  return w;
}

/** An enemy that stays put and doesn't die. */
function post(w: World, x: number, y: number, hp = 1e6): Enemy {
  const e = addEnemy(w, "bulwark", x, y)!;
  e.speed = 0;
  e.hp = e.maxHp = hp;
  return e;
}

function shoot(w: World, x: number, y: number, vx: number): void {
  Object.assign(w.shots.acquire()!, { x, y, px: x, py: y, vx, vy: 0, radius: 6, damage: 1, life: 100, dead: false });
}

test("Stormweb slows what it strikes, and the slow wears off", () => {
  const w = evolved("arc", "stormweb");
  const e = post(w, 200, 0);
  e.speed = 100;
  step(w, still);
  expect(e.slow).toBeGreaterThan(0);
  const x = e.x;
  w.weapons[0].timer = 1e9;
  step(w, still);
  expect(x - e.x).toBeLessThan(1);
  for (let i = 0; i < 60; i++) step(w, still);
  expect(e.slow).toBeLessThanOrEqual(0);
});

test("Thunderhead stays on the toughest enemy and ramps up", () => {
  const w = evolved("arc", "thunderhead");
  const weak = post(w, 100, 0, 1e5);
  const tough = post(w, 400, 0);
  const hits: number[] = [];
  let hp = tough.hp;
  for (let i = 0; i < 600; i++) {
    step(w, still);
    if (tough.hp < hp) hits.push(hp - tough.hp);
    hp = tough.hp;
  }
  expect(w.weapons[0].target).toBe(tough.id);
  expect(hits[0]).toBeCloseTo(STORM.damage);
  expect(hits.at(-1)).toBeCloseTo(STORM.damage * (1 + STORM.ramp * STORM.maxRamp));
  // Too far from the target for a splash.
  expect(weak.hp).toBe(weak.maxHp);
});

test("Thunderhead goes for the boss first", () => {
  const w = evolved("arc", "thunderhead");
  post(w, 100, 0);
  const boss = addEnemy(w, "boss", 300, 0)!;
  enterFight(w, boss, "core");
  w.bossSpawned = true;
  step(w, still);
  expect(w.weapons[0].target).toBe(boss.id);
});

test("Grinder destroys shots before they reach the ship, and reaches only close", () => {
  const w = evolved("orbit", "grinder");
  w.godMode = false;
  const far = post(w, 200, 0);
  const near = post(w, 0, 40);
  shoot(w, -200, 0, 220);
  const hp = w.player.hp;
  near.damage = 0;
  for (let i = 0; i < 120; i++) step(w, still);
  expect(w.shots.count).toBe(0);
  expect(w.player.hp).toBe(hp);
  expect(far.hp).toBe(far.maxHp);
  expect(near.hp).toBeLessThan(near.maxHp);
});

test("Thunderhead and Grinder resume exactly, mid-ramp", () => {
  const w = evolved("arc", "thunderhead");
  w.weapons.push({ id: "orbit", level: 5, boost: 1, timer: 0 });
  w.passives.magnet = 1;
  evolve(w, "grinder");
  // Restoring recomputes stats, so undo the test's override.
  w.stats = computeStats(w);
  post(w, 300, 0);
  for (let i = 0; i < 100; i++) addEnemy(w, "drifter", Math.cos(i) * (100 + i * 3), Math.sin(i) * (100 + i * 3));
  const play = (world: World, ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      world.events.clear();
      step(world, still);
      world.status = "playing";
      world.pendingLevels = 0;
    }
  };
  play(w, 50);
  expect(w.weapons[0].ramp).toBeGreaterThan(0);
  const copy = restoreRun(serializeRun(w))!;
  play(w, 400);
  play(copy, 400);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});
