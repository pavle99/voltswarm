import { expect, test } from "vitest";

import { damageEnemy } from "../src/sim/combat.ts";
import { ACHIEVEMENTS } from "../src/sim/meta/achievements.ts";
import { emptyProfile, parseProfile, settleRun } from "../src/sim/meta/meta.ts";
import { claimChest } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

test("an achievement pays its Charge once", () => {
  const w = createWorld("feat");
  w.kills = 600;
  w.status = "lost";
  const first = settleRun(emptyProfile(), w);
  expect(first.achieved).toStrictEqual(["static"]);
  const second = settleRun(first.profile, w);
  expect(second.achieved).toStrictEqual([]);
  expect(first.earned - second.earned).toBe(ACHIEVEMENTS.static.reward);
  expect(second.profile.achievements).toStrictEqual(["static"]);
});

test("elites destroyed and caches opened are counted", () => {
  const w = createWorld("count");
  const e = w.enemies.acquire()!;
  Object.assign(e, { id: 1, kind: "drifter", hp: 1, elite: true, dead: false, xp: 0 });
  damageEnemy(w, e, 10, "arc");
  w.status = "chest";
  w.pendingChests = 1;
  claimChest(w);
  expect(w.eliteKills).toBe(1);
  expect(w.chestsOpened).toBe(1);
});

test("a debugged run earns no achievements", () => {
  const w = createWorld("cheat");
  w.kills = 9999;
  w.status = "won";
  w.cheated = true;
  expect(settleRun(emptyProfile(), w).achieved).toStrictEqual([]);
});

test("profiles from before achievements still load", () => {
  const old = parseProfile({ version: 1, charge: 7, unlocked: ["wisp"] });
  expect(old.charge).toBe(7);
  expect(old.achievements).toStrictEqual([]);
  expect(old.daily).toStrictEqual({ day: "", score: 0 });
  expect(parseProfile({ achievements: ["breaker", "bogus"] }).achievements).toStrictEqual(["breaker"]);
});
