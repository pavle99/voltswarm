/** Each ship's own trait, its saved state, and how it sits with the Mythics. */
import { expect, test } from "vitest";

import { dashCooldown, DASHES } from "../src/sim/dash.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { ARC_DASH, QUAKE, VEIL } from "../src/sim/traits/tuning.ts";
import type { MythicId, World } from "../src/sim/types.ts";
import { dummy, emptyWorld, lost, run, seen } from "./mythic-world.ts";

const press = { x: 1, y: 0, dash: true };
const ahead = { x: 1, y: 0 };

const spark = (mythics: MythicId[] = []): World => emptyWorld(mythics);
const wisp = (mythics: MythicId[] = []): World => {
  const w = emptyWorld(mythics, { ship: "wisp" });
  w.godMode = false;
  return w;
};
const bastion = (mythics: MythicId[] = []): World => emptyWorld(mythics, { ship: "bastion" });

function dashThrough(w: World, ticks = DASHES.spark.ticks): void {
  run(w, 1, press);
  run(w, ticks - 1);
}

test("Spark zaps what it dashes through, once each, and gets some of the dash back", () => {
  const w = spark();
  const through = dummy(w, 100, 0);
  const aside = dummy(w, 100, 200);
  dashThrough(w);
  expect(lost(through)).toBeGreaterThan(0);
  expect(lost(aside)).toBe(0);
  expect(w.trait.zapped).toStrictEqual([through.id]);
  const left = dashCooldown(w) * (1 - ARC_DASH.refund) - DASHES.spark.ticks / 60;
  expect(w.dash.cooldown).toBeCloseTo(left, 1);
});

test("walking through an enemy zaps nothing", () => {
  const w = spark();
  const e = dummy(w, 40, 0);
  run(w, 30, ahead);
  expect(lost(e)).toBe(0);
});

test("a dash gives back half of its recharge at most", () => {
  const w = spark();
  for (let i = 0; i < 9; i++) dummy(w, 30 + i * 18, 0);
  dashThrough(w);
  expect(w.trait.zapped.length).toBe(9);
  expect(w.dash.cooldown).toBeGreaterThan(dashCooldown(w) * (1 - ARC_DASH.most) - DASHES.spark.ticks / 60 - 0.01);
});

test("near misses raise a veil, and it takes the next hit whole", () => {
  const w = wisp();
  for (let i = 0; i < VEIL.misses; i++) {
    const e = dummy(w, 40, 0);
    run(w, 1);
    e.x = e.px = 900 + i * 60;
    run(w, 1);
  }
  expect(w.trait.charge).toBe(1);
  const { hp } = w.player;
  w.player.invuln = 0;
  hurtPlayer(w, 30);
  expect(w.player.hp).toBe(hp);
  expect(w.trait.charge).toBe(0);
  expect(w.player.invuln).toBe(VEIL.invuln);
  w.player.invuln = 0;
  hurtPlayer(w, 30);
  expect(w.player.hp).toBe(hp - 30);
});

test("each enemy is a near miss once, and one that hits is none", () => {
  const w = wisp();
  const e = dummy(w, 40, 0);
  for (let i = 0; i < 3; i++) {
    e.x = e.px = 40;
    run(w, 1);
    e.x = e.px = 600;
    run(w, 1);
  }
  expect(w.trait.charge).toBeCloseTo(1 / VEIL.misses);
  const hitter = dummy(w, 20, 0);
  run(w, 1);
  expect(w.player.hp).toBeLessThan(w.player.maxHp);
  run(w, 60, { x: -1, y: 0 });
  expect(hitter.near).toBe(2);
  expect(w.trait.charge).toBeCloseTo(1 / VEIL.misses);
});

test("a shot that goes by is a near miss", () => {
  const w = wisp();
  const s = w.shots.acquire()!;
  Object.assign(s, { x: -120, y: 30, px: -120, py: 30, vx: 400, vy: 0, radius: 7, damage: 10, life: 2, near: 0 });
  run(w, 40);
  expect(w.player.hp).toBe(w.player.maxHp);
  expect(w.trait.charge).toBeCloseTo(1 / VEIL.misses);
});

test("a crowd builds Bastion's quake, faster the more press in", () => {
  const few = bastion();
  dummy(few, 90, 0);
  const many = bastion();
  for (let i = 0; i < QUAKE.most; i++) dummy(many, Math.cos(i) * 95, Math.sin(i) * 95);
  run(few, 30);
  run(many, 30);
  expect(few.trait.charge).toBeGreaterThan(0);
  expect(many.trait.charge).toBeGreaterThan(few.trait.charge * 4);
});

test("a full quake strikes around the ship and starts over, without a roll of the crit stream", () => {
  const w = bastion();
  const e = dummy(w, QUAKE.radius - 20, 0);
  const crit = w.rng.crit.state;
  w.trait.charge = 1;
  run(w, 1);
  expect(lost(e)).toBeGreaterThan(0);
  expect(w.trait.charge).toBe(0);
  expect(seen(w, "quake")).toBe(1);
  expect(w.rng.crit.state).toBe(crit);
});

test("an empty arena builds nothing, and neither does the air", () => {
  const w = bastion();
  run(w, 60);
  expect(w.trait.charge).toBe(0);
  for (let i = 0; i < 6; i++) dummy(w, 40 + i, 0);
  run(w, 1, press);
  run(w, 5);
  const up = w.trait.charge;
  run(w, 5);
  expect(w.trait.charge).toBe(up);
});

test("slamming into a crowd moves the quake on", () => {
  const w = bastion();
  for (let i = 0; i < 6; i++) dummy(w, DASHES.bastion.distance + 60, i * 20 - 50);
  run(w, 1, press);
  run(w, DASHES.bastion.ticks);
  expect(w.trait.charge).toBeGreaterThanOrEqual(6 * QUAKE.slam);
});

test.each(["spark", "wisp", "bastion"] as const)("%s's trait resumes exactly from a save", (ship) => {
  const w = emptyWorld(["slipstream"], { ship });
  for (let i = 0; i < 10; i++) dummy(w, 40 + i * 15, (i % 3) * 30);
  run(w, 1, press);
  run(w, 3, ahead);
  if (ship !== "spark") w.trait.charge = 0.6;
  const copy = restoreRun(serializeRun(w))!;
  expect(copy.trait).toStrictEqual(w.trait);
  // The empty arena turns crits off by hand, and stats are not saved.
  copy.stats.critChance = 0;
  for (const world of [w, copy]) run(world, 200, ahead);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});

test("with Slipstream, Spark's refund comes off the shorter recharge", () => {
  const w = spark(["slipstream"]);
  for (let i = 0; i < 9; i++) dummy(w, 30 + i * 18, 0);
  dashThrough(w);
  expect(w.dash.cooldown).toBeGreaterThan(0.5);
  expect(w.damageBy.slipstream).toBeGreaterThan(0);
});

test("a veil is spent before a Phoenix Core or a Glass Reactor's thin hull", () => {
  const w = wisp(["phoenix", "reactor"]);
  w.trait.charge = 1;
  hurtPlayer(w, 9999);
  expect(w.phoenixSpent).toBe(false);
  expect(w.player.hp).toBe(w.player.maxHp);
  w.player.invuln = 0;
  hurtPlayer(w, 9999);
  expect(w.phoenixSpent).toBe(true);
});

test("a veil keeps the low health Redline feeds on", () => {
  const w = wisp(["redline"]);
  w.player.hp = 5;
  w.trait.charge = 1;
  hurtPlayer(w, 9999);
  expect(w.player.hp).toBe(5);
});

test("Siege Core and Glass Reactor raise the quake with everything else", () => {
  const quakeDamage = (mythics: MythicId[]): number => {
    const w = bastion(mythics);
    const e = dummy(w, 150, 0);
    w.mythicState.siege.charge = 1;
    w.trait.charge = 1;
    run(w, 1);
    return lost(e);
  };
  const plain = quakeDamage([]);
  expect(quakeDamage(["siege"])).toBeCloseTo(plain * 2);
  expect(quakeDamage(["reactor"])).toBeCloseTo(plain * 2.25);
});
