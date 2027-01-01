import { expect, test } from "vitest";

import { eliteCard } from "../src/app/beats.ts";
import { RunRecorder } from "../src/recorder/recorder.ts";
import { damageEnemy, removeDeadEnemies } from "../src/sim/combat.ts";
import { DT } from "../src/sim/constants.ts";
import { type Affix, AFFIXES, attacking, clash, LOCK, SHIELD } from "../src/sim/enemies/affix-info.ts";
import { fits, giveAffix } from "../src/sim/enemies/affixes.ts";
import { PAIR_FROM, updateElites } from "../src/sim/enemies/elites.ts";
import { addEnemy, makeElite } from "../src/sim/enemies/enemy-core.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

/** A quiet arena at a threat level: no weapons, no timers, no swarm unless asked for. */
function arena(threat = 9, seed = "twin"): World {
  const w = createWorld(seed, [], { ...defaultLoadout(), threat });
  w.weapons.length = 0;
  w.nextElite = w.swarm.next = w.siteSchedule.next = 1e9;
  w.spawnBudget = -1e9;
  w.player.hp = w.player.maxHp = 1e6;
  return w;
}

function elite(w: World, first: Affix, second: Affix, x = 400): Enemy {
  const e = addEnemy(w, "drifter", x, 0)!;
  makeElite(e);
  giveAffix(e, first, second);
  return e;
}

/** Steps with a ship that stays put, noting which types' attacks were shown. */
function watch(w: World, e: Enemy, seconds: number): Set<Affix> {
  const shown = new Set<Affix>();
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    step(w, { x: 0, y: 0 });
    if (e.affixStep === 1) shown.add(attacking(e)!);
    w.events.clear();
  }
  return shown;
}

const arrived = (w: World): Enemy[] => w.enemies.items.slice(0, w.enemies.count);

const PAIRS = AFFIXES.flatMap((a) => AFFIXES.filter((b) => a !== b && !clash(a, b)).map((b) => [a, b] as const));

function arrivals(threat: number, time: number): Enemy[][] {
  return Array.from({ length: 60 }, (_, i) => {
    const w = arena(threat, `arrive${i}`);
    w.time = w.nextElite = time;
    updateElites(w);
    return arrived(w);
  });
}

test("only Pulling and Volatile are kept apart", () => {
  expect(AFFIXES.length * (AFFIXES.length - 1) - PAIRS.length).toBe(2);
  expect(clash("pulling", "volatile")).toBe(true);
});

test("below Threat 9 an elite has one type", () => {
  for (const group of arrivals(8, 600)) for (const e of group) expect(e.affix2).toBeNull();
});

test.each([9, 10])("at Threat %i every elite has two different types that go together", (threat) => {
  for (const time of [60, 200, PAIR_FROM + 20])
    for (const group of arrivals(threat, time))
      for (const e of group) {
        expect(e.affix2).not.toBeNull();
        expect(e.affix2).not.toBe(e.affix);
        expect(clash(e.affix!, e.affix2!)).toBe(false);
        for (const affix of [e.affix!, e.affix2!]) expect(fits(affix, e.kind, Infinity)).toBe(true);
      }
});

test("two that arrive together share no type, and don't clash with each other", () => {
  const pairs = arrivals(9, PAIR_FROM + 20).filter((group) => group.length === 2);
  expect(pairs.length).toBeGreaterThan(10);
  for (const [a, b] of pairs)
    for (const first of [a.affix!, a.affix2!])
      for (const second of [b.affix!, b.affix2!]) {
        expect(first).not.toBe(second);
        expect(clash(first, second)).toBe(false);
      }
});

test.each(PAIRS)("a %s + %s elite makes both attacks before it can be destroyed", (first, second) => {
  const w = arena();
  const e = elite(w, first, second, 300);
  watch(w, e, DT);
  damageEnemy(w, e, 1e12, "arc");
  expect(e.hp).toBeCloseTo(e.maxHp * LOCK.floor);
  const shown = new Set<Affix>();
  for (let i = 0; i < 60 * 20 && e.lock > 0; i++) for (const a of watch(w, e, DT)) shown.add(a);
  expect([...shown].toSorted()).toEqual([first, second].toSorted());
  damageEnemy(w, e, 1e12, "arc");
  expect(e.dead).toBe(true);
});

test.each(AFFIXES)("a %s second type works like a first one", (type) => {
  const w = arena();
  const other: Affix = type === "hunter" ? "shielded" : "hunter";
  const e = elite(w, other, type);
  const near = addEnemy(w, "drifter", e.x + 40, e.y)!;
  watch(w, e, DT);
  expect(e.shield).toBeCloseTo(type === "shielded" || other === "shielded" ? e.maxHp * SHIELD.share : 0);
  expect(near.ward > 0).toBe(type === "warding");
  e.lock = 0;
  e.shield = 0;
  damageEnemy(w, e, 1e12, "arc");
  removeDeadEnemies(w);
  expect(w.eliteBlasts.map((b) => b.by)).toEqual(type === "volatile" ? ["volatile"] : []);
  expect(arrived(w).filter((o) => o.affix === "splitting" && !o.elite).length > 0).toBe(type === "splitting");
});

test("the announcement and the recording name both types", () => {
  const lines: Record<string, unknown>[] = [];
  const recorder = new RunRecorder(
    {
      write: (_, line) => lines.push(JSON.parse(line) as Record<string, unknown>),
      recall: () => null,
      remember: () => {},
    },
    "test",
  );
  const w = arena();
  w.time = w.nextElite = 100;
  const game = { screen: "run" as const, world: w, speed: 1 };
  recorder.observe(game);
  updateElites(w);
  const e = w.enemies.items[0];
  const { affix, affix2 } = e;
  expect(
    eliteCard(w)
      ?.name.split(" + ")
      .map((n) => n.toLowerCase()),
  ).toEqual([affix, affix2]);
  e.lock = e.shield = 0;
  damageEnemy(w, e, 1e12, "arc");
  recorder.observe(game);
  expect(lines.find((l) => l.e === "elite")).toMatchObject({ affix, affix2 });
  expect(lines.find((l) => l.e === "eliteDown")).toMatchObject({ affix, affix2 });
});

test("a run saved while an elite with two types attacks carries on the same", () => {
  const w = arena();
  const e = elite(w, "hunter", "shielded");
  for (let i = 0; i < 600 && e.affixStep !== 1; i++) watch(w, e, DT);
  const copy = restoreRun(serializeRun(w))!;
  watch(w, e, 5);
  watch(copy, copy.enemies.items[0], 5);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});

test("a run saved in 0.18.1 still loads: its elite keeps one type, and new ones get two", () => {
  const w = arena();
  const e = addEnemy(w, "drifter", 400, 0)!;
  makeElite(e);
  giveAffix(e, "hunter");
  const data = JSON.parse(serializeRun(w)) as { pools: Record<string, unknown>[][] };
  for (const saved of data.pools[1]) for (const key of ["affix2", "turn", "opened"]) delete saved[key];
  const copy = restoreRun(JSON.stringify(data))!;
  const loaded = copy.enemies.items[0];
  expect(loaded.affix2).toBeNull();
  expect(watch(copy, loaded, 3)).toEqual(new Set(["hunter"]));
  copy.time = copy.nextElite = 100;
  updateElites(copy);
  expect(copy.enemies.items[copy.enemies.count - 1].affix2).not.toBeNull();
});
