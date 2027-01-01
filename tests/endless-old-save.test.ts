// A run saved in endless by 0.18.1 counted every kill in full, and is paid that way to its end.
import { expect, test } from "vitest";

import { keepGoing, settleEndless } from "../src/sim/meta/endless.ts";
import { defaultLoadout, emptyProfile } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { THREAT_MULTIPLIERS } from "../src/sim/meta/threat.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

/** A Swarm run at Threat 5, just gone on into endless. */
function endless(): World {
  const w = createWorld("old endless", ["swarm"], { ...defaultLoadout(), threat: 5 });
  Object.assign(w, { status: "won", time: 560, kills: 30_000 });
  w.player.level = 60;
  keepGoing(w);
  return w;
}

/** A minute and 3,000 kills later. */
function minuteOn(w: World): World {
  w.time += 60;
  w.kills += 3000;
  return w;
}

test("an endless Swarm run saved by an older version pays what it did there", () => {
  const w = endless();
  // As 0.18.1 wrote it: no mark, and the points with kills in full.
  delete w.endless!.sharedKills;
  w.endless!.points = 30_000 * 10 + 60 * 100 + 560 * 5;

  const result = settleEndless(emptyProfile(), minuteOn(restoreRun(serializeRun(w))!));

  expect(result.score).toBe(Math.round((3000 * 10 + 60 * 5) * 1.25 * THREAT_MULTIPLIERS[5]));
  expect(result.earned).toBeGreaterThan(0);
});

test("an endless Swarm run started now counts its kills by what Swarm adds", () => {
  const result = settleEndless(emptyProfile(), minuteOn(restoreRun(serializeRun(endless()))!));

  expect(result.score).toBe(Math.round(((3000 * 10) / 1.5 + 60 * 5) * 1.1 * THREAT_MULTIPLIERS[5]));
  expect(result.earned).toBeGreaterThan(0);
});
