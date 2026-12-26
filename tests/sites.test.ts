import { expect, test } from "vitest";

import { BOSS_SECONDS, DT } from "../src/sim/constants.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import {
  addSite,
  CALM_HEAL,
  ONSLAUGHT_SECONDS,
  openShrine,
  openSplit,
  openZone,
  SITE_CUTOFF,
  SITE_INFO,
  SITE_SCHEDULE,
  shrineCost,
  siteLabel,
  updateSites,
} from "../src/sim/sites.ts";
import { step } from "../src/sim/step.ts";
import type { MythicId, Site, StageId, World } from "../src/sim/types.ts";
import { MYTHIC_IDS, MYTHIC_INFO } from "../src/sim/upgrades/mythics.ts";
import { chestReward, claimChest, grantMythic } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import { seen } from "./mythic-world.ts";

const still = { x: 0, y: 0 };

/** No weapons, no damage, no timed events: only what the test opens. */
function quiet(seed: string, stage: StageId = "grid"): World {
  const w = createWorld(seed, [], { ...defaultLoadout(), stage });
  w.weapons.length = 0;
  w.godMode = true;
  // Finite, so it survives a save.
  w.nextElite = 1e9;
  return w;
}

function live(w: World): Site[] {
  return w.sites.items.slice(0, w.sites.count);
}

function standOn(w: World, s: Site): void {
  w.player.x = w.player.px = s.x;
  w.player.y = w.player.py = s.y;
}

function hold(w: World, seconds: number): void {
  for (let i = 0; i < Math.ceil(seconds / DT); i++) {
    updateSites(w);
    w.events.clear();
  }
}

/** Runs the whole schedule without moving and reports what appeared. */
function schedule(seed: string): { tick: number; kind: string; x: number; y: number }[] {
  const w = quiet(seed);
  const opened: { tick: number; kind: string; x: number; y: number }[] = [];
  let late = 0;
  while (w.time < BOSS_SECONDS + 5) {
    w.tick++;
    w.time = w.tick * DT;
    updateSites(w);
    for (let i = 0; i < w.events.count; i++) {
      const e = w.events.items[i];
      if (e.type === "site") opened.push({ tick: w.tick, kind: e.kind, x: e.x, y: e.y });
    }
    w.events.clear();
    if (w.time >= SITE_CUTOFF) late += w.sites.count;
  }
  expect(late).toBe(0);
  return opened;
}

test("events follow the seed and are over before the boss", () => {
  const first = schedule("sites");
  // The split is two beacons.
  expect(first.length).toBe(SITE_SCHEDULE.length + 1);
  expect(first.every((s) => s.tick * DT < BOSS_SECONDS - 100)).toBeTruthy();
  expect(schedule("sites")).toStrictEqual(first);
});

test("ignored events fade and cost nothing", () => {
  const w = quiet("ignored");
  openShrine(w);
  openZone(w);
  openSplit(w);
  const { hp } = w.player;
  hold(w, 50);
  expect(w.sites.count).toBe(0);
  expect(w.player.hp).toBe(hp);
  expect(w.mythics.length).toBe(0);
  expect(w.enemies.count).toBe(0);
});

test("a shrine trades health for the mythic it names, after a short hold", () => {
  const w = quiet("shrine");
  openShrine(w);
  const [s] = live(w);
  const mythic = s.mythic!;
  standOn(w, s);
  hold(w, SITE_INFO.shrine.need / 2);
  expect(w.mythics.length).toBe(0);
  const cost = shrineCost(w);
  const before = w.player.hp;
  hold(w, SITE_INFO.shrine.need / 2 + DT);
  expect(w.mythics).toStrictEqual([mythic]);
  expect(w.player.hp).toBe(Math.min(before - cost, w.player.maxHp));
  expect(w.sites.count).toBe(0);
});

test("a shrine refuses a player it would destroy", () => {
  const w = quiet("poor");
  openShrine(w);
  const [s] = live(w);
  standOn(w, s);
  w.player.hp = shrineCost(w);
  hold(w, 5);
  expect(w.mythics.length).toBe(0);
  expect(w.player.hp).toBe(shrineCost(w));
});

/** A shrine for a run that owns these Mythics. */
function shrineWith(seed: string, mythics: MythicId[], phoenixSpent = false): { w: World; s: Site } {
  const w = quiet(seed);
  for (const id of mythics) grantMythic(w, id);
  w.phoenixSpent = phoenixSpent;
  openShrine(w);
  return { w, s: live(w)[0] };
}

test("a shrine fills a free slot without taking anything else", () => {
  const { w, s } = shrineWith("free-slot", ["siege", "halo"]);
  expect(s.swap).toBe(null);
  expect(siteLabel(w, s)).toStrictEqual({
    title: `Shrine: ${MYTHIC_INFO[s.mythic!].name}`,
    detail: `Costs ${shrineCost(w)} HP`,
  });
  const { mythic } = s;
  standOn(w, s);
  hold(w, SITE_INFO.shrine.need + DT);
  expect(w.mythics).toStrictEqual(["siege", "halo", mythic]);
});

test("with full slots a shrine swaps exactly the mythic it names", () => {
  const { w, s } = shrineWith("swap", ["siege", "reactor", "halo"]);
  expect(w.mythics).toContain(s.swap);
  expect(siteLabel(w, s).detail).toBe(`Costs ${shrineCost(w)} HP and ${MYTHIC_INFO[s.swap!].name}`);
  s.mythic = "volley";
  s.swap = "reactor";
  const glass = w.player.maxHp;
  const cost = shrineCost(w);
  expect(cost).toBe(Math.round(glass * 0.4));
  standOn(w, s);
  w.events.clear();
  for (let i = 0; i < SITE_INFO.shrine.need / DT; i++) updateSites(w);
  expect(w.mythics).toStrictEqual(["siege", "volley", "halo"]);
  expect(seen(w, "mythic", "volley")).toBe(1);
  expect(w.player.hp).toBe(glass - cost);
  expect(w.player.maxHp).toBe(quiet("whole").player.maxHp);
  expect(w.stats.damageMul).toBe(1);
  expect(w.sites.count).toBe(0);
});

test("a shrine takes a spent Phoenix first", () => {
  for (let i = 0; i < 10; i++) {
    expect(shrineWith(`spent-${i}`, ["siege", "halo", "phoenix"], true).s.swap).toBe("phoenix");
  }
});

test("a shrine keeps to the mythic it named unless that one is gone", () => {
  const { w, s } = shrineWith("named", ["siege", "halo", "chain"]);
  const named = s.swap!;
  for (let i = 0; i < 600; i++) {
    hold(w, DT);
    expect(s.swap).toBe(named);
  }
  grantMythic(
    w,
    MYTHIC_IDS.find((id) => id !== s.mythic && !w.mythics.includes(id))!,
    named,
  );
  hold(w, DT);
  expect(s.swap).not.toBe(named);
  expect(w.mythics).toContain(s.swap);
});

test("a zone calls in more enemies and pays a cache once held", () => {
  for (const stage of ["grid", "rift"] as const) {
    const w = quiet("zone", stage);
    w.time = 150;
    openZone(w);
    const [s] = live(w);
    standOn(w, s);
    hold(w, SITE_INFO.zone.need - 1);
    expect(w.chests.count).toBe(0);
    expect(w.enemies.count).toBeGreaterThan(40);
    hold(w, 1);
    expect(w.chests.count).toBe(1);
    expect(w.chests.items[0].rich).toBe(false);
    expect(w.sites.count).toBe(0);
  }
});

test("leaving a zone drains its progress", () => {
  const w = quiet("drain");
  openZone(w);
  const [s] = live(w);
  standOn(w, s);
  hold(w, 4);
  w.player.x += s.radius * 2;
  hold(w, 2);
  expect(s.progress).toBeCloseTo(1, 1);
});

test("choosing the onslaught removes calm and leaves a rich cache", () => {
  const w = quiet("onslaught");
  w.time = 230;
  openSplit(w);
  const hard = live(w).find((s) => s.kind === "onslaught")!;
  standOn(w, hard);
  hold(w, SITE_INFO.onslaught.need + DT);
  expect(live(w).map((s) => s.kind)).toStrictEqual(["onslaught"]);
  hold(w, ONSLAUGHT_SECONDS + DT);
  expect(w.enemies.count).toBeGreaterThan(100);
  expect(w.sites.count).toBe(0);
  expect(w.chests.items[0].rich).toBe(true);
  expect(w.chests.items[0].size).toBeGreaterThanOrEqual(2);
});

test("choosing calm heals and removes the onslaught", () => {
  const w = quiet("calm");
  openSplit(w);
  const soft = live(w).find((s) => s.kind === "calm")!;
  standOn(w, soft);
  w.player.hp = 10;
  hold(w, SITE_INFO.calm.need + DT);
  expect(w.player.hp).toBe(10 + Math.round(w.player.maxHp * CALM_HEAL));
  expect(w.sites.count).toBe(0);
  expect(w.enemies.count).toBe(0);
});

test("a rich cache holds at least two upgrades and is used up", () => {
  for (let i = 0; i < 20; i++) {
    const w = createWorld(`rich${i}`);
    w.passives = { overcharge: 1, magnet: 1 };
    w.chestSizes = [2];
    w.pendingChests = 1;
    w.reward = chestReward(w);
    w.status = "chest";
    expect(w.reward.length).toBeGreaterThanOrEqual(2);
    claimChest(w);
    expect(w.chestSizes).toStrictEqual([]);
  }
});

test("the boss clears the map", () => {
  const w = quiet("boss");
  addSite(w, "zone", 0, 0);
  w.bossSpawned = true;
  updateSites(w);
  expect(w.sites.count).toBe(0);
});

test("events leave the other random streams alone", () => {
  const plain = quiet("streams");
  const busy = quiet("streams");
  openShrine(busy);
  openZone(busy);
  standOn(busy, live(busy)[1]);
  hold(busy, SITE_INFO.zone.need - 1);
  const others = (w: World): number[] =>
    Object.entries(w.rng)
      .filter(([name]) => name !== "site")
      .map(([, rng]) => rng.state);
  expect(others(busy)).toStrictEqual(others(plain));
});

test("a run saved mid-event resumes exactly", () => {
  const w = quiet("resume-site");
  w.tick = 60 * 150;
  w.time = 150;
  openZone(w);
  openSplit(w);
  openShrine(w);
  standOn(w, live(w)[0]);
  for (let i = 0; i < 200; i++) step(w, still);
  w.events.clear();
  const copy = restoreRun(serializeRun(w))!;
  expect(serializeRun(copy)).toBe(serializeRun(w));
  for (let i = 0; i < 900; i++) {
    for (const x of [w, copy]) {
      if (x.status === "chest") claimChest(x);
      step(x, still);
      x.events.clear();
    }
  }
  expect(serializeRun(copy)).toBe(serializeRun(w));
});
