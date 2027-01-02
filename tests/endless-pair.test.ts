/** Two bosses at once in endless, from threat level 10. */
import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { RunRecorder } from "../src/recorder/recorder.ts";
import { damageEnemy } from "../src/sim/combat.ts";
import { BOSS_SECONDS, DT } from "../src/sim/constants.ts";
import { bossDue, swarmShare } from "../src/sim/endless.ts";
import { keepGoing, settleEndless } from "../src/sim/meta/endless.ts";
import { defaultLoadout, emptyProfile } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { ruleNow } from "../src/sim/meta/threat.ts";
import { step } from "../src/sim/step.ts";
import type { Boss, World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

/** A won run that went on, with no weapons, nothing that can hurt the ship and nothing but bosses to come. */
function endless(threat = 10, loadout: Partial<World["loadout"]> = {}): World {
  const w = createWorld("endless pair", [], { ...defaultLoadout(), threat, ...loadout });
  w.weapons.length = 0;
  w.godMode = true;
  w.spawnBudget = -1e9;
  w.nextElite = w.swarm.next = w.siteSchedule.next = 1e9;
  w.tick = Math.floor(BOSS_SECONDS / DT);
  w.time = w.tick * DT;
  w.status = "won";
  expect(keepGoing(w)).toBe(true);
  return w;
}

/** Brings the next bosses in. */
function fight(w: World): World {
  w.tick = Math.floor(bossDue(w) / DT);
  step(w, still);
  step(w, still);
  return w;
}

function kill(w: World, boss: Boss): void {
  while (!boss.dead) {
    boss.fight.guard.shield = 0;
    boss.fight.guard.room = 1e9;
    damageEnemy(w, boss, 1e9, "arc");
  }
}

/** Takes a boss down as its own guard allows at most. */
function destroy(w: World, boss: Boss): void {
  kill(w, boss);
  step(w, still);
}

/** A boss may fall inside cover, which the cache is then pushed out of. */
function expectCacheAt(w: World, index: number, boss: { x: number; y: number }): void {
  const chest = w.chests.items[index];
  expect(chest.rich).toBe(true);
  expect(Math.hypot(chest.x - boss.x, chest.y - boss.y)).toBeLessThan(60);
}

const kinds = (w: World): string[] => w.bosses.map((b) => b.fight.kind);

test("they come in pairs every time at level 10, and alone below it", () => {
  const w = endless();
  for (let n = 1; n <= 3; n++) {
    fight(w);
    expect(kinds(w).toSorted()).toEqual(["core", "matriarch"]);
    expect(w.bosses.every((b) => b.fight.paired)).toBe(true);
    for (const boss of w.bosses) destroy(w, boss);
    expect(w.endless!.bosses).toBe(2 * n);
  }
  expect(fight(endless(9)).bosses).toHaveLength(1);
});

test.each(["rift", "foundry"] as const)("the boss of %s brings its second", (stage) => {
  const w = fight(endless(10, { stage }));
  expect(w.bosses).toHaveLength(2);
  expect(new Set(kinds(w)).size).toBe(2);
});

test("the body of each does half of what it would alone", () => {
  const hurt = (w: World): number => fight(w).bosses[0].damage / ruleNow(w, "enemyDamage");
  expect(hurt(endless(10)) / hurt(endless(9))).toBeCloseTo(0.5, 2);
});

test("each has more health than alone, and takes longer to bring down, but less so than before the win", () => {
  const [alone] = fight(endless(9, { boss: "core" })).bosses;
  const [paired] = fight(endless(10, { boss: "core" })).bosses;
  expect(paired.fight.kind).toBe(alone.fight.kind);
  expect(paired.maxHp / alone.maxHp).toBeGreaterThan(1.1);
  expect(paired.fight.guard.stretch).toBeCloseTo(1.2);
});

test("each leaves a rich cache where it falls, and the rest is paid once, when both are down", () => {
  const w = fight(endless());
  const [first, second] = w.bosses;
  w.player.hp = 5;
  const due = w.endless!.nextBoss;
  destroy(w, first);
  // Where it fell: the pool gives its place to the next enemy.
  const fell = { x: first.x, y: first.y };
  expect([w.player.hp, w.chests.count, w.endless!.bosses, w.endless!.nextBoss]).toEqual([5, 1, 0, due]);
  expect(w.bossSpawned).toBe(true);
  expectCacheAt(w, 0, fell);
  for (let i = 0; i < 300; i++) step(w, still);
  const before = settleEndless(emptyProfile(), w).score;
  destroy(w, second);
  expect(w.status).toBe("playing");
  expect(w.player.hp).toBe(w.player.maxHp);
  expect(w.chests.count).toBe(2);
  expectCacheAt(w, 0, fell);
  expectCacheAt(w, 1, second);
  expect(w.endless!.bosses).toBe(2);
  expect(w.endless!.nextBoss).toBeGreaterThan(w.time + 45);
  expect(settleEndless(emptyProfile(), w).score - before).toBeGreaterThanOrEqual(10_000);
  for (let i = 0; i < 60; i++) step(w, still);
  expect([w.chests.count, w.endless!.bosses]).toEqual([2, 2]);
});

test("two that fall in the same tick leave a cache each, at their own places", () => {
  const w = fight(endless());
  const [first, second] = w.bosses;
  kill(w, first);
  kill(w, second);
  step(w, still);
  expect([w.bosses.length, w.chests.count, w.endless!.bosses]).toEqual([0, 2, 2]);
  expectCacheAt(w, 0, first);
  expectCacheAt(w, 1, second);
});

test("the swarm is as thin as for one boss, and waits longer than for one before it thickens", () => {
  const two = fight(endless());
  const one = fight(endless(9));
  const thin = swarmShare(two);
  expect(thin).toBe(swarmShare(one));
  const after = (w: World, seconds: number): number => swarmShare(Object.assign(w, { time: bossDue(w) + seconds }));
  expect(after(one, 90)).toBeGreaterThan(after(one, 50));
  expect(after(two, 90)).toBe(thin);
  // One of them down changes nothing about that.
  const [first] = two.bosses;
  destroy(two, first);
  expect(after(two, 90)).toBe(thin);
  expect(after(two, 600)).toBe(1);
});

describe("saving", () => {
  function play(w: World, ticks: number): void {
    for (let i = 0; i < ticks; i++) {
      w.events.clear();
      step(w, { x: Math.sin(w.tick / 90), y: Math.cos(w.tick / 90) });
      w.status = "playing";
    }
  }

  test("in the middle of the fight, with both and with one left, it goes on exactly as it was", () => {
    const w = fight(endless());
    w.weapons.push({ id: "arc", level: 5, boost: 1, timer: 0 });
    play(w, 400);
    const both = restoreRun(serializeRun(w))!;
    expect(kinds(both)).toEqual(kinds(w));
    play(w, 300);
    play(both, 300);
    expect(serializeRun(both)).toBe(serializeRun(w));

    destroy(w, w.bosses[0]);
    const left = restoreRun(serializeRun(w))!;
    expect(left.bosses).toHaveLength(1);
    expect(swarmShare(left)).toBe(swarmShare(w));
    for (const world of [w, left]) {
      destroy(world, world.bosses[0]);
      expect([world.endless!.bosses, world.chests.count]).toEqual([2, 2]);
    }
    expect(serializeRun(left)).toBe(serializeRun(w));
  });

  test("a run saved against one boss, before they came in pairs, ends that fight alone and then meets two", () => {
    const text = readFileSync(new URL("fixtures/run-endless-one-boss.txt", import.meta.url), "utf8");
    const w = restoreRun(text)!;
    expect([w.loadout.threat, w.bosses.length, w.bosses[0].fight.paired]).toEqual([10, 1, false]);
    expect(w.boons.taken).toEqual({ reticle: 2 });
    play(w, 300);
    expect(w.bosses).toHaveLength(1);
    destroy(w, w.bosses[0]);
    expect([w.endless!.bosses, w.chests.count]).toEqual([1, 1]);
    expect(fight(w).bosses).toHaveLength(2);
  });
});

test("the record names both, the first to fall, and the end of the fight", () => {
  const lines: Record<string, unknown>[] = [];
  const recorder = new RunRecorder(
    { write: (_, line) => lines.push(JSON.parse(line) as Record<string, unknown>), recall: () => null, remember() {} },
    "abc",
  );
  const w = endless();
  const play = (act: () => void): void => {
    act();
    recorder.observe({ screen: "run", world: w, speed: 1 });
    w.events.clear();
    recorder.cleared();
  };
  play(() => {});
  w.tick = Math.floor(bossDue(w) / DT);
  for (let i = 0; i < 90; i++) play(() => step(w, still));
  const named = (e: string): string[] => lines.filter((line) => line.e === e).map((line) => String(line.boss));
  expect(named("bossArrived").toSorted()).toEqual(["core", "matriarch"]);
  const [first, second] = w.bosses;
  play(() => destroy(w, first));
  expect([named("bossDown"), lines.some((l) => l.e === "bossBeaten")]).toEqual([[first.fight.kind], false]);
  play(() => destroy(w, second));
  expect(lines.filter((l) => l.e === "bossBeaten").map((l) => l.bosses)).toEqual([2]);
});
