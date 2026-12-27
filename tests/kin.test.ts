import { expect, test } from "vitest";

import { damageEnemy } from "../src/sim/combat.ts";
import { BOSS_SECONDS, DT } from "../src/sim/constants.ts";
import { breedOf, onStage } from "../src/sim/enemies/breeds.ts";
import { updateEnemies } from "../src/sim/enemies/enemies.ts";
import { addEnemy, ENEMY_KINDS, makeElite, setPhase } from "../src/sim/enemies/enemy-core.ts";
import { FIRST_HOP, HOP_AGAIN, HOP_WINDUP, LUNGES, PLATE_SHARE, ROLL_BOOST } from "../src/sim/enemies/kin.ts";
import { spawnStress } from "../src/sim/enemies/spawner.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, EnemyKind, EnemyPhase, StageId, World } from "../src/sim/types.ts";
import { chooseUpgrade, claimChest } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

const on = (stage: StageId, seed = "kin") => createWorld(seed, [], { ...defaultLoadout(), stage });
const PLAIN: EnemyKind[] = ["drifter", "dart", "bulwark"];
const OWN: Partial<Record<StageId, EnemyKind[]>> = {
  rift: ["writher", "skitter", "burrower"],
  foundry: ["roller", "piston", "anvil"],
};

/** A lone enemy `away` pixels to the right of a player nothing else can act on. */
function lone(stage: StageId, kind: EnemyKind, away: number): { w: World; e: Enemy } {
  const w = on(stage);
  w.weapons.length = 0;
  w.player.x = w.player.y = 0;
  const e = addEnemy(w, kind, away, 0)!;
  return { w, e };
}

function run(w: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    updateEnemies(w);
    w.time += DT;
  }
}

/** Ticks until the enemy enters `phase`, at most `seconds`. */
function until(w: World, e: Enemy, phase: EnemyPhase, seconds = 6): void {
  for (let i = 0; i < seconds / DT && e.phase !== phase; i++) run(w, DT);
  expect(e.phase).toBe(phase);
}

/** Plays a while, taking whatever screen comes up. */
function play(w: World, seconds: number): void {
  for (let i = 0; i < seconds / DT; i++) {
    if (w.status === "levelup") chooseUpgrade(w, 0);
    else if (w.status === "chest") claimChest(w, 0);
    else step(w, { x: Math.cos(w.time), y: Math.sin(w.time) });
    w.events.clear();
  }
}

const kindsAlive = (w: World): Set<EnemyKind> => new Set(w.enemies.items.slice(0, w.enemies.count).map((e) => e.kind));

test("the grid keeps its three, and each other stage has its own", () => {
  for (const kind of PLAIN) expect(onStage(kind, "grid")).toBe(kind);
  for (const stage of ["rift", "foundry"] as const) {
    expect(PLAIN.map((kind) => onStage(kind, stage))).toEqual(OWN[stage]);
    expect(OWN[stage]!.map(breedOf)).toEqual(PLAIN);
    expect(onStage("boss", stage)).toBe("boss");
  }
});

test("no plain kind ever appears on the rift or the foundry", () => {
  for (const stage of ["rift", "foundry"] as const) {
    const w = on(stage);
    w.godMode = true;
    const seen = new Set<EnemyKind>();
    // The opening, a swarm event with a closing ring, and the boss with its helpers.
    for (const time of [0, 118, 184, 274, 364, 454, BOSS_SECONDS]) {
      w.time = time;
      w.tick = Math.round(time / DT);
      w.enemies.count = 0;
      for (let i = 0; i < 12; i++) {
        play(w, 1);
        for (const kind of kindsAlive(w)) seen.add(kind);
      }
    }
    spawnStress(w, 500);
    for (const kind of [...seen, ...kindsAlive(w)]) expect(PLAIN).not.toContain(kind);
    for (const kind of OWN[stage]!) expect(seen).toContain(kind);
  }
});

test("a writher sways from side to side as it comes", () => {
  const { w, e } = lone("rift", "drifter", 600);
  const sides: number[] = [];
  for (let i = 0; i < 120; i++) {
    run(w, DT);
    sides.push(e.y);
  }
  expect(Math.max(...sides) - Math.min(...sides)).toBeGreaterThan(15);
  expect(e.x).toBeLessThan(600 - ENEMY_KINDS.writher.speed);
});

test("a skitter hops twice, aiming again in between", () => {
  const { w, e } = lone("rift", "dart", 200);
  until(w, e, "windup");
  expect(e.phaseDur).toBe(HOP_WINDUP);
  until(w, e, "lunge");
  expect(e.phaseDur).toBe(FIRST_HOP);
  // The second hop goes where the player is now.
  w.player.y = 200;
  until(w, e, "windup");
  expect(e.phaseDur).toBe(HOP_AGAIN);
  expect(e.dirY).toBeGreaterThan(0.5);
  until(w, e, "lunge");
  until(w, e, "recover");
});

test("a burrower winds up before it surges along its line", () => {
  const { w, e } = lone("rift", "bulwark", 250);
  until(w, e, "windup");
  const from = e.x;
  run(w, LUNGES.burrower.windup - 2 * DT);
  expect(e.x).toBeCloseTo(from);
  until(w, e, "lunge");
  until(w, e, "recover");
  expect(from - e.x).toBeGreaterThan(90);
  expect(e.y).toBeCloseTo(0);
});

test("a roller puts on a burst of speed along a straight line", () => {
  const { w, e } = lone("foundry", "drifter", 600);
  until(w, e, "roll");
  w.player.y = 300;
  run(w, DT);
  expect(e.x - e.px).toBeCloseTo(-e.speed * ROLL_BOOST * DT);
  expect(e.y).toBeCloseTo(e.py);
  until(w, e, "chase");
});

test("a piston rebounds from its lunge", () => {
  const { w, e } = lone("foundry", "dart", 200);
  until(w, e, "windup");
  until(w, e, "lunge");
  until(w, e, "rebound");
  const far = e.x;
  until(w, e, "recover");
  expect(e.x).toBeGreaterThan(far + 30);
});

test("an anvil's plate softens hits from the front, and turns slowly", () => {
  const { w, e } = lone("foundry", "bulwark", -100);
  // It arrives facing the player, at +x from it.
  expect(e.dirX).toBeCloseTo(1);
  const taken = (knockX = 0, knockY = 0) => {
    const before = (e.hp = e.maxHp);
    damageEnemy(w, e, 20, "arc", knockX, knockY, false);
    return before - e.hp;
  };
  const front = taken();
  w.player.x = -200;
  expect(taken()).toBeCloseTo(front / PLATE_SHARE);
  w.player.x = 0;
  // A push tells where a hit came from: this one from behind.
  expect(taken(1, 0)).toBeCloseTo(front / PLATE_SHARE);
  // A reactor's blast has no side, so the plate doesn't help.
  e.hp = e.maxHp;
  damageEnemy(w, e, 20, "reactor", 0, 0, false);
  expect(e.maxHp - e.hp).toBeCloseTo(20);
  w.player.x = -100;
  w.player.y = 100;
  run(w, 0.5);
  const facing = Math.atan2(e.dirY, e.dirX);
  expect(facing).toBeGreaterThan(0.2);
  expect(facing).toBeLessThan(0.6);
});

test("elites of the stages' own kinds are bigger and tougher, and keep their twist", () => {
  for (const stage of ["rift", "foundry"] as const)
    for (const breed of PLAIN) {
      const { w, e } = lone(stage, breed, 220);
      const { radius, maxHp } = e;
      makeElite(e);
      expect(e.radius).toBeGreaterThan(radius);
      expect(e.maxHp).toBeGreaterThan(maxHp);
      run(w, 3);
      expect(e.kind).toBe(onStage(breed, stage));
    }
});

test("a saved run keeps a lunge, a roll and a plate's facing", () => {
  const w = on("foundry");
  const roller = addEnemy(w, "drifter", 500, 0)!;
  const anvil = addEnemy(w, "bulwark", -500, 0)!;
  setPhase(roller, "roll", 0.4);
  roller.dirY = 1;
  anvil.dirX = 0;
  anvil.dirY = -1;
  const loaded = restoreRun(serializeRun(w))!;
  const [r, a] = loaded.enemies.items;
  expect([r.kind, r.phase, r.phaseT, r.dirY]).toEqual(["roller", "roll", 0.4, 1]);
  expect([a.kind, a.dirX, a.dirY]).toEqual(["anvil", 0, -1]);
});
