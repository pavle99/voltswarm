import { expect, test } from "vitest";

import { spawnStress } from "../src/sim/enemies/spawner.ts";
import { defaultLoadout, START_WEAPONS } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { World } from "../src/sim/types.ts";
import { chooseUpgrade, claimChest } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

function play(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    if (w.status === "chest") claimChest(w);
    if (w.status === "levelup") chooseUpgrade(w, 0);
    w.events.clear();
    step(w, { x: Math.sin(w.tick / 90), y: Math.cos(w.tick / 90) });
  }
}

test("a restored run carries on exactly like the original", () => {
  const original = createWorld("resume", ["swarm"]);
  original.godMode = true;
  original.weapons.push({ id: "pulse", level: 3, boost: 1, timer: 0 }, { id: "orbit", level: 2, boost: 1, timer: 0 });
  play(original, 600);
  spawnStress(original, 200);
  play(original, 45);
  const copy = restoreRun(serializeRun(original))!;
  expect(serializeRun(copy)).toBe(serializeRun(original));
  play(original, 900);
  play(copy, 900);
  expect(original.kills).toBeGreaterThan(0);
  expect(serializeRun(copy)).toBe(serializeRun(original));
});

test.each(START_WEAPONS)("a run started with %s resumes exactly", (weapon) => {
  const original = createWorld(`start-${weapon}`, [], { ...defaultLoadout(), weapon });
  original.godMode = true;
  play(original, 900);
  const copy = restoreRun(serializeRun(original))!;
  expect(copy.weapons[0].id).toBe(weapon);
  play(original, 600);
  play(copy, 600);
  expect(original.damageBy[weapon]).toBeGreaterThan(0);
  expect(serializeRun(copy)).toBe(serializeRun(original));
});

test("unreadable saves are dropped", () => {
  expect(restoreRun("nonsense")).toBe(null);
  expect(restoreRun('{"version":0}')).toBe(null);
});
