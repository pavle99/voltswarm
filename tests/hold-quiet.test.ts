// With level-ups waiting, what has nothing to choose is still given at once.
import { expect, test } from "vitest";

import { gainXp } from "../src/sim/loot/gems.ts";
import { keepGoing } from "../src/sim/meta/endless.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { Input, World } from "../src/sim/types.ts";
import { choosingBoon } from "../src/sim/upgrades/boon-offer.ts";
import { MYTHIC_LEVELS } from "../src/sim/upgrades/mythic-offer.ts";
import { chooseUpgrade, closeWaiting, openWaiting, waitingCount } from "../src/sim/upgrades/upgrades.ts";
import { finished } from "./build-world.ts";

/** A maxed run at `level`, which nothing can end. */
function full(level: number, hold: boolean): World {
  const world = finished("quiet");
  Object.assign(world, { pendingLevels: 0, godMode: true, mythics: ["chain", "conductor", "halo"] });
  world.queue.hold = hold;
  world.player.level = level;
  return world;
}

/** The same run, carried on after its win. */
function endless(level: number, hold: boolean): World {
  const world = full(level, hold);
  world.status = "won";
  expect(keepGoing(world)).toBe(true);
  return world;
}

const input = (world: World): Input => ({ x: 0, y: 0, hold: world.queue.hold });
const amplifies = (world: World): number => Object.values(world.given).reduce((sum, n) => sum + n, 0);
const levelUp = (world: World): void => gainXp(world, world.player.xpToNext - world.player.xp);

function takeAll(world: World): void {
  for (let i = 0; world.status === "levelup" && i < 100; i++) chooseUpgrade(world, 0);
  expect(world.status).toBe("playing");
}

/** One level and the tick after it: whether it gave an Amplify, and what waits afterwards. */
function play(world: World): [level: number, amplified: boolean, waiting: number] {
  const before = amplifies(world);
  levelUp(world);
  step(world, input(world));
  return [world.player.level, amplifies(world) > before, waitingCount(world)];
}

const levels = (world: World, count: number) => Array.from({ length: count }, () => play(world));
/** What opening everything has to agree on, whichever way it was taken. */
const outcome = ({ weapons, boons, given, mythics, pendingLevels, pendingMods }: World) => ({
  weapons: weapons.map((w) => ({ id: w.id, boost: w.boost, mods: w.mods })),
  boons,
  given,
  mythics,
  pendingLevels,
  pendingMods,
});

/** The setting off: each choice is taken as soon as it is up. */
function atOnce(world: World, count: number): World {
  for (let i = 0; i < count; i++) {
    levelUp(world);
    step(world, input(world));
    takeAll(world);
  }
  return world;
}

test("from the win at level 55, every level gives its Amplify or one more endless choice", () => {
  const world = endless(55, true);
  // Levels 59 and 65 owe a mod: each is amplified, and left out of the count towards the three.
  expect(levels(world, 12)).toStrictEqual([
    [56, true, 0],
    [57, true, 0],
    [58, false, 1],
    [59, true, 2],
    [60, true, 2],
    [61, true, 2],
    [62, false, 3],
    [63, true, 3],
    [64, true, 3],
    [65, true, 4],
    [66, false, 5],
    [67, true, 5],
  ]);
  expect([world.pendingLevels, world.pendingMods, world.queue.banked]).toStrictEqual([0, 2, 3]);
  openWaiting(world);
  takeAll(world);
  expect(waitingCount(world)).toBe(0);
  const off = atOnce(endless(55, false), 12);
  expect(outcome(world)).toStrictEqual(outcome(off));
});

test.each([20, 41])("behind a mod that waits before the win, every level from %i is amplified or banked", (level) => {
  const world = full(level, true);
  world.pendingMods = 1;
  const played = levels(world, 8);
  expect(played.filter(([, amplified]) => amplified)).toHaveLength(8 - world.queue.banked);
  expect(world.pendingLevels).toBe(0);
  expect(waitingCount(world)).toBe(world.pendingMods + world.queue.banked);
});

test("a Phoenix's successor doesn't hold levels back, but a level with a Mythic to choose does", () => {
  const world = full(MYTHIC_LEVELS[2] + 2, true);
  world.rebirth = true;
  world.mythics = ["chain", "conductor"];
  expect(play(world)).toStrictEqual([MYTHIC_LEVELS[2] + 3, true, 1]);

  const due = full(MYTHIC_LEVELS[2] - 1, true);
  // Every mod taken, so level 37 owes none.
  for (const weapon of due.weapons) weapon.mods = ["echo", "chill"];
  due.mythics = ["chain", "conductor"];
  due.rebirth = true;
  expect(play(due)).toStrictEqual([MYTHIC_LEVELS[2], false, 2]);
  expect(play(due)).toStrictEqual([MYTHIC_LEVELS[2] + 1, false, 3]);
});

test.each([
  ["an endless choice", (w: World): void => void levels(w, 3)],
  ["a choice of mods", (w: World): void => void w.pendingMods++],
] as const)("%s that was closed lets the later levels through, and comes back as it was", (_, owe) => {
  const world = endless(55, true);
  owe(world);
  openWaiting(world);
  const cards = [...world.offers];
  closeWaiting(world);
  const before = amplifies(world);
  levels(world, 3);
  expect(amplifies(world)).toBeGreaterThan(before);
  openWaiting(world);
  expect(world.offers).toStrictEqual(cards);
  takeAll(world);
  expect(waitingCount(world)).toBe(0);
});

test("turned off with several endless choices waiting, they open one after another, saved or not", () => {
  const world = endless(55, true);
  levels(world, 9);
  openWaiting(world);
  closeWaiting(world);
  const saved = restoreRun(serializeRun(world))!;
  expect(saved.queue).toStrictEqual(world.queue);
  for (const run of [world, saved]) {
    run.queue.hold = false;
    step(run, input(run));
    takeAll(run);
    expect([waitingCount(run), run.queue.banked]).toStrictEqual([0, 0]);
  }
  expect(outcome(saved)).toStrictEqual(outcome(world));
});

test("closed half way through the endless choices, the rest stay waiting", () => {
  const world = endless(55, true);
  levels(world, 9);
  openWaiting(world);
  chooseUpgrade(world, 0);
  closeWaiting(world);
  expect([waitingCount(world), world.queue.banked, world.pendingLevels]).toStrictEqual([2, 2, 0]);
  levels(world, 3);
  expect(waitingCount(world)).toBeGreaterThanOrEqual(3);
});

test("an endless choice closed with the setting just turned on is put by like the others", () => {
  const world = endless(55, false);
  world.boons.quiet = 2;
  levelUp(world);
  step(world, input(world));
  expect(choosingBoon(world)).toBe(true);
  world.queue.hold = true;
  closeWaiting(world);
  step(world, input(world));
  expect([world.queue.banked, world.pendingLevels, waitingCount(world)]).toStrictEqual([1, 0, 1]);
  expect(play(world)[1]).toBe(true);
  openWaiting(world);
  takeAll(world);
  expect(waitingCount(world)).toBe(0);
});
