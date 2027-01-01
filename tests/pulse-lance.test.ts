import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { EnemyKind, EvolutionId, WeaponId, World } from "../src/sim/types.ts";
import { EVOLUTION_PASSIVE, evolve } from "../src/sim/upgrades/evolutions.ts";
import { DAYBREAK, DAYBREAK_FADE, RAILGUN } from "../src/sim/weapons/lance.ts";
import { ECHO_SHARE } from "../src/sim/weapons/pulse-ring.ts";
import { NOVA, pulseStats, UNDERTOW } from "../src/sim/weapons/pulse.ts";
import { updateWeapons } from "../src/sim/weapons/update.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

/** A world with one maxed weapon, evolved if `path` is given, and no crits. */
function armed(id: WeaponId, path?: EvolutionId): World {
  const w = createWorld("paths");
  w.weapons = [{ id, level: 5, boost: 1, timer: 0 }];
  w.passives[EVOLUTION_PASSIVE[id]] = 1;
  w.godMode = true;
  w.stats.critChance = 0;
  if (path) evolve(w, path);
  return w;
}

/** An enemy that stands still and survives. */
function dummy(w: World, x: number, y: number, kind: EnemyKind = "bulwark", hp = 1e6) {
  const e = addEnemy(w, kind, x, y)!;
  e.speed = 0;
  e.hp = e.maxHp = hp;
  return e;
}

const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(w, still);
};

const lost = (e: { hp: number; maxHp: number }) => Math.round(e.maxHp - e.hp);

test("a plain ring weakens as it spreads", () => {
  const w = armed("pulse");
  const near = dummy(w, 100, 0);
  const far = dummy(w, 0, 290);
  run(w, 60);
  expect(lost(near)).toBe(pulseStats(5).damage);
  expect(lost(far)).toBeLessThan(pulseStats(5).damage / 4);
});

test("Splitter's extra rings are weaker", () => {
  const w = armed("pulse");
  w.stats.extraProjectiles = 2;
  const e = dummy(w, 100, 0);
  run(w, 90);
  expect(lost(e)).toBe(Math.round(pulseStats(5).damage * (1 + 2 * ECHO_SHARE)));
});

test("Undertow drags enemies in, but not onto the player", () => {
  const w = armed("pulse", "undertow");
  const e = dummy(w, 300, 0, "drifter");
  run(w, 120);
  expect(e.x).toBeLessThan(250);
  expect(e.x).toBeGreaterThanOrEqual(UNDERTOW.hold);
});

test("Nova crushes the toughest enemy and the boss, splashes the rest and leaves shots", () => {
  const w = armed("pulse", "nova");
  const tough = dummy(w, 200, 0, "bulwark", 2e6);
  const weak = dummy(w, -200, 0);
  const boss = dummy(w, 0, 250, "boss");
  enterFight(w, boss, "core");
  w.bossSpawned = true;
  boss.phaseT = 1e9;
  // Past the boss's own damage limit, which is tested with the boss.
  w.bosses[0].fight.guard.room = 1e9;
  Object.assign(w.shots.acquire()!, { x: 0, y: -300, vx: 0, vy: 0, radius: 6, damage: 1, life: 100 });
  run(w, 2);
  // The boss comes first, so the tough one is only splashed.
  expect(lost(boss)).toBe(NOVA.damage);
  expect(lost(tough)).toBe(Math.round(NOVA.damage * NOVA.splash));
  expect(lost(weak)).toBe(Math.round(NOVA.damage * NOVA.splash));
  expect(w.shots.count).toBe(1);
});

test("Nova stays charged until something is in reach", () => {
  const w = armed("pulse", "nova");
  const e = dummy(w, NOVA.radius + 200, 0);
  // Weapons alone, so that no spawned enemy wanders into reach.
  for (let i = 0; i < 600; i++) updateWeapons(w);
  expect(lost(e)).toBe(0);
  e.x = 200;
  for (let i = 0; i < 10; i++) updateWeapons(w);
  expect(lost(e)).toBe(NOVA.damage);
});

test("Daybreak fades with distance", () => {
  const w = armed("lance", "daybreak");
  const near = dummy(w, 150, 0);
  const far = dummy(w, 0, DAYBREAK_FADE.far + 50);
  run(w, DAYBREAK.ticks);
  expect(lost(near)).toBe(DAYBREAK.damage);
  expect(lost(far)).toBe(Math.round(DAYBREAK.damage * DAYBREAK_FADE.edge));
});

test("Railgun charges, then hits the toughest enemy hardest", () => {
  const w = armed("lance", "railgun");
  const front = dummy(w, 200, 0);
  const tough = dummy(w, 600, 0, "bulwark", 2e6);
  const aside = dummy(w, 0, 200);
  run(w, RAILGUN.charge - 1);
  expect(lost(tough)).toBe(0);
  run(w, 1);
  expect(lost(tough)).toBe(RAILGUN.damage);
  expect(lost(front)).toBe(Math.round(RAILGUN.damage * RAILGUN.pierce));
  expect(lost(aside)).toBe(0);
});

test("Nova and Railgun resume exactly, mid-charge", () => {
  const w = createWorld("focus-save", [], { ...createWorld("x").loadout, lance: true });
  w.godMode = true;
  w.weapons = (["pulse", "lance"] as const).map((id) => ({ id, level: 5, boost: 1, timer: 0 }));
  w.passives = { plating: 1, targeting: 1 };
  evolve(w, "nova");
  evolve(w, "railgun");
  for (let i = 0; i < 100; i++) dummy(w, Math.cos(i) * (150 + i * 3), Math.sin(i) * (150 + i * 3), "drifter", 50);
  run(w, 20);
  expect(w.weapons[1].sweep).toBeGreaterThan(0);
  const copy = restoreRun(serializeRun(w))!;
  run(w, 600);
  run(copy, 600);
  expect(w.kills).toBeGreaterThan(0);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});
