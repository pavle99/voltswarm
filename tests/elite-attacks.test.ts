/** Every elite arrives, makes one attack of its type that can be flown out of, and only then can be destroyed. */
import { expect, test } from "vitest";

import { damageEnemy, removeDeadEnemies } from "../src/sim/combat.ts";
import { DT } from "../src/sim/constants.ts";
import { type Affix, AFFIXES, DROP, ENDLESS_DAMAGE, LOCK, RUSH, SPLIT, THROW } from "../src/sim/enemies/affix-info.ts";
import { giveAffix } from "../src/sim/enemies/affixes.ts";
import { updateElites } from "../src/sim/enemies/elites.ts";
import { addEnemy, makeElite } from "../src/sim/enemies/enemy-core.ts";
import { keepGoing } from "../src/sim/meta/endless.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, EnemyKind, Input, World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

/** The slowest ship, with no Drive ranks, in an arena with nothing else going on. */
function arena(seed = "attack"): World {
  const w = createWorld(seed, [], { ...defaultLoadout(), ship: "bastion" });
  w.weapons.length = 0;
  w.nextElite = w.swarm.next = w.siteSchedule.next = 1e9;
  w.spawnBudget = -1e9;
  w.terrain.cover.length = 0;
  w.player.hp = w.player.maxHp = 1e6;
  return w;
}

function elite(w: World, affix: Affix, x: number, y = 0, kind: EnemyKind = "drifter"): Enemy {
  const e = addEnemy(w, kind, x, y)!;
  makeElite(e);
  giveAffix(e, affix);
  return e;
}

const STILL: Input = { x: 0, y: 0 };

/** Steps once, and returns what hurt. */
function tick(w: World, input: Input = STILL): string[] {
  step(w, input);
  const hurt: string[] = [];
  for (let i = 0; i < w.events.count; i++) if (w.events.items[i].type === "hurt") hurt.push(w.events.items[i].kind);
  w.events.clear();
  return hurt;
}

function run(w: World, seconds: number, input: Input = STILL): string[] {
  const hurt: string[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) hurt.push(...tick(w, input));
  return hurt;
}

function until(w: World, done: () => boolean, input: Input = STILL): string[] {
  const hurt: string[] = [];
  for (let i = 0; i < 1800 && !done(); i++) hurt.push(...tick(w, input));
  expect(done()).toBe(true);
  return hurt;
}

const enemies = (w: World): Enemy[] => w.enemies.items.slice(0, w.enemies.count);
const shown = (e: Enemy) => () => e.affixStep === 1;
/** Back at rest with nothing left on the ground or running. */
const over = (w: World, e: Enemy) => () =>
  e.affixStep === 0 && w.eliteBlasts.length === 0 && enemies(w).every((other) => other.phase !== "march");

/** How long a player takes to see a warning and turn. */
const REACTION = 0.25;

/** A crowd in a warding elite's circle. */
function crowd(w: World, x: number, y: number): void {
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    addEnemy(w, "drifter", x + Math.cos(a) * 150, y + Math.sin(a) * 150);
  }
}

/** Where each type starts, the way out of its attack and what it is called when it lands. */
const CASES: { affix: Affix; at: number; out: Input; hurt: string }[] = [
  { affix: "shielded", at: 380, out: { x: 0, y: 1 }, hurt: "shielded elite ram" },
  { affix: "splitting", at: 450, out: { x: -1, y: 0 }, hurt: "splitting elite piece" },
  { affix: "volatile", at: 450, out: { x: 0, y: 1 }, hurt: "volatile elite blast" },
  { affix: "warding", at: 450, out: { x: 0, y: 1 }, hurt: "warding elite rush" },
  { affix: "hunter", at: 400, out: { x: 0, y: 1 }, hurt: "hunter elite charge" },
  { affix: "pulling", at: 300, out: { x: -1, y: 0 }, hurt: "elite drifter contact" },
];

/** One elite of the case through its first attack; `out` is flown from shortly after the warning. */
function attack({ affix, at }: (typeof CASES)[number], out: Input): string[] {
  const w = arena();
  const e = elite(w, affix, at);
  if (affix === "warding") crowd(w, at, 0);
  until(w, shown(e));
  return [...run(w, REACTION), ...until(w, over(w, e), out)];
}

test("every type has a case", () => {
  expect(CASES.map((c) => c.affix).toSorted()).toEqual([...AFFIXES].toSorted());
});

test.each(CASES.filter((c) => c.affix !== "pulling"))("$affix hits a ship that stays put", (c) => {
  expect(attack(c, STILL)).toContain(c.hurt);
});

test("a pull drags a ship that stays put", () => {
  const w = arena();
  const e = elite(w, "pulling", 300);
  until(w, shown(e));
  until(w, over(w, e));
  expect(w.player.x).toBeGreaterThan(80);
});

test.each(CASES)("the slowest ship flies out of a $affix attack without its ability", (c) => {
  expect(attack(c, c.out)).toEqual([]);
});

test("a blast lands ahead, and turning away from it is enough", () => {
  const w = arena();
  const e = elite(w, "volatile", 0, 450);
  run(w, 0.5, { x: 1, y: 0 });
  until(w, shown(e), { x: 1, y: 0 });
  const [blast] = w.eliteBlasts;
  expect(blast.x).toBeCloseTo(w.player.x + DROP.ahead, 0);
  run(w, REACTION, { x: 1, y: 0 });
  expect(until(w, over(w, e), { x: -1, y: 0 })).toEqual([]);
});

test("thrown pieces land in a line across the way, leaving the way to and from the elite open", () => {
  const w = arena();
  const e = elite(w, "splitting", 450);
  until(w, shown(e));
  expect(w.eliteBlasts.map((b) => [Math.round(b.x), Math.round(Math.abs(b.y))])).toEqual([
    [0, THROW.spread],
    [0, 0],
    [0, THROW.spread],
  ]);
});

test("a warding elite with no one around calls in a few to send", () => {
  const w = arena();
  const e = elite(w, "warding", 450);
  until(w, shown(e));
  expect(enemies(w).length).toBe(1 + RUSH.crowd);
  until(w, () => e.affixStep === 2);
  expect(enemies(w).filter((o) => o.phase === "march").length).toBe(RUSH.crowd);
});

test("two that arrive together attack one after the other, and both can be flown out of", () => {
  for (const first of AFFIXES)
    for (const second of AFFIXES) {
      if (first === second) continue;
      const w = arena(`${first}-${second}`);
      const pair = [elite(w, first, 400), elite(w, second, -400)];
      const hurt: string[] = [];
      let together = 0;
      for (let i = 0; i < 600; i++) {
        hurt.push(...tick(w, { x: 0, y: Math.sign(Math.sin((i * DT * Math.PI) / 3)) }));
        if (pair.every((e) => e.affixStep !== 0)) together++;
      }
      expect([first, second, together]).toEqual([first, second, 0]);
    }
});

test.each(AFFIXES)("a %s elite can't be destroyed until its attack is over", (affix) => {
  const w = arena();
  const e = elite(w, affix, 400);
  run(w, DT);
  damageEnemy(w, e, 1e12, "arc");
  expect(e.dead).toBe(false);
  expect(e.hp).toBeCloseTo(e.maxHp * LOCK.floor);
  until(w, shown(e));
  damageEnemy(w, e, 1e12, "arc");
  expect(e.dead).toBe(false);
  until(w, () => e.lock === 0);
  expect(e.affixStep).toBe(0);
  damageEnemy(w, e, 1e12, "arc");
  removeDeadEnemies(w);
  expect(w.eliteKills).toBe(1);
  expect(w.chests.count).toBe(1);
  expect(enemies(w).filter((o) => o.elite).length).toBe(0);
});

test("a splitting elite still splits once its attack is over", () => {
  const w = arena();
  const e = elite(w, "splitting", 400);
  run(w, DT);
  until(w, shown(e));
  until(w, () => e.lock === 0);
  damageEnemy(w, e, 1e12, "arc");
  removeDeadEnemies(w);
  expect(enemies(w).length).toBe(SPLIT.count);
});

test("one that can't get its attack in stops being protected after a while", () => {
  const w = arena();
  const e = elite(w, "shielded", 650);
  run(w, DT);
  expect(e.lock).toBeGreaterThan(0);
  e.speed = 0;
  run(w, LOCK.seconds - 0.5);
  expect(e.lock).toBeGreaterThan(0);
  run(w, 1);
  expect(e.lock).toBe(0);
});

test("protection starts only once it is close", () => {
  const w = arena();
  const e = elite(w, "hunter", LOCK.near + 200);
  run(w, DT);
  expect([e.incoming, e.lock]).toEqual([true, 0]);
  until(w, () => e.lock > 0);
  expect(e.x - w.player.x).toBeLessThanOrEqual(LOCK.near);
});

test("Cull and a reactor's blast stop at the lock too", () => {
  const w = arena();
  const e = elite(w, "hunter", 400);
  run(w, DT);
  w.weapons.push({ id: "arc", level: 1, boost: 1, timer: 1e9, mods: ["cull"] });
  damageEnemy(w, e, 1e12, "arc");
  damageEnemy(w, e, e.maxHp, "reactor");
  expect(e.dead).toBe(false);
  // What the lock holds back isn't counted as damage done.
  expect(w.damageBy.reactor ?? 0).toBe(0);
  expect(w.damageBy.arc).toBeCloseTo(e.maxHp * (1 - LOCK.floor));
});

test("Stasis holds the attack and the protection where they are", () => {
  const w = arena();
  const e = elite(w, "volatile", 450);
  until(w, shown(e));
  w.buffs.stasis = 100;
  const frozen = () => [e.affixT, e.lock, w.eliteBlasts[0].t];
  const before = frozen();
  run(w, 10);
  expect(frozen()).toEqual(before);
  damageEnemy(w, e, 1e12, "arc");
  expect(e.dead).toBe(false);
});

test.each(AFFIXES)("a run saved while a %s elite attacks carries on the same", (affix) => {
  const w = arena("resume");
  const e = elite(w, affix, 400);
  until(w, shown(e));
  run(w, 0.3);
  const copy = restoreRun(serializeRun(w))!;
  run(w, 3, { x: 0, y: 1 });
  run(copy, 3, { x: 0, y: 1 });
  expect(serializeRun(copy)).toBe(serializeRun(w));
});

test("in endless an elite isn't protected, and hits for less", () => {
  const w = arena();
  w.status = "won";
  keepGoing(w);
  const e = elite(w, "volatile", 400);
  run(w, DT);
  expect(e.lock).toBe(0);
  // No floor under its health, only the limit on what it takes a second: see elite-guard.test.ts.
  e.hp = 1;
  run(w, 30 * DT);
  damageEnemy(w, e, 1e12, "arc");
  expect(e.dead).toBe(true);
});

test("an elite arriving in endless has weaker contact damage", () => {
  const w = arena();
  w.status = "won";
  keepGoing(w);
  w.nextElite = w.time;
  updateElites(w);
  const arrived = w.enemies.items[0];
  const usual = addEnemy(w, arrived.kind, 0, 0)!;
  makeElite(usual);
  expect(arrived.damage).toBeCloseTo(usual.damage * ENDLESS_DAMAGE);
});
