/** Elites in endless: no build destroys one faster than its guard allows. */
import { expect, test } from "vitest";

import { damageEnemy } from "../src/sim/combat.ts";
import { DT } from "../src/sim/constants.ts";
import { type Affix, ELITE_GUARD, SHIELD } from "../src/sim/enemies/affix-info.ts";
import { giveAffix } from "../src/sim/enemies/affixes.ts";
import { addEnemy, makeElite } from "../src/sim/enemies/enemy-core.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import type { Enemy, World } from "../src/sim/types.ts";
import { emptyWorld, run } from "./mythic-world.ts";

/** Ten minutes into a run that went on, or into one that didn't. */
function arena(endless = true): World {
  const w = emptyWorld();
  w.tick = 600 / DT;
  w.time = 600;
  if (endless) w.endless = { from: 540, points: 0, bosses: 0, nextBoss: 1e9 };
  w.swarm.next = w.siteSchedule.next = 1e9;
  return w;
}

function elite(w: World, affix: Affix = "hunter"): Enemy {
  const e = addEnemy(w, "drifter", 500, 0)!;
  makeElite(e);
  giveAffix(e, affix);
  return e;
}

/** Seconds an elite lasts when `hits` strikes a tick land, each of `share` of its health. */
function lasts(w: World, e: Enemy, share: number, hits = 1): number {
  let ticks = 0;
  while (!e.dead && ticks < 60 / DT) {
    for (let i = 0; i < hits && !e.dead; i++) damageEnemy(w, e, e.maxHp * share, "arc");
    w.events.clear();
    w.tick++;
    ticks++;
  }
  return ticks * DT;
}

test("the strongest builds need about the same few seconds, whether they hit hard or often", () => {
  const w = arena();
  const times = [lasts(w, elite(w), 1), lasts(w, elite(w), 1e6), lasts(w, elite(w), 1, 20)];
  for (const seconds of times) {
    expect(seconds).toBeGreaterThan(ELITE_GUARD.seconds * 0.6);
    expect(seconds).toBeLessThanOrEqual(ELITE_GUARD.seconds);
  }
});

test("a shield is part of that time, not on top of it", () => {
  const w = arena();
  const e = elite(w, "shielded");
  e.shield = e.maxHp * SHIELD.share;
  expect(lasts(w, e, 1)).toBeLessThanOrEqual(ELITE_GUARD.seconds + DT);
});

test("a weak build is not slowed down", () => {
  const share = (0.5 * DT) / ELITE_GUARD.seconds;
  const free = arena(false);
  const plain = elite(free);
  plain.lock = 0;
  const w = arena();
  expect(lasts(w, elite(w), share)).toBeCloseTo(lasts(free, plain, share), 1);
});

test("only elites have it, and only in endless", () => {
  const w = arena();
  const common = addEnemy(w, "drifter", 500, 0)!;
  damageEnemy(w, common, common.maxHp * 2, "arc");
  expect(common.dead).toBe(true);
  const before = arena(false);
  const e = elite(before);
  e.lock = 0;
  damageEnemy(before, e, e.maxHp * 2, "arc");
  expect(e.dead).toBe(true);
});

test("a hit beyond what it lets through still counts as one", () => {
  const w = arena();
  const e = elite(w);
  damageEnemy(w, e, e.maxHp, "arc");
  const { hp } = e;
  damageEnemy(w, e, e.maxHp, "arc");
  expect(e.hp).toBeLessThan(hp);
  expect(e.hp).toBeGreaterThan(hp - e.maxHp * 0.0001);
});

test("a saved run keeps what it still lets through, and one from before the guard loads", () => {
  const w = arena();
  const e = elite(w);
  damageEnemy(w, e, e.maxHp, "arc");
  const text = serializeRun(w);
  const copy = restoreRun(text)!;
  for (const world of [w, copy]) {
    damageEnemy(world, world.enemies.items[0], e.maxHp, "arc");
    run(world, 30);
  }
  expect(serializeRun(copy)).toBe(serializeRun(w));

  const data = JSON.parse(text) as { pools: Record<string, unknown>[][] };
  for (const saved of data.pools[1]) for (const key of ["room", "roomAt"]) delete saved[key];
  const old = restoreRun(JSON.stringify(data))!;
  const [loaded] = old.enemies.items;
  expect([loaded.room, loaded.roomAt]).toEqual([0, 0]);
  const { hp } = loaded;
  damageEnemy(old, loaded, loaded.maxHp, "arc");
  expect(loaded.dead).toBe(false);
  expect(loaded.hp).toBeLessThan(hp);
});
