import { expect, test } from "vitest";

import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { amplifyBonus } from "../src/sim/upgrades/amplify.ts";
import { HEAL } from "../src/sim/upgrades/apply.ts";
import { openPending } from "../src/sim/upgrades/upgrades.ts";
import { AmplifyTally, NOTE_SECONDS } from "../src/ui/hud/amplify-tally.ts";
import { finished } from "./build-world.ts";

function watching() {
  const w = finished();
  const tally = new AmplifyTally();
  tally.update(w, 0);
  return { w, tally };
}

test("gains on one weapon add up and are counted while the note is up, and each keeps it up for longer", () => {
  const { w, tally } = watching();
  w.given["quiet:arc:common"] = 1;
  expect(tally.update(w, 0)).toBe(true);
  expect(tally.update(w, NOTE_SECONDS - 0.1)).toBe(false);
  w.given["cache:arc:rare"] = 2;
  expect(tally.update(w, 0)).toBe(true);
  tally.update(w, NOTE_SECONDS - 0.1);
  expect(tally.gains.get("arc")).toStrictEqual({
    amount: amplifyBonus("common") + 2 * amplifyBonus("rare"),
    times: 3,
  });
  expect(tally.update(w, 0.2)).toBe(true);
  expect(tally.gains.size).toBe(0);
  // The next one starts from nothing.
  w.given["quiet:arc:common"] = 2;
  tally.update(w, 0);
  expect(tally.gains.get("arc")).toStrictEqual({ amount: amplifyBonus("common"), times: 1 });
});

test("another weapon gets a line of its own, and so does Repair", () => {
  const { w, tally } = watching();
  w.given["quiet:arc:common"] = 1;
  tally.update(w, 0);
  w.given["cache:orbit:common"] = 1;
  w.given["cache:heal:common"] = 1;
  tally.update(w, 1);
  expect([...tally.gains.keys()]).toStrictEqual(["arc", "orbit", "heal"]);
  expect(tally.gains.get("heal")).toStrictEqual({ amount: HEAL, times: 1 });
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
