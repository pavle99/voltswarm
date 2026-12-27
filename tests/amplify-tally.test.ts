import { expect, test } from "vitest";

import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { openPending } from "../src/sim/upgrades/upgrades.ts";
import { AmplifyTally, NOTE_SECONDS } from "../src/ui/hud/amplify-tally.ts";
import { finished } from "./build-world.ts";

function watching() {
  const w = finished();
  const tally = new AmplifyTally();
  tally.update(w, 0);
  return { w, tally };
}

test("gains on one weapon add up while the note is up, and each keeps it up for longer", () => {
  const { w, tally } = watching();
  w.amplified.arc = 0.1;
  expect(tally.update(w, 0)).toBe(true);
  expect(tally.update(w, NOTE_SECONDS - 0.1)).toBe(false);
  w.amplified.arc = 0.25;
  expect(tally.update(w, 0)).toBe(true);
  tally.update(w, NOTE_SECONDS - 0.1);
  expect(tally.gains.get("arc")).toBeCloseTo(0.25);
  expect(tally.update(w, 0.2)).toBe(true);
  expect(tally.gains.size).toBe(0);
  // The next one starts from nothing.
  w.amplified.arc = 0.35;
  tally.update(w, 0);
  expect(tally.gains.get("arc")).toBeCloseTo(0.1);
});

test("another weapon gets a line of its own", () => {
  const { w, tally } = watching();
  w.amplified.arc = 0.1;
  tally.update(w, 0);
  w.amplified.orbit = 0.2;
  tally.update(w, 1);
  expect([...tally.gains]).toStrictEqual([
    ["arc", 0.1],
    ["orbit", 0.2],
  ]);
});

test("a continued run doesn't announce what it was given before", () => {
  const { w, tally } = watching();
  openPending(w);
  expect(tally.update(w, 0)).toBe(true);
  const back = restoreRun(serializeRun(w))!;
  expect(back.amplified).toStrictEqual(w.amplified);
  tally.update(back, 0);
  expect(tally.gains.size).toBe(0);
});

test("a save from before the totals were kept still loads", () => {
  const saved = JSON.parse(serializeRun(finished())) as { plain: Record<string, unknown> };
  delete saved.plain.amplified;
  saved.plain.quiet = { id: "arc", bonus: 0.1, tick: 5 };
  expect(restoreRun(JSON.stringify(saved))?.amplified).toStrictEqual({});
});
