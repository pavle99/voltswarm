import { expect, test } from "vitest";

import { EXCESS_SHARE, GATES, SHIELD_SECONDS } from "../src/sim/bosses/guard.ts";
import { damageEnemy } from "../src/sim/combat.ts";
import { BOSS_SECONDS, DT, RUN_SECONDS } from "../src/sim/constants.ts";
import { step } from "../src/sim/step.ts";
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
  expect(w.boss).toBeTruthy();
  const phases = new Set<string>();
  let shots = 0;
  for (let i = 0; i < 1500; i++) {
    step(w, still);
    phases.add(w.boss!.phase);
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
    w.guard.shield = 0;
    w.guard.room = 1e9;
    damageEnemy(w, w.boss!, 1e9, "arc");
  }
  step(w, still);
  expect(w.status).toBe("won");
});

test("a huge hit only takes the boss down to its next shield", () => {
  const w = beforeBoss();
  const boss = w.boss!;
  w.guard.room = 1e9;
  damageEnemy(w, boss, 1e9, "arc");
  expect(boss.hp).toBeCloseTo((boss.maxHp * 2) / 3);
  expect(w.guard.shield).toBe(SHIELD_SECONDS);
  damageEnemy(w, boss, 1e9, "arc");
  expect(boss.hp).toBeCloseTo((boss.maxHp * 2) / 3);
  const before = w.enemies.count;
  step(w, still);
  expect(w.enemies.count).toBeGreaterThan(before + 10);
});

test("damage above the boss rate mostly glances off", () => {
  const w = beforeBoss();
  const boss = w.boss!;
  w.stats.critChance = 0;
  w.guard.room = 100;
  damageEnemy(w, boss, 1100, "arc");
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
