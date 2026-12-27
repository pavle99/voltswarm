/** Orbit's mastery: the Boomerang form and the Parry mod. */
import { expect, test } from "vitest";

import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import type { ModId } from "../src/sim/mods/info.ts";
import { CULL } from "../src/sim/mods/tuning.ts";
import type { Enemy, EvolutionId, World } from "../src/sim/types.ts";
import { BOOMERANG } from "../src/sim/weapons/boomerang.ts";
import { PARRY } from "../src/sim/weapons/orbit-parry.ts";
import { GRINDER } from "../src/sim/weapons/orbit.ts";
import { dummy, emptyWorld, lost, run, seen } from "./mythic-world.ts";

function armed(evolved?: EvolutionId, mods: ModId[] = []): World {
  const w = emptyWorld();
  w.weapons = [{ id: "orbit", level: 5, boost: 1, timer: 0, evolved, mods }];
  return w;
}

/** An enemy shot that hangs where it is put. */
function shot(w: World, x: number, y: number): void {
  const s = w.shots.acquire()!;
  s.x = s.px = x;
  s.y = s.py = y;
  s.vx = s.vy = 0;
  s.radius = 7;
  s.damage = 1;
  s.life = 60;
}

const flightTicks = Math.round(BOOMERANG.flight * 60);

test("a thrown blade cuts on the way out and again on the way back", () => {
  const w = armed("boomerang");
  w.stats.extraProjectiles = -(BOOMERANG.blades - 1);
  dummy(w, 300, 0);
  run(w, 1);
  // Put in the way once the blade is off, so it isn't what was aimed at.
  const e = dummy(w, 130, 0);
  run(w, flightTicks / 2);
  expect(lost(e)).toBe(BOOMERANG.damage);
  run(w, flightTicks / 2);
  expect(lost(e)).toBe(2 * BOOMERANG.damage);
});

test("blades wait at home until there is something in range", () => {
  const w = armed("boomerang");
  run(w, 120);
  for (let i = 0; i < w.blades.count; i++) {
    const b = w.blades.items[i];
    expect(Math.hypot(b.x - w.player.x, b.y - w.player.y)).toBeCloseTo(BOOMERANG.rest);
  }
  expect(w.rigs.orbit.thrown).toBe(0);
});

test("blades take turns, at different enemies", () => {
  const w = armed("boomerang");
  const targets = [dummy(w, 300, 0), dummy(w, -300, 0), dummy(w, 0, 300), dummy(w, 0, -300)];
  run(w, 130);
  for (const e of targets) expect(lost(e)).toBeGreaterThan(0);
});

test("Splitter adds a blade to the Boomerang", () => {
  const w = armed("boomerang");
  w.stats.extraProjectiles = 1;
  run(w, 1);
  expect(w.blades.count).toBe(BOOMERANG.blades + 1);
});

test.each([undefined, "maelstrom", "grinder", "boomerang"] as const)("Parry catches shots with %s", (form) => {
  const w = armed(form, ["parry"]);
  const near = dummy(w, 0, -250);
  run(w, 1);
  // On a blade, or just inside the Grinder's edge.
  const b = w.blades.items[0];
  if (form === "grinder") shot(w, w.player.x + GRINDER.radius, w.player.y);
  else shot(w, b.x, b.y);
  const before = lost(near);
  run(w, 1);
  expect(w.shots.count).toBe(0);
  expect(seen(w, "block")).toBe(1);
  expect(seen(w, "arc")).toBe(1);
  expect(lost(near)).toBeGreaterThan(before);
});

test("without Parry a plain blade lets shots by", () => {
  const w = armed();
  run(w, 1);
  shot(w, w.blades.items[0].x, w.blades.items[0].y);
  run(w, 1);
  expect(w.shots.count).toBe(1);
});

test("Parry's spark goes no further than its range", () => {
  const w = armed(undefined, ["parry"]);
  const far = dummy(w, PARRY.range + 100, 0);
  run(w, 1);
  shot(w, w.blades.items[0].x, w.blades.items[0].y);
  run(w, 1);
  expect(w.shots.count).toBe(0);
  expect(lost(far)).toBe(0);
});

/** A ring of enemies round the ship, replaced as they fall. */
function fight(mods: ModId[], hp: number) {
  const w = armed("boomerang", mods);
  const spot = (i: number): [number, number] => {
    const radius = 90 + 40 * (i % 5);
    return [w.player.x + Math.cos(i * 2.4) * radius, w.player.y + Math.sin(i * 2.4) * radius];
  };
  let made = 0;
  for (; made < 40; made++) dummy(w, ...spot(made), hp, "drifter");
  w.player.hp = 1;
  const seenSoFar = { slowed: false, burning: false, nearDeath: false };
  for (let tick = 0; tick < 1200; tick++) {
    run(w, 1);
    w.pickups.count = 0;
    const alive: Enemy[] = w.enemies.items.slice(0, w.enemies.count);
    seenSoFar.slowed ||= alive.some((e) => e.slow > 0);
    seenSoFar.nearDeath ||= alive.some((e) => !e.dead && e.hp <= e.maxHp * CULL.below);
    seenSoFar.burning ||= w.modState.patches.length > 0;
    while (w.enemies.count < 40) dummy(w, ...spot(made++), hp, "drifter");
  }
  return { ...seenSoFar, dealt: w.damageBy.orbit ?? 0, kills: w.kills, healed: w.player.hp > 1 };
}

test.each(["echo", "fracture", "splinter", "opener"] as const)("%s adds damage to the Boomerang", (mod) => {
  expect(fight([mod], 1e7).dealt).toBeGreaterThan(fight([], 1e7).dealt);
});

test("Chill, Cinders, Leech and Cull work on the Boomerang", () => {
  expect(fight(["chill"], 1e7).slowed).toBe(true);
  expect(fight(["cinders"], 30).burning).toBe(true);
  expect(fight(["leech"], 30).healed).toBe(true);
  const culled = fight(["cull"], 600);
  expect(culled.kills).toBeGreaterThan(0);
  expect(culled.nearDeath).toBe(false);
});

test("a run saved with blades in the air resumes exactly", () => {
  const w = armed("boomerang", ["parry"]);
  for (let i = 0; i < 12; i++) dummy(w, 200 + 10 * i, 30 * i - 150);
  run(w, 40);
  expect(w.rigs.orbit.flights.some((f) => f.ticks > 0)).toBe(true);
  const copy = restoreRun(serializeRun(w))!;
  // Restoring works the stats out afresh, crits included.
  copy.stats.critChance = 0;
  run(w, 300, { x: 1, y: 0 });
  run(copy, 300, { x: 1, y: 0 });
  expect(serializeRun(copy)).toBe(serializeRun(w));
});
