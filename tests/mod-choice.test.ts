import { afterEach, expect, test, vi } from "vitest";

import { loadRun, saveRun } from "../src/profile.ts";
import { gainXp } from "../src/sim/loot/gems.ts";
import { defaultLoadout, emptyProfile, loadoutFor } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { isModLevel } from "../src/sim/mods/choice.ts";
import { MOD_IDS, MODS_PER_WEAPON } from "../src/sim/mods/info.ts";
import { step } from "../src/sim/step.ts";
import type { World } from "../src/sim/types.ts";
import { banishOffer, chooseUpgrade, openPending, rerollOffers, toggleLock } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

afterEach(() => vi.unstubAllGlobals());

/** Early in a run, three weapons and a mod owed. */
function owed(seed = "mod"): World {
  const w = createWorld(seed);
  w.weapons.push({ id: "orbit", level: 2, boost: 1, timer: 0 }, { id: "mines", level: 1, boost: 1, timer: 0 });
  w.pendingMods = 1;
  return w;
}

const pairs = (w: World): string[] => w.offers.map((o) => `${o.id}@${o.weapon}`);

test("a mod owed early opens three cards, each a different mod on a different weapon", () => {
  const w = owed();
  openPending(w);
  expect(w.status).toBe("levelup");
  expect(w.offers.map((o) => o.kind)).toStrictEqual(["mod", "mod", "mod"]);
  expect(new Set(w.offers.map((o) => o.id)).size).toBe(3);
  expect(new Set(w.offers.map((o) => o.weapon)).size).toBe(3);
});

test("taking a card puts its mod on its weapon and pays no level", () => {
  const w = owed();
  w.pendingLevels = 1;
  openPending(w);
  const [card] = w.offers;
  chooseUpgrade(w, 0);
  expect(w.weapons.find((x) => x.id === card.weapon)!.mods).toStrictEqual([card.id]);
  expect(w.pendingMods).toBe(0);
  // The level is still to be chosen.
  expect(w.pendingLevels).toBe(1);
  expect(w.offers.every((o) => o.kind !== "mod")).toBe(true);
});

test("one weapon is offered three mods of its own", () => {
  const w = createWorld("alone");
  w.pendingMods = 1;
  openPending(w);
  expect(new Set(w.offers.map((o) => o.id)).size).toBe(3);
  expect(w.offers.every((o) => o.weapon === "arc")).toBe(true);
});

test("a weapon takes two mods and no mod twice", () => {
  for (let i = 0; i < 20; i++) {
    const w = owed(`fill-${i}`);
    w.pendingMods = 6;
    openPending(w);
    while (w.status === "levelup") chooseUpgrade(w, 0);
    expect(w.weapons.map((x) => new Set(x.mods).size)).toStrictEqual([2, 2, 2]);
    expect(w.weapons.every((x) => x.mods!.length === MODS_PER_WEAPON)).toBe(true);
  }
});

test("with no room left, what is owed comes as damage and nothing blocks", () => {
  const w = createWorld("full");
  w.weapons[0].mods = ["echo", "chill"];
  w.pendingMods = 2;
  openPending(w);
  expect(w.status).toBe("playing");
  expect(w.pendingMods).toBe(0);
  expect(w.weapons[0].boost).toBeGreaterThan(1.3);
  expect(w.quiet?.id).toBe("arc");
});

test("a run is only offered the mods of its loadout", () => {
  const w = createWorld("few", [], { ...defaultLoadout(), mods: ["cull"] });
  w.pendingMods = 1;
  openPending(w);
  expect(pairs(w)).toStrictEqual(["cull@arc"]);
  expect(loadoutFor(emptyProfile()).mods).toStrictEqual(MOD_IDS);
});

test("reroll deals other cards, and lock is refused", () => {
  const w = owed();
  openPending(w);
  const before = pairs(w);
  const { rerolls, locks } = w;
  toggleLock(w, 0);
  expect(w.locks).toBe(locks);
  rerollOffers(w);
  expect(w.rerolls).toBe(rerolls - 1);
  expect(w.offers).toHaveLength(3);
  expect(pairs(w).some((p) => before.includes(p))).toBe(false);
});

test("a banished mod leaves every card and is not dealt again", () => {
  for (let i = 0; i < 20; i++) {
    const w = owed(`ban-${i}`);
    w.banishes = 5;
    openPending(w);
    const gone = w.offers[1].id;
    banishOffer(w, 1);
    expect(w.offers).toHaveLength(3);
    expect(w.offers.map((o) => o.id)).not.toContain(gone);
    rerollOffers(w);
    expect(w.offers.map((o) => o.id)).not.toContain(gone);
  }
});

test("banishing the last card pays what was owed and carries on", () => {
  const w = createWorld("last", [], { ...defaultLoadout(), mods: ["cull"] });
  w.pendingMods = 1;
  openPending(w);
  banishOffer(w, 0);
  expect(w.status).toBe("playing");
  expect(w.pendingMods).toBe(0);
  expect(w.weapons[0].boost).toBeGreaterThan(1);
});

test("a locked card waits through the choice", () => {
  const w = owed();
  w.pendingMods = 0;
  w.pendingLevels = 2;
  openPending(w);
  toggleLock(w, 0);
  const kept = w.offers[0].id;
  w.pendingMods = 1;
  chooseUpgrade(w, 1);
  expect(w.offers[0].kind).toBe("mod");
  chooseUpgrade(w, 0);
  expect(w.offers.find((o) => o.locked)?.id).toBe(kept);
  expect(w.held).toStrictEqual([]);
});

test("levels owe five mods by level 53, and more after until the weapons are full", () => {
  expect(Array.from({ length: 65 }, (_, i) => i).filter(isModLevel)).toStrictEqual([32, 37, 42, 47, 53, 59]);
  const w = owed();
  w.pendingMods = 0;
  w.player.level = 31;
  gainXp(w, w.player.xpToNext);
  expect(w.pendingMods).toBe(1);
  for (const weapon of w.weapons) weapon.mods = ["echo", "chill"];
  w.player.level = 36;
  gainXp(w, w.player.xpToNext);
  expect(w.pendingMods).toBe(1);
});

test("a run saved in the middle of a choice comes back to it", () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
  const w = owed("saved");
  w.godMode = true;
  w.weapons[0].mods = ["cinders"];
  w.pendingMods = 2;
  w.modState.patches.push({ x: 0, y: 0, damage: 5, source: "arc", ticks: 60 });
  openPending(w);
  saveRun(w);
  const copy = loadRun()!;
  expect(serializeRun(copy)).toBe(serializeRun(w));
  for (const world of [w, copy]) {
    rerollOffers(world);
    chooseUpgrade(world, 0);
    chooseUpgrade(world, 0);
    for (let i = 0; i < 300; i++) step(world, { x: 1, y: 0 });
  }
  expect(serializeRun(copy)).toBe(serializeRun(w));
  expect(restoreRun(serializeRun(w))).not.toBeNull();
});
