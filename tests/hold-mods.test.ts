// Mods that wait for the player are only owed while a slot is left for them.
import { expect, test } from "vitest";

import { updateMiniBoss } from "../src/sim/bosses/reaver.ts";
import { gainXp } from "../src/sim/loot/gems.ts";
import { THIRD_RANK } from "../src/sim/meta/mastery.ts";
import { emptyProfile, loadoutFor } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { World } from "../src/sim/types.ts";
import { evolve } from "../src/sim/upgrades/evolutions.ts";
import { banishOffer, chooseUpgrade, openWaiting, waitingCount } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import { finished } from "./build-world.ts";

/** A maxed run at level 36 with all but one mod slot taken. */
function nearlyFull(hold: boolean, world = finished("mods")): World {
  Object.assign(world, { pendingLevels: 0, godMode: true, mythics: ["chain", "conductor", "halo"] });
  world.weapons.forEach((w, i) => (w.mods = i === 0 ? ["echo"] : ["echo", "chill"]));
  world.queue.hold = hold;
  world.player.level = 36;
  return world;
}

const tick = (world: World): void => step(world, { x: 0, y: 0, hold: world.queue.hold });

/** Takes what is on screen, and says how many of the screens were mods. */
function takeAll(world: World): number {
  let mods = 0;
  for (let i = 0; world.status === "levelup" && i < 100; i++) {
    if (world.offers[0].kind === "mod") mods++;
    chooseUpgrade(world, 0);
  }
  return mods;
}

function levelTo(world: World, level: number): number {
  let mods = 0;
  while (world.player.level < level) {
    gainXp(world, world.player.xpToNext - world.player.xp);
    tick(world);
    if (!world.queue.hold) mods += takeAll(world);
  }
  return mods;
}

const given = (world: World) => Object.entries(world.given).toSorted(([a], [b]) => a.localeCompare(b));

test("one free slot: one mod waits, and waiting gives what opening at once does", () => {
  const off = nearlyFull(false);
  expect(levelTo(off, 53)).toBe(1);
  const on = nearlyFull(true);
  levelTo(on, 53);
  // The mod, and the choices of three that came due.
  expect(waitingCount(on)).toBe(1 + on.queue.banked);
  openWaiting(on);
  expect(takeAll(on)).toBe(1);
  expect(waitingCount(on)).toBe(0);
  expect(on.boons).toStrictEqual(off.boons);
  expect(given(on)).toStrictEqual(given(off));
});

test("the levels that owe no mod count towards the endless choice", () => {
  const [off, on] = [false, true].map((hold) => {
    const world = nearlyFull(hold);
    world.endless = { from: 0, points: 0, bosses: 0, nextBoss: 1e9 };
    world.player.level = 58;
    levelTo(world, 77);
    if (hold) openWaiting(world);
    takeAll(world);
    return world;
  });
  expect(on.boons).toStrictEqual(off.boons);
  expect([on.queue.banked, on.queue.counted]).toStrictEqual([0, 0]);
});

test("a ready-made mod is not added for a slot a waiting mod has", () => {
  // Up to the third rank, so the weapon has two slots.
  const mastered = () => createWorld("ready", [], { ...loadoutFor(emptyProfile()), mastery: { arc: THIRD_RANK } });
  const evolved = (hold: boolean): World => {
    const world = mastered();
    world.queue.hold = hold;
    world.godMode = true;
    world.weapons[0].level = 5;
    world.weapons[0].mods = ["echo"];
    world.passives.capacitor = 1;
    world.pendingMods = 1;
    return world;
  };
  const on = evolved(true);
  expect(evolve(on, "stormweb")).toBe(true);
  expect([on.pendingMods, on.readyMods]).toStrictEqual([1, []]);

  const room = evolved(true);
  room.weapons[0].mods = [];
  expect(evolve(room, "stormweb")).toBe(true);
  expect([room.pendingMods, room.readyMods]).toStrictEqual([2, ["arc"]]);
});

test.each([false, true])("the Reaver's mod with its slot already spoken for pays at once: %s", (taken) => {
  const world = nearlyFull(true);
  world.pendingMods = taken ? 1 : 0;
  Object.assign(world.miniBoss, { status: "beaten", due: world.tick });
  updateMiniBoss(world);
  expect(world.pendingMods).toBe(1);
  expect(given(world)).toHaveLength(taken ? 1 : 0);
});

test("a new weapon's slots can be owed to later levels", () => {
  const world = nearlyFull(true);
  levelTo(world, 42);
  expect(world.pendingMods).toBe(1);
  world.weapons.push({ id: "mines", level: 1, boost: 1, timer: 0 });
  levelTo(world, 53);
  expect(world.pendingMods).toBe(3);
});

test("banishing a mod forgets the waiting ones that lost their slot", () => {
  const world = createWorld("banish", [], { ...loadoutFor(emptyProfile()), mods: ["echo", "chill"] });
  Object.assign(world, { godMode: true, pendingMods: 2 });
  world.queue.hold = true;
  openWaiting(world);
  banishOffer(world, 0);
  expect(world.pendingMods).toBe(1);
  expect(takeAll(world)).toBe(1);
  expect(waitingCount(world)).toBe(0);
});

test("a run saved with too many mods waiting loads with those that can open", () => {
  const world = nearlyFull(true);
  Object.assign(world, { pendingMods: 3 });
  Object.assign(world.queue, { counted: 3 });
  world.boons.modLevels = 3;
  const back = restoreRun(serializeRun(world))!;
  expect([back.pendingMods, back.queue.counted, back.boons.modLevels]).toStrictEqual([1, 1, 1]);
  expect(waitingCount(back)).toBe(1);

  world.queue.hold = false;
  expect(restoreRun(serializeRun(world))!.pendingMods).toBe(3);
});
