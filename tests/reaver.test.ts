import { expect, test } from "vitest";

import { noose, POUNCE_RADIUS } from "../src/sim/bosses/reaver-attacks.ts";
import { findReaver } from "../src/sim/bosses/reaver.ts";
import { damageEnemy, modDamage } from "../src/sim/combat.ts";
import { BOSS_SECONDS, DT } from "../src/sim/constants.ts";
import { swarmShare } from "../src/sim/endless.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { addSite } from "../src/sim/sites.ts";
import type { Enemy, StageId, World } from "../src/sim/types.ts";
import { chooseUpgrade } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import { emptyWorld, run, seen } from "./mythic-world.ts";

const ticks = (seconds: number): number => Math.round(seconds / DT);

/** An empty arena a moment before the Reaver is due, with every other schedule out of the way. */
function quiet(stage: StageId = "grid"): World {
  const w = emptyWorld([], { stage });
  w.swarm.count = w.miniBoss.swarms = 4;
  w.siteSchedule.count = 5;
  w.tick = w.miniBoss.due - 1;
  return w;
}

/** The same, with the Reaver on the field. */
function fighting(stage: StageId = "grid"): { w: World; e: Enemy } {
  const w = quiet(stage);
  run(w, ticks(3) + 2);
  return { w, e: findReaver(w)! };
}

const ATTACKS = { saws: 0, noose: 1, pounce: 2 };

/** Puts the Reaver `distance` to the left of a player in the middle and has it start an attack. */
function attack(w: World, e: Enemy, which: keyof typeof ATTACKS, distance = 320): void {
  w.godMode = false;
  w.player.x = w.player.px = 0;
  w.player.y = w.player.py = 0;
  w.player.invuln = 0;
  e.x = e.px = -distance;
  e.y = e.py = 0;
  e.phase = "chase";
  e.phaseT = 0;
  w.miniBoss.casts = ATTACKS[which];
  run(w, 1);
}

/** Health lost over `seconds` while holding one direction. */
function lostOver(w: World, seconds: number, x = 0, y = 0): number {
  const before = w.player.hp;
  run(w, ticks(seconds), { x, y });
  return before - w.player.hp;
}

test("it is announced about half past four to five and arrives three seconds later", () => {
  const w = quiet();
  run(w, 1);
  expect(seen(w, "miniWarn")).toBe(1);
  expect(w.time).toBeGreaterThan(289);
  expect(w.time).toBeLessThan(299);
  run(w, ticks(3) - 1);
  expect(findReaver(w)).toBeNull();
  run(w, 1);
  expect(seen(w, "miniSpawn")).toBe(1);
  expect(findReaver(w)).toBeTruthy();
  expect(w.bosses).toHaveLength(0);
  expect(w.bossSpawned).toBe(false);
});

test("it never lands on top of a swarm event, an elite or a map event", () => {
  for (let seed = 0; seed < 6; seed++) {
    const w = createWorld(`reaver-${seed}`);
    w.weapons = [];
    w.godMode = true;
    w.spawnBudget = -1e9;
    let lastSwarm = -1e9;
    let lastElite = -1e9;
    while (w.miniBoss.status === "waiting" && w.time < 360) {
      run(w, 1);
      // Only the timing matters here, and nothing else would ever thin the crowd.
      w.enemies.count = 0;
      if (seen(w, "swarm")) lastSwarm = w.time;
      if (seen(w, "elite")) lastElite = w.time;
    }
    expect(w.miniBoss.status).toBe("warned");
    expect(w.time).toBeLessThan(330);
    expect(w.time - lastSwarm).toBeGreaterThan(10);
    expect(w.time - lastElite).toBeGreaterThan(8);
    expect(w.nextElite - w.time).toBeGreaterThan(10);
    expect(w.sites.items.slice(0, w.sites.count).filter((s) => s.kind === "onslaught")).toHaveLength(0);
    expect((w.siteSchedule.next - w.tick) * DT).toBeGreaterThan(9);
  }
});

test("it holds back for an elite that is due, and for a while after it came", () => {
  const w = quiet();
  w.nextElite = (w.tick + ticks(10)) * DT;
  run(w, ticks(18));
  expect(w.miniBoss.status).toBe("waiting");
  run(w, ticks(2));
  expect(w.miniBoss.status).toBe("warned");
});

test("it holds back while a map event is about to open", () => {
  const w = quiet();
  w.siteSchedule.count = 4;
  w.siteSchedule.next = w.tick + ticks(5);
  run(w, 1);
  expect(w.miniBoss.status).toBe("waiting");
  w.siteSchedule.next = w.tick + ticks(20);
  run(w, 1);
  expect(w.miniBoss.status).toBe("warned");
});

test.each(["onslaught", "calm"] as const)("it holds back while the %s beacon stands", (kind) => {
  const w = quiet();
  addSite(w, kind, 600, 0);
  run(w, 1);
  expect(w.miniBoss.status).toBe("waiting");
  w.sites.clear();
  run(w, 1);
  expect(w.miniBoss.status).toBe("warned");
});

test("the swarm eases off while it is there", () => {
  const { w } = fighting();
  expect(swarmShare(w)).toBeLessThan(1);
});

test("the saws cross where the player stood, and stepping aside avoids them", () => {
  const still = fighting();
  attack(still.w, still.e, "saws");
  expect(still.e.phase).toBe("sawWindup");
  expect(lostOver(still.w, 2.8)).toBeGreaterThan(0);

  const moved = fighting();
  attack(moved.w, moved.e, "saws");
  run(moved.w, ticks(0.7));
  // Towards it, into the pocket between the two paths.
  expect(lostOver(moved.w, 0.5, -1, 0) + lostOver(moved.w, 1.4)).toBe(0);
});

test("the noose catches a player who stays, and lets one out through its gap", () => {
  const still = fighting();
  attack(still.w, still.e, "noose");
  expect(still.e.phase).toBe("nooseWindup");
  expect(lostOver(still.w, 2.8)).toBeGreaterThan(0);

  const moved = fighting();
  attack(moved.w, moved.e, "noose");
  const { gap } = noose(moved.e, moved.w.miniBoss);
  expect(lostOver(moved.w, 2.8, Math.cos(gap), Math.sin(gap))).toBe(0);
});

/** A pounce onto a player who stands still in the middle. */
function pounced(stage: StageId): { w: World; e: Enemy; cost: number } {
  const { w, e } = fighting(stage);
  attack(w, e, "pounce");
  const cost = lostOver(w, 1.3);
  return { w, e, cost };
}

test("the pounce lands where the player was and throws shots", () => {
  const { w, e, cost } = pounced("grid");
  expect(cost).toBeGreaterThan(0);
  expect(Math.hypot(e.x, e.y)).toBeLessThan(5);
  expect(w.shots.count).toBeGreaterThanOrEqual(8);
});

test("on the Foundry the pounce charges the floor instead", () => {
  const { w } = pounced("foundry");
  expect(w.shots.count).toBe(0);
  expect(w.floor!.left.filter((left) => left > 0)).toHaveLength(5);
});

test("leaving the marked spot avoids the pounce", () => {
  const { w, e } = fighting();
  attack(w, e, "pounce");
  run(w, ticks(0.2));
  w.player.x = w.player.px = POUNCE_RADIUS + 100;
  expect(lostOver(w, 1.05)).toBe(0);
});

test("one huge hit cannot kill it, and nothing shoves it", () => {
  const { w, e } = fighting();
  const { x, y } = e;
  damageEnemy(w, e, e.maxHp, "arc", 500, 500);
  expect(e.dead).toBe(false);
  expect([e.x, e.y]).toEqual([x, y]);
});

/** Hits it until it dies, a second apart. */
function kill(w: World, e: Enemy): void {
  for (let i = 0; i < 200 && !e.dead; i++) {
    w.miniBoss.room = 1e9;
    damageEnemy(w, e, 1e9, "arc");
  }
}

test("killing it opens one choice of weapon mods, a moment after its death", () => {
  const { w, e } = fighting();
  w.weapons = [{ id: "arc", level: 1, boost: 1, timer: 1e9 }];
  kill(w, e);
  run(w, ticks(0.5));
  expect(w.miniBoss.status).toBe("beaten");
  expect(w.status).toBe("playing");
  const copy = restoreRun(serializeRun(w))!;
  for (const world of [w, copy]) {
    run(world, ticks(0.5));
    expect(world.miniBoss.status).toBe("done");
    expect(world.status).toBe("levelup");
    expect(world.offers.map((o) => o.kind)).toStrictEqual(["mod", "mod", "mod"]);
    chooseUpgrade(world, 0);
    run(world, ticks(1));
    expect(world.status).toBe("playing");
    expect(world.weapons[0].mods).toHaveLength(1);
  }
});

test("a mod's own damage keeps to its pace too, and Cull does not finish it", () => {
  const { w, e } = fighting();
  const { hp } = e;
  modDamage(w, e, e.maxHp, "arc");
  expect(e.hp).toBeGreaterThan(hp * 0.8);
  w.weapons = [{ id: "arc", level: 1, boost: 1, timer: 1e9, mods: ["cull"] }];
  e.hp = e.maxHp * 0.05;
  w.miniBoss.room = 0;
  damageEnemy(w, e, 1, "arc");
  expect(e.dead).toBe(false);
});

test("left alive it leaves without a reward and never meets the boss", () => {
  const { w } = fighting();
  w.tick = ticks(510) - 1;
  run(w, ticks(3));
  expect(findReaver(w)).toBeNull();
  expect(w.miniBoss.status).toBe("done");
  expect(w.pendingMods).toBe(0);
  expect(w.status).toBe("playing");
  expect(w.enemies.items.slice(0, w.enemies.count).some((e) => e.kind === "reaver")).toBe(false);
  w.tick = ticks(BOSS_SECONDS) - 1;
  run(w, 2);
  expect(w.bosses).toHaveLength(1);
  expect(findReaver(w)).toBeNull();
});

test("a boss that comes early removes it at once", () => {
  const { w } = fighting();
  w.bossSpawned = true;
  run(w, 2);
  expect(findReaver(w)).toBeNull();
  expect(w.miniBoss.status).toBe("done");
});

test("endless has none", () => {
  const w = quiet();
  w.endless = { from: w.time, nextBoss: w.time + 100 } as World["endless"];
  run(w, ticks(5));
  expect(w.miniBoss.status).toBe("done");
  expect(findReaver(w)).toBeNull();
});

test("a fight saved in the middle of an attack carries on exactly", () => {
  for (const which of ["saws", "noose", "pounce"] as const) {
    const { w, e } = fighting();
    attack(w, e, which);
    run(w, ticks(1.2));
    const copy = restoreRun(serializeRun(w))!;
    run(w, ticks(4));
    run(copy, ticks(4));
    expect(serializeRun(copy)).toBe(serializeRun(w));
  }
});
