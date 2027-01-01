// The choice screens as a player uses them: the real game, frame loop and screen, on a stand-in DOM.
/// <reference lib="dom" />
/// <reference types="vite/client" />
import { beforeEach, expect, test, vi } from "vitest";

import { uiCallbacks } from "../src/app/callbacks.ts";
import { loopFor } from "../src/app/frame.ts";
import { Game } from "../src/app/game.ts";
import type { Meter } from "../src/app/meter.ts";
import type { GameAudio } from "../src/audio/audio.ts";
import { startLoop } from "../src/loop.ts";
import type { Renderer } from "../src/render/renderer/renderer.ts";
import { parseSettings } from "../src/settings.ts";
import { DT } from "../src/sim/constants.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import type { WeaponId, World } from "../src/sim/types.ts";
import { PASSIVE_INFO } from "../src/sim/upgrades/passive-info.ts";
import { openPending, openWaiting, waitingCount } from "../src/sim/upgrades/upgrades.ts";
import { WEAPON_INFO } from "../src/sim/upgrades/weapon-info.ts";
import { type AmplifyTally, NOTE_SECONDS } from "../src/ui/hud/amplify-tally.ts";
import type { createChoices } from "../src/ui/screens/choice.ts";
import { finished } from "./build-world.ts";
import { fakeDocument, FakeNode } from "./fake-dom.ts";

const { ui } = vi.hoisted(() => ({
  ui: {} as {
    overlay: FakeNode;
    mode: () => string;
    choices: ReturnType<typeof createChoices>;
    tally: AmplifyTally;
  },
}));

vi.mock("../src/ui/ui.ts", async () => {
  const { createScreen } = await import("../src/ui/screen.ts");
  const { createChoices: create } = await import("../src/ui/screens/choice.ts");
  const { AmplifyTally: Tally } = await import("../src/ui/hud/amplify-tally.ts");
  return {
    createUi: (_: unknown, callbacks: Parameters<typeof create>[1]) => {
      const screen = createScreen({} as HTMLElement, () => undefined);
      let world: World | null = null;
      const choices = create(screen, callbacks, () => world, 0);
      Object.assign(ui, { overlay: screen.overlay, mode: screen.mode, choices, tally: new Tally() });
      const real: Record<string, unknown> = {
        showLevelUp: choices.showLevelUp,
        showChest: choices.showChest,
        hide: () => screen.close(),
        updateHud: (next: World, dt: number) => {
          world = next;
          ui.tally.update(next, dt);
        },
      };
      return new Proxy(real, { get: (target, name: string) => target[name] ?? (() => undefined) });
    },
  };
});
vi.mock("../src/ui/hud/announce.ts", () => ({
  ENDLESS_CARD: { name: "", title: "" },
  arrivalCard: () => ({ name: "", title: "" }),
  rageCard: () => ({ name: "", title: "" }),
  createAnnouncer: () => ({ arrive() {}, warn() {}, clear() {}, tick() {} }),
}));
vi.mock("../src/input.ts", () => ({ createInput: () => ({ read: () => ({ x: 0, y: 0, dash: false }) }) }));

let now = 0;

beforeEach(() => {
  const store = new Map<string, string>();
  now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("document", fakeDocument);
  vi.stubGlobal("HTMLButtonElement", FakeNode);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
});

const silent = (): unknown => new Proxy({}, { get: () => () => undefined });

const newGame = () =>
  new Game(silent() as Renderer, silent() as GameAudio, parseSettings(null), {} as HTMLElement, uiCallbacks);

/** A run with the choice that `owe` sets up on screen. */
function openChoice(owe: (world: World) => void, seed = "banish") {
  const game = newGame();
  const [tick, render] = loopFor(game, silent() as Meter);
  /** One tick and the frame that shows it, then long enough for the screen to take input. */
  const frame = (): void => {
    tick();
    render(1, DT);
    now += 1000;
  };
  game.startRun(seed);
  const { world } = game;
  Object.assign(world, { banishes: 4, rerolls: 1 });
  owe(world);
  // With level-ups waiting, `owe` opens them itself.
  if (world.status === "playing") openPending(world);
  // A Phoenix's blast has the screen to itself first.
  while (ui.mode() === "none") frame();

  const cards = (): FakeNode[] => ui.overlay.querySelectorAll(".vs-card");
  const names = (): string[] => cards().map((c) => c.querySelector(".vs-card-name")!.textContent);
  const tool = (name: string): FakeNode => ui.overlay.querySelector(`.vs-tool-${name}`)!;
  const left = (name: string): number => Number(tool(name).querySelector("b")!.textContent);
  /** A mouse click, and the frame after it. */
  const click = (node: FakeNode): void => {
    node.click();
    frame();
  };
  const press = (code: string): void => {
    const event = { code, repeat: false, target: null, preventDefault() {} } as unknown as KeyboardEvent;
    if (!ui.choices.cardKeys(event)) ui.choices.levelUpKey(event);
    frame();
  };
  return { game, world, cards, names, tool, left, click, press };
}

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

test("endless upgrades: reroll works, banish and lock are switched off", () => {
  const { game, world, cards, names, tool, left, click, press } = openChoice((w) => {
    const { weapons, passives } = finished();
    Object.assign(w, { weapons, passives, pendingLevels: 1 });
    w.endless = { from: 0, points: 0, bosses: 0, nextBoss: 1e9 };
    w.boons.quiet = 2;
  });
  expect(cards()).toHaveLength(3);
  expect([tool("reroll").disabled, tool("banish").disabled, tool("lock").disabled]).toStrictEqual([false, true, true]);
  const before = names();
  press("KeyB");
  press("KeyC");
  press("KeyR");
  expect(left("reroll")).toBe(0);
  expect(left("banish")).toBe(4);
  names().forEach((name, i) => expect(name).not.toBe(before[i]));
  click(cards()[1]);
  expect(Object.values(world.boons.taken)).toStrictEqual([1]);
  expect(ui.mode()).toBe("none");
  expect(game.playing).toBe(true);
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
      now += 1000 / 60;
      next(now);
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
