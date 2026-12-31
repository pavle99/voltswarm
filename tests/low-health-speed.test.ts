// The game drops to 1x when a hit leaves the player low. Drawing, sound and the DOM are stubbed.
/// <reference lib="dom" />
/// <reference types="vite/client" />
import { expect, test } from "vitest";

import { HealthWatch } from "../src/feel.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

/** A world with 100 max health, and a watch that is asked after every change, as after a tick. */
function setup() {
  const world = createWorld("low", [], undefined);
  world.player.maxHp = world.player.hp = 100;
  const watch = new HealthWatch();
  const after = (change: (world: World) => void): boolean => {
    const before = world.hits.at(-1);
    change(world);
    return watch.low(world, before);
  };
  const hit = (damage: number, source = "drone"): boolean =>
    after((w) => {
      w.player.invuln = 0;
      hurtPlayer(w, damage, source);
    });
  return { world, watch, after, hit };
}

test("the hit that leaves less than half sets it off, once", () => {
  const { hit } = setup();
  expect(hit(50)).toBe(false);
  expect(hit(1)).toBe(true);
  expect(hit(1)).toBe(false);
});

test("it is armed again only once health has been above three quarters", () => {
  const { world, after, hit } = setup();
  hit(60);
  after(() => (world.player.hp = 75));
  expect(hit(30)).toBe(false);
  after(() => (world.player.hp = 76));
  expect(hit(30)).toBe(true);
});

test("low health without a hit sets nothing off, as after continuing a run or a rise in max health", () => {
  const { world, after } = setup();
  world.hits.push({ source: "drone", damage: 60, time: 0 });
  world.player.hp = 40;
  expect(after(() => undefined)).toBe(false);
  expect(after(() => (world.player.maxHp = 300))).toBe(false);
});

test("a shrine's price sets nothing off and uses nothing up", () => {
  const { hit } = setup();
  expect(hit(60, "shrine price")).toBe(false);
  expect(hit(1)).toBe(true);
});

test("a new run starts armed", () => {
  const { watch, hit } = setup();
  hit(60);
  watch.reset();
  expect(hit(1)).toBe(true);
});
