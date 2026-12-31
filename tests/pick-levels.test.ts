// The setting that takes level-ups by itself in endless.
import { expect, test } from "vitest";

import { gainXp } from "../src/sim/loot/gems.ts";
import { keepGoing } from "../src/sim/meta/endless.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { MOD_IDS } from "../src/sim/mods/info.ts";
import { createRng } from "../src/sim/rng.ts";
import { step } from "../src/sim/step.ts";
import type { Offer, World } from "../src/sim/types.ts";
import { pickCard } from "../src/sim/upgrades/auto-pick.ts";
import { closeWaiting, openWaiting, waitingCount } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import { AmplifyTally } from "../src/ui/hud/amplify-tally.ts";
import { finished } from "./build-world.ts";

interface Setting {
  pick?: boolean;
  hold?: boolean;
}

/** A run at a level with no Mythic in sight, which nothing can end. */
function run(endless: boolean, build: World = createWorld("pick")): World {
  Object.assign(build, { godMode: true, pendingLevels: 0 });
  build.player.level = 60;
  if (!endless) return build;
  build.status = "won";
  expect(keepGoing(build)).toBe(true);
  return build;
}

const tick = (world: World, { pick = true, hold = false }: Setting = {}): void =>
  step(world, { x: 0, y: 0, pick, hold });
const levelUp = (world: World): void => gainXp(world, world.player.xpToNext - world.player.xp);

/** One level and the tick after it. */
function play(world: World, setting?: Setting): World {
  levelUp(world);
  tick(world, setting);
  return world;
}

const card = (kind: Offer["kind"], id: Offer["id"], rarity: Offer["rarity"], times?: number): Offer => ({
  kind,
  id,
  rarity,
  times,
  name: id,
  description: "",
  level: 1,
  maxLevel: 1,
  isNew: false,
});

function picksOf(offers: Offer[]): Set<string> {
  const rng = createRng("cards");
  return new Set(Array.from({ length: 200 }, () => pickCard(offers, rng).id));
}

test("the rarest card is taken, at random between equals", () => {
  const offers = [card("weapon", "arc", "common"), card("weapon", "orbit", "epic"), card("passive", "magnet", "epic")];
  expect(picksOf(offers)).toStrictEqual(new Set(["orbit", "magnet"]));
});

test("beside stat cards, which have no rarity to speak of, every card comes up", () => {
  const offers = [card("amplify", "arc", "legendary", 4), card("boon", "overclock" as Offer["id"], "common")];
  expect(picksOf(offers)).toStrictEqual(new Set(["arc", "overclock"]));
});

test("with the setting off a level-up opens as usual", () => {
  const world = play(run(true), { pick: false });
  expect(world.status).toBe("levelup");
  expect(world.picked.total).toBe(0);
  expect(world.rng.picks.state).toBe(createWorld("pick").rng.picks.state);
});

test("before the win the setting changes nothing", () => {
  const world = play(run(false));
  expect(world.status).toBe("levelup");
  expect(world.picked.total).toBe(0);
});

test("in endless a level-up takes a card and the game goes on", () => {
  const world = play(run(true));
  expect(world.status).toBe("playing");
  expect(world.pendingLevels).toBe(0);
  expect(world.picked.total).toBe(1);
  const [{ offers, pick, level }] = world.picked.last;
  expect(offers).toContain(pick);
  expect(level).toBe(61);
});

test("the same seed takes the same cards", () => {
  const taken = (): string[] => {
    const world = run(true);
    for (let i = 0; i < 8; i++) play(world);
    return world.picked.last.map((p) => p.pick.id);
  };
  expect(taken()).toStrictEqual(taken());
});

test("the choice of three is taken too", () => {
  const world = run(true, finished("pick"));
  // Its weapons would otherwise be owed a mod on the way.
  for (const id of MOD_IDS) world.banished.add(id);
  for (let i = 0; i < 9; i++) play(world);
  expect(world.status).toBe("playing");
  expect(world.picked.last.length).toBeGreaterThan(0);
  expect(world.picked.last.every((p) => p.offers.some((o) => o.kind === "boon" || o.kind === "extra"))).toBe(true);
});

test("weapon mods still open, and the levels behind them are taken after the choice", () => {
  const world = run(true);
  world.pendingMods = 1;
  world.loadout.mods = ["fork", "leech", "shatter"] as World["loadout"]["mods"];
  play(world);
  expect(world.status).toBe("levelup");
  expect(world.offers.every((o) => o.kind === "mod")).toBe(true);
  expect(world.picked.total).toBe(0);
});

test("a Mythic level still opens", () => {
  const world = run(true);
  world.player.level = 35;
  play(world);
  expect(world.status).toBe("levelup");
  expect(world.offers[0].kind).toBe("mythic");
  expect(world.picked.total).toBe(0);
});

test("with level-ups opened by the player, normal ones are taken and only mods and Mythics wait", () => {
  const world = run(true);
  world.pendingMods = 1;
  world.loadout.mods = ["fork", "leech", "shatter"] as World["loadout"]["mods"];
  play(world, { hold: true });
  expect(world.status).toBe("playing");
  expect(world.picked.total).toBe(1);
  expect(waitingCount(world)).toBe(world.pendingMods);
  expect(world.pendingMods).toBe(1);

  // A closed choice of mods stays as it was, and the levels behind it are taken all the same.
  openWaiting(world);
  const mods = world.offers;
  closeWaiting(world);
  play(world, { hold: true });
  expect(world.picked.total).toBe(2);
  expect(world.offers).toStrictEqual(mods);
  expect(waitingCount(world)).toBe(1);
});

test("with level-ups opened by the player, a waiting Mythic is left alone", () => {
  const world = run(true);
  world.player.level = 35;
  play(world, { hold: true });
  expect(world.status).toBe("playing");
  expect(world.pendingLevels).toBe(1);
  expect(world.picked.total).toBe(0);
});

test("level-ups already waiting are taken when the setting is switched on", () => {
  const world = run(true);
  for (let i = 0; i < 3; i++) play(world, { pick: false, hold: true });
  expect(world.pendingLevels).toBe(3);
  tick(world, { hold: true });
  expect(world.pendingLevels).toBe(0);
  expect(world.picked.total).toBe(3);

  play(world, { pick: false });
  expect(world.status).toBe("levelup");
});

test("level-ups waiting when endless begins are taken, a closed one among them", () => {
  const world = run(false);
  for (let i = 0; i < 2; i++) play(world, { hold: true });
  openWaiting(world);
  closeWaiting(world);
  world.status = "won";
  expect(keepGoing(world)).toBe(true);
  tick(world, { hold: true });
  expect(world.status).toBe("playing");
  expect(waitingCount(world)).toBe(0);
  expect(world.picked.total).toBe(2);
});

test("the note hears of every pick", () => {
  const world = run(true);
  const tally = new AmplifyTally();
  tally.update(world, 0);
  for (let i = 0; i < 4; i++) play(world);
  expect(tally.update(world, 0)).toBe(true);
  expect([...tally.gains.values()].reduce((sum, g) => sum + g.times, 0)).toBe(4);
});

test("a run saved in 0.16.0 still loads, with the setting off", () => {
  const data = JSON.parse(serializeRun(run(true))) as {
    plain: { picked?: unknown; queue: { pick?: boolean } };
    rng: number[];
  };
  delete data.plain.picked;
  delete data.plain.queue.pick;
  data.rng.pop();
  const back = restoreRun(JSON.stringify(data))!;
  expect(back.queue.pick).toBe(false);
  expect(back.picked).toStrictEqual({ total: 0, last: [] });
  expect(play(back).status).toBe("playing");
});
