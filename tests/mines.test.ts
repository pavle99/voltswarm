import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { DT } from "../src/sim/constants.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { computeStats } from "../src/sim/stats.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, EnemyKind, EvolutionId, World } from "../src/sim/types.ts";
import { evolutionOffers, evolve, PATHS } from "../src/sim/upgrades/evolutions.ts";
import { MAX_MINES, type Mine } from "../src/sim/weapons/mine-state.ts";
import { LIMPET, MINEFIELD, mineStats } from "../src/sim/weapons/mines.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };
const right = { x: 1, y: 0 };

/** A world whose only weapon is Mines, evolved if `path` is given, with no crits or damage bonus. */
function armed(level: number, path?: EvolutionId): World {
  const w = createWorld("mines");
  w.weapons = [{ id: "mines", level, boost: 1, timer: 0 }];
  w.passives.overcharge = 1;
  w.godMode = true;
  w.stats.critChance = 0;
  if (path && !evolve(w, path)) throw new Error(`could not evolve into ${path}`);
  w.stats.damageMul = 1;
  return w;
}

/** An enemy that stands still and survives. */
function dummy(w: World, x: number, y: number, kind: EnemyKind = "bulwark", hp = 1e6): Enemy {
  const e = addEnemy(w, kind, x, y)!;
  e.speed = 0;
  e.hp = e.maxHp = hp;
  return e;
}

function addBoss(w: World, x: number, y: number): Enemy {
  const boss = dummy(w, x, y, "boss");
  enterFight(w, boss, "core");
  w.bossSpawned = true;
  boss.phaseT = 1e9;
  w.bosses[0].fight.guard.room = 1e9;
  return boss;
}

const run = (w: World, ticks: number, input = still) => {
  for (let i = 0; i < ticks; i++) step(w, { ...input });
};

/** Drops once, then never again. */
const dropOnce = (w: World, input = still) => {
  run(w, 1, input);
  w.weapons[0].timer = 1e9;
};

const mines = (w: World): Mine[] => w.mines.items.slice(0, w.mines.count);
const inPhase = (w: World, phase: Mine["phase"]) => mines(w).filter((m) => m.phase === phase);
const lost = (e: Enemy) => e.maxHp - e.hp;

/** The radius of each blast in every tick of a stretch. */
function blasts(w: World, ticks: number): number[][] {
  return Array.from({ length: ticks }, () => {
    w.events.clear();
    step(w, { ...still });
    const events = w.events.items.slice(0, w.events.count);
    return events.filter((e) => e.type === "fire" && e.kind === "mineblast").map((e) => e.value);
  });
}

test("every level hits harder and wider, more often, with no fewer mines", () => {
  for (let level = 2; level <= 5; level++) {
    const now = mineStats(level);
    const before = mineStats(level - 1);
    expect(now.damage > before.damage && now.blast > before.blast && now.cooldown < before.cooldown).toBe(true);
    expect(now.mines).toBeGreaterThanOrEqual(before.mines);
  }
  expect(mineStats(5).mines).toBeGreaterThan(mineStats(1).mines);
});

test("a moving ship drops mines behind it, one standing still all around it", () => {
  const moving = armed(5);
  dropOnce(moving, right);
  expect(mines(moving)).toHaveLength(mineStats(5).mines);
  expect(mines(moving).every((m) => m.toX < moving.player.x)).toBe(true);
  const waiting = armed(5);
  dropOnce(waiting);
  const { x } = waiting.player;
  expect(mines(waiting).some((m) => m.toX < x) && mines(waiting).some((m) => m.toX > x)).toBe(true);
});

test("a mine arms only some time after it lands", () => {
  const w = armed(1);
  dropOnce(w);
  dummy(w, mines(w)[0].toX, mines(w)[0].toY);
  run(w, 30);
  expect(w.damageBy.mines ?? 0).toBe(0);
  expect(inPhase(w, "arm").length).toBeGreaterThan(0);
  run(w, 40);
  expect(w.damageBy.mines).toBeGreaterThan(0);
});

test("an armed mine creeps to an enemy out of its blast and blows up on it", () => {
  const w = armed(1);
  dropOnce(w);
  const landing = mines(w)[0];
  const e = dummy(w, landing.toX + 170, landing.toY);
  expect(170 - e.radius).toBeGreaterThan(mineStats(1).blast);
  run(w, 150);
  expect(lost(e)).toBeGreaterThanOrEqual(mineStats(1).damage);
});

test("a blast hurts everything in its radius, less at the rim", () => {
  const w = armed(5);
  dropOnce(w);
  w.mines.count = 1;
  const { toX, toY } = mines(w)[0];
  const middle = dummy(w, toX, toY);
  const rim = dummy(w, toX, toY + mineStats(5).blast + 20);
  const outside = dummy(w, toX, toY - 200);
  run(w, 60);
  expect(lost(middle)).toBeCloseTo(mineStats(5).damage);
  expect(lost(rim)).toBeGreaterThan(0);
  expect(lost(rim)).toBeLessThan(lost(middle));
  expect(lost(outside)).toBe(0);
});

test("a mine nobody comes near blows up in the end, then leaves the pool", () => {
  const w = armed(1);
  dropOnce(w);
  const dropped = w.mines.count;
  // Whatever spawns meanwhile must not reach them.
  const seen = Array.from({ length: Math.ceil(9 / DT) }, () => {
    w.enemies.clear();
    return blasts(w, 1)[0].length;
  });
  expect(seen.reduce((a, b) => a + b)).toBe(dropped);
  expect(w.mines.count).toBe(0);
});

test("Splitter and Twin Core add a mine each to every drop", () => {
  for (const path of [undefined, ...PATHS.mines]) {
    const dropped = (extra: number) => {
      const w = armed(5, path);
      dummy(w, 150, 0);
      w.stats.extraProjectiles = extra;
      dropOnce(w);
      return w.mines.count;
    };
    expect(dropped(3)).toBe(dropped(0) + 3);
  }
});

test("mines go off on the boss and hurt it, in every form", () => {
  for (const path of [undefined, ...PATHS.mines]) {
    const w = armed(5, path);
    const boss = addBoss(w, 220, 0);
    run(w, 150);
    expect(lost(boss)).toBeGreaterThan(0);
  }
});

test("Mines evolve with Overcharge, crowd path first", () => {
  const w = armed(5);
  expect(evolutionOffers(w).map((o) => o.id)).toStrictEqual([...PATHS.mines]);
  w.passives = {};
  expect(evolutionOffers(w)).toStrictEqual([]);
});

test("Minefield covers the ground on all sides, even on the move", () => {
  const w = armed(5, "minefield");
  dropOnce(w, right);
  const { x, y } = w.player;
  expect(w.mines.count).toBeGreaterThan(mineStats(5).mines);
  const quarters = new Set(mines(w).map((m) => `${m.toX > x} ${m.toY > y}`));
  expect(quarters.size).toBe(4);
  for (const m of mines(w)) expect(Math.hypot(m.toX - x, m.toY - y)).toBeGreaterThan(MINEFIELD.near - 5);
});

/** A row of armed mines that all sense an enemy out of their triggers' reach, the first about to go off. */
function row(path?: EvolutionId): World {
  const w = armed(5, path);
  w.stats.extraProjectiles = 3;
  dropOnce(w);
  w.mines.count = 5;
  mines(w).forEach((m, i) => {
    Object.assign(m, { phase: "live", t: i === 0 ? DT : 5, full: 5, x: 300 + i * 100, y: 0, hunting: true, look: 100 });
    m.toX = m.x;
    m.toY = m.y;
  });
  return w;
}

test("a Minefield blast ripples through the mines near it, a plain one doesn't", () => {
  const perTick = blasts(row("minefield"), 90).map((b) => b.length);
  expect(perTick.reduce((a, b) => a + b)).toBe(5);
  expect(Math.max(...perTick)).toBe(1);
  expect(blasts(row(), 90).flat()).toHaveLength(1);
});

test("a chain spares mines with no enemy to hit", () => {
  const w = row("minefield");
  mines(w)[1].hunting = false;
  expect(blasts(w, 60).flat()).toHaveLength(1);
});

test("Limpet's charges stick to the toughest enemy, ride along and blow up together", () => {
  const w = armed(5, "limpet");
  const tough = dummy(w, 200, 0, "bulwark", 2e6);
  const beside = dummy(w, 200, 90);
  const far = dummy(w, -300, 0);
  dropOnce(w);
  run(w, 25);
  expect(inPhase(w, "stuck")).toHaveLength(LIMPET.mines);
  expect(mines(w).every((m) => m.host === tough.id)).toBe(true);
  tough.x += 60;
  run(w, 2);
  for (const m of mines(w)) expect(Math.hypot(m.x - tough.x, m.y - tough.y)).toBeLessThanOrEqual(tough.radius);
  expect(lost(tough)).toBe(0);
  const seen = blasts(w, 60).filter((b) => b.length > 0);
  expect(seen).toHaveLength(1);
  expect(seen[0]).toHaveLength(1);
  // Together they do more than each on its own.
  expect(lost(tough)).toBeGreaterThan(LIMPET.damage * LIMPET.mines);
  expect(lost(beside)).toBeGreaterThan(0);
  expect(lost(beside)).toBeLessThan(lost(tough) / 2);
  expect(lost(far)).toBe(0);
});

test("Limpet goes for the boss first", () => {
  const w = armed(5, "limpet");
  dummy(w, 100, 100, "bulwark", 1e9);
  const boss = addBoss(w, -250, 0);
  dropOnce(w);
  expect(mines(w).every((m) => m.host === boss.id)).toBe(true);
});

test("Limpet spreads its charges over enemies that one of them kills", () => {
  const w = armed(5, "limpet");
  for (let i = 0; i < 8; i++) dummy(w, 150, -200 + i * 50, "drifter", 10);
  dropOnce(w);
  expect(new Set(mines(w).map((m) => m.host)).size).toBe(LIMPET.mines);
});

test("charges leap on when their host dies, and go off where they are when nobody else is close", () => {
  const w = armed(5, "limpet");
  const first = dummy(w, 200, 0, "bulwark", 2e6);
  const second = dummy(w, 200, 150);
  dropOnce(w);
  run(w, 25);
  first.dead = true;
  run(w, 3);
  expect(inPhase(w, "leap").every((m) => m.host === second.id)).toBe(true);
  expect(w.mines.count).toBe(LIMPET.mines);
  run(w, 90);
  expect(lost(second)).toBeGreaterThan(LIMPET.damage);

  const lone = armed(5, "limpet");
  dummy(lone, 200, 0);
  dropOnce(lone);
  run(lone, 25);
  lone.enemies.items[0].dead = true;
  expect(blasts(lone, 3).flat()).toHaveLength(LIMPET.mines);
});

test("Limpet waits for a target instead of wasting a throw", () => {
  const w = armed(5, "limpet");
  run(w, 10);
  expect(w.mines.count).toBe(0);
  dummy(w, 200, 0);
  run(w, 8);
  expect(w.mines.count).toBe(LIMPET.mines);
});

test("a full pool sets off the oldest mines and keeps dropping", () => {
  for (const path of [undefined, ...PATHS.mines]) {
    const w = armed(5, path);
    w.stats.extraProjectiles = 5;
    w.stats.cooldownMul = 0.02;
    dummy(w, 1000, 0);
    dummy(w, 200, 0);
    let most = 0;
    for (let i = 0; i < 200; i++) {
      step(w, { ...right });
      most = Math.max(most, w.mines.count);
    }
    // Counted at the end of a tick, when the mines used up in it have left.
    expect(most).toBeGreaterThan(MAX_MINES * 0.9);
    expect(mines(w).some((m) => w.tick - m.born < 5)).toBe(true);
    expect(w.damageBy.mines).toBeGreaterThan(0);
  }
});

test("a run resumes exactly with mines out, in every form", () => {
  for (const path of [undefined, ...PATHS.mines]) {
    const w = armed(5, path);
    // Stats are worked out again on loading, which would undo a forced crit chance.
    w.stats = computeStats(w);
    const wander = (world: World, ticks: number) => {
      for (let i = 0; i < ticks; i++) step(world, { x: Math.sin(world.tick / 40), y: Math.cos(world.tick / 40) });
    };
    for (let i = 0; i < 150; i++) dummy(w, Math.cos(i) * (40 + i * 2), Math.sin(i) * (40 + i * 2), "drifter", 200);
    wander(w, 100);
    expect(w.mines.count).toBeGreaterThan(0);
    const copy = restoreRun(serializeRun(w))!;
    expect(copy.mines.count).toBe(w.mines.count);
    wander(w, 200);
    wander(copy, 200);
    expect(w.damageBy.mines).toBeGreaterThan(0);
    expect(serializeRun(copy)).toBe(serializeRun(w));
  }
});

test("the mines Splitter adds are weaker, but not the Minefield's", () => {
  const damages = (path?: EvolutionId) => {
    const w = armed(5, path);
    dummy(w, 150, 0);
    w.stats.extraProjectiles = 2;
    dropOnce(w);
    return mines(w).map((m) => m.damage);
  };
  const plain = damages();
  expect(plain.filter((d) => d === mineStats(5).damage)).toHaveLength(mineStats(5).mines);
  expect(Math.max(...plain.slice(-2))).toBeLessThan(mineStats(5).damage);
  expect(new Set(damages("minefield")).size).toBe(1);
  expect(damages("limpet").filter((d) => d < LIMPET.damage)).toHaveLength(2);
});

test("only so many Limpet charges add to one explosion", () => {
  const hit = (charges: number) => {
    const w = armed(5, "limpet");
    const e = dummy(w, 150, 0);
    dropOnce(w);
    run(w, 30);
    // More of the same charge, all stuck to the one enemy.
    const [first] = inPhase(w, "stuck");
    w.mines.count = 0;
    for (let i = 0; i < charges; i++) Object.assign(w.mines.acquire()!, { ...first, damage: LIMPET.damage });
    run(w, 60);
    return lost(e) / (charges * LIMPET.damage);
  };
  expect(hit(3)).toBeCloseTo(1 + LIMPET.stack * 2);
  expect(hit(12)).toBeCloseTo(1 + LIMPET.stack * LIMPET.most);
});
