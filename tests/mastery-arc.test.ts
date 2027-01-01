/** Faraday Cage and Grounding. */
import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import type { ModId } from "../src/sim/mods/info.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { tagShot } from "../src/sim/shot-source.ts";
import type { Enemy, EvolutionId, World } from "../src/sim/types.ts";
import { GROUNDING } from "../src/sim/weapons/arc-grounding.ts";
import { cageRadius, FARADAY } from "../src/sim/weapons/faraday.ts";
import { dummy, emptyWorld, lost, run, seen } from "./mythic-world.ts";

function armed(evolved: EvolutionId | undefined, ...mods: ModId[]): World {
  const w = emptyWorld();
  w.weapons = [{ id: "arc", level: 5, boost: 1, timer: 0, evolved, mods }];
  return w;
}

const near = (w: World, d: number, hp = 1e6, kind: "drifter" | "boss" | "reaver" = "drifter"): Enemy =>
  dummy(w, w.player.x + d, w.player.y, hp, kind);

function shoot(w: World, d: number): void {
  const s = w.shots.acquire()!;
  Object.assign(s, { x: w.player.x + d, y: w.player.y, px: 0, py: 0, vx: 0, vy: 0, radius: 6, damage: 5, life: 9 });
  tagShot(s, "test");
}

test("the cage strikes what is inside it and nothing outside", () => {
  const w = armed("faraday");
  const inside = near(w, FARADAY.radius - 20);
  const outside = near(w, FARADAY.radius + 60);
  run(w, 60);
  expect(lost(inside)).toBeGreaterThanOrEqual(3 * FARADAY.damage);
  expect(lost(outside)).toBe(0);
});

test("an enemy that steps in is struck at once", () => {
  const w = armed("faraday");
  const e = near(w, FARADAY.radius + 100);
  run(w, 30);
  e.x = w.player.x + 60;
  run(w, 4);
  expect(lost(e)).toBeGreaterThan(0);
});

test("shots that reach the cage burn up", () => {
  const w = armed("faraday");
  shoot(w, FARADAY.radius);
  shoot(w, FARADAY.radius + 40);
  run(w, 1);
  expect(w.shots.count).toBe(1);
  expect(seen(w, "block")).toBe(1);
});

test("the boss is struck when the player gets close", () => {
  const w = armed("faraday");
  const boss = near(w, FARADAY.radius + 40, 1e6, "boss");
  enterFight(w, boss, "core");
  w.bosses[0].fight.guard.room = 1e6;
  run(w, 1);
  expect(lost(boss)).toBeGreaterThan(0);
});

test("the cage keeps most of a shock and a blink off the ship, and nothing else", () => {
  const taken = (form: EvolutionId | undefined, source: string): number => {
    const w = armed(form);
    w.godMode = false;
    hurtPlayer(w, 40, source);
    return w.player.maxHp - w.player.hp;
  };
  expect(taken("faraday", "floor")).toBe(10);
  expect(taken("faraday", "pylon wire")).toBe(10);
  expect(taken("faraday", "elite blinker contact")).toBe(4);
  expect(taken("faraday", "dart contact")).toBe(40);
  expect(taken("stormweb", "floor")).toBe(40);
});

test("extra projectiles widen the cage", () => {
  const w = armed("faraday");
  const e = near(w, FARADAY.radius + 22);
  run(w, 30);
  expect(lost(e)).toBe(0);
  w.stats.extraProjectiles = 1;
  expect(cageRadius(w)).toBeGreaterThan(FARADAY.radius);
  run(w, 30);
  expect(lost(e)).toBeGreaterThan(0);
});

test("Overload makes the cage strike less often", () => {
  const hits = (...mods: ModId[]): number => {
    const w = armed("faraday", ...mods);
    const e = near(w, 60);
    let count = 0;
    let health = e.hp;
    for (let i = 0; i < 600; i++) {
      run(w, 1);
      if (e.hp < health) count++;
      health = e.hp;
    }
    return count;
  };
  expect(hits("overload")).toBeLessThan(hits());
});

/** How far a walking enemy at `d` gets towards the player in the ticks after the first strike. */
function walked(evolved: EvolutionId | undefined, mods: ModId[], d: number): number {
  const w = armed(evolved, ...mods);
  const e = near(w, d);
  e.speed = 90;
  const from = e.x;
  run(w, GROUNDING.ticks - 2);
  return from - e.x;
}

test.each([undefined, "stormweb", "thunderhead", "faraday"] as const)("Grounding stops the chain's end: %s", (form) => {
  // Stormweb's chain ends on its branches, so it needs a second enemy to fork to.
  const stopped = (mods: ModId[]): number => {
    if (form !== "stormweb") return walked(form, mods, 120);
    const w = armed(form, ...mods);
    near(w, 80);
    const tip = near(w, 180);
    tip.speed = 90;
    const from = tip.x;
    run(w, GROUNDING.ticks - 2);
    return from - tip.x;
  };
  expect(stopped([])).toBeGreaterThan(5);
  expect(stopped(["grounding"])).toBeLessThan(2);
});

test("Grounding never holds a boss or the mini-boss", () => {
  for (const kind of ["boss", "reaver"] as const) {
    const w = armed(undefined, "grounding");
    near(w, 150, 1e6, kind);
    run(w, 1);
    expect(w.rigs.arc.held).toHaveLength(0);
  }
});

test("Grounding breaks off an attack and lets go after a moment", () => {
  const w = armed(undefined, "grounding");
  const e = near(w, 120);
  e.phase = "windup";
  run(w, 1);
  expect(e.phase).toBe("chase");
  w.weapons[0].timer = 100;
  run(w, GROUNDING.ticks + 1);
  expect(w.rigs.arc.held).toHaveLength(0);
});

/** Two strikes of the cage leave this one short of what Cull takes. */
const CULLABLE = Math.ceil(2 * FARADAY.damage * 1.04);

/** How sturdy the crowd has to be for each mod to show. */
const CROWD = { echo: 1e6, fracture: 1e6, splinter: 1e6, chill: 1e6, opener: 1e6, repulsor: 1e6 };

test.each(["echo", "fracture", "splinter", "cinders", "chill", "cull", "leech", "opener", "repulsor"] as const)(
  "%s works with the cage",
  (mod) => {
    const hp = mod === "cull" ? CULLABLE : mod === "cinders" || mod === "leech" ? 210 : CROWD[mod];
    const fight = (mods: ModId[]) => {
      const w = armed("faraday", ...mods);
      w.player.hp = 1;
      for (let i = 0; i < 600; i++) {
        while (w.enemies.count < 24) {
          const n = w.nextId;
          dummy(w, w.player.x + Math.cos(n) * 100, w.player.y + Math.sin(n) * 100, hp, "drifter");
        }
        run(w, 1);
      }
      const { items, count } = w.enemies;
      return [w.damageBy.arc, w.kills, w.player.hp, items.slice(0, count).map((e) => [e.slow, e.x])];
    };
    expect(fight([mod])).not.toStrictEqual(fight([]));
  },
);

test("a run saved while enemies are held in the cage carries on the same", () => {
  const original = armed("faraday", "grounding");
  near(original, 130).speed = 60;
  near(original, 260).speed = 60;
  run(original, 3);
  expect(original.rigs.arc.held.length).toBeGreaterThan(0);
  const copy = restoreRun(serializeRun(original))!;
  // Stats are worked out again on restore, which brings back the crits these tests turn off.
  copy.stats.critChance = 0;
  run(original, 200);
  run(copy, 200);
  expect(serializeRun(copy)).toBe(serializeRun(original));
});
