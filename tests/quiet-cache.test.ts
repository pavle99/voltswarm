// A cache with nothing to choose or to build on is given without stopping the game.
import { expect, test } from "vitest";

import { ACHIEVEMENTS } from "../src/sim/meta/achievements.ts";
import { step } from "../src/sim/step.ts";
import type { World } from "../src/sim/types.ts";
import { chestReward } from "../src/sim/upgrades/cache.ts";
import { claimChest, waitingCount } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import { finished } from "./build-world.ts";

function touched(world: World, ...sizes: number[]): World {
  world.godMode = true;
  Object.assign(world, { pendingLevels: 0, pendingChests: sizes.length, chestSizes: [...sizes] });
  return world;
}

const boosts = (world: World): number[] => world.weapons.map((w) => w.boost);

test.each([false, true])("only Amplifies inside: no screen, and the same is given (setting on: %s)", (hold) => {
  const world = touched(finished("cache"), 3);
  world.queue.hold = hold;
  const shown = touched(finished("cache"), 3);
  // What the screen would have held, claimed by hand.
  Object.assign(shown, { reward: chestReward(shown), status: "chest" });
  const amplified = shown.reward.map((o) => `cache:${o.id}:${o.rarity}`);
  claimChest(shown);

  step(world, { x: 0, y: 0, hold });
  expect(world.status).toBe("playing");
  expect(world.reward).toStrictEqual([]);
  expect([world.pendingChests, world.chestsOpened]).toStrictEqual([0, 1]);
  expect(boosts(world)).toStrictEqual(boosts(shown));
  expect(Object.keys(world.given)).toStrictEqual(amplified);
  expect(ACHIEVEMENTS.cache.done(world, null!)).toBe(true);
});

test("two such caches are both given in one go, and nothing else opens with level-ups waiting", () => {
  const world = touched(finished("cache"), 1, 2);
  world.queue.hold = true;
  world.pendingMods = 1;
  step(world, { x: 0, y: 0, hold: true });
  expect([world.status, world.chestsOpened, waitingCount(world)]).toStrictEqual(["playing", 2, 1]);
});

test("only Repair inside: no screen", () => {
  const world = touched(finished("cache"), 1);
  for (const w of world.weapons) world.banished.add(w.id);
  world.player.hp = 1;
  step(world, { x: 0, y: 0 });
  expect([world.status, world.chestsOpened]).toStrictEqual(["playing", 1]);
  expect(world.player.hp).toBeGreaterThan(1);
  expect(world.given).toStrictEqual({ "cache:heal:common": 1 });
});

test("a cache with an upgrade inside keeps its screen", () => {
  const world = touched(createWorld("cache"), 1);
  step(world, { x: 0, y: 0 });
  expect(world.status).toBe("chest");
  expect(world.given).toStrictEqual({});
});
