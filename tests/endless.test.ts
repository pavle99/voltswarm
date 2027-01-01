import { expect, test } from "vitest";

import { PhaseWatch, warningDue } from "../src/feel.ts";
import { spawnBoss } from "../src/sim/bosses/boss.ts";
import { BOSS_SECONDS, DT, RUN_SECONDS } from "../src/sim/constants.ts";
import { bossDue, crowdTime, ENDLESS_LEVEL_XP, mixRoll, swarmShare } from "../src/sim/endless.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { crowded, FIRST_SURGE, spawnRate, SURGE_EVERY } from "../src/sim/enemies/spawner.ts";
import { gainXp } from "../src/sim/loot/gems.ts";
import { xpForLevel } from "../src/sim/loot/level-price.ts";
import { createDailyWorld } from "../src/sim/meta/daily.ts";
import { canKeepGoing, keepGoing, settleEndless } from "../src/sim/meta/endless.ts";
import { defaultLoadout, emptyProfile, type Loadout, parseProfile, settleRun } from "../src/sim/meta/meta.ts";
import { rulesFor, scoreMultiplier } from "../src/sim/meta/modifiers.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { lateThreat, ruleNow } from "../src/sim/meta/threat.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { step } from "../src/sim/step.ts";
import type { World } from "../src/sim/types.ts";
import { chooseUpgrade, claimChest } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };
const RULES = ["enemyHp", "enemyDamage", "enemySpeed", "spawnRate"] as const;

function jump(w: World, seconds: number): void {
  w.tick = Math.round(seconds / DT);
  w.time = w.tick * DT;
}

/** A run whose boss just fell. */
function won(loadout: Partial<Loadout> = {}, modifiers: World["modifiers"] = []): World {
  const w = createWorld("endless", modifiers, { ...defaultLoadout(), ...loadout });
  jump(w, BOSS_SECONDS + 20);
  w.kills = 4000;
  w.player.level = 40;
  spawnBoss(w);
  w.bosses[0].dead = true;
  step(w, still);
  expect(w.status).toBe("won");
  return w;
}

function endless(loadout: Partial<Loadout> = {}, modifiers: World["modifiers"] = []): World {
  const w = won(loadout, modifiers);
  expect(keepGoing(w)).toBe(true);
  return w;
}

function play(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    if (w.status === "chest") claimChest(w, 0);
    if (w.status === "levelup") chooseUpgrade(w, 0);
    w.events.clear();
    step(w, { x: Math.sin(w.tick / 90), y: Math.cos(w.tick / 90) });
  }
}

/** Brings the next boss in, with the arena otherwise empty. */
function nextBoss(w: World): void {
  w.godMode = true;
  w.enemies.clear();
  jump(w, bossDue(w));
  step(w, still);
  expect(w.bosses).toHaveLength(1);
}

function fellBoss(w: World): void {
  w.bosses[0].dead = true;
  step(w, still);
}

test("only a won run goes on, once, and never a daily", () => {
  const w = createWorld("states");
  for (const status of ["playing", "levelup", "chest", "lost"] as const) {
    w.status = status;
    expect(canKeepGoing(w), status).toBe(false);
    expect(keepGoing(w), status).toBe(false);
    expect(w.status).toBe(status);
    expect(w.endless).toBe(null);
  }
  const daily = createDailyWorld("2026-12-22");
  daily.status = "won";
  expect(keepGoing(daily)).toBe(false);

  const on = won();
  expect(canKeepGoing(on)).toBe(true);
  expect(keepGoing(on)).toBe(true);
  on.status = "won";
  expect(keepGoing(on)).toBe(false);
});

test("going on keeps the build, the place and the swarm, restores health and starts with a safe moment", () => {
  const w = won();
  w.weapons.push({ id: "orbit", level: 4, boost: 2, timer: 0 });
  w.passives = { overcharge: 3 };
  w.mythics = ["reactor"];
  w.player.x = 321;
  w.player.hp = 7;
  addEnemy(w, "bulwark", 600, 0);
  w.shots.acquire()!.dead = false;
  const kept = () => {
    const { weapons, passives, mythics, kills, time, modifiers } = w;
    const { x, y, level } = w.player;
    return structuredClone([weapons, passives, mythics, kills, time, modifiers, x, y, level, w.enemies.count]);
  };
  const before = kept();
  keepGoing(w);
  expect(kept()).toStrictEqual(before);
  expect(w.player.hp).toBe(w.player.maxHp);
  expect(w.status).toBe("playing");
  expect(w.shots.count).toBe(0);
  expect(w.bosses).toHaveLength(0);
  hurtPlayer(w, 1e9);
  expect(w.status).toBe("playing");
  for (let i = 0; i < 60; i++) step(w, still);
  hurtPlayer(w, 1e9);
  expect(w.status).not.toBe("lost");
  // It doesn't last.
  w.player.invuln = Math.min(w.player.invuln, 3);
  for (let i = 0; i < 180; i++) step(w, still);
  hurtPlayer(w, 1e9);
  expect(w.status).toBe("lost");
});

test("nothing after the win changes what it paid", () => {
  const w = won({ threat: 2 }, ["swarm"]);
  const paid = settleRun(emptyProfile(), w).profile;
  const snapshot = structuredClone(paid);
  expect(paid.records.wins).toBe(1);
  keepGoing(w);
  step(w, still);
  w.status = "lost";
  const end = settleEndless(paid, w);
  expect(paid).toStrictEqual(snapshot);
  const { longestEndless, ...records } = end.profile.records;
  const { longestEndless: none, ...recordsBefore } = snapshot.records;
  expect(none).toBe(0);
  expect(longestEndless).toBeCloseTo(DT);
  expect(end.earned).toBe(0);
  expect(records).toStrictEqual(recordsBefore);
  expect({ ...end.profile, records: snapshot.records }).toStrictEqual(snapshot);
});

test("only points made since the win are paid, whatever the run did before", () => {
  const small = endless();
  const big = won();
  big.kills += 100_000;
  big.player.level += 100;
  keepGoing(big);
  for (const w of [small, big]) {
    expect(settleEndless(emptyProfile(), w)).toMatchObject({ score: 0, earned: 0, seconds: 0, bosses: 0 });
    w.kills += 3000;
    w.player.level += 10;
    w.time += 60;
  }
  const a = settleEndless(emptyProfile(), small);
  const b = settleEndless(emptyProfile(), big);
  expect(a.score).toBe(3000 * 10 + 10 * 100 + 60 * 5);
  expect(b.score).toBe(a.score);
  expect(a.earned).toBeGreaterThan(0);
  expect(a.profile.charge).toBe(a.earned);
  // Never more than the same points would earn in a normal run.
  expect(a.earned).toBeLessThanOrEqual(a.score / 1000);
});

test("bosses destroyed and the multiplier add to the endless score", () => {
  const plain = endless();
  const hard = endless({ threat: 4 }, ["swarm"]);
  for (const w of [plain, hard]) w.kills += 5000 * rulesFor(w.modifiers).spawnRate;
  const base = settleEndless(emptyProfile(), plain).score;
  expect(settleEndless(emptyProfile(), hard).score).toBe(Math.round(base * scoreMultiplier(["swarm"], 4)));
  plain.endless!.bosses++;
  const more = settleEndless(emptyProfile(), plain);
  expect(more.score).toBeGreaterThan(base);
  expect(more.bosses).toBe(1);
});

test("the endless part leaves unlocks, other goals and other records alone", () => {
  const w = endless({ threat: 3 });
  w.kills += 1_000_000;
  w.player.level = 500;
  w.eliteKills = 500;
  w.weapons = [
    { id: "orbit", level: 5, boost: 1, timer: 0 },
    { id: "pulse", level: 5, boost: 1, timer: 0 },
  ];
  jump(w, 3000);
  w.status = "lost";
  const { profile, earned } = settleEndless(emptyProfile(), w);
  const clean = emptyProfile();
  expect(earned).toBeGreaterThan(0);
  expect(profile).toStrictEqual({
    ...clean,
    achievements: ["overtime"],
    charge: earned,
    records: { ...clean.records, longestEndless: w.time - w.endless!.from },
  });
});

test("the longest endless time only goes up", () => {
  const w = endless();
  w.time += 100;
  const first = settleEndless(emptyProfile(), w);
  expect(first.record).toBe(true);
  w.time -= 50;
  const second = settleEndless(first.profile, w);
  expect(second.record).toBe(false);
  expect(second.profile.records.longestEndless).toBe(first.profile.records.longestEndless);
});

test("debug keys, before or after going on, leave nothing to earn", () => {
  const before = won();
  before.cheated = true;
  keepGoing(before);
  const after = endless();
  after.cheated = true;
  for (const w of [before, after]) {
    w.kills += 50_000;
    w.time += 600;
    const p = emptyProfile();
    const result = settleEndless(p, w);
    expect(result).toMatchObject({ earned: 0, record: false });
    expect(result.profile).toBe(p);
  }
});

test("a won run that was not continued has nothing endless to pay", () => {
  const w = won();
  const p = settleRun(emptyProfile(), w).profile;
  const result = settleEndless(p, w);
  expect(result).toMatchObject({ earned: 0, score: 0, seconds: 0, bosses: 0, record: false });
  expect(result.profile).toStrictEqual(p);
});

test.each([false, true])("a saved endless run carries on and pays the same (boss alive: %s)", (withBoss) => {
  const w = endless({ threat: 1 });
  w.weapons[0].level = 5;
  nextBoss(w);
  fellBoss(w);
  if (withBoss) nextBoss(w);
  play(w, 300);
  expect(w.bosses.length > 0).toBe(withBoss);
  const copy = restoreRun(serializeRun(w))!;
  expect(copy.endless).toStrictEqual(w.endless);
  expect(copy.endless!.bosses).toBe(1);
  expect(copy.loadout).toStrictEqual(w.loadout);
  play(w, 900);
  play(copy, 900);
  expect(serializeRun(copy)).toBe(serializeRun(w));
  expect(settleEndless(emptyProfile(), copy)).toStrictEqual(settleEndless(emptyProfile(), w));
});

test("a profile from before endless keeps everything it had", () => {
  const p = emptyProfile();
  p.charge = 1234;
  p.ranks.hull = 3;
  p.unlocked = ["wisp", "rift"];
  p.records = { ...p.records, runs: 9, wins: 2, bestScore: 5000, fastestBoss: 12.5, topMultiplier: 1.5 };
  p.threats = { ...p.threats, grid: 2 };
  const old = JSON.parse(JSON.stringify(p)) as { records: { longestEndless?: number } };
  delete old.records.longestEndless;
  expect(parseProfile(old)).toStrictEqual(p);
  p.records.longestEndless = 321.5;
  expect(parseProfile(JSON.parse(JSON.stringify(p)))).toStrictEqual(p);
});

test("a normal run plays by the normal rules throughout", () => {
  const w = createWorld("normal", ["swarm", "frenzy"], { ...defaultLoadout(), threat: 5 });
  expect(w.endless).toBe(null);
  for (const time of [0, 300, BOSS_SECONDS, RUN_SECONDS - 1]) {
    w.time = time;
    for (const rule of RULES) expect(ruleNow(w, rule)).toBe(w.rules[rule] * lateThreat(rule, 5, time));
    expect(bossDue(w)).toBe(BOSS_SECONDS);
    expect(crowdTime(w)).toBe(time);
    expect(mixRoll(w)).toBe(1);
    expect(swarmShare(w)).toBe(1);
  }
  w.bossSpawned = true;
  const share = swarmShare(w);
  expect(share).toBeLessThan(1);
  w.time = BOSS_SECONDS;
  expect(swarmShare(w)).toBe(share);
});

test("enemies keep getting tougher, but not faster or more", () => {
  const w = endless({ threat: 5 });
  const at = (minutes: number) => {
    jump(w, w.endless!.from + minutes * 60);
    const e = addEnemy(w, "dart", 900, 0)!;
    const stats = { hp: e.maxHp, damage: e.damage, speed: e.speed, spawn: ruleNow(w, "spawnRate") };
    w.enemies.clear();
    return { ...stats, rate: spawnRate(crowdTime(w)), mix: mixRoll(w) };
  };
  const start = at(0);
  let last = start;
  for (const minutes of [1, 3, 6, 10, 20]) {
    const now = at(minutes);
    expect(now.hp).toBeGreaterThan(last.hp);
    expect(now.damage).toBeGreaterThan(last.damage);
    expect(now.speed).toBe(start.speed);
    expect(now.spawn).toBe(start.spawn);
    expect(now.rate).toBe(start.rate);
    expect(now.mix).toBeLessThanOrEqual(last.mix);
    expect(now.mix).toBeGreaterThan(0);
    last = now;
  }
});

test("endless has no overload, with or without a boss alive", () => {
  const w = endless();
  w.player.hp = w.player.maxHp = 1e9;
  for (const time of [RUN_SECONDS - DT, RUN_SECONDS, RUN_SECONDS * 3]) {
    jump(w, time);
    step(w, still);
    expect(w.status).toBe("playing");
  }
  expect(w.bosses).toHaveLength(1);
});

test("levels have one fixed price once the run goes on, and no XP is lost", () => {
  const cost = (w: World) => {
    w.player.level = 40;
    w.player.xp = 0;
    const price = w.endless ? ENDLESS_LEVEL_XP : 10;
    w.player.xpToNext = price;
    gainXp(w, price + 3);
    expect(w.player).toMatchObject({ level: 41, xp: 3 });
    return w.player.xpToNext;
  };
  const normal = cost(createWorld("xp"));
  expect(normal).toBe(xpForLevel(41));
  expect(cost(endless())).toBe(ENDLESS_LEVEL_XP);
});

test("bosses keep returning, tougher each time, and take turns on the Grid", () => {
  const w = endless();
  const seen = ["core"];
  const health = new Map<string, number>();
  for (let i = 1; i <= 4; i++) {
    const due = bossDue(w);
    expect(due).toBeGreaterThan(w.time + 45);
    nextBoss(w);
    w.player.hp = 1;
    const { boss } = w.loadout;
    expect(boss).not.toBe(seen.at(-1));
    seen.push(boss);
    expect(w.bosses[0].maxHp).toBeGreaterThan(health.get(boss) ?? 0);
    health.set(boss, w.bosses[0].maxHp);
    expect(swarmShare(w)).toBeLessThan(1);
    fellBoss(w);
    expect(w.status).toBe("playing");
    expect(w.endless!.bosses).toBe(i);
    expect(w.bossSpawned).toBe(false);
    expect(w.bosses).toHaveLength(0);
    expect(w.player.hp).toBe(w.player.maxHp);
    // The full swarm is back well before the next one.
    jump(w, (w.time + bossDue(w)) / 2);
    expect(swarmShare(w)).toBe(1);
  }
  expect(health.size).toBe(2);
});

test("a stage with its own boss keeps it", () => {
  const w = endless({ stage: "rift", boss: "matriarch" });
  for (let i = 0; i < 2; i++) {
    nextBoss(w);
    expect(w.loadout).toMatchObject({ stage: "rift", boss: "matriarch" });
    // Its attacks run without trouble.
    for (let t = 0; t < 600; t++) step(w, still);
    fellBoss(w);
  }
  expect(w.endless!.bosses).toBe(2);
});

test("a boss that is left alone gets the full swarm back", () => {
  const w = endless();
  nextBoss(w);
  const thin = swarmShare(w);
  jump(w, w.time + 600);
  expect(swarmShare(w)).toBeGreaterThan(thin);
  expect(swarmShare(w)).toBe(1);
});

test("elites, swarm events and sites carry on between bosses, before and after the first", () => {
  const w = endless();
  w.weapons = [];
  w.godMode = true;
  for (let round = 0; round < 2; round++) {
    const seen = new Set<string>();
    while (w.bosses.length === 0) {
      step(w, still);
      for (let i = 0; i < w.events.count; i++) seen.add(w.events.items[i].type);
      w.events.clear();
      if (w.bosses.length === 0 && w.tick % 60 === 0) w.enemies.clear();
    }
    for (const type of ["elite", "swarm", "site"]) expect(seen.has(type), `${type}, round ${round}`).toBe(true);
    fellBoss(w);
  }
});

test("the swarm stays capped, through a surge too", () => {
  const w = endless({ threat: 5 });
  w.weapons = [];
  w.godMode = true;
  // Just before the next surge, with the arena already full.
  const surges = Math.ceil((w.time + 30 - FIRST_SURGE) / SURGE_EVERY);
  jump(w, FIRST_SURGE + surges * SURGE_EVERY - 0.5);
  for (let i = 0; !crowded(w); i++) addEnemy(w, "drifter", -1500 + (i % 50) * 60, -1500 + Math.floor(i / 50) * 60);
  const full = w.enemies.count;
  let most = 0;
  for (let i = 0; i < 90; i++) {
    step(w, still);
    most = Math.max(most, w.enemies.count);
  }
  expect(most).toBeGreaterThanOrEqual(full);
  // Elites and broods may still squeeze in.
  expect(most).toBeLessThan(full + 20);
});

test("the warning and the half-health beat come for every boss", () => {
  const w = endless();
  const watch = new PhaseWatch();
  watch.crossed(w);
  for (let i = 0; i < 3; i++) {
    expect(warningDue(w)).toBe(false);
    jump(w, bossDue(w) - 1);
    expect(warningDue(w)).toBe(true);
    nextBoss(w);
    expect(warningDue(w)).toBe(false);
    expect(watch.crossed(w)).toBeNull();
    w.bosses[0].hp = w.bosses[0].maxHp * 0.4;
    expect(watch.crossed(w)).toBe(w.bosses[0]);
    expect(watch.crossed(w)).toBeNull();
    fellBoss(w);
    expect(watch.crossed(w)).toBeNull();
  }
});
