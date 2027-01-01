// The fourth Mythic slot, which only a shrine can fill.
import { readFileSync } from "node:fs";

import { expect, test } from "vitest";

import { DT, MYTHIC_SLOTS, SHRINE_SLOT } from "../src/sim/constants.ts";
import { ACHIEVEMENTS } from "../src/sim/meta/achievements.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { openShrine, shrineCost, SITE_INFO, siteLabel, updateSites } from "../src/sim/sites.ts";
import { step } from "../src/sim/step.ts";
import type { MythicId, Site, World } from "../src/sim/types.ts";
import { grantMythic } from "../src/sim/upgrades/apply.ts";
import { MYTHIC_IDS, MYTHIC_INFO } from "../src/sim/upgrades/mythics.ts";
import { chooseUpgrade, closeWaiting, openPending, openWaiting } from "../src/sim/upgrades/upgrades.ts";
import { passivesKey } from "../src/ui/build-key.ts";
import { emptyWorld } from "./mythic-world.ts";

/** A quiet run at `level` that owns these, by slot. The Phoenix only comes up where a test asks for it. */
function at(level: number, mythics: readonly (MythicId | null)[] = []): World {
  const w = emptyWorld();
  mythics.forEach((id, slot) => id && grantMythic(w, id, slot));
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

/** Who sits where, the shrine's slot last. */
const slots = (w: World): (MythicId | null)[] => Array.from({ length: MYTHIC_SLOTS }, (_, i) => w.mythics[i] ?? null);

const adds = (w: World): string => `Costs ${shrineCost(w)} HP, adds a Mythic`;
const takes = (w: World, id: MythicId): string => `Costs ${shrineCost(w)} HP and ${MYTHIC_INFO[id].name}`;

/** Takes a shrine, which has to do what its label says and touch no slot but its own. */
function take(w: World): "adds" | "replaces" {
  const s = shrine(w);
  w.player.hp = w.player.maxHp;
  const { mythic } = s;
  const before = slots(w);
  const gone = before[SHRINE_SLOT];
  const { title, detail } = siteLabel(w, s);
  expect(title).toBe(`Shrine: ${MYTHIC_INFO[mythic!].name}`);
  expect(detail).toBe(gone ? takes(w, gone) : adds(w));
  stand(w, s);
  expect(w.sites.count).toBe(0);
  expect(slots(w)).toStrictEqual([...before.slice(0, SHRINE_SLOT), mythic]);
  return gone ? "replaces" : "adds";
}

/** Loses the Phoenix, with its successor left for later. */
function rise(w: World): void {
  w.queue.hold = true;
  w.godMode = false;
  hurtPlayer(w, 9999);
  expect(w.rebirth).toBe(true);
}

/** Opens what waits and takes the first card of each. */
function chooseAll(w: World): void {
  openWaiting(w);
  while (w.status === "levelup") chooseUpgrade(w, 0);
}

test.each([
  ["before level 12", 5, 0],
  ["between levels 12 and 24", 18, 1],
  ["between levels 24 and 36", 30, 2],
  ["after level 36", 40, 3],
])("a shrine %s fills the fourth slot, and the levels the three on the left", (_, level, brought) => {
  const w = at(1);
  climb(w, level);
  const chosen = slots(w).slice(0, brought);
  expect(slots(w)).toStrictEqual([...chosen, ...Array(MYTHIC_SLOTS - brought).fill(null)]);
  expect(chosen).not.toContain(null);
  expect([take(w), take(w), take(w)]).toStrictEqual(["adds", "replaces", "replaces"]);
  const fromShrine = w.mythics[SHRINE_SLOT];
  climb(w, 60);
  // What was chosen at a level stays where it is, and the levels still to come bring theirs.
  expect(slots(w).slice(0, brought)).toStrictEqual(chosen);
  expect(w.mythics[SHRINE_SLOT]).toBe(fromShrine);
  expect(new Set(slots(w)).size).toBe(4);
  expect(slots(w)).not.toContain(null);
  expect(take(w)).toBe("replaces");
});

test("two early shrines leave the first three slots empty, and the HUD's key tells each step", () => {
  const w = at(5);
  const keys = [passivesKey(w)];
  const note = (): number => keys.push(passivesKey(w));
  take(w);
  note();
  take(w);
  note();
  expect(slots(w).slice(0, SHRINE_SLOT)).toStrictEqual([null, null, null]);
  climb(w, 12);
  note();
  expect(w.mythics[0]).not.toBeNull();
  expect(slots(w).slice(1, SHRINE_SLOT)).toStrictEqual([null, null]);
  expect(new Set(keys).size).toBe(4);
});

test("the same Mythic in another slot is another key", () => {
  const places = [0, 1, 2, 3].map((slot) => {
    const w = at(5);
    grantMythic(w, "twin", slot);
    return passivesKey(w);
  });
  expect(new Set(places).size).toBe(4);
});

test("levels put off still fill their own slots after the shrines", () => {
  const w = at(1);
  w.queue.hold = true;
  w.player.level = 40;
  w.pendingLevels = 39;
  expect(take(w)).toBe("adds");
  openWaiting(w);
  while (w.offers[0].kind !== "mythic") chooseUpgrade(w, 0);
  closeWaiting(w);
  expect(take(w)).toBe("replaces");
  const fromShrine = w.mythics[SHRINE_SLOT];
  chooseAll(w);
  expect(slots(w)).not.toContain(null);
  expect(w.mythics[SHRINE_SLOT]).toBe(fromShrine);
});

test("the label of a shrine already there follows what would happen", () => {
  const w = at(30, ["twin", "halo"]);
  const first = shrine(w);
  const second = shrine(w);
  expect([siteLabel(w, first).detail, siteLabel(w, second).detail]).toStrictEqual([adds(w), adds(w)]);
  const { mythic } = first;
  stand(w, first);
  w.player.hp = w.player.maxHp;
  expect(siteLabel(w, second).detail).toBe(takes(w, mythic!));
  // A level's own Mythic leaves it as it is.
  climb(w, 36);
  updateSites(w);
  expect(siteLabel(w, second).detail).toBe(takes(w, mythic!));
});

test.each([0, 1, 2])("a Phoenix in slot %i leaves it to its successor, and shrines keep to theirs", (slot) => {
  const owned: MythicId[] = ["twin", "halo", "siege", "chain"];
  owned[slot] = "phoenix";
  const w = at(40, owned);
  rise(w);
  const left = owned.map((id) => (id === "phoenix" ? null : id));
  expect(slots(w)).toStrictEqual(left);
  expect(take(w)).toBe("replaces");
  const copy = restoreRun(serializeRun(w))!;
  const fromShrine = w.mythics[SHRINE_SLOT];
  for (const run of [w, copy]) {
    chooseAll(run);
    const next = run.mythics[slot];
    expect(next).not.toBeNull();
    expect(slots(run)).toStrictEqual(owned.map((id, i) => (i === slot ? next : i === SHRINE_SLOT ? fromShrine : id)));
  }
  expect(slots(copy)).toStrictEqual(slots(w));
});

test("the shrine's own Phoenix leaves the slot to its successor, and a shrine waits for it and costs nothing", () => {
  const w = at(18, ["twin", null, null, "phoenix"]);
  rise(w);
  expect(slots(w)).toStrictEqual(["twin", null, null, null]);
  const s = shrine(w);
  expect(siteLabel(w, s).detail).toBe("Choose your Phoenix's successor first");
  stand(w, s);
  expect([slots(w), w.player.hp, s.progress]).toStrictEqual([["twin", null, null, null], w.player.maxHp, 0]);
  chooseAll(w);
  const next = w.mythics[SHRINE_SLOT]!;
  expect(slots(w)).toStrictEqual(["twin", null, null, next]);
  updateSites(w);
  expect(siteLabel(w, s).detail).toBe(takes(w, next));
  // The next level's Mythic goes beside the first, as if nothing had happened.
  climb(w, 24);
  chooseAll(w);
  expect(w.mythics[1]).not.toBeNull();
  expect([w.mythics[0], w.mythics[3]]).toStrictEqual(["twin", next]);
});

test("a level's choice put off before the Phoenix rose goes into the level's slot", () => {
  const w = at(23, ["phoenix"]);
  w.queue.hold = true;
  w.player.level = 24;
  w.pendingLevels = 1;
  openWaiting(w);
  const [card] = w.offers;
  expect(card.kind).toBe("mythic");
  closeWaiting(w);
  rise(w);
  openWaiting(w);
  chooseUpgrade(w, 0);
  expect(slots(w)).toStrictEqual([null, card.id, null, null]);
  while (w.status === "levelup") chooseUpgrade(w, 0);
  expect(w.mythics[0]).not.toBeNull();
  expect(slots(w).slice(1)).toStrictEqual([card.id, null, null]);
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

test("in endless the first shrine adds too, and the many after it replace that one", () => {
  const w = at(70, ["twin", "halo", "siege"]);
  w.endless = { from: 600, points: 0, bosses: 0, nextBoss: 1e9 };
  expect(Array.from({ length: 6 }, () => take(w))).toStrictEqual(["adds", ...Array(5).fill("replaces")]);
});

/** Saved by the version before the fourth slot, with three Mythics and a shrine that named one of them. */
const SAVED = readFileSync(new URL("fixtures/run-three-mythics.txt", import.meta.url), "utf8");

/** That run as if it had been saved at this level with these Mythics, still without slots. */
function old(level = 38, mythics: readonly MythicId[] = ["twin", "halo", "siege"], more: Partial<World> = {}): World {
  const data = JSON.parse(SAVED) as { plain: World };
  data.plain = { ...data.plain, mythics: [...mythics], ...more, player: { ...data.plain.player, level } };
  return restoreRun(JSON.stringify(data))!;
}

test("a run saved with three slots carries on, and its shrine adds from now on", () => {
  const w = restoreRun(SAVED)!;
  const s = w.sites.items[0];
  expect(slots(w)).toStrictEqual(["twin", "halo", "siege", null]);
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

test.each<[string, number, MythicId[], (MythicId | null)[], number]>([
  ["four: the last is the shrine's", 40, ["twin", "halo", "siege", "chain"], ["twin", "halo", "siege", "chain"], 4],
  ["as many as its levels brought", 24, ["twin", "halo"], ["twin", "halo", null, null], 3],
  ["one before level 12", 5, ["twin"], [null, null, null, "twin"], 4],
  ["one more than its levels brought", 24, ["twin", "halo", "siege"], ["twin", "halo", null, "siege"], 4],
  [
    "from two early shrines, when they still took the levels' slots",
    20,
    ["twin", "halo", "siege"],
    ["twin", "halo", null, "siege"],
    4,
  ],
  ["none", 5, [], [null, null, null, null], 3],
])("an old run with %s", (_, level, mythics, expected, after) => {
  const w = old(level, mythics);
  expect(slots(w)).toStrictEqual(expected);
  w.banished.add("phoenix");
  climb(w, 60);
  expect(slots(w).filter((id) => id !== null)).toHaveLength(after);
  for (const id of mythics) expect(w.mythics).toContain(id);
});

test("an old run with level-ups still waiting counts only the levels it has been paid for", () => {
  const w = old(25, ["twin", "halo"], { pendingLevels: 5 });
  expect(slots(w)).toStrictEqual(["twin", null, null, "halo"]);
});

test.each<[string, number, MythicId[], (MythicId | null)[], number]>([
  ["a level's slot", 24, ["twin"], ["twin", null, null, null], 1],
  ["a level's slot beside a shrine's Mythic", 24, ["twin", "halo"], ["twin", null, null, "halo"], 1],
  ["a level's slot with all the others full", 40, ["twin", "halo", "siege"], ["twin", "halo", null, "siege"], 2],
  ["the shrine's slot", 5, [], [null, null, null, null], SHRINE_SLOT],
])("an old run saved while its Phoenix's successor was due gets it in %s", (_, level, mythics, expected, slot) => {
  const w = old(level, mythics, { rebirth: true, phoenixSpent: true });
  expect(slots(w)).toStrictEqual(expected);
  openPending(w);
  chooseUpgrade(w, 0);
  const next = w.mythics[slot];
  expect(next).not.toBeNull();
  expect(slots(w)).toStrictEqual(expected.map((id, i) => (i === slot ? next : id)));
});

test("Mythmaker still asks for three Mythics at once, in any slots", () => {
  const w = at(30, ["twin", null, null, "halo"]);
  expect(ACHIEVEMENTS.mythmaker.done(w, undefined as never)).toBe(false);
  grantMythic(w, "siege", 1);
  expect(ACHIEVEMENTS.mythmaker.done(w, undefined as never)).toBe(true);
});
