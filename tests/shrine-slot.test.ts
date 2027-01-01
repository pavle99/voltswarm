// The fourth Mythic slot, which only a shrine can fill.
import { readFileSync } from "node:fs";

import { expect, test } from "vitest";

import { DT } from "../src/sim/constants.ts";
import { ACHIEVEMENTS } from "../src/sim/meta/achievements.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { openShrine, shrineCost, SITE_INFO, siteLabel, updateSites } from "../src/sim/sites.ts";
import { step } from "../src/sim/step.ts";
import type { MythicId, Site, World } from "../src/sim/types.ts";
import { grantMythic } from "../src/sim/upgrades/apply.ts";
import { MYTHIC_LEVELS, shrineAdds } from "../src/sim/upgrades/mythic-offer.ts";
import { MYTHIC_IDS, MYTHIC_INFO } from "../src/sim/upgrades/mythics.ts";
import { chooseUpgrade, closeWaiting, openPending, openWaiting } from "../src/sim/upgrades/upgrades.ts";
import { emptyWorld } from "./mythic-world.ts";

/** A quiet run at `level` that owns these. The Phoenix only comes up where a test asks for it. */
function at(level: number, mythics: readonly MythicId[] = []): World {
  const w = emptyWorld(mythics);
  w.player.level = level;
  w.siteSchedule.next = 1e9;
  if (!mythics.includes("phoenix")) w.banished.add("phoenix");
  return w;
}

/** Gains levels up to `level`, choosing the first card of each. */
function climb(w: World, level: number): void {
  w.pendingLevels += level - w.player.level;
  w.player.level = level;
  openPending(w);
  while (w.status === "levelup") chooseUpgrade(w, 0);
}

function shrine(w: World): Site {
  openShrine(w);
  return w.sites.items[w.sites.count - 1];
}

function stand(w: World, s: Site): void {
  w.player.hp = w.player.maxHp;
  w.player.x = w.player.px = s.x;
  w.player.y = w.player.py = s.y;
  for (let i = 0; i < SITE_INFO.shrine.need / DT + 2; i++) updateSites(w);
}

const adds = (w: World): string => `Costs ${shrineCost(w)} HP, adds a Mythic`;
const takes = (w: World, s: Site): string => `Costs ${shrineCost(w)} HP and ${MYTHIC_INFO[s.swap!].name}`;

/** Takes a shrine, which has to do what its label says. Returns what its label said. */
function take(w: World): "adds" | "swaps" {
  const s = shrine(w);
  w.player.hp = w.player.maxHp;
  const { mythic, swap } = s;
  const owned = [...w.mythics];
  const { title, detail } = siteLabel(w, s);
  expect(title).toBe(`Shrine: ${MYTHIC_INFO[mythic!].name}`);
  expect(detail).toBe(swap ? takes(w, s) : adds(w));
  stand(w, s);
  expect(w.sites.count).toBe(0);
  expect(w.mythics).toStrictEqual(swap ? owned.map((id) => (id === swap ? mythic : id)) : [...owned, mythic]);
  return swap ? "swaps" : "adds";
}

test.each([
  ["before level 12", 5],
  ["between levels 12 and 24", 18],
  ["between levels 24 and 36", 30],
  ["after level 36", 40],
])("a first shrine %s adds a Mythic, the next ones swap, and the levels still bring three", (_, level) => {
  const w = at(1);
  climb(w, level);
  const before = w.mythics.length;
  expect(take(w)).toBe("adds");
  expect(w.mythics).toHaveLength(before + 1);
  expect([take(w), take(w)]).toStrictEqual(["swaps", "swaps"]);
  climb(w, 60);
  expect(w.mythics).toHaveLength(4);
  expect(new Set(w.mythics).size).toBe(4);
  expect(take(w)).toBe("swaps");
});

test("a shrine before every set level adds only once", () => {
  const w = at(1);
  const went: string[] = [];
  for (const level of [...MYTHIC_LEVELS, 50]) {
    climb(w, level - 1);
    went.push(take(w));
  }
  expect(went).toStrictEqual(["adds", "swaps", "swaps", "swaps"]);
  expect(w.mythics).toHaveLength(4);
});

test("levels still waiting keep their slots, opened, put off or not", () => {
  const w = at(1);
  w.queue.hold = true;
  w.player.level = 40;
  w.pendingLevels = 39;
  expect(take(w)).toBe("adds");
  expect(take(w)).toBe("swaps");
  openWaiting(w);
  while (w.offers[0].kind !== "mythic") chooseUpgrade(w, 0);
  closeWaiting(w);
  // The closed choice is level 12's: it isn't made, so its slot is still spoken for.
  expect(take(w)).toBe("swaps");
  openWaiting(w);
  while (w.status === "levelup") chooseUpgrade(w, 0);
  expect(w.mythics).toHaveLength(4);
});

test("the label of a shrine already there follows what would happen", () => {
  const w = at(30, ["twin", "halo"]);
  const first = shrine(w);
  const second = shrine(w);
  expect([siteLabel(w, first).detail, siteLabel(w, second).detail]).toStrictEqual([adds(w), adds(w)]);
  stand(w, first);
  expect(w.mythics).toHaveLength(3);
  expect(w.mythics).toContain(second.swap);
  w.player.hp = w.player.maxHp;
  expect(siteLabel(w, second).detail).toBe(takes(w, second));
  // The level's own Mythic leaves it as it is.
  const named = second.swap;
  climb(w, 36);
  updateSites(w);
  expect(w.mythics).toHaveLength(4);
  expect(second.swap).toBe(named);
});

test("a shrine doesn't take the slot of a Phoenix's successor", () => {
  const w = at(40, ["twin", "phoenix", "halo", "siege"]);
  w.queue.hold = true;
  w.godMode = false;
  hurtPlayer(w, 9999);
  expect(w.rebirth).toBe(true);
  expect(w.mythics).toHaveLength(3);
  expect(take(w)).toBe("swaps");
  openWaiting(w);
  chooseUpgrade(w, 0);
  expect(w.mythics).toHaveLength(4);
  expect(take(w)).toBe("swaps");
});

test("with the shrine's slot still free, one adds its Mythic beside a Phoenix's successor", () => {
  const w = at(40, ["twin", "phoenix", "halo"]);
  w.queue.hold = true;
  w.godMode = false;
  hurtPlayer(w, 9999);
  expect(take(w)).toBe("adds");
  expect(take(w)).toBe("swaps");
  openWaiting(w);
  chooseUpgrade(w, 0);
  expect(w.mythics).toHaveLength(4);
});

test("with nothing to add to and nothing to swap, a shrine waits for the Phoenix's successor and costs nothing", () => {
  const w = at(5, ["phoenix"]);
  w.queue.hold = true;
  w.godMode = false;
  hurtPlayer(w, 9999);
  const s = shrine(w);
  expect(siteLabel(w, s).detail).toBe("Choose your Phoenix's successor first");
  stand(w, s);
  expect([w.mythics.length, w.player.hp, s.progress]).toStrictEqual([0, w.player.maxHp, 0]);
  openWaiting(w);
  chooseUpgrade(w, 0);
  updateSites(w);
  expect(siteLabel(w, s).detail).toBe(takes(w, s));
});

test("once every useful Mythic is owned or banished no shrine comes, and one standing goes out", () => {
  const w = at(40, ["twin", "halo", "siege"]);
  for (const id of MYTHIC_IDS) if (!w.mythics.includes(id) && id !== "volley") w.banished.add(id);
  const first = shrine(w);
  const second = shrine(w);
  stand(w, first);
  expect(w.mythics).toStrictEqual(["twin", "halo", "siege", "volley"]);
  expect(second.dead || w.sites.count === 0).toBe(true);
  openShrine(w);
  expect(w.sites.count).toBe(0);
});

test("in endless the first shrine adds too, and the many after it swap", () => {
  const w = at(70, ["twin", "halo", "siege"]);
  w.endless = { from: 600, points: 0, bosses: 0, nextBoss: 1e9 };
  expect(Array.from({ length: 6 }, () => take(w))).toStrictEqual(["adds", ...Array(5).fill("swaps")]);
});

/** Saved by the version before the fourth slot, with three Mythics and a shrine that named one of them. */
const old = (): World => restoreRun(readFileSync(new URL("fixtures/run-three-mythics.txt", import.meta.url), "utf8"))!;

test("a run saved with three slots carries on, and its shrine adds from now on", () => {
  const w = old();
  expect(w.mythics).toStrictEqual(["twin", "halo", "siege"]);
  const s = w.sites.items[0];
  expect(w.mythics).toContain(s.swap);
  // Right at once, also while the loaded run is still paused.
  expect(siteLabel(w, s).detail).toBe(adds(w));
  const { mythic } = s;
  stand(w, s);
  expect(w.mythics).toStrictEqual(["twin", "halo", "siege", mythic]);
  const copy = restoreRun(serializeRun(w))!;
  for (const run of [w, copy]) {
    for (let i = 0; i < 300; i++) {
      step(run, { x: 1, y: 0 });
      run.events.clear();
    }
  }
  expect(serializeRun(copy)).toBe(serializeRun(w));
});

test("an old run that took shrines early still gets its levels' Mythics while there is room", () => {
  const w = old();
  w.player.level = 20;
  // Its shrine hadn't named one, as its third slot was free.
  w.mythics = ["twin", "halo"];
  const s = w.sites.items[0];
  s.swap = null;
  expect(siteLabel(w, s).detail).toBe(`Costs ${shrineCost(w)} HP and a Mythic`);
  updateSites(w);
  expect(siteLabel(w, s).detail).toBe(takes(w, s));
  climb(w, 40);
  expect(w.mythics).toHaveLength(4);
});

test("Mythmaker still asks for three Mythics at once", () => {
  const w = at(30, ["twin", "halo"]);
  expect(ACHIEVEMENTS.mythmaker.done(w, undefined as never)).toBe(false);
  grantMythic(w, "siege");
  expect(shrineAdds(w)).toBe(false);
  expect(ACHIEVEMENTS.mythmaker.done(w, undefined as never)).toBe(true);
});
