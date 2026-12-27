/** Pulse's mastery: the Aftershock form and the Harvest mod. */
import { expect, test } from "vitest";

import { damageEnemy } from "../src/sim/combat.ts";
import { dropGem } from "../src/sim/loot/gems.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import type { ModId } from "../src/sim/mods/info.ts";
import { CULL } from "../src/sim/mods/tuning.ts";
import type { Enemy, EvolutionId, World } from "../src/sim/types.ts";
import { AFTERSHOCK } from "../src/sim/weapons/aftershock.ts";
import { dummy, emptyWorld, lost, run, seen } from "./mythic-world.ts";

function armed(evolved?: EvolutionId, mods: ModId[] = []): World {
  const w = emptyWorld();
  w.weapons = [{ id: "pulse", level: 5, boost: 1, timer: 0, evolved, mods }];
  return w;
}

const slay = (w: World, e: Enemy): void => damageEnemy(w, e, 1e9, "trait");
const newest = (w: World) => w.rings.items[w.rings.count - 1];

test("an Aftershock ring starts where the ship was a moment ago", () => {
  const w = armed("aftershock");
  run(w, 1);
  w.weapons[0].timer = 2;
  run(w, 120, { x: 1, y: 0 });
  const then = w.player.x;
  run(w, AFTERSHOCK.every * AFTERSHOCK.samples, { x: 1, y: 0 });
  w.rings.count = 0;
  w.weapons[0].timer = 0;
  run(w, 1, { x: 1, y: 0 });
  expect(w.player.x - newest(w).x).toBeGreaterThan(100);
  expect(Math.abs(newest(w).x - then)).toBeLessThan(40);
});

test("strong enemies send out a ring where they die, however they die", () => {
  const w = armed("aftershock");
  w.weapons[0].timer = 1e9;
  const strong = dummy(w, 900, 0, AFTERSHOCK.strongHp);
  const near = dummy(w, 1000, 0);
  run(w, 2);
  slay(w, strong);
  run(w, 1);
  run(w, 1);
  expect(newest(w).x).toBe(900);
  run(w, 30);
  expect(lost(near)).toBeGreaterThan(0);
});

test("weak enemies die quietly, and an elite never does", () => {
  const w = armed("aftershock");
  w.weapons[0].timer = 1e9;
  const weak = dummy(w, 900, 0, AFTERSHOCK.strongHp - 1);
  const elite = dummy(w, -900, 0, 10);
  elite.elite = true;
  run(w, 2);
  slay(w, weak);
  run(w, 2);
  expect(w.rings.count).toBe(0);
  slay(w, elite);
  run(w, 2);
  expect(w.rings.count).toBe(1);
});

test("death rings can't chain faster than their gap", () => {
  const w = armed("aftershock");
  w.weapons[0].timer = 1e9;
  // A line of strong enemies, each frail enough for the last one's ring to kill.
  const line = Array.from({ length: 20 }, (_, i) => dummy(w, 900 + 60 * i, 0, AFTERSHOCK.strongHp));
  run(w, 2);
  slay(w, line[0]);
  let rings = 0;
  for (let tick = 0; tick < 600; tick++) {
    run(w, 1);
    rings += seen(w, "fire", "aftershock");
  }
  expect(rings).toBeLessThanOrEqual(1 + Math.floor(10 / AFTERSHOCK.deathGap));
});

test("Splitter adds echoes to an Aftershock ring", () => {
  const w = armed("aftershock");
  w.stats.extraProjectiles = 2;
  run(w, 1);
  expect(w.rings.count).toBe(3);
});

function gemAt(w: World, x: number): void {
  dropGem(w, w.player.x + x, w.player.y, 1);
}

test.each([undefined, "undertow", "nova", "aftershock"] as const)("Harvest draws in gems with %s", (form) => {
  const w = armed(form, ["harvest"]);
  // Nova waits for something to hit.
  dummy(w, 0, 100);
  gemAt(w, 200);
  run(w, 40);
  expect(w.gems.count === 0 || w.gems.items[0].pulled).toBe(true);
});

test("without Harvest the rings leave gems lying", () => {
  const w = armed();
  gemAt(w, 200);
  run(w, 40);
  expect(w.gems.items[0].pulled).toBe(false);
});

/** A ring of enemies round the ship, replaced as they fall. */
function fight(mods: ModId[], hp: number) {
  const w = armed("aftershock", mods);
  const spot = (i: number): [number, number] => {
    const radius = 60 + 40 * (i % 5);
    return [w.player.x + Math.cos(i * 2.4) * radius, w.player.y + Math.sin(i * 2.4) * radius];
  };
  let made = 0;
  for (; made < 40; made++) dummy(w, ...spot(made), hp, "drifter");
  w.player.hp = 1;
  const state = { slowed: false, burning: false, nearDeath: false, reach: 0, hits: 0 };
  for (let tick = 0; tick < 1200; tick++) {
    run(w, 1);
    w.pickups.count = 0;
    const alive = w.enemies.items.slice(0, w.enemies.count);
    state.hits += seen(w, "hit") + seen(w, "crit");
    state.slowed ||= alive.some((e) => e.slow > 0);
    state.nearDeath ||= alive.some((e) => !e.dead && e.hp <= e.maxHp * CULL.below);
    state.burning ||= w.modState.patches.length > 0;
    state.reach += alive.reduce((sum, e) => sum + Math.hypot(e.x - w.player.x, e.y - w.player.y), 0);
    while (w.enemies.count < 40) dummy(w, ...spot(made++), hp, "drifter");
  }
  return { ...state, dealt: w.damageBy.pulse ?? 0, kills: w.kills, healed: w.player.hp > 1 };
}

test.each(["echo", "fracture", "splinter", "opener"] as const)("%s adds damage to Aftershock", (mod) => {
  expect(fight([mod], 1e7).dealt).toBeGreaterThan(fight([], 1e7).dealt);
});

test("Overload and Repulsor work on Aftershock", () => {
  const plain = fight([], 1e7);
  const loaded = fight(["overload"], 1e7);
  expect(loaded.dealt / loaded.hits).toBeGreaterThan(plain.dealt / plain.hits);
  expect(loaded.hits).toBeLessThan(plain.hits);
  expect(fight(["repulsor"], 1e7).reach).toBeGreaterThan(plain.reach);
});

test("Chill, Cinders, Leech and Cull work on Aftershock", () => {
  expect(fight(["chill"], 1e7).slowed).toBe(true);
  expect(fight(["cinders"], 30).burning).toBe(true);
  expect(fight(["leech"], 30).healed).toBe(true);
  const culled = fight(["cull"], 300);
  expect(culled.kills).toBeGreaterThan(0);
  expect(culled.nearDeath).toBe(false);
});

test("a run saved mid-quake resumes exactly", () => {
  const w = armed("aftershock", ["harvest"]);
  for (let i = 0; i < 12; i++) dummy(w, 150 + 10 * i, 30 * i - 150, i % 2 ? 400 : 1e6);
  gemAt(w, 220);
  run(w, 75, { x: -1, y: 0 });
  expect(w.rigs.pulse.trail.length).toBeGreaterThan(0);
  expect(w.rigs.pulse.watched.length).toBeGreaterThan(0);
  const copy = restoreRun(serializeRun(w))!;
  // Restoring works the stats out afresh, crits included.
  copy.stats.critChance = 0;
  run(w, 400, { x: 0, y: 1 });
  run(copy, 400, { x: 0, y: 1 });
  expect(serializeRun(copy)).toBe(serializeRun(w));
});
