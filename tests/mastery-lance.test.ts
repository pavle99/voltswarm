/** Prism and Afterglow. */
import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import type { ModId } from "../src/sim/mods/info.ts";
import type { Enemy, EvolutionId, World } from "../src/sim/types.ts";
import { AFTERGLOW } from "../src/sim/weapons/lance-afterglow.ts";
import { PRISM } from "../src/sim/weapons/prism.ts";
import { dummy, emptyWorld, lost, run } from "./mythic-world.ts";

function armed(evolved: EvolutionId | undefined, ...mods: ModId[]): World {
  const w = emptyWorld();
  w.weapons = [{ id: "lance", level: 5, boost: 1, timer: 0, evolved, mods }];
  return w;
}

const at = (w: World, x: number, y: number, hp = 1e6): Enemy => dummy(w, w.player.x + x, w.player.y + y, hp, "drifter");

/** A zigzag no straight beam could follow. */
const zigzag = (w: World): Enemy[] => [at(w, 100, 0), at(w, 100, 150), at(w, 250, 150), at(w, 250, 300)];

test("the prism beam bounces on, lighter every time", () => {
  const w = armed("prism");
  const hurt = zigzag(w);
  run(w, 1);
  expect(lost(hurt[0])).toBeCloseTo(PRISM.damage);
  for (let i = 1; i < hurt.length; i++) expect(lost(hurt[i])).toBeCloseTo(lost(hurt[i - 1]) * PRISM.fade);
});

test("a bounce has a limited length, and each enemy is crossed once a shot", () => {
  const w = armed("prism");
  const first = at(w, 100, 0);
  const far = at(w, 100 + PRISM.hop + 60, 0);
  far.y += 200;
  run(w, 1);
  expect(lost(first)).toBeCloseTo(PRISM.damage);
  expect(lost(far)).toBe(0);
});

test("the beam goes for the boss first", () => {
  const w = armed("prism");
  at(w, 80, 0);
  const boss = dummy(w, w.player.x - 300, w.player.y, 1e6, "boss");
  enterFight(w, boss, "core");
  w.bosses[0].fight.guard.room = 1e6;
  run(w, 1);
  expect(lost(boss)).toBeCloseTo(PRISM.damage);
});

test("extra projectiles add bounces", () => {
  const reached = (extra: number): number => {
    const w = armed("prism");
    w.stats.extraProjectiles = extra;
    const ring = Array.from({ length: 16 }, (_, i) => {
      const angle = (i / 16) * Math.PI * 2;
      return at(w, Math.cos(angle) * 200, Math.sin(angle) * 200);
    });
    run(w, 1);
    return ring.filter((e) => lost(e) > 0).length;
  };
  expect(reached(1)).toBeGreaterThan(reached(0));
});

test.each([undefined, "daybreak", "railgun", "prism"] as const)("Afterglow burns the ground: %s", (form) => {
  const dealt = (mods: ModId[]): number => {
    const w = armed(form, ...mods);
    at(w, 150, 0);
    run(w, 240);
    return w.damageBy.lance!;
  };
  expect(dealt(["afterglow"])).toBeGreaterThan(dealt([]));
});

test("the ground stays bounded and goes out", () => {
  const w = armed("prism", "afterglow");
  zigzag(w);
  w.stats.cooldownMul = 0.05;
  run(w, 120);
  expect(w.rigs.lance.burns.length).toBe(AFTERGLOW.most);
  w.weapons[0].timer = 100;
  run(w, AFTERGLOW.ticks);
  expect(w.rigs.lance.burns).toHaveLength(0);
});

test("crossing stretches burn an enemy once a pulse, and set off no mods", () => {
  const w = armed("prism", "afterglow", "fracture", "splinter");
  const e = at(w, 100, 0);
  const x = w.player.x;
  const y = w.player.y;
  for (let i = 0; i < 5; i++)
    w.rigs.lance.burns.push({ x, y, x2: x + 300, y2: y, width: 20, damage: 10, ticks: AFTERGLOW.ticks });
  w.weapons[0].timer = 100;
  run(w, AFTERGLOW.ticks);
  expect(lost(e)).toBeCloseTo((10 * AFTERGLOW.ticks) / AFTERGLOW.everyTicks);
  expect(w.modState.strikes).toHaveLength(0);
});

/** Mods that need enemies that live through many hits to show. */
const HARDY = new Set<ModId>(["echo", "fracture", "splinter", "chill", "opener", "overload", "repulsor"]);

test.each([
  "echo",
  "fracture",
  "splinter",
  "cinders",
  "chill",
  "cull",
  "leech",
  "opener",
  "repulsor",
  "overload",
] as const)("%s works with the prism", (mod) => {
  const low = mod === "cull" ? Math.ceil(PRISM.damage * 1.04) : 30;
  const fight = (mods: ModId[]) => {
    const w = armed("prism", ...mods);
    w.player.hp = 1;
    for (let i = 0; i < 1200; i++) {
      while (w.enemies.count < 12) {
        const n = w.nextId;
        at(w, Math.cos(n) * 120, Math.sin(n) * 120, HARDY.has(mod) ? 1e6 : low);
      }
      run(w, 1);
    }
    const { items, count } = w.enemies;
    return [w.damageBy.lance, w.kills, w.player.hp, items.slice(0, count).map((e) => [e.slow, e.x])];
  };
  expect(fight([mod])).not.toStrictEqual(fight([]));
});

test("a run saved while the ground burns carries on the same", () => {
  const original = armed("prism", "afterglow");
  zigzag(original);
  run(original, 20);
  expect(original.rigs.lance.burns.length).toBeGreaterThan(0);
  const copy = restoreRun(serializeRun(original))!;
  // Stats are worked out again on restore, which brings back the crits these tests turn off.
  copy.stats.critChance = 0;
  run(original, 300);
  run(copy, 300);
  expect(serializeRun(copy)).toBe(serializeRun(original));
});
