import { expect, test } from "vitest";

import { spawnBoss } from "../src/sim/bosses/boss.ts";
import { DT } from "../src/sim/constants.ts";
import { BOSS_CALM } from "../src/sim/endless.ts";
import { FIRST_SURGE, SURGE_EVERY } from "../src/sim/enemies/spawner.ts";
import { keepGoing } from "../src/sim/meta/endless.ts";
import { step } from "../src/sim/step.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

/** The seconds after a boss's end at which a ring closes in and an elite arrives. */
function afterBoss(fallsAt: number, seconds: number): { rings: number[]; elites: number[] } {
  const w = createWorld("calm");
  w.status = "won";
  keepGoing(w);
  w.weapons = [];
  w.godMode = true;
  w.tick = Math.round(fallsAt / DT);
  w.time = w.tick * DT;
  w.endless!.nextBoss = w.time - 30;
  w.nextElite = w.time - 5;
  w.swarm.next = Infinity;
  spawnBoss(w);
  w.bosses[0].dead = true;
  step(w, still);
  expect(w.endless!.bosses).toBe(1);
  const from = w.tick;
  const rings: number[] = [];
  const elites: number[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    w.enemies.clear();
    w.events.clear();
    step(w, still);
    const at = (w.tick - from) * DT;
    if (w.enemies.count > 40) rings.push(at);
    for (let k = 0; k < w.events.count; k++) if (w.events.items[k].type === "elite") elites.push(at);
  }
  return { rings, elites };
}

test("a ring and an elite due right after a boss wait for the calm to end", () => {
  const surge = FIRST_SURGE + 13 * SURGE_EVERY;
  for (const ahead of [0.5, 2, BOSS_CALM - 1]) {
    const { rings, elites } = afterBoss(surge - ahead, 40);
    expect(rings, `ring ${ahead} s after`).toHaveLength(1);
    expect(rings[0]).toBeCloseTo(BOSS_CALM);
    expect(elites[0]).toBeCloseTo(BOSS_CALM, 1);
  }
});

test("a ring due after the calm comes at its usual time", () => {
  const { rings } = afterBoss(FIRST_SURGE + 13 * SURGE_EVERY - 20, 40);
  expect(rings).toHaveLength(1);
  expect(rings[0]).toBeCloseTo(20, 1);
});
