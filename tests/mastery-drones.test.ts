/** Aegis, the Drones' third form, and Payload, their signature mod. */
import { expect, test } from "vitest";

import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { type ModId, SHARED_MOD_IDS, type SignatureId, suits } from "../src/sim/mods/info.ts";
import { step } from "../src/sim/step.ts";
import type { EvolutionId, World } from "../src/sim/types.ts";
import { AEGIS } from "../src/sim/weapons/aegis.ts";
import { PAYLOAD } from "../src/sim/weapons/payload.ts";
import { createWorld } from "../src/sim/world.ts";
import { dummy, emptyWorld, lost, run, seen } from "./mythic-world.ts";

function armed(evolved: EvolutionId | undefined, ...mods: ModId[]): World {
  const w = emptyWorld();
  w.weapons = [{ id: "drones", level: 5, boost: 1, timer: 0, evolved, mods }];
  return w;
}

const escorts = (w: World) => w.drones.items.slice(0, w.drones.count);
const away = (w: World, p: { x: number; y: number }) => Math.hypot(p.x - w.player.x, p.y - w.player.y);

/** Runs tick by tick and counts the events of a kind. */
function count(w: World, ticks: number, type: string, kind?: string): number {
  let total = 0;
  for (let i = 0; i < ticks; i++) {
    run(w, 1);
    total += seen(w, type, kind);
  }
  return total;
}

function shoot(w: World, x: number, y: number, vx: number, vy: number): void {
  Object.assign(w.shots.acquire()!, { x, y, px: x, py: y, vx, vy, radius: 6, damage: 10, life: 5 });
}

test("escorts stay close to the ship, and Splitter adds one", () => {
  const w = armed("aegis");
  dummy(w, 900, 0);
  run(w, 120);
  expect(w.drones.count).toBe(AEGIS.escorts);
  for (const d of escorts(w)) expect(away(w, d)).toBeLessThan(AEGIS.station + 20);
  w.stats.extraProjectiles = 1;
  run(w, 1);
  expect(w.drones.count).toBe(AEGIS.escorts + 1);
});

test("they ram what comes near, push it away and never fly far", () => {
  const w = armed("aegis");
  const e = dummy(w, AEGIS.reach - 20, 0, 1e6, "drifter");
  let farthest = 0;
  let pushed = 0;
  for (let i = 0; i < 180; i++) {
    // Put back every half second, so it is there to be rammed again.
    if (i % 30 === 0) {
      pushed = Math.max(pushed, away(w, e));
      e.x = w.player.x + AEGIS.reach - 20;
      e.y = w.player.y;
    }
    run(w, 1);
    farthest = Math.max(farthest, ...escorts(w).map((d) => away(w, d)));
  }
  expect(lost(e)).toBeGreaterThanOrEqual(AEGIS.damage * 3);
  expect(pushed).toBeGreaterThan(AEGIS.reach - 20);
  expect(farthest).toBeLessThanOrEqual(AEGIS.reach + AEGIS.leash + 20);
});

test("they catch enemy shots before those reach the ship", () => {
  const w = armed("aegis");
  w.godMode = false;
  run(w, 30);
  const hp = w.player.hp;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    shoot(w, w.player.x + Math.cos(a) * 200, w.player.y + Math.sin(a) * 200, -Math.cos(a) * 150, -Math.sin(a) * 150);
  }
  expect(count(w, 120, "block")).toBeGreaterThanOrEqual(5);
  expect(w.player.hp).toBeGreaterThan(hp - 40);
});

test("Payload: an escort's every sixth ram bursts", () => {
  const w = armed("aegis", "payload");
  dummy(w, 120, 0);
  expect(count(w, 600, "fire", "payloadblast")).toBeGreaterThan(0);
  const plain = armed("aegis");
  dummy(plain, 120, 0);
  expect(count(plain, 600, "fire", "payloadblast")).toBe(0);
});

test.each([undefined, "hive", "wolfpack"] as const)(
  "Payload: %s drones burst with their last bite and turn back",
  (form) => {
    const w = armed(form, "payload");
    const e = dummy(w, 200, 0);
    const near = dummy(w, 200 + e.radius + PAYLOAD.radius, 0);
    let bursts = 0;
    for (let i = 0; i < 900; i++) {
      run(w, 1);
      bursts += seen(w, "fire", "payloadblast");
    }
    expect(bursts).toBeGreaterThan(0);
    expect(lost(near)).toBeGreaterThan(0);
    // Once a flight at most.
    expect(bursts).toBeLessThanOrEqual(w.drones.count * 6);
  },
);

/** A crowd round the ship, kept in place and replaced as it falls. */
function fight(mods: ModId[], hp: number, elite = false) {
  const w = armed("aegis", ...mods);
  w.player.hp = 1;
  let made = 0;
  let slowed = false;
  let burning = false;
  let hits = 0;
  for (let tick = 0; tick < 900; tick++) {
    while (w.enemies.count < 30) {
      const a = made * 2.4;
      const r = 70 + 30 * (made++ % 5);
      dummy(w, w.player.x + Math.cos(a) * r, w.player.y + Math.sin(a) * r, hp, "drifter");
    }
    if (elite) for (let i = 0; i < w.enemies.count; i++) w.enemies.items[i].elite = true;
    run(w, 1);
    w.pickups.count = 0;
    hits += seen(w, "hit");
    burning ||= w.modState.patches.length > 0;
    slowed ||= w.enemies.items.slice(0, w.enemies.count).some((e) => e.slow > 0);
  }
  const dealt = w.damageBy.drones ?? 0;
  return { dealt, hits, kills: w.kills, healed: w.player.hp > 1, slowed, burning };
}

/** For the mods that only ever add damage: more of it means this one went off. */
const more = (mod: ModId) => () => expect(fight([mod], 1e7).dealt).toBeGreaterThan(fight([], 1e7).dealt);

const WORKS: Record<Exclude<ModId, SignatureId>, () => void> = {
  echo: more("echo"),
  fracture: more("fracture"),
  splinter: more("splinter"),
  opener: more("opener"),
  overload: () => {
    const perHit = ({ dealt, hits }: { dealt: number; hits: number }): number => dealt / hits;
    expect(perHit(fight(["overload"], 1e7))).toBeGreaterThan(perHit(fight([], 1e7)));
  },
  cull: () => expect(fight(["cull"], 300).kills).toBeGreaterThan(0),
  cinders: () => expect(fight(["cinders"], 30).burning).toBe(true),
  leech: () => {
    const fought = fight(["leech"], 30);
    expect(fought.kills).toBeGreaterThanOrEqual(110);
    expect(fought.healed).toBe(true);
  },
  salvage: () => expect(fight(["salvage"], 30, true).healed).toBe(true),
  chill: () => expect(fight(["chill"], 1e7).slowed).toBe(true),
  repulsor: () => expect(fight(["repulsor"], 1e7).dealt).not.toBe(fight([], 1e7).dealt),
};

test.each(SHARED_MOD_IDS.filter((mod) => suits(mod, "drones")))("Aegis works with %s", (mod) => {
  expect.hasAssertions();
  WORKS[mod]();
});

test("a run saved while escorts are out resumes exactly", () => {
  const original = createWorld("aegis-save");
  original.godMode = true;
  original.weapons = [{ id: "drones", level: 5, boost: 1, timer: 0, evolved: "aegis", mods: ["payload"] }];
  const play = (w: World, ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      w.events.clear();
      w.status = "playing";
      step(w, { x: Math.sin(w.tick / 90), y: Math.cos(w.tick / 90) });
    }
  };
  play(original, 900);
  while (!escorts(original).some((d) => d.phase === "out")) play(original, 1);
  const copy = restoreRun(serializeRun(original))!;
  expect(serializeRun(copy)).toBe(serializeRun(original));
  play(original, 600);
  play(copy, 600);
  expect(original.damageBy.drones).toBeGreaterThan(0);
  expect(serializeRun(copy)).toBe(serializeRun(original));
});
