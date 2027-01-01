import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { step } from "../src/sim/step.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

test("orbit blades hit enemies on their circle", () => {
  const w = createWorld("orbit");
  w.weapons = [{ id: "orbit", level: 1, boost: 1, timer: 0 }];
  w.godMode = true;
  addEnemy(w, "bulwark", 101, 0);
  for (let i = 0; i < 180; i++) step(w, still);
  expect(w.blades.count).toBe(3);
  const e = w.enemies.items[0];
  expect(e.hp).toBeLessThan(e.maxHp);
});

test("a pulse ring hits each enemy once, and its echo hits again", () => {
  for (const extra of [0, 1]) {
    const w = createWorld("pulse");
    w.weapons = [{ id: "pulse", level: 1, boost: 1, timer: 0 }];
    w.stats.extraProjectiles = extra;
    w.godMode = true;
    const e = addEnemy(w, "bulwark", 150, 0)!;
    let hits = 0;
    for (let i = 0; i < 90; i++) {
      step(w, still);
      for (let k = 0; k < w.events.count; k++) if (w.events.items[k].type === "hit") hits++;
      w.events.clear();
    }
    expect(hits).toBe(1 + extra);
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(w.rings.count).toBe(0);
  }
});

test("overlapping echo rings cannot re-hit a large enemy every tick", () => {
  const w = createWorld("echo");
  w.weapons = [{ id: "pulse", level: 5, boost: 1, timer: 0 }];
  w.stats.extraProjectiles = 3;
  w.godMode = true;
  const boss = enterFight(w, addEnemy(w, "boss", 200, 0)!, "core");
  w.bossSpawned = true;
  boss.phaseT = 1e9;
  boss.speed = 0;
  let hits = 0;
  for (let i = 0; i < 110; i++) {
    step(w, still);
    for (let k = 0; k < w.events.count; k++) if (w.events.items[k].type === "hit") hits++;
    w.events.clear();
  }
  expect(hits).toBe(4);
});
