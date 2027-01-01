/**
 * The real game, frame loop and choice screens on a stand-in DOM, for tests that use the screens as a
 * player does. Such a test mocks three modules with what is in choice-stand-ins.ts: vi.mock only works in the test itself.
 */
/// <reference lib="dom" />
/// <reference types="vite/client" />
import { beforeEach, vi } from "vitest";

import { uiCallbacks } from "../src/app/callbacks.ts";
import { loopFor } from "../src/app/frame.ts";
import { Game } from "../src/app/game.ts";
import type { Meter } from "../src/app/meter.ts";
import type { GameAudio } from "../src/audio/audio.ts";
import type { Renderer } from "../src/render/renderer/renderer.ts";
import { parseSettings } from "../src/settings.ts";
import { DT } from "../src/sim/constants.ts";
import type { World } from "../src/sim/types.ts";
import { openPending } from "../src/sim/upgrades/upgrades.ts";
import { ui } from "./choice-stand-ins.ts";
import { fakeDocument, FakeNode } from "./fake-dom.ts";

/** Milliseconds, as the page reads them. */
export const clock = { now: 0 };

beforeEach(() => {
  const store = new Map<string, string>();
  clock.now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => clock.now);
  vi.stubGlobal("document", fakeDocument);
  vi.stubGlobal("HTMLButtonElement", FakeNode);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
});

export const silent = (): unknown => new Proxy({}, { get: () => () => undefined });

export const newGame = () =>
  new Game(silent() as Renderer, silent() as GameAudio, parseSettings(null), {} as HTMLElement, uiCallbacks);

/** The choice on screen and the hands of a player. */
function controls(game: Game) {
  const [tick, render] = loopFor(game, silent() as Meter);
  /** One tick and the frame that shows it, then long enough for the screen to take input. */
  const frame = (): void => {
    tick();
    render(1, DT);
    clock.now += 1000;
  };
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
  /** A key press with whatever has the focus, and the frame after it. */
  const press = (code: string): void => {
    const target = FakeNode.focused;
    const event = { code, repeat: false, target, preventDefault() {} } as unknown as KeyboardEvent;
    if (ui.choices.cardKeys(event)) return frame();
    if (ui.mode() === "chest") ui.choices.chestKey(event);
    else ui.choices.levelUpKey(event);
    // What the browser does with Enter on a button.
    if (code === "Enter") target?.click();
    frame();
  };
  return { game, world: game.world, cards, names, tool, left, click, press };
}

/** A run with the choice that `owe` sets up on screen. */
export function openChoice(owe: (world: World) => void, seed = "banish") {
  const game = newGame();
  game.startRun(seed);
  const { world } = game;
  Object.assign(world, { banishes: 4, rerolls: 1 });
  owe(world);
  // With level-ups waiting, `owe` opens them itself.
  if (world.status === "playing") openPending(world);
  return controls(game);
}

/** The page loaded again, and the saved run continued at the choice it was left on. */
export function reload() {
  const game = newGame();
  game.continueRun();
  return controls(game);
}
