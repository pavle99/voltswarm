import { expect, test } from "vitest";

import { DT } from "../src/sim/constants.ts";
import { modHit } from "../src/sim/mods/hits.ts";
import { LEECH } from "../src/sim/mods/tuning.ts";
import { updateMods } from "../src/sim/mods/update.ts";
import { shieldCap } from "../src/sim/repair.ts";
import type { WeaponId, World } from "../src/sim/types.ts";
import { dummy, emptyWorld } from "./mythic-world.ts";

/** A hurt player whose named weapons all carry Leech. */
function hurt(...ids: WeaponId[]): World {
  const w = emptyWorld();
  w.weapons = ids.map((id) => ({ id, level: 1, boost: 1, timer: 0, mods: ["leech"] }));
  w.player.maxHp = 200;
  w.player.hp = 100;
  return w;
}

/** Kills shared out among the weapons in turn. */
function kill(w: World, count: number): void {
  dummy(w, 0, 0, 1, "drifter");
  const e = w.enemies.items[0];
  e.dead = true;
  for (let i = 0; i < count; i++) modHit(w, w.weapons[i % w.weapons.length], e, 1);
}

function wait(w: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) updateMods(w);
}

test("every 10th kill repairs 1 HP", () => {
  const w = hurt("arc");
  wait(w, LEECH.seconds);
  kill(w, LEECH.kills - 1);
  expect(w.player.hp).toBe(100);
  kill(w, 1);
  expect(w.player.hp).toBe(101);
});

test("all Leech mods share one cap, and a quiet spell saves up two seconds of it", () => {
  const w = hurt("arc", "orbit", "pulse");
  wait(w, 60);
  kill(w, LEECH.kills * 20);
  // 0.5% of 200 HP is 1 HP a second.
  expect(w.player.hp).toBe(100 + LEECH.seconds);
  for (let second = 0; second < 10; second++) {
    wait(w, 1.01);
    kill(w, LEECH.kills * 20);
  }
  expect(w.player.hp).toBe(100 + LEECH.seconds + 10);
});

test("at low max HP 1 HP can still be paid", () => {
  const w = hurt("arc");
  w.player.maxHp = 100;
  w.player.hp = 50;
  wait(w, 60);
  kill(w, LEECH.kills * 3);
  expect(w.player.hp).toBe(51);
});

test("below 40% health it repairs four times as much, with a cap four times as high", () => {
  const w = hurt("arc");
  w.player.hp = 70;
  wait(w, 60);
  kill(w, LEECH.kills);
  expect(w.player.hp).toBe(70 + LEECH.low.heal);
  expect(w.events.items.slice(0, w.events.count).some((e) => e.type === "leech")).toBe(true);

  // 2% of 200 HP is 4 HP a second, and two seconds of it can be saved up.
  w.player.hp = 10;
  wait(w, 60);
  kill(w, LEECH.kills * 20);
  expect(w.player.hp).toBe(18);
  wait(w, 1.01);
  kill(w, LEECH.kills * 20);
  expect(w.player.hp).toBe(22);
});

test("from 40% health up it is as it was", () => {
  const w = hurt("arc");
  w.player.hp = w.player.maxHp * LEECH.low.below;
  wait(w, 60);
  kill(w, LEECH.kills * 20);
  expect(w.player.hp).toBe(80 + LEECH.seconds);
});

test("with no repair it keeps its small repair, with no boost and no shield", () => {
  const w = hurt("arc");
  w.rules.healDrops = false;
  w.player.hp = 10;
  wait(w, 60);
  kill(w, LEECH.kills * 20);
  expect(w.player.hp).toBe(10 + LEECH.seconds);

  w.player.hp = w.player.maxHp;
  kill(w, LEECH.kills * 20);
  expect(w.player.shield).toBe(0);
});

test("kills at full health, with the shield full, are not saved up", () => {
  const w = hurt("arc");
  wait(w, 60);
  w.player.hp = w.player.maxHp;
  w.player.shield = shieldCap(w);
  kill(w, LEECH.kills * 10);
  w.player.hp = 100;
  kill(w, LEECH.kills - 1);
  expect(w.player.hp).toBe(100);
});
