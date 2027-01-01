import { expect, it } from "vitest";

import type { World } from "../src/sim/types.ts";
import { BOON_IDS, BOON_INFO } from "../src/sim/upgrades/boon-info.ts";
import { MYTHIC_IDS } from "../src/sim/upgrades/mythics.ts";
import { PASSIVE_INFO } from "../src/sim/upgrades/passive-info.ts";
import { WEAPON_INFO } from "../src/sim/upgrades/weapon-info.ts";
import { createWorld } from "../src/sim/world.ts";
import { boonsKey, passivesKey, weaponsKey } from "../src/ui/build-key.ts";
import { PASSIVE_IDS, WEAPON_IDS } from "../src/ui/ids.ts";

const buildKey = (world: World): string => `${weaponsKey(world)} ${passivesKey(world)} ${boonsKey(world)}`;

it("changes with everything the build in the HUD shows", () => {
  const world = createWorld("key");
  const [arc] = world.weapons;
  const seen = new Set([buildKey(world)]);
  const changed = () => {
    const key = buildKey(world);
    const fresh = !seen.has(key);
    seen.add(key);
    return fresh;
  };
  arc.level = 5;
  expect(changed()).toBe(true);
  arc.evolved = "stormweb";
  expect(changed()).toBe(true);
  arc.boost += 0.08;
  expect(changed()).toBe(true);
  world.passives.magnet = 1;
  expect(changed()).toBe(true);
  world.banished.add("plating");
  expect(changed()).toBe(true);
  world.mythics.push("twin");
  expect(changed()).toBe(true);
  world.boons.taken.coolant = 1;
  expect(changed()).toBe(true);
  world.boons.taken = { dampers: 1 };
  expect(changed()).toBe(true);
  expect(changed()).toBe(false);
});

it("stays exact for a build that owns everything", () => {
  const world = createWorld("key-full");
  const [arc] = world.weapons;
  world.weapons.length = 0;
  for (const id of WEAPON_IDS) {
    expect(WEAPON_INFO[id].maxLevel).toBeLessThanOrEqual(5);
    world.weapons.push({ ...arc, id, level: 5, evolved: "nova", boost: 3 });
  }
  for (const id of PASSIVE_IDS) {
    expect(PASSIVE_INFO[id].maxLevel).toBeLessThanOrEqual(5);
    world.passives[id] = 5;
  }
  world.mythics.push(...MYTHIC_IDS);
  for (const id of BOON_IDS) world.boons.taken[id] = Math.min(BOON_INFO[id].max, 4095);
  world.boons.extra = { arc: 4095 };
  const key = buildKey(world);
  expect(Number.isSafeInteger(weaponsKey(world))).toBe(true);
  expect(Number.isSafeInteger(passivesKey(world))).toBe(true);
  expect(Number.isSafeInteger(boonsKey(world))).toBe(true);
  arc.boost = 1;
  world.weapons[0].boost += 0.08;
  expect(buildKey(world)).not.toBe(key);
});

it("tells every one of four Mythics apart", () => {
  const world = createWorld("key-mythics");
  const keys = MYTHIC_IDS.slice(3).map((fourth) => {
    world.mythics = [...MYTHIC_IDS.slice(0, 3), fourth];
    return passivesKey(world);
  });
  world.mythics.length = 3;
  expect(new Set([...keys, passivesKey(world)]).size).toBe(MYTHIC_IDS.length - 2);
});

it("tells every chosen upgrade and endless step apart, however many there are", () => {
  const world = createWorld("key-boons");
  const seen = new Set<number>();
  let states = 0;
  const note = () => {
    states++;
    seen.add(boonsKey(world));
  };
  for (const many of [0, 300]) {
    for (const id of BOON_IDS) world.boons.taken[id] = Math.min(BOON_INFO[id].max - 1, many);
    world.boons.extra = { arc: many };
    note();
    for (const id of BOON_IDS) {
      world.boons.taken[id]!++;
      note();
      world.boons.taken[id]!--;
    }
    world.boons.extra.arc!++;
    note();
  }
  expect(seen.size).toBe(states);
});
