/** Last Stand: two bosses at once from threat level 10. */
import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { RunRecorder } from "../src/recorder/recorder.ts";
import { type BossKind, RAGE } from "../src/sim/bosses/fight.ts";
import { damageEnemy } from "../src/sim/combat.ts";
import { ARENA_HALF, BOSS_SECONDS, DT, RUN_SECONDS } from "../src/sim/constants.ts";
import { swarmShare } from "../src/sim/endless.ts";
import { keepGoing } from "../src/sim/meta/endless.ts";
import { defaultLoadout, emptyProfile, settleRun } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { Boss, EvolutionId, MythicId, StageId, WeaponId, World } from "../src/sim/types.ts";
import { grantMythic } from "../src/sim/upgrades/apply.ts";
import { EVOLUTIONS } from "../src/sim/upgrades/evolutions.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };
const STAGES: StageId[] = ["grid", "rift", "foundry"];

/** A world whose boss fight has just begun, with no weapons and nothing that can hurt the ship. */
function fight(stage: StageId = "grid", threat = 10, loadout: Partial<World["loadout"]> = {}): World {
  const w = createWorld("pair", [], { ...defaultLoadout(), stage, threat, ...loadout });
  w.weapons.length = 0;
  w.godMode = true;
  w.tick = Math.floor(BOSS_SECONDS / DT) - 1;
  step(w, still);
  step(w, still);
  return w;
}

const kinds = (w: World): BossKind[] => w.bosses.map((b) => b.fight.kind);

/** Takes a boss down as its own guard allows at most. */
function destroy(w: World, boss: Boss): void {
  while (!boss.dead) {
    boss.fight.guard.shield = 0;
    boss.fight.guard.room = 1e9;
    damageEnemy(w, boss, 1e9, "arc");
  }
}

describe("who arrives", () => {
  test.each([
    ["grid", "core", ["core", "matriarch"]],
    ["grid", "matriarch", ["matriarch", "core"]],
    ["rift", "core", ["sunderer", "matriarch"]],
    ["foundry", "matriarch", ["turbine", "core"]],
  ] as const)("on %s with %s picked", (stage, boss, expected) => {
    const w = fight(stage, 10, { boss });
    expect(kinds(w)).toEqual(expected);
    expect(kinds(fight(stage, 9, { boss }))).toEqual([expected[0]]);
    const [a, b] = w.bosses;
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(800);
    for (const e of w.bosses) expect(Math.hypot(e.x - w.player.x, e.y - w.player.y)).toBeGreaterThan(600);
  });

  test("they come apart and inside the arena wherever the ship is", () => {
    for (const x of [-1500, 0, 1500])
      for (const y of [-1500, 0, 1500]) {
        const w = createWorld("corner", [], { ...defaultLoadout(), threat: 10 });
        w.godMode = true;
        w.player.x = x;
        w.player.y = y;
        w.tick = Math.floor(BOSS_SECONDS / DT) - 1;
        step(w, still);
        step(w, still);
        const [a, b] = w.bosses;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(800);
        for (const e of [a, b]) expect(Math.max(Math.abs(e.x), Math.abs(e.y))).toBeLessThan(ARENA_HALF);
      }
  });

  test("Repair pickups are back at level 10", () => {
    expect(fight().rules.healDrops).toBe(true);
  });
});

describe("how it ends", () => {
  test("only when both are down, and that is the time that counts", () => {
    const w = fight();
    const [first, second] = w.bosses;
    destroy(w, first);
    step(w, still);
    expect(w.status).toBe("playing");
    expect(w.bosses).toEqual([second]);
    for (let i = 0; i < 600; i++) step(w, still);
    destroy(w, second);
    step(w, still);
    expect(w.status).toBe("won");
    const { profile } = settleRun(emptyProfile(), w);
    expect(profile.records.fastestBoss).toBeGreaterThan(10);
  });

  test("the arena still overloads with one of them left", () => {
    const w = fight();
    destroy(w, w.bosses[0]);
    step(w, still);
    w.godMode = false;
    w.player.hp = w.player.maxHp = 1e6;
    w.tick = Math.floor(RUN_SECONDS / DT) - 1;
    step(w, still);
    step(w, still);
    expect(w.status).toBe("lost");
  });
});

test("each has more health than alone on The Grid, and can lose no more of it a second", () => {
  const [alone] = fight("grid", 9).bosses;
  const [paired] = fight("grid", 10).bosses;
  expect(paired.maxHp).toBeGreaterThan(alone.maxHp * 1.1);
  expect(paired.fight.guard.room).toBeCloseTo(alone.fight.guard.room);
});

test("the swarm thins out less than for one boss", () => {
  const [one, two] = [swarmShare(fight("grid", 9)), swarmShare(fight("grid", 10))];
  expect(two).toBeGreaterThan(one);
  expect(two).toBeLessThan(0.5);
});

describe("the one left", () => {
  test("is faster and attacks sooner", () => {
    const w = fight();
    const [first, second] = w.bosses;
    const walked = (): number => {
      Object.assign(second, { x: 900, y: 0, phase: "chase", phaseT: 9, phaseDur: 9 });
      step(w, still);
      return 900 - second.x;
    };
    first.x = -1200;
    const calm = walked();
    destroy(w, first);
    w.events.clear();
    step(w, still);
    expect(w.events.items.slice(0, w.events.count).filter((e) => e.type === "bossRage")).toHaveLength(1);
    expect(walked()).toBeCloseTo(calm * RAGE.speed);
  });
});

describe("their attacks", () => {
  const attacking = ({ phase }: Boss): boolean => phase !== "chase" && phase !== "recover";

  /** Whether both are in an attack. The exception: the Core's ring, never its dash, while the floor is being played. */
  function clash({ bosses }: World): boolean {
    const phases = bosses.map((b) => b.phase);
    return bosses.every(attacking) && !(phases.includes("board") && phases.includes("novaWindup"));
  }

  test.each(STAGES)("take turns on %s, and both get to attack", (stage) => {
    const w = fight(stage);
    const pair = w.bosses.map((boss) => ({ boss, attacks: 0, busy: false }));
    let together = 0;
    let longest = 0;
    for (let i = 0; i < 34 / DT; i++) {
      w.events.clear();
      // Below half health they have more and longer attacks.
      if (i === Math.floor(17 / DT)) for (const b of w.bosses) b.hp = b.maxHp * 0.45;
      step(w, { x: Math.sin(i / 90), y: Math.cos(i / 90) });
      // Level-ups would stop the clock.
      w.status = "playing";
      for (const one of pair) {
        const busy = attacking(one.boss);
        if (busy && !one.busy) one.attacks++;
        one.busy = busy;
      }
      together = clash(w) ? together + 1 : 0;
      longest = Math.max(longest, together);
    }
    // A warning may only begin in the last moments of the other's attack.
    expect(longest * DT).toBeLessThan(0.4);
    for (const { boss, attacks } of pair) expect(attacks, boss.fight.kind).toBeGreaterThanOrEqual(3);
  });
});

describe("nothing of yours ignores either", () => {
  /** Both stand still beside the ship, one behind a shield that holds. Returns how hurt the open one is. */
  function hurtWith(open: 0 | 1, arm: (w: World) => void): number {
    const w = fight();
    arm(w);
    const [a, b] = w.bosses;
    const target = w.bosses[open];
    const other = w.bosses[1 - open];
    for (let i = 0; i < 12 / DT; i++) {
      w.events.clear();
      for (const e of w.bosses) Object.assign(e, { phase: "chase", phaseT: 1e9, speed: 0, y: 0 });
      a.x = -110;
      b.x = 110;
      other.fight.guard.shield = 10;
      step(w, { x: Math.sin(i / 20), y: Math.cos(i / 20), dash: i % 150 === 0 });
      if (w.status !== "playing") w.status = "playing";
      if (target.hp < target.maxHp) break;
    }
    expect(other.hp).toBe(other.maxHp);
    return target.maxHp - target.hp;
  }

  const weapon = (id: WeaponId, evolved?: EvolutionId) => (w: World) =>
    void w.weapons.push({ id, level: 5, boost: 3, timer: 0, ...(evolved && { evolved }) });
  const WEAPONS: WeaponId[] = ["arc", "orbit", "pulse", "lance", "wake", "mines", "drones", "harpoon"];
  const ARMS: [string, (w: World) => void][] = [
    ...WEAPONS.map((id): [string, (w: World) => void] => [id, weapon(id)]),
    ...Object.entries(EVOLUTIONS).map(([id, { weapon: from }]): [string, (w: World) => void] => [
      id,
      weapon(from, id as EvolutionId),
    ]),
    ...(["volley", "halo", "slipstream"] as MythicId[]).map((id): [string, (w: World) => void] => [
      id,
      (w) => {
        grantMythic(w, id);
        w.mythicState.shards = [true, true, true];
      },
    ]),
  ];
  test.each(ARMS)("%s", (_, arm) => {
    expect(hurtWith(0, arm)).toBeGreaterThan(0);
    expect(hurtWith(1, arm)).toBeGreaterThan(0);
  });
});

describe("saving", () => {
  test.each(STAGES)("a fight on %s goes on exactly as it was", (stage) => {
    const w = fight(stage);
    w.weapons.push({ id: "arc", level: 5, boost: 1, timer: 0 });
    const play = (world: World, ticks: number): void => {
      for (let i = 0; i < ticks; i++) {
        world.events.clear();
        step(world, { x: Math.sin(world.tick / 90), y: Math.cos(world.tick / 90) });
        if (world.status !== "lost" && world.status !== "won") world.status = "playing";
      }
    };
    play(w, 400);
    w.bosses[1].fight.guard.gates = 1;
    const copy = restoreRun(serializeRun(w))!;
    expect(kinds(copy)).toEqual(kinds(w));
    for (const boss of copy.bosses) expect(copy.enemies.items).toContain(boss);
    play(w, 300);
    play(copy, 300);
    expect(serializeRun(copy)).toBe(serializeRun(w));
    // And with one of them down.
    destroy(w, w.bosses[0]);
    play(w, 2);
    expect(kinds(restoreRun(serializeRun(w))!)).toEqual(kinds(w));
  });

  test("a run saved in 0.18.1 in the middle of its boss fight goes on with that one boss", () => {
    const text = readFileSync(new URL("fixtures/run-0.18.1.txt", import.meta.url), "utf8");
    const w = restoreRun(text)!;
    expect(w.loadout.threat).toBe(10);
    expect(kinds(w)).toEqual(["matriarch"]);
    const [boss] = w.bosses;
    expect(boss.hp / boss.maxHp).toBeCloseTo(0.9);
    expect(boss.fight.second).toBe(true);
    expect(boss.fight.paired).toBe(false);
    expect(w.enemies.items.filter((e) => e.fight)).toEqual([boss]);
    for (let i = 0; i < 300; i++) step(w, still);
    expect(w.bosses).toEqual([boss]);
    destroy(w, boss);
    step(w, still);
    expect(w.status).toBe("won");
  });
});

test("in endless the later bosses come alone at level 10 too", () => {
  const w = fight();
  for (const boss of w.bosses) destroy(w, boss);
  step(w, still);
  expect(keepGoing(w)).toBe(true);
  for (let n = 0; n < 2; n++) {
    w.tick = Math.floor(w.endless!.nextBoss / DT);
    step(w, still);
    step(w, still);
    expect(w.bosses).toHaveLength(1);
    expect(w.bosses[0].fight.paired).toBe(false);
    destroy(w, w.bosses[0]);
    step(w, still);
  }
  expect(w.endless!.bosses).toBe(2);
});

test("the record names both, their health, and the first to fall", () => {
  const lines: Record<string, unknown>[] = [];
  const recorder = new RunRecorder(
    { write: (_, line) => lines.push(JSON.parse(line) as Record<string, unknown>), recall: () => null, remember() {} },
    "abc",
  );
  const w = createWorld("rec", [], { ...defaultLoadout(), threat: 10 });
  w.weapons.length = 0;
  w.godMode = true;
  w.tick = Math.floor(BOSS_SECONDS / DT) - 1;
  const observe = (): void => recorder.observe({ screen: "run", world: w, speed: 1 });
  observe();
  const play = (ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      step(w, still);
      observe();
      w.events.clear();
      recorder.cleared();
    }
  };
  play(90);
  const of = (e: string) => lines.filter((line) => line.e === e);
  expect(of("bossArrived").map((l) => l.boss)).toEqual(["core", "matriarch"]);
  const sample = of("sample").at(-1) as { boss: number; bosses: Record<string, number> };
  expect(Object.keys(sample.bosses)).toEqual(["core", "matriarch"]);
  expect(sample.boss).toBe(sample.bosses.core + sample.bosses.matriarch);
  destroy(w, w.bosses[0]);
  play(90);
  expect(of("bossDown").map((l) => l.boss)).toEqual(["core"]);
  expect(of("sample").at(-1)).not.toHaveProperty("bosses");
});
