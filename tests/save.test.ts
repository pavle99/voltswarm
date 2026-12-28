import { afterEach, expect, test, vi } from "vitest";

import { loadProfile, loadRun, saveProfile, saveRun } from "../src/profile.ts";
import { spawnStress } from "../src/sim/enemies/spawner.ts";
import { defaultLoadout, emptyProfile } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { START_WEAPONS } from "../src/sim/meta/start-weapons.ts";
import { tearRift } from "../src/sim/mythics/slipstream.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { step } from "../src/sim/step.ts";
import type { MythicId, World } from "../src/sim/types.ts";
import { grantMythic } from "../src/sim/upgrades/apply.ts";
import { chooseUpgrade, claimChest, openPending, toggleLock } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

afterEach(() => vi.unstubAllGlobals());

function play(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    if (w.status === "chest") claimChest(w);
    if (w.status === "levelup") chooseUpgrade(w, 0);
    w.events.clear();
    step(w, { x: Math.sin(w.tick / 90), y: Math.cos(w.tick / 90), dash: w.tick % 150 === 0 });
  }
}

test("a restored run carries on exactly like the original", () => {
  const original = createWorld("resume", ["swarm"]);
  original.godMode = true;
  original.weapons.push({ id: "pulse", level: 3, boost: 1, timer: 0 }, { id: "orbit", level: 2, boost: 1, timer: 0 });
  play(original, 600);
  spawnStress(original, 200);
  play(original, 45);
  const copy = restoreRun(serializeRun(original))!;
  expect(serializeRun(copy)).toBe(serializeRun(original));
  play(original, 900);
  play(copy, 900);
  expect(original.kills).toBeGreaterThan(0);
  expect(serializeRun(copy)).toBe(serializeRun(original));
});

test.each(START_WEAPONS)("a run started with %s resumes exactly", (weapon) => {
  const original = createWorld(`start-${weapon}`, [], { ...defaultLoadout(), weapon });
  original.godMode = true;
  play(original, 900);
  const copy = restoreRun(serializeRun(original))!;
  expect(copy.weapons[0].id).toBe(weapon);
  play(original, 600);
  play(copy, 600);
  expect(original.damageBy[weapon]).toBeGreaterThan(0);
  expect(serializeRun(copy)).toBe(serializeRun(original));
});

test("unreadable saves are dropped", () => {
  expect(restoreRun("nonsense")).toBe(null);
  expect(restoreRun('{"version":0}')).toBe(null);
});

/** A run at the choice of Mythics on level 24, with two locked cards put aside and every Mythic in the middle of something. */
function midMythic(owned: MythicId[]): World {
  const w = createWorld("mid-mythic");
  w.godMode = true;
  w.locks = 2;
  w.weapons.push({ id: "harpoon", level: 3, boost: 1, timer: 0 });
  for (const id of owned) grantMythic(w, id);
  play(w, 300);
  spawnStress(w, 200);
  play(w, 60);
  tearRift(w, w.player.x, w.player.y, w.player.x + 150, w.player.y);
  Object.assign(w.mythicState, {
    bolts: 7,
    shards: [true, false, true],
    shardKills: 2,
    passes: [{ x: w.player.x, y: w.player.y, damage: 5, from: -1 }],
  });
  w.mythicState.siege.charge = 0.4;
  w.player.level = 25;
  w.pendingLevels = 3;
  openPending(w);
  toggleLock(w, 0);
  toggleLock(w, 2);
  chooseUpgrade(w, 1);
  w.events.clear();
  return w;
}

test("a run saved before level-ups could wait carries on with the setting off", () => {
  const data = JSON.parse(serializeRun(createWorld("old"))) as { plain: { queue?: unknown } };
  delete data.plain.queue;
  const copy = restoreRun(JSON.stringify(data))!;
  expect(copy.queue).toStrictEqual({ hold: false, opening: false, shelved: false, keptLevel: false });
});

test("a run saved at a choice of Mythics carries on exactly like the original", () => {
  for (const owned of [["slipstream", "siege"], ["halo", "entangle"], ["volley"]] as MythicId[][]) {
    const original = midMythic(owned);
    expect(original.offers.map((o) => o.kind)).toStrictEqual(["mythic", "mythic", "mythic"]);
    expect(original.held).toHaveLength(2);
    const copy = restoreRun(serializeRun(original))!;
    expect(copy.held).toStrictEqual(original.held);
    expect(copy.mythicState).toStrictEqual(original.mythicState);
    expect(serializeRun(copy)).toBe(serializeRun(original));
    const { kills } = original;
    play(original, 600);
    play(copy, 600);
    expect(original.mythics).toHaveLength(owned.length + 1);
    expect(original.kills).toBeGreaterThan(kills);
    expect(serializeRun(copy)).toBe(serializeRun(original));
  }
});

test("a run saved at the choice of a Phoenix's successor carries on exactly like the original", () => {
  const original = createWorld("risen");
  for (const id of ["twin", "phoenix"] as const) grantMythic(original, id);
  play(original, 300);
  hurtPlayer(original, 9999);
  play(original, 1);
  expect(original.rebirth).toBe(true);
  expect(original.status).toBe("levelup");
  const copy = restoreRun(serializeRun(original))!;
  expect(serializeRun(copy)).toBe(serializeRun(original));
  for (const w of [original, copy]) {
    chooseUpgrade(w, 0);
    expect(w.rebirth).toBe(false);
    play(w, 600);
  }
  expect(original.mythics).toHaveLength(2);
  expect(serializeRun(copy)).toBe(serializeRun(original));
});

test("a run from an older version is refused, and the profile stays as it was", () => {
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  });
  const profile = { ...emptyProfile(), charge: 123 };
  saveProfile(profile);
  const before = new Set(stored.keys());
  saveRun(createWorld("old"));
  expect(loadRun()).not.toBe(null);
  const key = [...stored.keys()].find((k) => !before.has(k))!;
  const old = JSON.stringify({ ...(JSON.parse(stored.get(key)!) as object), version: 7 });
  stored.set(key, old);
  expect(restoreRun(old)).toBe(null);
  expect(loadRun()).toBe(null);
  expect(loadProfile()).toStrictEqual(profile);
});
