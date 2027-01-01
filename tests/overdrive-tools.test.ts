// Banish and Lock in the choice of three that comes with everything built.
import { expect, test } from "vitest";

import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import type { Offer, World } from "../src/sim/types.ts";
import { pickCard } from "../src/sim/upgrades/auto-pick.ts";
import { BOON_IDS, BOON_INFO, isBoon } from "../src/sim/upgrades/boon-info.ts";
import { choosingBoon } from "../src/sim/upgrades/boon-offer.ts";
import {
  banishOffer,
  canBanish,
  chooseUpgrade,
  closeWaiting,
  openLevelUp,
  openPending,
  openWaiting,
  rerollOffers,
  toggleLock,
} from "../src/sim/upgrades/upgrades.ts";
import { WEAPON_INFO } from "../src/sim/upgrades/weapon-info.ts";
import { finished } from "./build-world.ts";

const isWeapon = (o: Offer): boolean => o.id in WEAPON_INFO;
const ids = (w: World) => w.offers.map((o) => o.id);

/** With everything built and no mod owed. In endless every level is a choice. */
function built(endless: boolean, seed = "tools"): World {
  const w = finished(seed);
  for (const weapon of w.weapons) weapon.mods = ["echo", "chill"];
  w.mythics = ["chain", "conductor", "halo"];
  w.player.level = 60;
  Object.assign(w, { pendingLevels: 0, rerolls: 99, banishes: 99, locks: 9 });
  if (endless) w.endless = { from: 0, points: 0, bosses: 0, nextBoss: 1e9 };
  return w;
}

/** The next choice of three, with the levels that bring none taken on the way. */
function next(w: World): World {
  for (let i = 0; i < 9; i++) {
    w.player.level++;
    w.pendingLevels++;
    openPending(w);
    if (choosingBoon(w)) return w;
    chooseUpgrade(w, 0);
  }
  throw new Error("no choice came");
}

/** Takes a card that isn't locked. */
const takeUnlocked = (w: World): void =>
  chooseUpgrade(
    w,
    w.offers.findIndex((o) => !o.locked),
  );

/** Rerolls until `wanted` is on the table, and says where. */
function find(w: World, wanted: (o: Offer) => boolean): number {
  for (let i = 0; i < 90; i++) {
    const at = w.offers.findIndex(wanted);
    if (at >= 0) return at;
    w.rerolls = 99;
    rerollOffers(w);
  }
  throw new Error("never dealt");
}

const KINDS: [string, boolean, (o: Offer) => boolean][] = [
  ["a stat before the boss", false, (o) => o.kind === "boon"],
  ["an Amplify before the boss", false, (o) => o.kind === "amplify"],
  ["a stat in endless", true, (o) => o.kind === "boon"],
  ["a passive's step", true, (o) => o.kind === "extra" && !isWeapon(o)],
  ["a weapon's step", true, isWeapon],
];

test.each(KINDS)("banishing %s costs one banish and keeps it out of every later choice", (_, endless, wanted) => {
  const w = next(built(endless));
  const at = find(w, wanted);
  const { id } = w.offers[at];
  const { weapons, passives } = structuredClone({ weapons: w.weapons, passives: w.passives });
  const others = w.offers.filter((_card, i) => i !== at);
  const before = w.offers;
  banishOffer(w, at);
  expect([w.banishes, w.status, w.offers.length]).toStrictEqual([98, "levelup", 3]);
  expect(w.offers).not.toBe(before);
  expect(w.offers).toStrictEqual(expect.arrayContaining(others));
  // What it gave so far stays.
  expect([w.weapons, w.passives]).toStrictEqual([weapons, passives]);
  for (let i = 0; i < 40; i++) {
    expect(ids(w)).not.toContain(id);
    expect([w.offers.some(isWeapon), w.offers.every(isWeapon)]).toStrictEqual([true, false]);
    if (i % 2) rerollOffers(w);
    else {
      chooseUpgrade(w, i % 3);
      next(w);
    }
  }
});

test.each([false, true])("down to the last thing there is, which stays (endless: %s)", (endless) => {
  const w = next(built(endless));
  for (let i = 0; w.offers.length > 1 || canBanish(w, w.offers[0]); i++) {
    const both = [w.offers.some(isWeapon), w.offers.some((o) => !isWeapon(o))];
    banishOffer(w, i % w.offers.length);
    expect(w.offers.length).toBeGreaterThan(0);
    expect(new Set(ids(w)).size).toBe(w.offers.length);
    // A side is missing only if nothing of it is left.
    const noWeapon = w.weapons.every((x) => w.banished.has(x.id));
    const noStat = BOON_IDS.every((id) => w.banished.has(id));
    expect(!both[0] || w.offers.some(isWeapon) || noWeapon).toBe(true);
    expect(!both[1] || !w.offers.every(isWeapon) || noStat).toBe(true);
  }
  const { banishes } = w;
  const [last] = w.offers;
  banishOffer(w, 0);
  expect([w.banishes, w.offers[0]]).toStrictEqual([banishes, last]);
});

test("the last weapon can go: stats are left, and before the boss the choice still comes", () => {
  const w = next(built(false));
  for (let i = 0; i < 3; i++) banishOffer(w, find(w, isWeapon));
  expect(w.offers.map((o) => o.kind)).toStrictEqual(["boon", "boon", "boon"]);
  chooseUpgrade(w, 0);
  const brought = Array.from({ length: 6 }, () => {
    w.player.level++;
    w.pendingLevels++;
    openPending(w);
    const kind = w.offers[0]?.kind;
    chooseUpgrade(w, 0);
    return kind;
  });
  expect(brought).toStrictEqual(["heal", "heal", "boon", "heal", "heal", "boon"]);
});

test("the last stat can go: weapons are left", () => {
  const w = next(built(false));
  for (const id of BOON_IDS.slice(1)) w.banished.add(id);
  banishOffer(
    w,
    find(w, (o) => o.id === BOON_IDS[0]),
  );
  expect(w.offers.every((o) => o.kind === "amplify")).toBe(true);
  chooseUpgrade(w, 0);
  expect(next(w).offers.map((o) => o.kind)).toStrictEqual(["amplify", "amplify", "amplify"]);
});

test.each([false, true])("a locked card stays through rerolls and for the next choice (endless: %s)", (endless) => {
  const w = next(built(endless));
  toggleLock(w, 1);
  const { id, kind, rarity } = w.offers[1];
  for (let i = 0; i < 10; i++) {
    rerollOffers(w);
    expect(w.offers[1]).toMatchObject({ id, kind, rarity, locked: "new" });
    expect([w.offers.some(isWeapon), w.offers.every(isWeapon)]).toStrictEqual([true, false]);
    expect(new Set(ids(w)).size).toBe(3);
  }
  expect(w.locks).toBe(8);
  takeUnlocked(w);
  // It waits out of the way of normal level-ups.
  expect(w.offers).toStrictEqual([]);
  next(w);
  expect(w.offers[1]).toMatchObject({ id, kind, rarity, locked: "held" });
  expect([w.offers.length, w.boons.kept]).toStrictEqual([3, undefined]);
});

test("all three locked leave nothing to reroll", () => {
  const w = next(built(true));
  for (let i = 0; i < 3; i++) toggleLock(w, i);
  const before = w.offers;
  rerollOffers(w);
  expect([w.rerolls, ids(w)]).toStrictEqual([99, ids({ ...w, offers: before })]);
});

test("a locked card comes back at the level it has by then, or gives its lock back", () => {
  const w = next(built(true));
  const at = find(w, (o) => o.kind === "boon" && Number.isFinite(BOON_INFO[o.id as "charm"].max));
  toggleLock(w, at);
  const { level } = w.offers[at];
  const id = w.offers[at].id as "charm";
  takeUnlocked(w);
  w.boons.taken[id] = level;
  next(w);
  expect(w.offers[at]).toMatchObject({ id, level: level + 1, locked: "held" });
  takeUnlocked(w);
  w.boons.taken[id] = BOON_INFO[id].max;
  next(w);
  expect(ids(w)).not.toContain(id);
  expect([w.locks, w.offers.length]).toStrictEqual([9, 3]);
});

test("locks of normal level-ups and of Overdrive wait apart, across two choices", () => {
  const w = built(false);
  w.pendingLevels = 1;
  openLevelUp(w);
  toggleLock(w, 1);
  const normal = { id: w.offers[1].id, rarity: w.offers[1].rarity, locked: "held" };
  takeUnlocked(w);
  // The card locked at the normal level-up is an Amplify too, but not one of these.
  for (let i = 0; i < 2; i++) {
    w.boons.quiet = 2;
    next(w);
    expect(w.held).toMatchObject([normal]);
    expect(w.offers.every(isBoon)).toBe(true);
    expect(w.offers[2].locked).toBe(i === 0 ? undefined : "held");
    if (i === 0) toggleLock(w, 2);
    takeUnlocked(w);
    expect(w.offers).toMatchObject([normal]);
    expect(w.boons.kept).toMatchObject([{ locked: "held", slot: 2 }]);
  }
  expect(w.locks).toBe(7);
});

test("banishing a new lock gives it back, a held one was used", () => {
  const w = next(built(true));
  toggleLock(w, 0);
  banishOffer(w, 0);
  expect(w.locks).toBe(9);
  toggleLock(w, 1);
  takeUnlocked(w);
  next(w);
  expect(w.offers[1].locked).toBe("held");
  banishOffer(w, 1);
  expect([w.locks, w.offers.some((o) => o.locked)]).toStrictEqual([8, false]);
  // The card dealt in its place can be locked like any other.
  toggleLock(w, 1);
  expect([w.locks, w.offers[1].locked]).toStrictEqual([7, "new"]);
});

test("banishing a weapon frees the lock on its Amplify from a normal level-up", () => {
  const w = built(false);
  w.pendingLevels = 1;
  openLevelUp(w);
  toggleLock(w, 0);
  const { id } = w.offers[0];
  takeUnlocked(w);
  w.boons.quiet = 2;
  next(w);
  banishOffer(
    w,
    find(w, (o) => o.id === id),
  );
  expect([w.held, w.locks]).toStrictEqual([[], 9]);
});

test("a choice put off keeps its locks, and one that waits behind it gets them", () => {
  const w = built(true);
  w.queue.hold = true;
  w.pendingLevels = 2;
  w.player.level += 2;
  openPending(w);
  openWaiting(w);
  toggleLock(w, 2);
  const shown = w.offers;
  closeWaiting(w);
  openWaiting(w);
  expect(w.offers).toStrictEqual(shown);
  takeUnlocked(w);
  expect(w.status).toBe("levelup");
  expect(w.offers[2]).toMatchObject({ id: shown[2].id, locked: "held" });
});

test("a saved run keeps what is banished and locked, and one from before has neither", () => {
  const w = next(built(true));
  banishOffer(w, 0);
  toggleLock(w, 2);
  const open = restoreRun(serializeRun(w))!;
  expect(open.offers).toStrictEqual(w.offers);
  takeUnlocked(w);
  const back = restoreRun(serializeRun(w))!;
  expect(back.boons.kept).toStrictEqual(w.boons.kept);
  expect(next(back).offers).toStrictEqual(next(w).offers);

  const old = built(true);
  expect(old.boons).not.toHaveProperty("kept");
  expect(next(restoreRun(serializeRun(old))!).offers).toHaveLength(3);
});

test("level-ups picked for you take a locked card first and never show a banished one", () => {
  const w = next(built(true));
  const gone = w.offers[2].id;
  banishOffer(w, 2);
  toggleLock(w, 1);
  const locked = w.offers[1];
  for (let i = 0; i < 20; i++) expect(pickCard(w.offers, w.rng.picks)).toBe(locked);
  takeUnlocked(w);
  w.queue.pick = true;
  w.player.level += 30;
  w.pendingLevels += 30;
  openPending(w);
  expect([w.status, w.picked.total]).toStrictEqual(["playing", 30]);
  expect(w.picked.last[0].pick.id).toBe(locked.id);
  expect(w.picked.last.flatMap((p) => p.offers.map((o) => o.id))).not.toContain(gone);
});
