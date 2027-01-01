// The choice screens as a player uses them: the real game, frame loop and screen, on a stand-in DOM.
/// <reference lib="dom" />
/// <reference types="vite/client" />
import { expect, test, vi } from "vitest";

import { loopFor } from "../src/app/frame.ts";
import type { Meter } from "../src/app/meter.ts";
import { startLoop } from "../src/loop.ts";
import { DT } from "../src/sim/constants.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import type { WeaponId, World } from "../src/sim/types.ts";
import { BOON_IDS } from "../src/sim/upgrades/boon-info.ts";
import { PASSIVE_INFO } from "../src/sim/upgrades/passive-info.ts";
import { openWaiting, waitingCount } from "../src/sim/upgrades/upgrades.ts";
import { WEAPON_INFO } from "../src/sim/upgrades/weapon-info.ts";
import { NOTE_SECONDS } from "../src/ui/hud/amplify-tally.ts";
import { finished } from "./build-world.ts";
import { clock, newGame, openChoice, silent } from "./choice-screen.ts";
import { ui } from "./choice-stand-ins.ts";
import type { FakeNode } from "./fake-dom.ts";

vi.mock("../src/ui/ui.ts", async () => (await import("./choice-stand-ins.ts")).uiModule);
vi.mock("../src/ui/hud/announce.ts", async () => (await import("./choice-stand-ins.ts")).announceModule);
vi.mock("../src/input.ts", async () => (await import("./choice-stand-ins.ts")).inputModule);

const levelUp = (world: World): void => {
  world.pendingLevels = 1;
};
const mythics = (world: World): void => {
  world.player.level = 12;
  world.pendingLevels = 1;
};
const phoenix = (world: World): void => {
  world.rebirth = true;
};
const mods = (world: World): void => {
  world.weapons.push({ id: "orbit", level: 2, boost: 1, timer: 0 }, { id: "mines", level: 1, boost: 1, timer: 0 });
  world.pendingMods = 1;
};

const CHOICES = [
  ["level-up cards", levelUp],
  ["Mythics", mythics],
  ["a Phoenix Core's successor", phoenix],
  ["weapon mods", mods],
] as const;

test.each(CHOICES)("%s: a banished card is replaced at once, and the screen still works", (_, owe) => {
  const { game, world, cards, names, tool, left, click } = openChoice(owe);
  const before = cards();
  const gone = names()[1];
  click(tool("banish"));
  click(cards()[1]);

  expect(left("banish")).toBe(3);
  expect(tool("banish").getAttribute("aria-pressed")).toBe("false");
  expect(cards()).toHaveLength(3);
  expect(names()).not.toContain(gone);
  // The other two don't move.
  expect([cards()[0], cards()[2]]).toStrictEqual([before[0], before[2]]);
  expect(cards()[1]).not.toBe(before[1]);

  click(cards()[1]);
  expect(world.status).toBe("playing");
  expect(ui.mode()).toBe("none");
  expect(game.playing).toBe(true);
});

test.each(CHOICES)("%s: banish works several times running by keyboard", (_, owe) => {
  const { world, names, left, press } = openChoice(owe);
  for (const [count, digit] of [1, 2, 3].entries()) {
    const gone = names()[digit - 1];
    press("KeyB");
    press(`Digit${digit}`);
    expect(left("banish")).toBe(3 - count);
    expect(names()).not.toContain(gone);
  }
  press("Digit1");
  expect(world.status).toBe("playing");
  expect(ui.mode()).toBe("none");
});

test.each(CHOICES)("%s: reroll deals new cards that can be banished and taken", (_, owe) => {
  const { world, names, tool, left, click, cards } = openChoice(owe);
  const before = names();
  click(tool("reroll"));
  expect(left("reroll")).toBe(0);
  expect(names()).not.toStrictEqual(before);
  click(tool("banish"));
  click(cards()[0]);
  expect(left("banish")).toBe(3);
  click(cards()[0]);
  expect(world.status).toBe("playing");
});

test("lock keeps a card, and it can be banished with the rest still usable", () => {
  const { world, cards, tool, left, click } = openChoice(levelUp);
  const locks = world.locks;
  click(tool("lock"));
  click(cards()[0]);
  expect(left("lock")).toBe(locks - 1);
  expect(cards()[0].classList.contains("vs-locked")).toBe(true);
  click(tool("banish"));
  click(cards()[0]);
  expect(left("banish")).toBe(3);
  expect(cards()[0].classList.contains("vs-locked")).toBe(false);
  click(cards()[0]);
  expect(world.status).toBe("playing");
});

test("banishing the last mod closes the screen and the run goes on", () => {
  const { game, world, cards, tool, click } = openChoice((w) => {
    w.loadout = { ...defaultLoadout(), mods: ["cull"] };
    w.pendingMods = 1;
  });
  expect(cards()).toHaveLength(1);
  click(tool("banish"));
  click(cards()[0]);
  expect(world.status).toBe("playing");
  expect(ui.mode()).toBe("none");
  expect(game.playing).toBe(true);
});

const overdrive = (w: World): void => {
  const { weapons, passives } = finished();
  Object.assign(w, { weapons, passives, pendingLevels: 1, banishes: 1, rerolls: 1, locks: 1 });
  w.endless = { from: 0, points: 0, bosses: 0, nextBoss: 1e9 };
};
const spent = (button: FakeNode): boolean => !button.querySelector(".vs-spent-note")!.hidden;

test("Overdrive: lock, banish and reroll work, and each button says when it is used up", () => {
  const { game, world, cards, names, tool, left, click, press } = openChoice(overdrive);
  const before = names();
  const tools = ["reroll", "banish", "lock"];
  expect(tools.map((t) => tool(t).disabled || spent(tool(t)))).toStrictEqual([false, false, false]);
  press("KeyC");
  press("Digit1");
  expect([left("lock"), world.offers[0].locked]).toStrictEqual([0, "new"]);
  // The locked card can still be released, so the button is not done yet.
  expect([tool("lock").disabled, spent(tool("lock"))]).toStrictEqual([false, false]);
  press("KeyB");
  click(cards()[2]);
  expect(left("banish")).toBe(0);
  expect([tool("banish").disabled, spent(tool("banish"))]).toStrictEqual([true, true]);
  expect(names().slice(0, 2)).toStrictEqual(before.slice(0, 2));
  expect(names()[2]).not.toBe(before[2]);
  press("KeyR");
  expect([left("reroll"), spent(tool("reroll")), names()[0]]).toStrictEqual([0, true, before[0]]);
  click(cards()[1]);
  expect([ui.mode(), game.playing]).toStrictEqual(["none", true]);
  expect(world.boons.kept).toMatchObject([{ locked: "held", slot: 0 }]);
});

test("a tool with charges but nothing to use them on is off, and not used up", () => {
  const { tool } = openChoice((w) => {
    overdrive(w);
    // One weapon is all there is.
    w.weapons.length = 1;
    for (const id of [
      ...Object.keys(WEAPON_INFO).filter((other) => other !== w.weapons[0].id),
      ...Object.keys(PASSIVE_INFO),
    ])
      w.banished.add(id as WeaponId);
    for (const id of BOON_IDS) w.banished.add(id);
  });
  expect([tool("banish").disabled, spent(tool("banish"))]).toStrictEqual([true, false]);
});

test("R on a Repair card does nothing, and the card can still be taken", () => {
  // Everything banished: there is nothing left to deal.
  const { world, cards, press } = openChoice((w) => {
    for (const id of [...Object.keys(WEAPON_INFO), ...Object.keys(PASSIVE_INFO)]) w.banished.add(id as WeaponId);
    w.pendingLevels = 1;
  });
  expect(cards()).toHaveLength(1);
  press("KeyR");
  press("Digit1");
  expect(world.status).toBe("playing");
});

/** Three level-ups that waited, opened by the player. */
function openHeld() {
  const screen = openChoice((w) => {
    w.queue.hold = true;
    w.pendingLevels = 3;
    openWaiting(w);
  });
  screen.game.settings.holdLevels = true;
  const note = (): string => ui.overlay.querySelector(".vs-left")!.textContent;
  const later = (): FakeNode => ui.overlay.querySelector(".vs-later")!;
  return { ...screen, note, later };
}

test("level-ups the player opened say how many are left, and follow one another", () => {
  const { game, world, cards, note, click } = openHeld();
  for (const left of [3, 2, 1]) {
    expect(note()).toBe(`${left} left to choose`);
    click(cards()[0]);
  }
  expect(world.status).toBe("playing");
  expect(ui.mode()).toBe("none");
  expect(game.playing).toBe(true);
});

test("Later keeps the cards, the lock and the banish for the next opening", () => {
  const { game, world, cards, names, tool, left, later, click } = openHeld();
  click(tool("banish"));
  click(cards()[1]);
  click(tool("lock"));
  click(cards()[0]);
  const kept = names();
  const locks = world.locks;
  click(later());
  expect(ui.mode()).toBe("none");
  expect(game.playing).toBe(true);
  expect(waitingCount(world)).toBe(3);

  openWaiting(world);
  while (ui.mode() === "none") game.openScreens(DT);
  expect(names()).toStrictEqual(kept);
  expect(cards()[0].classList.contains("vs-locked")).toBe(true);
  expect([left("banish"), world.locks]).toStrictEqual([3, locks]);
});

test("Escape leaves Banish first, and only then the screen, without pausing the run", () => {
  const { game, world, tool, click, press } = openHeld();
  click(tool("banish"));
  press("Escape");
  expect(tool("banish").getAttribute("aria-pressed")).toBe("false");
  expect(ui.mode()).toBe("levelup");
  press("Escape");
  expect(ui.mode()).toBe("none");
  expect(world.status).toBe("playing");
  expect(game.screen).toBe("run");
});

test("with the setting off there is no Later, no count and Escape keeps the cards up", () => {
  const { press } = openChoice(levelUp);
  press("Escape");
  expect(ui.mode()).toBe("levelup");
  expect(ui.overlay.querySelector(".vs-later")).toBeNull();
  expect(ui.overlay.querySelector(".vs-left")).toBeNull();
});

/** A run driven by the real main loop at 60 frames a second. */
function play(speed: number) {
  let next: FrameRequestCallback = () => undefined;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => (next = callback));
  const game = newGame();
  game.startRun("note");
  game.speed = speed;
  // No level-up or death gets in the way.
  Object.assign(game.world.player, { xpToNext: 1e9, hp: 1e9 });
  startLoop(...loopFor(game, silent() as Meter));
  /** Lets this many real seconds pass. */
  const pass = (seconds: number): void => {
    for (let i = Math.round(seconds * 60); i > 0; i--) {
      clock.now += 1000 / 60;
      next(clock.now);
    }
  };
  pass(0.1);
  return { game, world: game.world, pass };
}

test.each([1, 5])("at %ix the note on an automatic Amplify stays its real seconds", (speed) => {
  const { world, pass } = play(speed);
  const from = world.time;
  world.given["quiet:arc:common"] = 1;
  pass(NOTE_SECONDS - 0.1);
  expect(world.time - from).toBeCloseTo((NOTE_SECONDS - 0.1) * speed, 0);
  expect([...ui.tally.gains.keys()]).toStrictEqual(["arc"]);
  pass(0.2);
  expect(ui.tally.gains.size).toBe(0);
});

test("the note waits behind a pause", () => {
  const { game, world, pass } = play(5);
  world.given["quiet:arc:common"] = 1;
  pass(1);
  game.setPaused(true);
  expect(game.playing).toBe(false);
  pass(10);
  expect(ui.tally.gains.size).toBe(1);
  game.setPaused(false);
  pass(1.4);
  expect(ui.tally.gains.size).toBe(1);
  pass(0.2);
  expect(ui.tally.gains.size).toBe(0);
});
