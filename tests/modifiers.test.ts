import { expect, test } from "vitest";

import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import {
  LOSS_CAP,
  MODIFIER_IDS,
  ORIGINAL_IDS,
  rulesFor,
  runMultiplier,
  runScore,
  scoreMultiplier,
} from "../src/sim/meta/modifiers.ts";
import { MAX_THREAT } from "../src/sim/meta/threat.ts";
import { createWorld } from "../src/sim/world.ts";

test("modifiers change enemies and the player", () => {
  const base = createWorld("m");
  const hard = createWorld("m", ["hardened", "frenzy", "fragile"]);
  const a = addEnemy(base, "drifter", 100, 0)!;
  const b = addEnemy(hard, "drifter", 100, 0)!;
  expect(b.hp).toBe(a.hp * 1.5);
  expect(b.speed).toBe(a.speed * 1.25);
  expect(b.damage).toBe(a.damage * 1.25);
  expect(hard.player.maxHp).toBe(50);
});

test("no modifiers means no change and a multiplier of one", () => {
  expect(scoreMultiplier([])).toBe(1);
  expect(rulesFor([]).timeScale).toBe(1);
  expect(scoreMultiplier(MODIFIER_IDS)).toBeGreaterThan(2);
});

test("threat and modifiers multiply each other", () => {
  const levels = Array.from({ length: MAX_THREAT + 1 }, (_, level) => scoreMultiplier([], level));
  expect(levels).toStrictEqual([1, 1.25, 1.5, 1.75, 2, 2.25, 2.75, 3.25, 4, 5, 6]);
  expect(scoreMultiplier(["overclock", "fragile"], 6)).toBeCloseTo(2.75 * 1.35 * 1.5);
  expect(scoreMultiplier(ORIGINAL_IDS)).toBeCloseTo(1.35 * 1.25 * 1.2 * 1.35 * 1.5 * 1.5);
});

test("a lost run is paid at no more than the cap, and a won or endless one in full", () => {
  const w = createWorld("cap", MODIFIER_IDS, { ...defaultLoadout(), threat: MAX_THREAT });
  // Swarm is among them, with half as many enemies again.
  w.kills = 150;
  const full = scoreMultiplier(MODIFIER_IDS, MAX_THREAT);
  w.status = "lost";
  expect(runMultiplier(w)).toBe(LOSS_CAP);
  expect(runScore(w)).toBe(Math.round((100 * 10 + 100) * LOSS_CAP));
  w.endless = { from: 0, points: 0, bosses: 0, nextBoss: 0 };
  expect(runMultiplier(w)).toBe(full);
  w.endless = null;
  w.status = "won";
  expect(runMultiplier(w)).toBe(full);
});
