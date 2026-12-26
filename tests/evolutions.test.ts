import { expect, test } from "vitest";

import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { WeaponId, World } from "../src/sim/types.ts";
import { EVOLUTION_PASSIVE, evolutionOffers, evolve, PATHS } from "../src/sim/upgrades/evolutions.ts";
import { banishOffer, chooseUpgrade, openLevelUp, rerollOffers, toggleLock } from "../src/sim/upgrades/upgrades.ts";
import { DAYBREAK } from "../src/sim/weapons/lance.ts";
import { UNDERTOW } from "../src/sim/weapons/pulse.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

/** A world whose only weapon is maxed, with the matching passive. */
function ready(id: WeaponId, seed = "evo"): World {
  const w = createWorld(seed);
  w.weapons = [{ id, level: 5, boost: 1, timer: 0 }];
  w.passives[EVOLUTION_PASSIVE[id]] = 1;
  w.godMode = true;
  return w;
}

test("an evolution needs a maxed weapon and its passive", () => {
  const w = ready("arc");
  expect(evolutionOffers(w).map((o) => o.name)).toStrictEqual(["Stormweb", "Thunderhead"]);
  w.weapons[0].level = 4;
  expect(evolutionOffers(w)).toStrictEqual([]);
  w.weapons[0].level = 5;
  w.passives = { magnet: 1 };
  expect(evolutionOffers(w)).toStrictEqual([]);
  expect(evolve(w, "stormweb")).toBe(false);
});

test("a ready evolution is always offered, and survives reroll, banish and lock", () => {
  for (let seed = 0; seed < 20; seed++) {
    const w = ready("pulse", `s${seed}`);
    w.pendingLevels = 1;
    openLevelUp(w);
    expect(w.offers[0].kind).toBe("evolution");
    rerollOffers(w);
    expect(w.offers[0].kind).toBe("evolution");
    const { banishes, locks } = w;
    banishOffer(w, 0);
    toggleLock(w, 0);
    expect([w.banishes, w.locks, w.offers[0].kind]).toStrictEqual([banishes, locks, "evolution"]);
    toggleLock(w, 1);
    chooseUpgrade(w, 0);
    expect(w.weapons[0].evolved).toBe("undertow");
    expect(evolutionOffers(w)).toStrictEqual([]);
  }
});

test("locked cards keep their place and the evolution takes a free one", () => {
  const w = ready("orbit");
  w.passives = {};
  w.pendingLevels = 2;
  openLevelUp(w);
  toggleLock(w, 0);
  const locked = w.offers[0].id;
  w.passives.magnet = 1;
  chooseUpgrade(w, 1);
  expect(w.offers[0].id).toBe(locked);
  expect(w.offers[1].kind).toBe("evolution");
});

test("Stormweb forks to far more enemies than Arc", () => {
  const struck = (evolved: boolean) => {
    const w = ready("arc");
    if (evolved) evolve(w, "stormweb");
    for (let i = 0; i < 80; i++) addEnemy(w, "bulwark", 90 + (i % 10) * 60, (Math.floor(i / 10) - 4) * 60);
    step(w, still);
    return w.enemies.items.slice(0, w.enemies.count).filter((e) => e.hp < e.maxHp).length;
  };
  expect(struck(false)).toBeLessThanOrEqual(26);
  expect(struck(true)).toBe(64);
});

test("Maelstrom blades reach both near and far", () => {
  const w = ready("orbit");
  evolve(w, "maelstrom");
  let near = Infinity;
  let far = 0;
  for (let i = 0; i < 180; i++) {
    step(w, still);
    for (let k = 0; k < w.blades.count; k++) {
      const d = Math.hypot(w.blades.items[k].x, w.blades.items[k].y);
      near = Math.min(near, d);
      far = Math.max(far, d);
    }
  }
  expect(near < 70 && far > 220).toBeTruthy();
});

test("an Undertow ring strikes twice, comes home and erases shots", () => {
  const w = ready("pulse");
  evolve(w, "undertow");
  w.stats.critChance = 0;
  const e = addEnemy(w, "bulwark", 200, 0)!;
  e.speed = 0;
  e.hp = e.maxHp = 1e6;
  Object.assign(w.shots.acquire()!, {
    x: 0,
    y: 300,
    px: 0,
    py: 300,
    vx: 0,
    vy: 0,
    radius: 6,
    damage: 1,
    life: 100,
    dead: false,
  });
  for (let i = 0; i < 120; i++) step(w, still);
  expect(w.damageBy.pulse).toBe(2 * UNDERTOW.damage);
  expect(w.shots.count).toBe(0);
  expect(w.rings.count).toBe(0);
});

test("Daybreak hits all around once per sweep", () => {
  const w = ready("lance");
  evolve(w, "daybreak");
  w.stats.critChance = 0;
  const at = [
    [150, 0],
    [0, 150],
    [-150, 0],
    [0, -150],
    [110, 110],
  ] as const;
  for (const [x, y] of at) {
    const e = addEnemy(w, "bulwark", x, y)!;
    e.speed = 0;
    e.hp = e.maxHp = 1e6;
  }
  for (let i = 0; i < 60; i++) step(w, still);
  expect(w.damageBy.lance).toBe(DAYBREAK.damage * at.length);
});

test("evolved weapons resume exactly, mid-sweep and mid-ring", () => {
  const w = createWorld("evo-save", [], { ...createWorld("x").loadout, lance: true });
  w.godMode = true;
  w.weapons = (["arc", "orbit", "pulse", "lance"] as const).map((id) => ({ id, level: 5, boost: 1, timer: 0 }));
  for (const { id } of w.weapons) {
    w.passives[EVOLUTION_PASSIVE[id]] = 1;
    evolve(w, PATHS[id][0]);
  }
  const play = (world: World, ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      if (world.status === "levelup") chooseUpgrade(world, 0);
      world.events.clear();
      step(world, still);
    }
  };
  for (let i = 0; i < 200; i++) addEnemy(w, "drifter", Math.cos(i) * (100 + i * 2), Math.sin(i) * (100 + i * 2));
  play(w, 30);
  const copy = restoreRun(serializeRun(w))!;
  play(w, 600);
  play(copy, 600);
  expect(w.kills).toBeGreaterThan(0);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});
