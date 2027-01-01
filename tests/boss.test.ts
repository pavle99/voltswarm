import { expect, test } from "vitest";

import { armGuard, EXCESS_SHARE, GATES, SHIELD_SECONDS } from "../src/sim/bosses/guard.ts";
import { damageEnemy } from "../src/sim/combat.ts";
import { BOSS_SECONDS, DT, RUN_SECONDS } from "../src/sim/constants.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { step } from "../src/sim/step.ts";
import type { EvolutionId, StageId } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

/** A world a moment before the boss is due, with nothing else going on. */
function beforeBoss() {
  const w = createWorld("boss");
  w.weapons.length = 0;
  w.godMode = true;
  w.tick = Math.floor(BOSS_SECONDS / DT) - 1;
  step(w, still);
  step(w, still);
  return w;
}

test("the boss arrives on time and uses both telegraphed attacks", () => {
  const w = beforeBoss();
  expect(w.bosses).toHaveLength(1);
  const phases = new Set<string>();
  let shots = 0;
  for (let i = 0; i < 1500; i++) {
    step(w, still);
    phases.add(w.bosses[0].phase);
    shots = Math.max(shots, w.shots.count);
    w.events.clear();
  }
  expect(phases.has("chargeWindup") && phases.has("charge") && phases.has("novaWindup")).toBeTruthy();
  expect(shots).toBeGreaterThanOrEqual(20);
});

test("killing the boss wins the run", () => {
  const w = beforeBoss();
  // A hit per shield, then the killing one.
  for (let i = 0; i <= GATES.length; i++) {
    w.bosses[0].fight.guard.shield = 0;
    w.bosses[0].fight.guard.room = 1e9;
    damageEnemy(w, w.bosses[0], 1e9, "arc");
  }
  step(w, still);
  expect(w.status).toBe("won");
});

test("a huge hit only takes the boss down to its next shield", () => {
  const w = beforeBoss();
  const boss = w.bosses[0];
  w.bosses[0].fight.guard.room = 1e9;
  damageEnemy(w, boss, 1e9, "arc");
  expect(boss.hp).toBeCloseTo((boss.maxHp * 2) / 3);
  expect(w.bosses[0].fight.guard.shield).toBe(SHIELD_SECONDS);
  damageEnemy(w, boss, 1e9, "arc");
  expect(boss.hp).toBeCloseTo((boss.maxHp * 2) / 3);
  const before = w.enemies.count;
  step(w, still);
  expect(w.enemies.count).toBeGreaterThan(before + 10);
});

test("damage above the boss rate mostly glances off", () => {
  const w = beforeBoss();
  const boss = w.bosses[0];
  w.stats.critChance = 0;
  w.bosses[0].fight.guard.room = 100;
  // The fight has only begun: nothing beyond the rate gets through yet.
  damageEnemy(w, boss, 1100, "arc");
  expect(boss.maxHp - boss.hp).toBeCloseTo(100);
  // Well behind the pace, a little of it does.
  w.time += 10;
  damageEnemy(w, boss, 1000, "arc");
  expect(boss.maxHp - boss.hp).toBeCloseTo(100 + 1000 * EXCESS_SHARE);
});

test("the run is lost if the boss outlives the clock", () => {
  const w = beforeBoss();
  w.godMode = false;
  w.player.hp = w.player.maxHp = 1e9;
  w.tick = Math.floor(RUN_SECONDS / DT);
  step(w, still);
  expect(w.status).toBe("lost");
});

/** Seconds until the boss falls to a steady stream of hits from one weapon, `perSecond` in all. */
function fightSeconds(perSecond: number, evolved: EvolutionId | undefined, stage: StageId = "grid"): number {
  const w = createWorld("fight", [], { ...defaultLoadout(), stage });
  w.weapons.length = 0;
  w.godMode = true;
  // The hits are dealt by hand, so the usual swarm would only get in the way.
  w.spawnBudget = -1e9;
  w.tick = Math.floor(BOSS_SECONDS / DT) - 1;
  step(w, still);
  step(w, still);
  // Too slow to fire by itself.
  w.weapons.push({ id: "arc", level: 5, boost: 1, timer: 1e9, evolved });
  w.stats.critChance = 0;
  while (w.status === "playing" && w.time < RUN_SECONDS) {
    for (const b of w.bosses) damageEnemy(w, b, perSecond * DT * b.maxHp, "arc");
    step(w, still);
    w.events.clear();
  }
  return w.time - BOSS_SECONDS;
}

test("however strong the build, a boss lasts about 30 seconds, or 19 against a single-target form", () => {
  for (const stage of ["grid", "rift"] as const)
    // From a strong build's damage to a hundred times that, in boss healths per second.
    for (const perSecond of [0.5, 50]) {
      const crowd = fightSeconds(perSecond, "stormweb", stage);
      expect(crowd).toBeGreaterThan(27);
      expect(crowd).toBeLessThan(32);
      const focus = fightSeconds(perSecond, "thunderhead", stage);
      expect(focus).toBeGreaterThan(18);
      expect(focus).toBeLessThan(21);
    }
});

test("a boss that arrives later keeps the same pace", () => {
  const w = beforeBoss();
  const boss = w.bosses[0];
  w.stats.critChance = 0;
  w.time = BOSS_SECONDS + 300;
  armGuard(w, boss);
  w.bosses[0].fight.guard.room = 0;
  damageEnemy(w, boss, 1000, "arc");
  expect(boss.hp).toBe(boss.maxHp);
  w.time += 10;
  damageEnemy(w, boss, 1000, "arc");
  expect(boss.maxHp - boss.hp).toBeCloseTo(1000 * EXCESS_SHARE);
});

test("a build below the boss rate deals all its damage", () => {
  for (const seconds of [26, 40])
    expect(fightSeconds(1 / seconds, undefined)).toBeCloseTo(seconds + 2 * SHIELD_SECONDS, 0);
});
