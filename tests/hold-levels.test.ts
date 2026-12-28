// "Open level-ups yourself": level-ups wait for the player, who then takes them one after another.
import { expect, test } from "vitest";

import { playRun } from "../scripts/sim/run.ts";
import { gainXp } from "../src/sim/loot/gems.ts";
import { defaultLoadout, STAGE_IDS } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { Input, Offer, World } from "../src/sim/types.ts";
import { isBoon } from "../src/sim/upgrades/boon-info.ts";
import { MYTHIC_LEVELS } from "../src/sim/upgrades/mythic-offer.ts";
import {
  banishOffer,
  canBanish,
  chooseUpgrade,
  claimChest,
  closeWaiting,
  openWaiting,
  rerollOffers,
  toggleLock,
  waitingCount,
} from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import { finished } from "./build-world.ts";

const HOLD: Input = { x: 0, y: 0, hold: true };
const OPEN: Input = { x: 0, y: 0, hold: true, open: true };
const NOW: Input = { x: 0, y: 0 };

/** A run that nothing can end, with the setting on. */
function holding(world = createWorld("hold")): World {
  world.godMode = true;
  world.queue.hold = true;
  return world;
}

/** Levels up through the game's own door until `level`. */
function levelTo(world: World, level: number): World {
  while (world.player.level < level) gainXp(world, world.player.xpToNext - world.player.xp);
  return world;
}

const open = (world: World): void => step(world, OPEN);

function reopen(world: World): void {
  closeWaiting(world);
  openWaiting(world);
}

/** Everything a closed and reopened choice must leave alone, the random streams among it. */
function table(world: World) {
  const { rng, plain } = JSON.parse(serializeRun(world));
  const { offers, held, locks, banishes, rerolls, pendingLevels, pendingMods, readyMods, rebirth } = plain;
  return { rng, offers, held, locks, banishes, rerolls, pendingLevels, pendingMods, readyMods, rebirth };
}

const reload = (world: World): World => restoreRun(serializeRun(world))!;
const ids = (offers: readonly Offer[]): string[] => offers.map((o) => o.id);

/** Takes the first card until the screen closes. */
function takeAll(world: World): number {
  let picks = 0;
  for (; world.status === "levelup" && picks < 100; picks++) chooseUpgrade(world, 0);
  return picks;
}

test("levels wait, and the key opens them one after another, each dealt after the last pick", () => {
  const world = levelTo(holding(), 4);
  step(world, HOLD);
  expect(world.status).toBe("playing");
  expect(world.offers).toStrictEqual([]);
  expect(waitingCount(world)).toBe(3);

  open(world);
  expect(world.status).toBe("levelup");
  expect(world.offers).toHaveLength(3);
  const taken = world.offers.findIndex((o) => o.kind === "weapon" || o.kind === "passive");
  const { id, level } = world.offers[taken];
  chooseUpgrade(world, taken);
  expect(world.status).toBe("levelup");
  expect(waitingCount(world)).toBe(2);
  // The pick counts: the same upgrade can only come up a level higher.
  const again = world.offers.filter((o) => o.id === id);
  expect(again.map((o) => o.level)).toStrictEqual(again.map(() => level + 1));

  expect(takeAll(world)).toBe(2);
  expect(world.status).toBe("playing");
  expect(world.queue.opening).toBe(false);
});

test("the key does nothing with nothing waiting, or with the setting off", () => {
  const world = holding();
  open(world);
  expect(world.status).toBe("playing");
  const off = levelTo(createWorld("off"), 2);
  off.godMode = true;
  step(off, { x: 0, y: 0, open: true });
  expect(off.status).toBe("levelup");
});

test("closing and opening again changes nothing and draws nothing", () => {
  const world = levelTo(holding(), 4);
  open(world);
  const before = table(world);
  closeWaiting(world);
  expect(world.status).toBe("playing");
  for (let i = 0; i < 3; i++) {
    openWaiting(world);
    expect(table(world)).toStrictEqual(before);
    closeWaiting(world);
  }
  // Nor does playing on with the cards closed.
  step(world, HOLD);
  expect(world.status).toBe("playing");
  openWaiting(world);
  expect(world.offers).toStrictEqual(before.offers);
});

/** Sets up the first choice of each sort that has cards of its own. */
const chosen: Record<string, (world: World) => void> = {
  "level-up cards": (w) => levelTo(w, 3),
  Mythics: (w) => {
    w.player.level = MYTHIC_LEVELS[0];
    w.pendingLevels = 1;
  },
  "weapon mods": (w) => {
    w.weapons.push({ id: "orbit", level: 2, boost: 1, timer: 0 }, { id: "mines", level: 1, boost: 1, timer: 0 });
    w.pendingMods = 1;
  },
};

test.each(Object.keys(chosen))("%s: reroll, banish and lock survive closing, on every card", (name) => {
  const world = holding();
  chosen[name](world);
  Object.assign(world, { rerolls: 10, banishes: 4, locks: 4 });
  open(world);
  const act = (what: () => void): void => {
    what();
    const before = table(world);
    closeWaiting(world);
    step(world, HOLD);
    openWaiting(world);
    expect(table(world)).toStrictEqual(before);
    expect(world.status).toBe("levelup");
  };
  const cards = world.offers.length;
  for (let i = 0; i < cards; i++) {
    act(() => toggleLock(world, i));
    act(() => rerollOffers(world));
    act(() => toggleLock(world, i));
    act(() => banishOffer(world, i));
  }
  takeAll(world);
  expect(world.status).toBe("playing");
  expect(waitingCount(world)).toBe(0);
});

test("banishing until nothing is left still leaves a screen that can be finished", () => {
  const world = levelTo(holding(), 3);
  world.banishes = 100;
  open(world);
  for (let i = 0; i < 60 && world.offers.some(canBanish); i++) {
    banishOffer(world, world.offers.findIndex(canBanish));
    reopen(world);
    expect(world.offers.length).toBeGreaterThan(0);
  }
  takeAll(world);
  expect(world.status).toBe("playing");
});

/** Crosses every Mythic level and the first mod levels. */
function stacked(): World {
  const world = holding();
  world.weapons.push({ id: "orbit", level: 1, boost: 1, timer: 0 });
  return levelTo(world, 45);
}

function endless(): World {
  const { weapons, passives } = finished();
  const world = Object.assign(holding(), { weapons, passives, pendingLevels: 0 });
  world.endless = { from: 0, points: 0, bosses: 0, nextBoss: 1e9 };
  return levelTo(world, 45);
}

/** Which sort of choice each pick of a whole stack was. */
function playStack(world: World, meddle: (world: World) => World): string[] {
  const sorts: string[] = [];
  open(world);
  for (let i = 0; world.status === "levelup" && i < 100; i++) {
    world = meddle(world);
    sorts.push(world.offers.some(isBoon) ? "boon" : world.offers[0].kind);
    chooseUpgrade(world, 0);
  }
  expect(world.status).toBe("playing");
  expect(waitingCount(world)).toBe(0);
  return sorts;
}

test.each([
  ["a long stack", stacked],
  ["an endless stack on a full build", endless],
])("%s is the same taken straight, closed at every pick, or saved and loaded at every pick", (_, make) => {
  const straight = playStack(make(), (w) => w);
  const closed = playStack(make(), (w) => {
    reopen(w);
    return w;
  });
  const saved = playStack(make(), (w) => {
    const restored = reload(w);
    expect(serializeRun(restored)).toBe(serializeRun(w));
    closeWaiting(restored);
    const shut = reload(restored);
    openWaiting(shut);
    expect(table(shut)).toStrictEqual(table(w));
    return shut;
  });
  expect(closed).toStrictEqual(straight);
  expect(saved).toStrictEqual(straight);
});

test("a long stack holds every sort of choice, in the game's order", () => {
  const sorts = playStack(stacked(), (w) => w);
  expect(sorts.filter((s) => s === "mythic")).toHaveLength(MYTHIC_LEVELS.length);
  expect(sorts.filter((s) => s === "mod").length).toBeGreaterThan(0);
  // Mods come before levels, as they do when nothing waits.
  expect(sorts.indexOf("mod")).toBe(0);
  expect(playStack(endless(), (w) => w)).toContain("boon");
});

test("levels with nothing to choose are given at once, unless a choice is ahead of them", () => {
  const world = holding(finished());
  world.pendingLevels = 2;
  world.mythics = ["chain", "conductor", "phoenix"];
  step(world, HOLD);
  expect(waitingCount(world)).toBe(0);
  expect(Object.values(world.amplified)[0]).toBeGreaterThan(0);

  const behind = holding(finished());
  behind.player.level = MYTHIC_LEVELS[0] + 2;
  behind.pendingLevels = 3;
  step(behind, HOLD);
  expect(waitingCount(behind)).toBe(3);
  open(behind);
  expect(behind.offers[0].kind).toBe("mythic");
  takeAll(behind);
  expect(waitingCount(behind)).toBe(0);
});

test("turned off with level-ups waiting, they open one after another", () => {
  const world = levelTo(holding(), 4);
  step(world, HOLD);
  step(world, NOW);
  expect(world.status).toBe("levelup");
  expect(takeAll(world)).toBe(3);
});

test("turned off with cards closed, those come back first", () => {
  const world = levelTo(holding(), 3);
  open(world);
  const kept = ids(world.offers);
  closeWaiting(world);
  step(world, NOW);
  expect(ids(world.offers)).toStrictEqual(kept);
  expect(takeAll(world)).toBe(2);
});

test("closing is not possible with the setting off", () => {
  const world = levelTo(createWorld("off"), 2);
  world.godMode = true;
  step(world, NOW);
  closeWaiting(world);
  expect(world.status).toBe("levelup");
});

test("a Phoenix that rises over closed cards gets its Mythic after them", () => {
  const world = levelTo(holding(), 3);
  open(world);
  const kept = ids(world.offers);
  closeWaiting(world);
  world.rebirth = true;
  openWaiting(world);
  expect(ids(world.offers)).toStrictEqual(kept);
  chooseUpgrade(world, 0);
  expect(world.rebirth).toBe(true);
  expect(world.pendingLevels).toBe(1);
  expect(world.offers[0].kind).toBe("mythic");
  chooseUpgrade(world, 0);
  expect(world.rebirth).toBe(false);
  expect(takeAll(world)).toBe(1);
});

test("a chest opens while level-ups wait, and closing it opens nothing else", () => {
  const world = levelTo(holding(), 3);
  Object.assign(world, { pendingChests: 1, chestSizes: [1] });
  step(world, HOLD);
  expect(world.status).toBe("chest");
  claimChest(world);
  expect(world.status).toBe("playing");
  expect(waitingCount(world)).toBe(2);
  expect(world.offers).toStrictEqual([]);
});

test.each(STAGE_IDS)("on %s a bot's run with level-ups opened five at a time is repeatable", (stage) => {
  const loadout = { ...defaultLoadout(), stage };
  const spec = { seed: "hold-run", loadout, modifiers: [], evolve: [], events: true, openAt: 5 };
  const first = playRun(spec);
  expect(first.error).toBeUndefined();
  expect(playRun(spec)).toStrictEqual(first);
});
