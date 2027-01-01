import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { ARENA_HALF, DT } from "../src/sim/constants.ts";
import { addEnemy, setPhase } from "../src/sim/enemies/enemy-core.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { computeStats } from "../src/sim/stats.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, EnemyKind, EvolutionId, World } from "../src/sim/types.ts";
import { evolutionOffers, evolve, PATHS } from "../src/sim/upgrades/evolutions.ts";
import { DRAGNET, harpoonStats, IMPALER } from "../src/sim/weapons/harpoon.ts";
import { MAX_HOOKS, type Hook } from "../src/sim/weapons/hook-state.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

/** A world whose only weapon is the Harpoon, evolved if `path` is given, with no crits and no other enemies. */
function armed(level: number, path?: EvolutionId): World {
  const w = createWorld("harpoon");
  w.weapons = [{ id: "harpoon", level, boost: 1, timer: 0 }];
  w.passives.breaker = 1;
  w.godMode = true;
  if (path && !evolve(w, path)) throw new Error(`could not evolve into ${path}`);
  w.stats.critChance = 0;
  return w;
}

/** An enemy that doesn't walk and survives. */
function dummy(w: World, x: number, y: number, kind: EnemyKind = "drifter", hp = 1e6): Enemy {
  const e = addEnemy(w, kind, x, y)!;
  e.speed = 0;
  e.hp = e.maxHp = hp;
  return e;
}

function addBoss(w: World, x: number, y: number): Enemy {
  const boss = dummy(w, x, y, "boss", 1e9);
  enterFight(w, boss, "core");
  w.bossSpawned = true;
  boss.phaseT = 1e9;
  return boss;
}

/** Steps the world, without the enemies it would spawn itself. `each` runs after every tick. */
function run(w: World, ticks: number, each: () => void = () => {}, input = still): void {
  for (let i = 0; i < ticks; i++) {
    w.spawnBudget = -1e9;
    w.events.clear();
    step(w, { ...input });
    each();
  }
}

const hooks = (w: World): Hook[] => w.hooks.items.slice(0, w.hooks.count);
const lost = (e: Enemy) => e.maxHp - e.hp;
const away = (w: World, e: { x: number; y: number }) => Math.hypot(e.x - w.player.x, e.y - w.player.y);
const holding = (w: World, e: Enemy) => hooks(w).some((h) => h.target === e.id && h.phase !== "fly");

test("every level hits harder, holds longer and throws more often", () => {
  for (let level = 2; level <= 5; level++) {
    const now = harpoonStats(level);
    const before = harpoonStats(level - 1);
    expect(now.damage > before.damage && now.hold > before.hold && now.cooldown < before.cooldown).toBe(true);
  }
});

test("nothing is thrown without an enemy in reach", () => {
  const w = armed(1);
  dummy(w, 900, 0);
  run(w, 60);
  expect(w.hooks.count).toBe(0);
});

test("it hooks the toughest enemy in reach by itself, not the nearest", () => {
  const w = armed(1);
  const near = dummy(w, 160, 0, "drifter", 100);
  const tough = dummy(w, -300, 0, "bulwark", 1e6);
  run(w, 30);
  expect(holding(w, tough)).toBe(true);
  expect(holding(w, near)).toBe(false);
  expect(lost(tough)).toBeGreaterThan(0);
});

test("a catch is swung round the ship at a safe distance and flung outward", () => {
  const w = armed(5);
  const e = dummy(w, 300, 0, "bulwark");
  let swept = 0;
  let last = 0;
  run(w, Math.round(harpoonStats(5).hold / DT), () => {
    if (!holding(w, e)) return;
    const angle = Math.atan2(e.y, e.x);
    swept += Math.abs(Math.atan2(Math.sin(angle - last), Math.cos(angle - last)));
    last = angle;
    expect(away(w, e)).toBeGreaterThan(120);
  });
  expect(swept).toBeGreaterThan(Math.PI * 2);
  const before = away(w, e);
  run(w, 40);
  expect(away(w, e)).toBeGreaterThan(before + 80);
});

test("the catch runs over the others and knocks them away", () => {
  const w = armed(5);
  dummy(w, 300, 0, "bulwark", 2e6);
  const { length } = harpoonStats(5);
  const others = [1, 2, 3, 4, 5].map((i) => dummy(w, Math.cos(i) * length, Math.sin(i) * length));
  run(w, 110);
  for (const e of others) {
    expect(lost(e)).toBeGreaterThan(0);
    expect(away(w, e)).toBeGreaterThan(length + 5);
  }
});

test("a bigger catch hits harder", () => {
  const dealt = (kind: EnemyKind) => {
    const w = armed(5);
    dummy(w, 0, 300, kind, 2e6);
    const { length } = harpoonStats(5);
    const other = dummy(w, -length, 0);
    let first = 0;
    run(w, 90, () => (first ||= lost(other)));
    return first;
  };
  expect(dealt("bulwark")).toBeGreaterThan(dealt("drifter"));
});

test("when the catch dies the hook goes on and takes another", () => {
  const w = armed(5);
  const first = dummy(w, 200, 0, "bulwark", 1e7);
  const others = [1, 2, 3, 4, 5].map((i) => dummy(w, Math.cos(i) * 180, Math.sin(i) * 180));
  run(w, 25);
  expect(holding(w, first)).toBe(true);
  first.hp = 0.001;
  run(w, 45);
  expect(w.enemies.items.slice(0, w.enemies.count)).not.toContain(first);
  expect(others.some((e) => holding(w, e))).toBe(true);
});

test("a hooked enemy can't attack, and is drawn moving smoothly", () => {
  for (const kind of ["dart", "spitter", "blinker", "burster", "siphon"] as const) {
    const w = armed(5);
    const e = dummy(w, 200, 0, kind);
    run(w, 20);
    expect(holding(w, e)).toBe(true);
    setPhase(e, kind === "burster" ? "fuse" : "chase", 0.05);
    const { x, y } = w.player;
    run(w, 60, () => {
      if (!holding(w, e)) return;
      expect(e.phase).toBe("chase");
      expect(Math.hypot(e.x - e.px, e.y - e.py)).toBeLessThan(50);
    });
    expect(w.shots.count).toBe(0);
    expect(e.dead).toBe(false);
    expect([w.player.x, w.player.y]).toStrictEqual([x, y]);
  }
});

test("beside a wall and in a corner the catch stays inside, away from the ship", () => {
  for (const [x, y] of [
    [ARENA_HALF - 20, 0],
    [ARENA_HALF - 20, 20 - ARENA_HALF],
  ]) {
    const w = armed(5);
    w.player.x = w.player.px = x;
    w.player.y = w.player.py = y;
    const e = dummy(w, x - 250, y + 60, "bulwark");
    let swung = 0;
    run(w, 100, () => {
      if (!holding(w, e)) return;
      swung++;
      expect(Math.max(Math.abs(e.x), Math.abs(e.y))).toBeLessThanOrEqual(ARENA_HALF - e.radius + 1e-6);
      expect(away(w, e)).toBeGreaterThan(120);
    });
    expect(swung).toBeGreaterThan(40);
  }
});

test("a blink never puts the catch on the ship", () => {
  const w = armed(5);
  w.loadout.ship = "wisp";
  const e = dummy(w, 250, 0, "bulwark");
  run(w, 25);
  expect(holding(w, e)).toBe(true);
  run(w, 1, undefined, { x: Math.sign(e.x), y: 0, dash: true } as typeof still);
  expect(w.player.x).not.toBe(0);
  run(w, 30, () => expect(!holding(w, e) || away(w, e) > 120).toBe(true));
});

test("each extra projectile is another harpoon, for another enemy", () => {
  const w = armed(3);
  w.stats.extraProjectiles = 3;
  for (let i = 0; i < 8; i++) dummy(w, Math.cos(i) * 250, Math.sin(i) * 250);
  run(w, 2);
  const targets = hooks(w).map((h) => h.target);
  expect(targets).toHaveLength(4);
  expect(new Set(targets).size).toBe(4);
});

test("the boss stays where it is and takes charges until the ship is too far away", () => {
  const w = armed(5);
  const boss = addBoss(w, 300, 0);
  boss.speed = 0;
  w.bosses[0].fight.guard.room = 1e9;
  run(w, 60);
  expect(holding(w, boss)).toBe(true);
  expect(away(w, boss)).toBeGreaterThan(250);
  expect(lost(boss)).toBeGreaterThan(harpoonStats(5).damage * 2);
  w.player.x = -900;
  run(w, 2);
  expect(holding(w, boss)).toBe(false);
});

test("the Harpoon evolves with Breaker, crowd path first", () => {
  const w = armed(5);
  expect(evolutionOffers(w).map((o) => o.id)).toStrictEqual([...PATHS.harpoon]);
  w.passives = {};
  expect(evolutionOffers(w)).toStrictEqual([]);
});

test("Dragnet swings a full circle of catches, evenly spread and all the same way", () => {
  const w = armed(5, "dragnet");
  for (let i = 0; i < 24; i++) dummy(w, Math.cos(i / 4) * 280, Math.sin(i / 4) * 280);
  run(w, 90);
  const ring = hooks(w).filter((h) => h.phase === "swing");
  expect(ring).toHaveLength(DRAGNET.hooks);
  expect(ring.every((h) => h.spin === ring[0].spin)).toBe(true);
  const angles = ring.map((h) => Math.atan2(h.y, h.x)).toSorted((a, b) => a - b);
  for (let i = 1; i < angles.length; i++)
    expect(angles[i] - angles[i - 1]).toBeCloseTo((Math.PI * 2) / DRAGNET.hooks, 0);
});

test("Dragnet reaches the whole crowd, the Impaler crushes one", () => {
  const outcome = (path: EvolutionId) => {
    const w = armed(5, path);
    const tough = dummy(w, 250, 0, "bulwark", 2e6);
    const crowd = Array.from({ length: 30 }, (_, i) => dummy(w, Math.cos(i) * 215, Math.sin(i) * 215));
    run(w, 170);
    return { tough: lost(tough), touched: crowd.filter((e) => lost(e) > 0).length };
  };
  const net = outcome("dragnet");
  const pin = outcome("impaler");
  expect(pin.tough).toBeGreaterThan(net.tough * 4);
  expect(net.touched).toBeGreaterThan(pin.touched);
});

test("Impaler pins its target in place and splashes a small share around", () => {
  const w = armed(5, "impaler");
  const tough = dummy(w, 260, 0, "bulwark", 2e6);
  tough.speed = 200;
  const beside = dummy(w, 260, 70);
  const far = dummy(w, -300, 0);
  run(w, 25);
  const { x } = tough;
  run(w, 90);
  expect(tough.x).toBeCloseTo(x, 5);
  expect(lost(tough)).toBeGreaterThanOrEqual(IMPALER.damage * 3);
  expect(lost(beside)).toBeGreaterThan(0);
  expect(lost(beside)).toBeLessThan(lost(tough) / 2);
  expect(lost(far)).toBe(0);
});

test("Impaler goes for the boss first, and for the next enemy once its own is dead", () => {
  const w = armed(5, "impaler");
  dummy(w, 100, 120, "bulwark", 2e9);
  const boss = addBoss(w, 300, -100);
  run(w, 30);
  expect(holding(w, boss)).toBe(true);

  const v = armed(5, "impaler");
  const weak = dummy(v, 200, 0, "bulwark", IMPALER.damage * 1.5);
  const next = dummy(v, -200, 0, "drifter", IMPALER.damage);
  run(v, 100);
  expect(v.kills).toBe(2);
  expect(weak.dead && next.dead).toBe(true);
});

test("extra projectiles help the Impaler, on one enemy and on several", () => {
  const dealt = (extra: number, enemies: number) => {
    const w = armed(5, "impaler");
    w.stats.extraProjectiles = extra;
    const all = Array.from({ length: enemies }, (_, i) => dummy(w, Math.cos(i * 2) * 250, Math.sin(i * 2) * 250));
    run(w, 150);
    return all.reduce((sum, e) => sum + lost(e), 0);
  };
  expect(dealt(2, 1)).toBeGreaterThan(dealt(0, 1));
  expect(dealt(2, 3)).toBeGreaterThan(dealt(0, 3));
});

test("the most harpoons a run can have fit the pool", () => {
  for (const path of [undefined, ...PATHS.harpoon]) {
    const w = armed(5, path);
    w.stats.extraProjectiles = 5;
    w.stats.cooldownMul = 0.3;
    for (let i = 0; i < 40; i++) dummy(w, Math.cos(i) * 300, Math.sin(i) * 300);
    let most = 0;
    run(w, 400, () => (most = Math.max(most, w.hooks.count)));
    expect(most).toBeGreaterThan(6);
    expect(most).toBeLessThanOrEqual(MAX_HOOKS);
  }
});

test("a run resumes exactly with harpoons out, in every form", () => {
  for (const path of [undefined, ...PATHS.harpoon]) {
    const w = armed(5, path);
    // Stats are worked out again on loading, which would undo a forced crit chance.
    w.passives.splitter = 2;
    w.stats = computeStats(w);
    const wander = (world: World, ticks: number) => {
      for (let i = 0; i < ticks; i++) step(world, { x: Math.sin(world.tick / 40), y: Math.cos(world.tick / 40) });
    };
    for (let i = 0; i < 150; i++) dummy(w, Math.cos(i) * (60 + i * 2), Math.sin(i) * (60 + i * 2), "drifter", 200);
    wander(w, 50);
    expect(w.hooks.count).toBeGreaterThan(0);
    const copy = restoreRun(serializeRun(w))!;
    expect(copy.hooks.count).toBe(w.hooks.count);
    wander(w, 200);
    wander(copy, 200);
    expect(w.damageBy.harpoon).toBeGreaterThan(0);
    expect(serializeRun(copy)).toBe(serializeRun(w));
  }
});

test("the Impaler's side harpoons add little on the boss", () => {
  const dealt = (extra: number) => {
    const w = armed(5, "impaler");
    const boss = addBoss(w, 250, 0);
    boss.speed = 0;
    w.bosses[0].fight.guard.room = 1e9;
    w.stats.extraProjectiles = extra;
    run(w, 180, () => {
      w.bosses[0].fight.guard.room = 1e9;
    });
    return lost(boss);
  };
  const ratio = dealt(5) / dealt(0);
  expect(ratio).toBeGreaterThan(1.2);
  expect(ratio).toBeLessThan(1.9);
});

test("a catch flung at a wall stays off the ship", () => {
  const w = armed(5);
  w.player.x = w.player.px = ARENA_HALF - 60;
  w.player.y = w.player.py = 0;
  // Knocked over the edge, at the very end of the hold.
  const e = dummy(w, ARENA_HALF + 80, 0, "bulwark");
  let flung = 0;
  run(w, 120, () => {
    for (const h of hooks(w)) {
      if (h.phase === "swing" && h.size > 0) h.life = Math.min(h.life, 0.3);
      if (h.phase !== "fling") continue;
      flung++;
      expect(away(w, e)).toBeGreaterThan(120);
      expect(Math.max(Math.abs(e.x), Math.abs(e.y))).toBeLessThanOrEqual(ARENA_HALF);
    }
  });
  expect(flung).toBeGreaterThan(0);
});
