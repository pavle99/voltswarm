import { expect, test } from "vitest";

import { cooldown, damageEnemy } from "../src/sim/combat.ts";
import { CHAIN_SHARE, DT, MYTHIC_SLOTS } from "../src/sim/constants.ts";
import { dashCooldown, DASHES } from "../src/sim/dash.ts";
import { dropGem } from "../src/sim/loot/gems.ts";
import { defaultLoadout, type ShipId } from "../src/sim/meta/meta.ts";
import { haloPlaces, shardAngle } from "../src/sim/mythics/halo.ts";
import { tearRift } from "../src/sim/mythics/slipstream.ts";
import { strength } from "../src/sim/mythics/strength.ts";
import { ENTANGLE, HALO, HORIZON, REDLINE, RIFT, SIEGE, VOLLEY } from "../src/sim/mythics/tuning.ts";
import { MOMENTUM } from "../src/sim/passives/tuning.ts";
import { computeStats } from "../src/sim/stats.ts";
import type { World, WeaponId } from "../src/sim/types.ts";
import { grantMythic } from "../src/sim/upgrades/apply.ts";
import { MYTHIC_IDS } from "../src/sim/upgrades/mythics.ts";
import { chooseUpgrade, claimChest } from "../src/sim/upgrades/upgrades.ts";
import { WEAPON_INFO } from "../src/sim/upgrades/weapon-info.ts";
import { createWorld } from "../src/sim/world.ts";
import { dummy, emptyWorld, lost, run, seen } from "./mythic-world.ts";

const SHIP_IDS: ShipId[] = ["spark", "wisp", "bastion"];
const press = { x: 0, y: 0, dash: true };
const seconds = (s: number): number => Math.ceil(s / DT);

// Gem Volley

test("a collected gem fires at the closest enemy", () => {
  const w = emptyWorld(["volley"]);
  const far = dummy(w, 250, 0);
  const near = dummy(w, -150, 0);
  dropGem(w, 0, 0, 1);
  run(w, 1);
  expect(lost(near)).toBeCloseTo(VOLLEY.damage * strength(w));
  expect(lost(far)).toBe(0);
  expect(w.damageBy.volley).toBeCloseTo(lost(near));
  run(w, 10);
  expect(lost(near), "one gem, one bolt").toBeCloseTo(w.damageBy.volley!);
  expect(seen(w, "fire", "volley")).toBe(0);
});

test("a bigger gem fires more bolts", () => {
  const bolts = (value: number): number => {
    const w = emptyWorld(["volley"]);
    dummy(w, 150, 0);
    dropGem(w, 0, 0, value);
    let n = 0;
    for (let i = 0; i < 60; i++) {
      run(w, 1);
      n += seen(w, "fire", "volley");
    }
    return n;
  };
  expect(bolts(1)).toBe(1);
  expect(bolts(4)).toBeGreaterThan(bolts(1));
  expect(bolts(32)).toBeGreaterThan(bolts(4));
});

test("bolts wait while nothing is in reach, up to a limit", () => {
  const w = emptyWorld(["volley"]);
  const e = dummy(w, VOLLEY.reach + 100, 0);
  for (let i = 0; i < VOLLEY.most + 10; i++) dropGem(w, 0, 0, 1);
  run(w, 30);
  expect(w.mythicState.bolts).toBe(VOLLEY.most);
  expect(lost(e)).toBe(0);
  e.x = 200;
  run(w, 1);
  expect(lost(e)).toBeGreaterThan(0);
  expect(w.mythicState.bolts).toBe(VOLLEY.most - VOLLEY.perTick);
  run(w, Math.ceil(VOLLEY.most / VOLLEY.perTick));
  expect(w.mythicState.bolts).toBe(0);
});

// Redline

test("Redline shortens cooldowns, the more the lower the health", () => {
  const plain = cooldown(emptyWorld(), 1);
  const w = emptyWorld(["redline"]);
  const faster = (share: number): number => {
    w.player.hp = w.player.maxHp * share;
    return plain / cooldown(w, 1);
  };
  expect(faster(1)).toBeCloseTo(1 + REDLINE.base);
  expect(faster(0.5)).toBeCloseTo(1 + REDLINE.base + REDLINE.missing / 2);
  expect(faster(0.01)).toBeCloseTo(1 + REDLINE.base + REDLINE.missing * 0.99);
});

test("weapons really fire more often with Redline and little health", () => {
  const shots = (redline: boolean, hp: number): number => {
    const w = emptyWorld(redline ? ["redline"] : []);
    w.weapons = [{ id: "arc", level: 1, boost: 1, timer: 0 }];
    w.player.hp = hp;
    dummy(w, 100, 0);
    let n = 0;
    for (let i = 0; i < 1200; i++) {
      run(w, 1);
      n += seen(w, "fire", "arc");
    }
    return n;
  };
  const full = shots(true, 100);
  expect(full).toBeGreaterThan(shots(false, 100));
  expect(shots(true, 1)).toBeGreaterThan(full);
});

// Slipstream

test("every ship's ability recharges faster and tears a rift along its way", () => {
  for (const ship of SHIP_IDS) {
    const plain = emptyWorld([], { ship });
    const w = emptyWorld(["slipstream"], { ship });
    expect(dashCooldown(w)).toBeCloseTo(dashCooldown(plain) * RIFT.cooldown);
    const { distance } = DASHES[ship];
    const crossed = dummy(w, distance / 2, 0);
    const beside = dummy(w, distance / 2, RIFT.width + crossed.radius + 40);
    dummy(plain, distance / 2, 0);
    run(plain, 1, press);
    expect(plain.mythicState.rifts).toStrictEqual([]);
    run(w, 1, press);
    expect(w.dash.cooldown).toBeCloseTo(DASHES[ship].cooldown * RIFT.cooldown);
    expect(w.mythicState.rifts).toHaveLength(1);
    expect(w.mythicState.rifts[0]).toMatchObject({ x: 0, y: 0, x2: distance, y2: 0 });
    expect(w.damageBy.slipstream).toBeGreaterThan(0);
    expect(lost(crossed), ship).toBeCloseTo(w.damageBy.slipstream!);
    expect(crossed.slow).toBeCloseTo(RIFT.slow);
    expect(lost(beside), ship).toBe(0);
    expect(beside.slow).toBe(0);
  }
});

test("a rift keeps burning until it runs out", () => {
  const w = emptyWorld(["slipstream"]);
  const e = dummy(w, 300, 0);
  tearRift(w, 200, 0, 400, 0);
  run(w, 1);
  const once = lost(e);
  expect(once).toBeGreaterThan(0);
  run(w, seconds(RIFT.life / 2));
  const half = lost(e);
  expect(half).toBeGreaterThan(once);
  run(w, seconds(RIFT.life / 2) + 1);
  expect(w.mythicState.rifts).toStrictEqual([]);
  const all = lost(e);
  expect(all).toBeGreaterThan(half);
  run(w, seconds(RIFT.every) * 2);
  expect(lost(e)).toBe(all);
});

test("Thrusters make rifts burn harder", () => {
  const burnt = (thrusters: number): number => {
    const w = emptyWorld(["slipstream"]);
    w.power.thrusters = thrusters;
    w.stats = { ...computeStats(w), critChance: 0 };
    const e = dummy(w, 300, 0);
    tearRift(w, 200, 0, 400, 0);
    run(w, 1);
    return lost(e);
  };
  // The speed feeds the rift, and the engines' own damage counts for it like for any hit.
  expect(burnt(5) / burnt(0)).toBeCloseTo((1 + 0.08 * 5) * (1 + MOMENTUM.idle * 5));
});

test("only so many rifts stay open, and the oldest goes first", () => {
  const w = emptyWorld(["slipstream"]);
  for (let i = 0; i <= RIFT.most; i++) tearRift(w, i, 0, i + 100, 0);
  expect(w.mythicState.rifts).toHaveLength(RIFT.most);
  expect(w.mythicState.rifts[0].x).toBe(1);
});

// Event Horizon

test("Event Horizon adds damage to close enemies only and slows the ship", () => {
  const w = emptyWorld(["horizon"]);
  const near = dummy(w, HORIZON.radius - 10, 0);
  const far = dummy(w, HORIZON.radius + near.radius + 10, 0);
  damageEnemy(w, near, 10, "arc");
  damageEnemy(w, far, 10, "arc");
  expect(lost(near)).toBeCloseTo(10 * (1 + HORIZON.damage));
  expect(lost(far)).toBeCloseTo(10);
  expect(w.stats.moveSpeed).toBeCloseTo(emptyWorld().stats.moveSpeed * HORIZON.speed);
});

// Siege Core

test("Siege Core charges inside its circle and starts over once the ship leaves", () => {
  const w = emptyWorld(["siege"]);
  const { siege } = w.mythicState;
  const e = dummy(w, 500, 0);
  const hit = (): number => {
    const before = e.hp;
    damageEnemy(w, e, 10, "arc");
    return before - e.hp;
  };
  expect(hit()).toBeCloseTo(10);
  run(w, seconds(SIEGE.seconds / 2));
  expect(siege.charge).toBeCloseTo(0.5, 1);
  expect(hit()).toBeCloseTo(10 * (1 + SIEGE.damage * siege.charge));
  w.player.x = SIEGE.radius - 5;
  run(w, seconds(SIEGE.seconds / 2) + 2);
  expect(siege.charge, "moving inside is fine").toBe(1);
  expect(hit()).toBeCloseTo(10 * (1 + SIEGE.damage));
  w.player.x = SIEGE.radius + 5;
  run(w, 1);
  expect(siege).toStrictEqual({ x: w.player.x, y: w.player.y, charge: 0 });
  expect(hit()).toBeCloseTo(10);
  run(w, 10);
  expect(siege.charge).toBeGreaterThan(0);
});

// Shard Halo

const shards = (w: World): number => w.mythicState.shards.filter(Boolean).length;

function killFar(w: World, count: number): void {
  for (let i = 0; i < count; i++) damageEnemy(w, dummy(w, 1000, 1000, 1), 10, "arc");
}

/** Where the shard in the first place will be next tick. */
function shardSpot(w: World): { x: number; y: number } {
  const a = shardAngle(w, 0, (w.tick + 1) * DT);
  return { x: Math.cos(a) * HALO.radius, y: Math.sin(a) * HALO.radius };
}

test("every few kills add a shard, until the places are full", () => {
  const w = emptyWorld(["halo"]);
  killFar(w, HALO.kills - 1);
  run(w, 1);
  expect(shards(w)).toBe(0);
  killFar(w, 1);
  run(w, 1);
  expect(shards(w)).toBe(1);
  for (let i = 2; i <= haloPlaces(w) + 3; i++) {
    killFar(w, HALO.kills);
    run(w, 1);
    expect(shards(w)).toBe(Math.min(i, haloPlaces(w)));
  }
});

test("Twin Core adds places for shards, and losing it takes them away", () => {
  const w = emptyWorld(["halo", "twin"]);
  expect(haloPlaces(w)).toBe(HALO.places + 2);
  for (let i = 0; i < haloPlaces(w); i++) {
    killFar(w, HALO.kills);
    run(w, 1);
  }
  expect(shards(w)).toBe(HALO.places + 2);
  grantMythic(w, "volley", w.mythics.indexOf("twin"));
  run(w, 1);
  expect(haloPlaces(w)).toBe(HALO.places);
  expect(shards(w)).toBeLessThanOrEqual(haloPlaces(w));
});

test("a shard bursts on the first enemy it meets and hurts those around", () => {
  const w = emptyWorld(["halo"]);
  w.mythicState.shards = [true];
  const { x, y } = shardSpot(w);
  const met = dummy(w, x, y);
  const beside = dummy(w, x + met.radius + HALO.size + 10, y);
  const away = dummy(w, -400, 0);
  run(w, 1);
  expect(shards(w)).toBe(0);
  expect(seen(w, "blast", "halo")).toBe(1);
  expect(lost(met)).toBeCloseTo(HALO.damage * strength(w));
  expect(lost(beside)).toBeGreaterThan(0);
  expect(lost(away)).toBe(0);
  expect(w.damageBy.halo).toBeCloseTo(lost(met) + lost(beside));
});

test("a shard takes an enemy shot out of the air", () => {
  const w = emptyWorld(["halo"]);
  w.mythicState.shards = [true];
  const { x, y } = shardSpot(w);
  const still = { px: x, py: y, vx: 0, vy: 0, radius: 6, damage: 10, life: 5, dead: false };
  Object.assign(w.shots.acquire()!, still, { x, y });
  Object.assign(w.shots.acquire()!, still, { x: -400, y: 0 });
  run(w, 1);
  expect(w.shots.count).toBe(1);
  expect(w.shots.items[0].x).toBe(-400);
  expect(shards(w)).toBe(0);
  expect(seen(w, "block")).toBe(1);
});

// Entangle

test("a critical hit slows, an ordinary one doesn't", () => {
  const w = emptyWorld(["entangle"]);
  const e = dummy(w, 200, 0);
  damageEnemy(w, e, 10, "arc");
  expect(e.slow).toBe(0);
  w.stats.critChance = 1;
  damageEnemy(w, e, 10, "arc");
  expect(e.slow).toBe(ENTANGLE.slow);
});

test("a slowed or hooked enemy passes a share of a hit to its neighbour, and it ends there", () => {
  for (const how of ["slowed", "hooked"]) {
    const w = emptyWorld(["entangle"]);
    const struck = dummy(w, 200, 0);
    const other = dummy(w, 270, 0);
    // Slowed as well, so it would pass the hit on if it could.
    other.slow = 1;
    if (how === "slowed") struck.slow = 1;
    else w.hooks.acquire()!.target = struck.id;
    damageEnemy(w, struck, 100, "arc");
    run(w, 3);
    expect(lost(struck), "never back to itself").toBeCloseTo(100);
    expect(lost(other), how).toBeCloseTo(100 * ENTANGLE.share);
    expect(w.damageBy.entangle).toBeCloseTo(100 * ENTANGLE.share);
    expect(w.mythicState.passes).toStrictEqual([]);
  }
});

test("nothing is passed on by free enemies, by explosions of Chain Reaction or without a neighbour", () => {
  const w = emptyWorld(["entangle"]);
  const struck = dummy(w, 200, 0);
  const other = dummy(w, 270, 0);
  damageEnemy(w, struck, 100, "arc");
  run(w, 1);
  expect(lost(other)).toBe(0);
  struck.slow = 1;
  damageEnemy(w, struck, 100, "chain");
  run(w, 1);
  expect(lost(other)).toBe(0);
  other.x = 200 + ENTANGLE.reach + other.radius + 50;
  damageEnemy(w, struck, 100, "arc");
  run(w, 1);
  expect(lost(other)).toBe(0);
  expect(lost(struck)).toBeCloseTo(300);
  expect(w.damageBy.entangle).toBe(undefined);
});

// All together

test("Event Horizon and Siege Core leave Chain Reaction's explosions alone", () => {
  const w = emptyWorld(["chain", "horizon", "siege"]);
  w.mythicState.siege.charge = 1;
  const near = dummy(w, 60, 0);
  damageEnemy(w, dummy(w, 100, 0, 1000), 1e5, "arc");
  run(w, 1);
  expect(lost(near)).toBeCloseTo(1000 * CHAIN_SHARE);
  damageEnemy(w, near, 10, "arc");
  expect(lost(near) - 1000 * CHAIN_SHARE).toBeCloseTo(10 * (1 + HORIZON.damage) * (1 + SIEGE.damage));
});

test("Orbit loses the extra blades when Twin Core is swapped out", () => {
  const w = emptyWorld(["twin"]);
  w.weapons = [{ id: "orbit", level: 1, boost: 1, timer: 0 }];
  run(w, 1);
  const blades = w.blades.count;
  grantMythic(w, "volley", w.mythics.indexOf("twin"));
  run(w, 1);
  expect(w.blades.count).toBe(blades - 2);
});

/** A minute of play, taking the first card of everything. */
function playMinute(w: World): void {
  for (let i = 0; i < 3600; i++) {
    if (w.status === "levelup") chooseUpgrade(w, 0);
    if (w.status === "chest") claimChest(w, 0);
    run(w, 1, { x: Math.sin(i / 90), y: Math.cos(i / 90), dash: i % 200 === 0 });
  }
}

/** Every number that a broken hit or move would spoil. */
function numbersOf(w: World): number[] {
  const { x, y, hp } = w.player;
  const enemies = w.enemies.items.slice(0, w.enemies.count);
  return [x, y, hp, ...Object.values(w.damageBy), ...enemies.flatMap((e) => [e.x, e.y, e.hp, e.slow])];
}

test("a minute with each Mythic and every weapon keeps all numbers sound", () => {
  const weapons = Object.keys(WEAPON_INFO) as WeaponId[];
  expect(weapons).toHaveLength(8);
  // As many Mythics as a run holds and all eight weapons at once, so each Mythic meets every weapon quickly.
  for (let at = 0; at < MYTHIC_IDS.length; at += MYTHIC_SLOTS) {
    const mythics = MYTHIC_IDS.slice(at, at + MYTHIC_SLOTS);
    const w = createWorld("smoke", [], { ...defaultLoadout(), lance: true });
    w.godMode = true;
    w.weapons = weapons.map((id) => ({ id, level: 3, boost: 1, timer: 0 }));
    mythics.forEach((id, slot) => grantMythic(w, id, slot));
    playMinute(w);
    expect(w.time, mythics.join()).toBeGreaterThan(50);
    expect(w.kills, mythics.join()).toBeGreaterThan(0);
    expect(
      numbersOf(w).filter((n) => !Number.isFinite(n)),
      mythics.join(),
    ).toStrictEqual([]);
  }
});
