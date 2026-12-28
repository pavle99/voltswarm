import { expect, test } from "vitest";

import { eliteDanger, lookAtElites } from "../scripts/sim/elite-bot.ts";
import { RunRecorder } from "../src/recorder/recorder.ts";
import { damageEnemy, removeDeadEnemies } from "../src/sim/combat.ts";
import { DT } from "../src/sim/constants.ts";
import {
  type Affix,
  AFFIX_INFO,
  AFFIXES,
  HUNT,
  PULL,
  SHIELD,
  SPLIT,
  VOLATILE,
  WARD,
} from "../src/sim/enemies/affix-info.ts";
import { fits, giveAffix } from "../src/sim/enemies/affixes.ts";
import { PAIR_FROM, pickAffix, updateElites } from "../src/sim/enemies/elites.ts";
import { addEnemy, ENEMY_KINDS, makeElite } from "../src/sim/enemies/enemy-core.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, EnemyKind, World } from "../src/sim/types.ts";
import { daze } from "../src/sim/weapons/harpoon-hits.ts";
import { createWorld } from "../src/sim/world.ts";

/** A quiet arena: no weapons, no timers, no swarm unless asked for. */
function arena(seed = "affix"): World {
  const w = createWorld(seed);
  w.weapons.length = 0;
  w.nextElite = w.swarm.next = w.siteSchedule.next = 1e9;
  w.spawnBudget = -1e9;
  w.player.hp = w.player.maxHp = 1e6;
  return w;
}

function elite(w: World, affix: Affix, x: number, y = 0, kind: EnemyKind = "drifter"): Enemy {
  const e = addEnemy(w, kind, x, y)!;
  makeElite(e);
  giveAffix(e, affix);
  return e;
}

function run(w: World, seconds: number, x = 0, y = 0): string[] {
  const hurt: string[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    step(w, { x, y });
    for (let k = 0; k < w.events.count; k++) if (w.events.items[k].type === "hurt") hurt.push(w.events.items[k].kind);
    w.events.clear();
  }
  return hurt;
}

/** Steps until it reaches that step of its attack. */
function until(w: World, e: Enemy, at: Enemy["affixStep"]): void {
  for (let i = 0; i < 1200 && e.affixStep !== at; i++) run(w, DT);
  expect(e.affixStep).toBe(at);
}

const alive = (w: World): Enemy[] => w.enemies.items.slice(0, w.enemies.count);

test("a shield takes the damage first, and comes back only if left alone", () => {
  const w = arena();
  const e = elite(w, "shielded", 700);
  const full = e.maxHp * SHIELD.share;
  damageEnemy(w, e, full / 2, "arc", 0, 0, false);
  expect(e.hp).toBe(e.maxHp);
  expect(e.shield).toBeCloseTo(full - (full / 2) * w.stats.damageMul);
  damageEnemy(w, e, full, "arc", 0, 0, false);
  expect(e.shield).toBe(0);
  expect(e.hp).toBeLessThan(e.maxHp);
  // Kept under fire, it stays down.
  for (let i = 0; i < 4; i++) {
    run(w, SHIELD.rest - 0.5);
    damageEnemy(w, e, 1, "arc", 0, 0, false);
  }
  expect(e.shield).toBe(0);
  run(w, SHIELD.rest + SHIELD.refill + 0.1);
  expect(e.shield).toBe(full);
});

test("a splitting elite breaks into tough pieces and drops one cache", () => {
  const w = arena();
  const e = elite(w, "splitting", 700);
  const { maxHp } = e;
  damageEnemy(w, e, 1e12, "arc");
  removeDeadEnemies(w);
  const pieces = alive(w);
  expect(pieces.length).toBe(SPLIT.count);
  for (const p of pieces) {
    expect(p.elite).toBe(false);
    expect(p.hp).toBe(maxHp * SPLIT.hp);
    damageEnemy(w, p, 1e12, "arc");
  }
  removeDeadEnemies(w);
  expect(w.enemies.count).toBe(0);
  expect(w.chests.count).toBe(1);
  expect(w.eliteKills).toBe(1);
});

test("a volatile elite warns before it blows up, and the circle can be left", () => {
  for (const [move, hits] of [
    [0, 1],
    [-1, 0],
  ]) {
    const w = arena();
    damageEnemy(w, elite(w, "volatile", 90), 1e12, "arc");
    expect(w.eliteBlasts.length).toBe(1);
    expect(run(w, VOLATILE.fuse - 0.1, move).length).toBe(0);
    const hurt = run(w, 0.3, move);
    expect(hurt).toEqual(hits ? ["volatile elite blast"] : []);
    expect(w.eliteBlasts.length).toBe(0);
  }
});

test("enemies near a warding elite take less until it is gone", () => {
  const w = arena();
  const warder = elite(w, "warding", 700);
  const near = addEnemy(w, "bulwark", 700 + WARD.radius / 2, 0)!;
  const far = addEnemy(w, "bulwark", -700, 0)!;
  const typed = elite(w, "shielded", 700, 100);
  run(w, DT);
  expect([near.ward > 0, far.ward > 0, typed.ward > 0, warder.ward > 0]).toEqual([true, false, false, false]);
  const lost = (e: Enemy): number => {
    const was = e.hp;
    damageEnemy(w, e, 10, "arc", 0, 0, false);
    return was - e.hp;
  };
  expect(lost(near)).toBeCloseTo(lost(far) * WARD.taken);
  warder.lock = 0;
  damageEnemy(w, warder, 1e12, "arc");
  run(w, WARD.linger + 0.1);
  expect(near.ward <= 0).toBe(true);
});

test("a hunter shows its lane, and stepping out of it dodges the charge", () => {
  const stand = arena();
  const a = elite(stand, "hunter", 400);
  until(stand, a, 1);
  const from = a.x;
  run(stand, HUNT.windup - 0.1);
  expect(a.x).toBe(from);
  expect(run(stand, HUNT.charge + 0.2)).toContain("hunter elite charge");

  const dodge = arena();
  const b = elite(dodge, "hunter", 400);
  until(dodge, b, 1);
  expect(run(dodge, HUNT.windup + HUNT.charge, 0, 1)).toEqual([]);
});

test("it charges again and again", () => {
  const w = arena();
  const e = elite(w, "hunter", 400);
  let charges = 0;
  for (let i = 0; i < 1200; i++) {
    const was = e.affixStep;
    run(w, DT);
    if (was !== 2 && e.affixStep === 2) charges++;
  }
  expect(charges).toBeGreaterThan(2);
});

test("a pull is announced, drags only during the pulse, and ends", () => {
  const w = arena();
  const e = elite(w, "pulling", 380);
  until(w, e, 1);
  run(w, PULL.windup - 0.1);
  expect(w.player.x).toBe(0);
  until(w, e, 2);
  run(w, PULL.seconds + 0.1);
  expect(w.player.x).toBeGreaterThan(80);
  const after = w.player.x;
  run(w, 0.5);
  expect(w.player.x).toBe(after);
});

test("a leap is over the pull", () => {
  const w = arena();
  w.loadout = { ...w.loadout, ship: "bastion" };
  const e = elite(w, "pulling", 380);
  until(w, e, 2);
  w.dash.ticks = 30;
  w.dash.vx = w.dash.vy = 0;
  run(w, PULL.seconds);
  expect(w.player.x).toBe(0);
});

test("Stasis freezes every attack", () => {
  const w = arena();
  const hunter = elite(w, "hunter", 400);
  const puller = elite(w, "pulling", 0, 380);
  until(w, hunter, 1);
  damageEnemy(w, elite(w, "volatile", -600), 1e12, "arc");
  w.buffs.stasis = 100;
  const frozen = () => [hunter.affixT, puller.affixT, hunter.x, w.eliteBlasts[0].t];
  const before = frozen();
  run(w, 5);
  expect(frozen()).toEqual(before);
});

test("a harpoon's hold calls an attack off", () => {
  const w = arena();
  const e = elite(w, "hunter", 400);
  until(w, e, 1);
  // A locked elite gets its first attack out; later ones can be called off.
  daze(e);
  expect(e.affixStep).toBe(1);
  e.lock = 0;
  daze(e);
  expect(e.affixStep).toBe(0);
});

test("kinds that would double up are left out, and new kinds take everything", () => {
  expect(fits("pulling", "siphon", 600)).toBe(false);
  expect(fits("volatile", "burster", 600)).toBe(false);
  expect(fits("splitting", "cluster", 600)).toBe(false);
  expect(fits("hunter", "dart", 600)).toBe(false);
  expect(fits("warding", "herald", 600)).toBe(false);
  for (const affix of AFFIXES) expect(fits(affix, "not yet made" as EnemyKind, 600)).toBe(true);
  const w = arena();
  w.time = 600;
  for (const kind of Object.keys(ENEMY_KINDS) as EnemyKind[])
    for (let roll = 0; roll < 1; roll += 0.05) expect(AFFIX_INFO[pickAffix(w, kind, roll)!].not).not.toContain(kind);
});

test("only the simple types come before 3:00, and all of them later", () => {
  const at = (time: number) => {
    const w = arena();
    w.time = time;
    const seen = new Set<Affix | null>();
    for (let roll = 0; roll < 1; roll += 0.01) seen.add(pickAffix(w, "drifter", roll));
    return AFFIXES.filter((a) => seen.has(a));
  };
  expect(at(65)).toEqual(["shielded", "splitting"]);
  expect(at(179)).toEqual(["shielded", "splitting", "volatile"]);
  expect(at(600)).toEqual(AFFIXES);
});

test("a living elite's type is passed over", () => {
  const w = arena();
  w.time = 130;
  elite(w, "shielded", 700);
  elite(w, "volatile", 800);
  for (let roll = 0; roll < 1; roll += 0.1) expect(pickAffix(w, "drifter", roll)).toBe("splitting");
});

test("from 5:00 two sometimes come together, never of one type or dragging into a blast", () => {
  const arrivals = (time: number): (Affix | null)[][] =>
    Array.from({ length: 100 }, (_, i) => {
      const w = arena(`pair${i}`);
      w.time = w.nextElite = time;
      updateElites(w);
      return alive(w).map((e) => e.affix);
    });
  expect(arrivals(PAIR_FROM - 20).every((types) => types.length === 1)).toBe(true);
  const pairs = arrivals(PAIR_FROM + 20).filter((types) => types.length === 2);
  expect(pairs.every(([a, b]) => a !== b)).toBe(true);
  expect(pairs.some((types) => types.includes("pulling") && types.includes("volatile"))).toBe(false);
  expect(pairs.length).toBeGreaterThan(15);
  expect(pairs.length).toBeLessThan(60);
});

test("the timer's rolls don't depend on whether a partner came", () => {
  const gaps = (from: number) => {
    const w = arena("same");
    const at: number[] = [];
    for (let time = from; time < from + 200; time += 1) {
      w.time = time;
      if (w.nextElite > 1e8) w.nextElite = from;
      updateElites(w);
      if (at.at(-1) !== w.nextElite) at.push(w.nextElite - from);
    }
    return at.map((t) => Math.round(t * 1000));
  };
  expect(gaps(65)).toEqual(gaps(PAIR_FROM));
});

test("a run saved in the middle of each attack carries on the same", () => {
  const w = arena("resume");
  const hunter = elite(w, "hunter", 400);
  elite(w, "pulling", 0, 380);
  const shielded = elite(w, "shielded", -700);
  damageEnemy(w, shielded, 100, "arc");
  damageEnemy(w, elite(w, "volatile", -500), 1e12, "arc");
  until(w, hunter, 1);
  const copy = restoreRun(serializeRun(w))!;
  run(w, 3);
  run(copy, 3);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});

test("a save from before the types still loads", () => {
  const w = arena("old");
  makeElite(addEnemy(w, "drifter", 400, 0)!);
  const data = JSON.parse(serializeRun(w)) as {
    plain: { eliteBlasts?: unknown };
    rng: number[];
    pools: Record<string, unknown>[][];
  };
  delete data.plain.eliteBlasts;
  data.rng.pop();
  for (const e of data.pools[1]) for (const key of ["affix", "affixStep", "affixT", "shield", "ward"]) delete e[key];
  const copy = restoreRun(JSON.stringify(data))!;
  expect(copy.eliteBlasts).toEqual([]);
  expect(copy.enemies.items[0].affix).toBeNull();
  run(copy, 1);
});

test("the recording names the type as an elite arrives and falls", () => {
  const lines: Record<string, unknown>[] = [];
  const recorder = new RunRecorder(
    {
      write: (_, line) => lines.push(JSON.parse(line) as Record<string, unknown>),
      recall: () => null,
      remember: () => {},
    },
    "test",
  );
  const w = arena("record");
  w.time = 100;
  w.nextElite = 100;
  const game = { screen: "run" as const, world: w, speed: 1 };
  recorder.observe(game);
  updateElites(w);
  damageEnemy(w, w.enemies.items[0], 1e12, "arc");
  recorder.observe(game);
  const affix = w.enemies.items[0].affix;
  expect(affix).toBeTruthy();
  expect(lines.find((l) => l.e === "elite")).toMatchObject({ enemy: w.enemies.items[0].kind, affix });
  expect(lines.find((l) => l.e === "eliteDown")).toMatchObject({ affix });
});

test("the bot fears a lane, a pull and a blast only while they are shown", () => {
  const w = arena();
  const e = elite(w, "hunter", 400);
  lookAtElites(w);
  expect(eliteDanger(w, 0, 0)).toBe(0);
  until(w, e, 1);
  lookAtElites(w);
  expect(eliteDanger(w, 100, 0)).toBeGreaterThan(eliteDanger(w, 100, 200));
});
