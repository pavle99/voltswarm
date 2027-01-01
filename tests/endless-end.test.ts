import { expect, test } from "vitest";

import { spawnBoss } from "../src/sim/bosses/boss.ts";
import { BOSS_SECONDS, DT } from "../src/sim/constants.ts";
import { endlessGrowth, endlessOverrun } from "../src/sim/endless.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { keepGoing } from "../src/sim/meta/endless.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { strength } from "../src/sim/mythics/strength.ts";
import { hpScale } from "../src/sim/scaling.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

/** An endless run, `minutes` after its win. */
function after(minutes: number): World {
  const w = createWorld("overrun");
  w.time = BOSS_SECONDS;
  w.status = "won";
  keepGoing(w);
  w.time = BOSS_SECONDS + minutes * 60;
  w.tick = Math.round(w.time / DT);
  return w;
}

/** What the growth was before it learned to speed up: 22% health and 13% damage a minute. */
const plainHp = (minutes: number): number => 1.22 ** (minutes - 1.5);
const plainDamage = (minutes: number): number => 1.13 ** (minutes - 1.5);

const hp = (minutes: number): number => {
  const w = after(minutes);
  return endlessGrowth(w, "enemyHp") * endlessOverrun(w);
};
const damage = (minutes: number): number => endlessGrowth(after(minutes), "enemyDamage");

test("the first ten minutes after the win grow as they always did", () => {
  for (const minutes of [0, 1.5, 4, 7.5, 8, 10]) {
    expect(hp(minutes)).toBeCloseTo(plainHp(minutes), 10);
    expect(damage(minutes)).toBeCloseTo(plainDamage(minutes), 10);
  }
});

test("the speed-up comes in without a jump", () => {
  const second = 1 / 60;
  for (let minutes = 9; minutes < 14; minutes += second) {
    expect(hp(minutes + second) / hp(minutes)).toBeLessThan(1.008);
    expect(damage(minutes + second) / damage(minutes)).toBeLessThan(1.004);
  }
});

test("later each minute adds more than the one before, to health more than to damage", () => {
  let before = [1.22, 1.13];
  for (let minutes = 10; minutes < 25; minutes++) {
    const now = [hp(minutes + 1) / hp(minutes), damage(minutes + 1) / damage(minutes)];
    expect(now[0]).toBeGreaterThan(before[0]);
    expect(now[1]).toBeGreaterThan(before[1]);
    expect(now[0] - 1.22).toBeGreaterThan(now[1] - 1.13);
    before = now;
  }
});

test("enemies and bosses get the extra health, and what the ship deals does not", () => {
  const [early, late] = [after(10), after(20)];
  const health = (w: World) => addEnemy(w, "drifter", 0, 0)!.maxHp;
  const bossHealth = (w: World) => {
    spawnBoss(w);
    return w.bosses[0].maxHp;
  };
  const extra = endlessOverrun(late);
  expect(extra).toBeGreaterThan(4);
  const plain = plainHp(20) / plainHp(10);
  expect(health(late) / health(early)).toBeCloseTo(plain * extra, 5);
  expect(bossHealth(late) / bossHealth(early)).toBeCloseTo(plain * extra, 5);
  expect(strength(late)).toBeCloseTo(hpScale(late.time) * plainHp(20), 5);
});

test("a run saved late in endless loads and grows on from where it was", () => {
  const w = after(14);
  const back = restoreRun(serializeRun(w))!;
  expect(endlessOverrun(back)).toBe(endlessOverrun(w));
  expect(endlessGrowth(back, "enemyDamage")).toBe(endlessGrowth(w, "enemyDamage"));
});
