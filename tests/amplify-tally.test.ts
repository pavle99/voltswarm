import { expect, test } from "vitest";

import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import type { Offer } from "../src/sim/types.ts";
import { amplifyBonus } from "../src/sim/upgrades/amplify.ts";
import { HEAL } from "../src/sim/upgrades/apply.ts";
import { notePicked } from "../src/sim/upgrades/auto-pick.ts";
import { openPending } from "../src/sim/upgrades/upgrades.ts";
import { AmplifyTally, NOTE_SECONDS, stepText } from "../src/ui/hud/amplify-tally.ts";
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

/** What the note says after these cards were taken for the player while it was up. */
function noteFor(...cards: [kind: Offer["kind"], id: Offer["id"], level: number][]): string {
  const { w, tally } = watching();
  for (const [kind, id, level] of cards) {
    const isNew = kind === "evolution" || (level === 1 && kind !== "boon");
    notePicked(w, { kind, id, level, isNew, rarity: "common", name: id, description: "", maxLevel: 5 });
    tally.update(w, 1);
  }
  return [...tally.gains.values()].map(stepText).join(", ");
}

test("levels read as a step from the first to the last, however many cards they took", () => {
  expect(noteFor(["weapon", "arc", 4])).toBe("Lv 3 → 4");
  expect(noteFor(["passive", "magnet", 2], ["passive", "magnet", 3])).toBe("Lv 1 → 3");
  expect(noteFor(["boon", "boosters", 2])).toBe("Lv 1 → 2");
});

test("steps past the last level go on from the levels before them", () => {
  expect(noteFor(["extra", "lance", 7], ["extra", "lance", 8])).toBe("Lv 6 → 8");
  expect(noteFor(["weapon", "lance", 5], ["extra", "lance", 6])).toBe("Lv 4 → 6");
});

test("a new card says so, and how far it went", () => {
  expect(noteFor(["weapon", "arc", 1])).toBe("new");
  expect(noteFor(["boon", "boosters", 1])).toBe("new");
  expect(noteFor(["weapon", "arc", 1], ["weapon", "arc", 2], ["weapon", "arc", 3])).toBe("new → Lv 3");
  expect(noteFor(["weapon", "arc", 5], ["evolution", "stormweb", 5])).toBe("Lv 4 → 5, evolved");
});

test("the next note starts from the level the last one ended at", () => {
  const { w, tally } = watching();
  const card = { kind: "extra", id: "lance", rarity: "common", name: "", description: "", maxLevel: 5 } as const;
  for (const level of [6, 7]) {
    notePicked(w, { ...card, level, isNew: false });
    tally.update(w, NOTE_SECONDS + 1);
  }
  expect(stepText(tally.gains.get("card:lance")!)).toBe("Lv 6 → 7");
});
