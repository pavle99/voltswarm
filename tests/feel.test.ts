import { expect, test } from "vitest";

import {
  Budget,
  effectOpacity,
  HIT_STOP,
  HIT_STOP_GAP,
  HitStop,
  introPan,
  PhaseWatch,
  warningDue,
} from "../src/feel.ts";
import { spawnBoss } from "../src/sim/bosses/boss.ts";
import { BOSS_SECONDS } from "../src/sim/constants.ts";
import { EventQueue } from "../src/sim/events.ts";
import { createWorld } from "../src/sim/world.ts";

test("hit stop rate-limits minor freezes but never major ones", () => {
  const stop = new HitStop();
  stop.request(HIT_STOP.elite);
  expect(stop.active).toBe(true);
  stop.tick(HIT_STOP.elite);
  expect(stop.active).toBe(false);
  stop.request(HIT_STOP.elite);
  expect(stop.active).toBe(false);
  stop.request(HIT_STOP.bossDeath, true);
  expect(stop.active).toBe(true);
  stop.tick(HIT_STOP_GAP);
  stop.request(HIT_STOP.bomb);
  expect(stop.active).toBe(true);
});

test("only big events freeze the game", () => {
  const stop = new HitStop();
  const events = new EventQueue();
  events.push("kill", 0, 0, 0, "drifter");
  events.push("collect", 0, 0, 0, "heal");
  events.push("hit", 0, 0, 5, "boss");
  stop.observe(events);
  expect(stop.active).toBe(false);
  events.push("eliteDown");
  stop.observe(events);
  expect(stop.active).toBe(true);
});

test("the warning runs just before the boss arrives", () => {
  const world = createWorld("warn");
  expect(warningDue(world)).toBe(false);
  world.time = BOSS_SECONDS - 1;
  expect(warningDue(world)).toBe(true);
  spawnBoss(world);
  expect(warningDue(world)).toBe(false);
});

test("the half-health beat fires once, and not for a run loaded past it", () => {
  const world = createWorld("phase");
  spawnBoss(world);
  const watch = new PhaseWatch();
  expect(watch.crossed(world)).toBeNull();
  world.bosses[0].hp = world.bosses[0].maxHp * 0.4;
  expect(watch.crossed(world)).toBe(world.bosses[0]);
  expect(watch.crossed(world)).toBeNull();
  expect(new PhaseWatch().crossed(world)).toBeNull();
});

test("the camera lean starts and ends at rest", () => {
  expect(introPan(0)).toBe(0);
  expect(introPan(0.5)).toBe(1);
  expect(introPan(1)).toBe(0);
});

test("a budget caps bursts and refills over time", () => {
  const budget = new Budget(10, 2);
  expect(budget.take()).toBe(true);
  expect(budget.take()).toBe(true);
  expect(budget.take()).toBe(false);
  budget.refill(0.1);
  expect(budget.take()).toBe(true);
  budget.refill(100);
  expect(budget.take(3)).toBe(false);
});

test("effects dim with a busy screen and during boss attacks", () => {
  expect(effectOpacity(0, false)).toBe(1);
  expect(effectOpacity(5000, false)).toBeCloseTo(0.7);
  expect(effectOpacity(0, true)).toBeCloseTo(0.65);
});
