import { afterEach, expect, test, vi } from "vitest";

import { loadHistory, saveHistory } from "../src/profile.ts";
import { keepGoing, settleEndless } from "../src/sim/meta/endless.ts";
import { HISTORY_LIMIT, parseHistory, recordEndless, recordRun } from "../src/sim/meta/history.ts";
import { emptyProfile, settleRun } from "../src/sim/meta/meta.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

afterEach(() => vi.unstubAllGlobals());

function finished(status: "won" | "lost"): World {
  const world = createWorld("past", ["swarm"]);
  Object.assign(world, { status, time: 600, kills: 1234 });
  world.weapons = [{ id: "pulse", level: 3, boost: 1, timer: 0.5 }];
  world.passives = { magnet: 2 };
  return world;
}

const record = (world: World, at = 1000) => recordRun([], world, settleRun(emptyProfile(), world), at);

test("an entry keeps the run's numbers and build, and reads back the same", () => {
  const world = finished("lost");
  const history = record(world);
  expect(history[0]).toMatchObject({ at: 1000, won: false, time: 600, kills: 1234, stage: "grid", endless: null });
  expect(history[0].weapons).toEqual([{ id: "pulse", level: 3 }]);
  expect(history[0].charge).toBe(settleRun(emptyProfile(), world).earned);
  expect(parseHistory(JSON.parse(JSON.stringify(history)))).toEqual(history);
});

test("a run that used debug tools is left out", () => {
  const world = finished("won");
  world.cheated = true;
  expect(record(world)).toEqual([]);
});

test("endless updates the win's entry instead of adding one", () => {
  const world = finished("won");
  const won = record(world);
  keepGoing(world);
  Object.assign(world, { status: "lost", time: 700 });
  const result = settleEndless(emptyProfile(), world);
  const after = recordEndless(won, world, result);
  expect(after).toHaveLength(1);
  expect(after[0]).toMatchObject({ won: true, time: 600, score: won[0].score, charge: won[0].charge });
  expect(after[0].endless).toEqual({ seconds: 100, bosses: 0, score: result.score, charge: result.earned });
});

test("only the latest runs are kept, newest first", () => {
  const world = finished("lost");
  const result = settleRun(emptyProfile(), world);
  let history = record(world, 0);
  for (let at = 1; at <= HISTORY_LIMIT; at++) history = recordRun(history, world, result, at);
  expect(history).toHaveLength(HISTORY_LIMIT);
  expect([history[0].at, history.at(-1)!.at]).toEqual([HISTORY_LIMIT, 1]);
});

test("what is broken or unknown is skipped", () => {
  const [good] = record(finished("lost"));
  const odd = {
    ...good,
    modifiers: ["swarm", "toString"],
    weapons: [{ id: "laser", level: 1 }, { id: "pulse", level: 2, mods: ["nope"] }, null],
    passives: { magnet: 1, wings: 2 },
    endless: { seconds: "long" },
  };
  const read = parseHistory([null, 7, { ...good, stage: "moon" }, { ...good, score: -1 }, odd]);
  expect(read).toEqual([{ ...good, weapons: [{ id: "pulse", level: 2 }], passives: { magnet: 1 } }]);
  expect(parseHistory({ length: 2 })).toEqual([]);
});

test("blocked or broken storage gives an empty history and never throws", () => {
  const refuse = (): never => {
    throw new Error("blocked");
  };
  vi.stubGlobal("localStorage", { getItem: () => "{oops", setItem: refuse });
  expect(loadHistory()).toEqual([]);
  expect(() => saveHistory(record(finished("lost")))).not.toThrow();
});
