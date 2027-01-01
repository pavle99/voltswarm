import { expect, test, vi } from "vitest";

import { cleaveSpokes, updateSunderer } from "../src/sim/bosses/sunderer.ts";
import { damageEnemy, removeDeadEnemies } from "../src/sim/combat.ts";
import { BOSS_SECONDS, DT } from "../src/sim/constants.ts";
import { updateEnemies } from "../src/sim/enemies/enemies.ts";
import { addEnemy, makeElite } from "../src/sim/enemies/enemy-core.ts";
import { BLINK_SECONDS, BURST_RADIUS, FUSE_SECONDS, pickRiftKind } from "../src/sim/enemies/rift.ts";
import { pickKind } from "../src/sim/enemies/spawner.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { EnemyKind, World } from "../src/sim/types.ts";
import { chooseUpgrade, claimChest } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };
const rift = (seed = "rift", modifiers: Parameters<typeof createWorld>[1] = []) =>
  createWorld(seed, modifiers, { ...defaultLoadout(), stage: "rift" });

/** An empty arena with no weapons, so only what a test adds can act. */
function quiet(): World {
  const w = rift();
  w.weapons.length = 0;
  return w;
}

function run(w: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    updateEnemies(w);
    w.player.invuln -= DT;
  }
}

const NEW_KINDS: EnemyKind[] = ["blinker", "burster", "siphon"];

test("the new enemies join over the run, on the rift only", () => {
  const kinds = (time: number, pick: (t: number, r: number) => EnemyKind) =>
    new Set(Array.from({ length: 1000 }, (_, i) => pick(time, i / 1000)));
  expect(kinds(30, pickRiftKind)).toEqual(new Set(["drifter"]));
  expect(kinds(50, pickRiftKind).has("burster")).toBe(true);
  expect(kinds(100, pickRiftKind).has("blinker")).toBe(true);
  for (const kind of NEW_KINDS) expect(kinds(400, pickRiftKind).has(kind)).toBe(true);
  for (const kind of NEW_KINDS) expect(kinds(530, (t, r) => pickKind(t, r)).has(kind)).toBe(false);
});

test("the rift's own enemies take more of the late mix", () => {
  const count = (time: number, kind: EnemyKind) =>
    Array.from({ length: 1000 }, (_, i) => pickRiftKind(time, i / 1000)).filter((k) => k === kind).length;
  // Per thousand, what their steady growth stops at.
  const before = { burster: 81, siphon: 7, dart: 201, bulwark: 101 };
  for (const kind of ["burster", "siphon", "dart", "bulwark"] as const)
    expect(count(BOSS_SECONDS, kind), kind).toBeGreaterThan(before[kind]);
});

test("a blinker shows its landing spot, then jumps there", () => {
  const w = quiet();
  const e = addEnemy(w, "blinker", 400, 0)!;
  run(w, 1.1);
  expect(e.phase).toBe("blinkWindup");
  const { dirX, dirY } = e;
  expect(Math.hypot(dirX - w.player.x, dirY - w.player.y)).toBeLessThan(150);
  // The spot stays put even when the player moves.
  w.player.x = -300;
  run(w, BLINK_SECONDS + DT);
  expect(e.phase).toBe("recover");
  expect(Math.hypot(e.x - dirX, e.y - dirY)).toBeLessThan(5);
});

test("a burster explodes unless destroyed first", () => {
  const w = quiet();
  const e = addEnemy(w, "burster", 60, 0)!;
  run(w, 1.1);
  expect(e.phase).toBe("fuse");
  run(w, FUSE_SECONDS + DT);
  expect(e.dead).toBe(true);
  expect(w.player.hp).toBeLessThan(w.player.maxHp);
  expect(w.kills).toBe(0);

  const safe = quiet();
  const shot = addEnemy(safe, "burster", 60, 0)!;
  run(safe, 1.1);
  damageEnemy(safe, shot, 1e9, "arc");
  removeDeadEnemies(safe);
  run(safe, FUSE_SECONDS + DT);
  expect(safe.player.hp).toBe(safe.player.maxHp);
});

test("stepping out of the blast avoids it, and an elite burster survives its own", () => {
  const w = quiet();
  const e = addEnemy(w, "burster", 60, 0)!;
  makeElite(e);
  run(w, 1.1);
  w.player.x = e.x - BURST_RADIUS * 3;
  run(w, FUSE_SECONDS + DT);
  expect(w.player.hp).toBe(w.player.maxHp);
  expect(e.dead).toBe(false);
});

test("a siphon drags the player in, except in stasis", () => {
  const w = quiet();
  const e = addEnemy(w, "siphon", 260, 0)!;
  run(w, 1.1);
  expect(e.phase).toBe("pullWindup");
  expect(w.player.x).toBe(0);
  run(w, 1.5);
  expect(e.phase).toBe("pull");
  expect(w.player.x).toBeGreaterThan(20);
  const at = w.player.x;
  w.buffs.stasis = 5;
  run(w, 0.5);
  expect(w.player.x).toBe(at);
});

test("the new enemies follow the difficulty rules", () => {
  const plain = quiet();
  const hard = rift("rift", ["hardened", "frenzy"]);
  for (const kind of NEW_KINDS) {
    const a = addEnemy(plain, kind, 500, 500)!;
    const b = addEnemy(hard, kind, 500, 500)!;
    expect(b.hp).toBeCloseTo(a.hp * hard.rules.enemyHp);
    expect(b.speed).toBeCloseTo(a.speed * hard.rules.enemySpeed);
    expect(b.damage).toBeCloseTo(a.damage * hard.rules.enemyDamage);
  }
});

/** A world a moment before the boss is due, with nothing else going on. */
function beforeBoss(boss: "core" | "matriarch" = "core"): World {
  const w = createWorld("boss", [], { ...defaultLoadout(), stage: "rift", boss });
  w.weapons.length = 0;
  w.godMode = true;
  w.tick = Math.floor(BOSS_SECONDS / DT) - 1;
  step(w, still);
  step(w, still);
  return w;
}

test("the rift boss ignores the chosen boss and uses both attacks, harder below half", () => {
  const w = beforeBoss("matriarch");
  const boss = w.bosses[0];
  expect(boss.maxHp).toBeGreaterThan(0);
  const watch = () => {
    const phases = new Set<string>();
    let spokes = 0;
    let collapses = 0;
    for (let i = 0; i < 1200; i++) {
      w.events.clear();
      updateSunderer(w, boss);
      phases.add(boss.phase);
      if (boss.phase === "cleaveWindup") spokes = cleaveSpokes(boss);
      for (let k = 0; k < w.events.count; k++) if (w.events.items[k].type === "collapse") collapses++;
    }
    return { phases, spokes, collapses };
  };
  const calm = watch();
  expect(calm.phases.has("cleaveWindup") && calm.phases.has("collapse")).toBe(true);
  expect(calm.phases.has("cleaveEcho") || calm.phases.has("broodWindup")).toBe(false);
  expect(calm.spokes).toBe(4);
  expect(w.shots.count).toBe(0);

  boss.hp = boss.maxHp * 0.4;
  const angry = watch();
  expect(angry.phases.has("cleaveEcho")).toBe(true);
  expect(angry.spokes).toBe(6);
  expect(angry.collapses).toBeGreaterThanOrEqual(5);
  expect(w.shots.count).toBeGreaterThan(0);
});

test("standing still under either boss attack hurts", () => {
  const w = beforeBoss();
  w.godMode = false;
  w.player.hp = w.player.maxHp = 1e9;
  const boss = w.bosses[0];
  const hurtBy = new Set<string>();
  for (let i = 0; i < 1200; i++) {
    const before = w.player.hp;
    const was = boss.phase;
    w.player.invuln = 0;
    updateSunderer(w, boss);
    if (w.player.hp < before) hurtBy.add(was);
  }
  expect(hurtBy).toEqual(new Set(["cleaveWindup", "collapse"]));
});

test("the boss health rule applies", () => {
  const w = beforeBoss();
  const tough = rift("boss");
  tough.rules.bossHp = 2;
  tough.godMode = true;
  tough.tick = Math.floor(BOSS_SECONDS / DT);
  step(tough, still);
  expect(tough.bosses[0].maxHp).toBeCloseTo(w.bosses[0].maxHp * 2);
});

function play(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    if (w.status === "chest") claimChest(w, 0);
    if (w.status === "levelup") chooseUpgrade(w, 0);
    w.events.clear();
    step(w, { x: Math.sin(w.tick / 90), y: Math.cos(w.tick / 90) });
  }
}

test("a restored rift run carries on exactly, mid-telegraph and mid-boss", () => {
  const w = rift("resume");
  w.godMode = true;
  const check = () => {
    const copy = restoreRun(serializeRun(w))!;
    expect(serializeRun(copy)).toBe(serializeRun(w));
    play(copy, 240);
    play(w, 240);
    expect(serializeRun(copy)).toBe(serializeRun(w));
  };
  w.tick = Math.floor(420 / DT);
  play(w, 600);
  const phases = new Set(w.enemies.items.slice(0, w.enemies.count).map((e) => e.phase));
  expect(phases.has("blinkWindup") || phases.has("fuse") || phases.has("pull")).toBe(true);
  check();
  // Jump to the boss rather than playing there, then save in the middle of both attacks.
  w.tick = Math.floor(BOSS_SECONDS / DT);
  for (const wanted of ["cleaveWindup", "collapse"]) {
    for (let i = 0; i < 900 && w.bosses[0]?.phase !== wanted; i++) play(w, 1);
    expect(w.bosses[0]?.phase).toBe(wanted);
    play(w, 20);
    check();
  }
});

test("the atlas still has room for every texture", async () => {
  const noop: unknown = new Proxy(() => noop, { get: () => noop, set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => noop }) });
  vi.doMock("pixi.js", () => ({
    CanvasSource: class {
      update() {}
    },
    Rectangle: vi.fn<() => void>(),
    Texture: class {
      readonly frame: unknown;
      constructor(options: { frame?: unknown }) {
        this.frame = options.frame;
      }
    },
  }));
  // A computed path keeps the DOM code out of the test typecheck, which has no DOM types.
  const path: string = "../src/render/art/atlas.ts";
  const { createAtlas } = (await import(path)) as { createAtlas: () => unknown };
  expect(createAtlas).not.toThrow();
  vi.unstubAllGlobals();
  vi.doUnmock("pixi.js");
});
