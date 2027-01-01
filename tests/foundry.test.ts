import { expect, test } from "vitest";

import { armCount, fromArms, updateTurbine } from "../src/sim/bosses/turbine.ts";
import { damageEnemy, removeDeadEnemies } from "../src/sim/combat.ts";
import { ARENA_HALF, BOSS_SECONDS, DT } from "../src/sim/constants.ts";
import { updateEnemies } from "../src/sim/enemies/enemies.ts";
import { addEnemy, makeElite, setPhase } from "../src/sim/enemies/enemy-core.ts";
import {
  pickFoundryKind,
  STOKED_SECONDS,
  STRING_SECONDS,
  VENT_SECONDS,
  VENT_SHOTS,
} from "../src/sim/enemies/foundry.ts";
import { pickKind } from "../src/sim/enemies/spawner.ts";
import { BEAT_SECONDS, CHARGE_SECONDS, updateFloor } from "../src/sim/floor/discharge.ts";
import { chargePlate, circuitOf, PLATE_COLS, plateAt, plateX, plateY, sideOf } from "../src/sim/floor/plates.ts";
import { keepGoing } from "../src/sim/meta/endless.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { EnemyKind, StageId, World } from "../src/sim/types.ts";
import { chooseUpgrade, claimChest } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };
const on = (stage: StageId, seed = "foundry") => createWorld(seed, [], { ...defaultLoadout(), stage });
const NEW_KINDS: EnemyKind[] = ["dynamo", "pylon", "stoker"];
const PLATES = Array.from({ length: PLATE_COLS * PLATE_COLS }, (_, i) => i);

/** No weapons and no rhythm, with the player in the middle of a plate, so only what a test adds can act. */
function quiet(): World {
  const w = on("foundry");
  w.weapons.length = 0;
  w.floor!.next = 1e9;
  w.player.x = w.player.px = plateX(plateAt(1, 1));
  w.player.y = w.player.py = plateY(plateAt(1, 1));
  return w;
}

function run(w: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    updateFloor(w);
    updateEnemies(w);
    w.player.invuln -= DT;
  }
}

const charging = (w: World): number[] => PLATES.filter((i) => w.floor!.left[i] > 0);

test("the new enemies join over the run, on the foundry only", () => {
  const kinds = (time: number, stage: StageId) =>
    new Set(Array.from({ length: 1000 }, (_, i) => pickKind(time, i / 1000, stage)));
  const early = new Set(Array.from({ length: 1000 }, (_, i) => pickFoundryKind(30, i / 1000)));
  expect(early).toEqual(new Set(["drifter"]));
  expect(kinds(50, "foundry").has("dynamo")).toBe(true);
  expect(kinds(110, "foundry").has("pylon")).toBe(true);
  expect(kinds(190, "foundry").has("stoker")).toBe(false);
  for (const kind of NEW_KINDS) {
    expect(kinds(400, "foundry").has(kind)).toBe(true);
    for (const stage of ["grid", "rift"] as const) expect(kinds(530, stage).has(kind)).toBe(false);
  }
});

test("only the foundry has a live floor", () => {
  expect(on("grid").floor).toBe(null);
  expect(on("rift").floor).toBe(null);
  expect(on("foundry").floor).not.toBe(null);
});

test("no two plates of a circuit touch", () => {
  for (const a of PLATES)
    for (const b of PLATES) {
      if (a === b || circuitOf(a) !== circuitOf(b)) continue;
      const cols = Math.abs((a % PLATE_COLS) - (b % PLATE_COLS));
      const rows = Math.abs(Math.floor(a / PLATE_COLS) - Math.floor(b / PLATE_COLS));
      expect(Math.max(cols, rows)).toBeGreaterThan(1);
    }
});

test("the circuits charge one after another, always in the same order", () => {
  const w = quiet();
  w.godMode = true;
  w.floor!.next = DT;
  const order: number[] = [];
  for (let beat = 0; beat < 8; beat++) {
    run(w, 0.5);
    const lit = new Set(charging(w).map(circuitOf));
    expect(lit.size).toBe(1);
    order.push(...lit);
    run(w, CHARGE_SECONDS);
    expect(charging(w)).toEqual([]);
    run(w, BEAT_SECONDS - CHARGE_SECONDS - 0.5);
  }
  expect(order).toEqual([0, 1, 2, 3, 0, 1, 2, 3]);
});

test("a discharge hurts the player and the swarm on that plate, and nobody else", () => {
  const w = quiet();
  const { x, y } = w.player;
  const here = addEnemy(w, "bulwark", x + 100, y)!;
  const elite = addEnemy(w, "bulwark", x, y + 100)!;
  makeElite(elite);
  const next = addEnemy(w, "bulwark", x + 320, y)!;
  chargePlate(w.floor!, plateAt(x, y), 0.5);
  for (let t = 0; t < 0.45; t += DT) updateFloor(w);
  expect(w.player.hp).toBe(w.player.maxHp);
  for (let t = 0; t < 0.1; t += DT) updateFloor(w);
  expect(w.player.hp).toBeLessThan(w.player.maxHp);
  expect(here.hp).toBeLessThan(here.maxHp);
  expect(1 - elite.hp / elite.maxHp).toBeLessThan(1 - here.hp / here.maxHp);
  expect(next.hp).toBe(next.maxHp);
});

test("a dynamo drinks a discharge, stops, and vents it in the directions it showed", () => {
  const w = quiet();
  const e = addEnemy(w, "dynamo", w.player.x + 120, w.player.y)!;
  chargePlate(w.floor!, plateAt(e.x, e.y), DT);
  updateFloor(w);
  expect(e.hp).toBe(e.maxHp);
  expect(e.phase).toBe("vent");
  const { x, dirX, dirY } = e;
  run(w, VENT_SECONDS - 0.1);
  expect(e.x).toBe(x);
  expect(w.shots.count).toBe(0);
  run(w, 0.15);
  expect(w.shots.count).toBe(VENT_SHOTS);
  const shot = w.shots.items[0];
  expect((shot.vx * dirX + shot.vy * dirY) / Math.hypot(shot.vx, shot.vy)).toBeCloseTo(1);
});

test("in a clump of dynamos only one vents", () => {
  const w = quiet();
  for (let i = 0; i < 5; i++) addEnemy(w, "dynamo", w.player.x + 60 + i * 15, w.player.y);
  chargePlate(w.floor!, plateAt(w.player.x, w.player.y), DT);
  updateFloor(w);
  const vents = w.enemies.items.slice(0, w.enemies.count).filter((e) => e.phase === "vent");
  expect(vents.length).toBe(1);
});

test("a pylon's wire shows first, then burns whoever is on it, and falls with the pylon", () => {
  const w = quiet();
  w.player.faceX = 1;
  w.player.faceY = 0;
  const e = addEnemy(w, "pylon", w.player.x + 100, w.player.y - 200)!;
  for (let i = 0; i < 300 && e.phase !== "stringing"; i++) run(w, DT);
  expect(e.phase).toBe("stringing");
  // The middle of the wire.
  w.player.x = (e.x + e.dirX) / 2;
  w.player.y = (e.y + e.dirY) / 2;
  run(w, STRING_SECONDS - 0.1);
  expect(w.player.hp).toBe(w.player.maxHp);
  run(w, 0.2);
  expect(e.phase).toBe("wire");
  expect(w.player.hp).toBeLessThan(w.player.maxHp);

  damageEnemy(w, e, 1e9, "arc");
  removeDeadEnemies(w);
  const { hp } = w.player;
  w.player.invuln = 0;
  run(w, 0.5);
  expect(w.player.hp).toBe(hp);
});

test("a stoker lights the player's plate, unless destroyed while it aims", () => {
  for (const killed of [false, true]) {
    const w = quiet();
    const plate = plateAt(w.player.x, w.player.y);
    const e = addEnemy(w, "stoker", w.player.x + 350, w.player.y)!;
    for (let i = 0; i < 300 && e.phase !== "stoke"; i++) run(w, DT);
    expect(e.phase).toBe("stoke");
    expect(charging(w)).toEqual([]);
    if (killed) {
      damageEnemy(w, e, 1e9, "arc");
      removeDeadEnemies(w);
    }
    run(w, 0.8);
    expect(charging(w)).toEqual(killed ? [] : [plate]);
    run(w, STOKED_SECONDS);
    expect(w.player.hp < w.player.maxHp).toBe(!killed);
  }
});

/** A world with the boss just arrived and nothing else going on. */
function atBoss(): World {
  const w = quiet();
  w.godMode = true;
  w.tick = Math.floor(BOSS_SECONDS / DT) - 1;
  step(w, still);
  step(w, still);
  return w;
}

test("the turbine plays the board and the arms, harder below half", () => {
  const w = atBoss();
  const boss = w.bosses[0];
  const watch = () => {
    const sides: number[] = [];
    let arms = 0;
    for (let i = 0; i < 1500; i++) {
      w.events.clear();
      updateFloor(w);
      updateTurbine(w, boss);
      if (boss.phase === "arms") arms = armCount(boss);
      for (let k = 0; k < w.events.count; k++) {
        const e = w.events.items[k];
        if (e.type !== "charge" || boss.phase !== "board") continue;
        const lit = new Set(charging(w).map(sideOf));
        expect(lit.size).toBe(1);
        sides.push(...lit);
      }
      if (arms && boss.phase === "chase") break;
    }
    return { sides, arms };
  };
  const calm = watch();
  const mine = sideOf(plateAt(w.player.x, w.player.y));
  expect(calm).toEqual({ sides: [mine, 1 - mine], arms: 3 });
  boss.hp = boss.maxHp * 0.4;
  setPhase(boss, "chase", 0.1);
  expect(watch()).toEqual({ sides: [mine, 1 - mine, mine, 1 - mine], arms: 4 });
});

test("the arms start with the player between two of them, and burn on touch", () => {
  const w = atBoss();
  const boss = w.bosses[0];
  boss.x = w.player.x + 300;
  boss.y = w.player.y;
  boss.fight.second = true;
  setPhase(boss, "chase", DT);
  updateTurbine(w, boss);
  expect(boss.phase).toBe("armsWindup");
  expect(fromArms(boss, w.player.x, w.player.y)).toBeGreaterThan(200);
  w.godMode = false;
  w.player.hp = w.player.maxHp = 1e9;
  for (let i = 0; i < 5 / DT; i++) updateTurbine(w, boss);
  expect(w.player.hp).toBeLessThan(w.player.maxHp);
});

function play(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    if (w.status === "chest") claimChest(w, 0);
    if (w.status === "levelup") chooseUpgrade(w, 0);
    w.events.clear();
    step(w, { x: Math.sin(w.tick / 90), y: Math.cos(w.tick / 90) });
  }
}

test("a restored foundry run carries on exactly, mid-charge and mid-boss", () => {
  const w = on("foundry", "resume");
  w.godMode = true;
  const check = () => {
    const copy = restoreRun(serializeRun(w))!;
    expect(serializeRun(copy)).toBe(serializeRun(w));
    play(copy, 150);
    play(w, 150);
    expect(serializeRun(copy)).toBe(serializeRun(w));
  };
  w.tick = Math.floor(300 / DT);
  play(w, 400);
  for (let i = 0; i < 300 && charging(w).length === 0; i++) play(w, 1);
  expect(charging(w).length).toBeGreaterThan(0);
  check();
  w.tick = Math.floor(BOSS_SECONDS / DT);
  for (const wanted of ["board", "arms"]) {
    for (let i = 0; i < 900 && w.bosses[0]?.phase !== wanted; i++) play(w, 1);
    expect(w.bosses[0]?.phase).toBe(wanted);
    play(w, 20);
    check();
  }
});

test("everything stays inside the arena's plates", () => {
  for (const v of [-ARENA_HALF, 0, ARENA_HALF]) expect(PLATES).toContain(plateAt(v, -v));
});

test("Entangle passes nothing of a discharge on, which takes a share of an enemy's health", () => {
  const w = quiet();
  w.mythics.push("entangle");
  const e = addEnemy(w, "bulwark", w.player.x + 60, w.player.y)!;
  e.slow = 5;
  chargePlate(w.floor!, plateAt(e.x, e.y), DT);
  updateFloor(w);
  expect(e.hp).toBeLessThan(e.maxHp);
  expect(w.mythicState.passes).toEqual([]);
});

test("the Foundry goes on after a win: the floor keeps its rhythm and the Turbine comes back", () => {
  const w = quiet();
  w.floor!.next = 1;
  w.status = "won";
  expect(keepGoing(w)).toBe(true);
  w.godMode = true;
  w.time = w.endless!.nextBoss;
  w.tick = Math.round(w.time / DT);
  let boards = 0;
  for (let i = 0; i < 20 / DT; i++) {
    step(w, still);
    if (w.bosses[0]?.phase === "board") boards++;
  }
  expect(w.bosses[0]?.kind).toBe("boss");
  expect(boards).toBeGreaterThan(0);
  expect(w.loadout.stage).toBe("foundry");
});
