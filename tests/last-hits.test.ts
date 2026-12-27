import { expect, test } from "vitest";

import { DT } from "../src/sim/constants.ts";
import { HITS_KEPT } from "../src/sim/last-hits.ts";
import { keepGoing } from "../src/sim/meta/endless.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { updateSites } from "../src/sim/sites.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";
import { causeOfDeath, hitWords, howLongBefore } from "../src/ui/death.ts";

function hit(w: World, damage: number, source: string, seconds: number): void {
  w.time = seconds;
  w.player.invuln = 0;
  hurtPlayer(w, damage, source);
}

const sources = (w: World): string[] => w.hits.map((h) => h.source);

test("the last three hits are kept, oldest first, with damage and time", () => {
  const w = createWorld("hits");
  w.player.hp = 1000;
  for (let i = 1; i <= HITS_KEPT + 2; i++) hit(w, i, `source ${i}`, i);
  expect(w.hits).toEqual([3, 4, 5].map((i) => ({ source: `source ${i}`, damage: i, time: i })));
});

test("a hit that does nothing is not remembered", () => {
  const w = createWorld("hits");
  w.player.invuln = 1;
  hurtPlayer(w, 10, "floor");
  expect(w.hits).toEqual([]);
});

test("the price of a shrine counts as a hit", () => {
  const w = createWorld("hits");
  const site = w.sites.acquire()!;
  Object.assign(site, { kind: "shrine", x: w.player.x, y: w.player.y, radius: 100, need: DT, progress: 0, life: 10 });
  Object.assign(site, { mythic: "conductor", swap: null, dead: false, timer: 0 });
  updateSites(w);
  expect(sources(w)).toEqual(["shrine price"]);
});

test("a new run starts with no hits and a continued one keeps its own", () => {
  const w = createWorld("hits");
  hit(w, 5, "spitter shot", 2);
  expect(restoreRun(serializeRun(w))!.hits).toEqual(w.hits);
  expect(createWorld("hits").hits).toEqual([]);
});

test("a save from before the hits were kept resumes with none", () => {
  const saved = JSON.parse(serializeRun(createWorld("hits"))) as { plain: { hits?: unknown } };
  delete saved.plain.hits;
  expect(restoreRun(JSON.stringify(saved))!.hits).toEqual([]);
});

test("going on after a win forgets the hits from before it", () => {
  const w = createWorld("hits");
  hit(w, 5, "boss contact", 500);
  w.status = "won";
  expect(keepGoing(w)).toBe(true);
  expect(w.hits).toEqual([]);
});

test.each([
  ["drifter contact", "Drifter", "a Drifter"],
  ["elite dart contact", "Elite dart", "an Elite dart"],
  ["spitter shot", "Spitter shot", "a Spitter shot"],
  ["shrine price", "Shrine price", "a Shrine price"],
  ["turbine arms", "Turbine arms", "Turbine arms"],
  ["floor", "Live floor", "the live floor"],
  ["boss contact", "Boss", "the boss"],
  // Sources nothing here knows about.
  ["volatile elite blast", "Volatile elite blast", "a Volatile elite blast"],
  ["reactor blast", "Reactor blast", "a Reactor blast"],
  ["unknown", "Unknown", "the swarm"],
])("%s reads as %s", (source, name, by) => {
  expect(hitWords(source)).toEqual({ name, by });
});

test("the cause is the last hit, or the overload when health was left", () => {
  const hits = [
    { source: "shrine price", damage: 60, time: 1 },
    { source: "spitter shot", damage: 98, time: 4 },
  ];
  expect(causeOfDeath(hits, true)).toBe("Destroyed by a Spitter shot");
  expect(causeOfDeath(hits, false)).toBe("The arena overloaded");
  expect(causeOfDeath([], true)).toBe("Destroyed by the swarm");
  expect(howLongBefore(3.2)).toBe("3 s before");
  expect(howLongBefore(0)).toBe("at the end");
});
