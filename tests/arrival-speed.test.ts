// The game drops to 1x when the Reaver or a boss arrives, or a hit leaves the player low. Drawing, sound and the DOM are stubbed.
/// <reference lib="dom" />
/// <reference types="vite/client" />
import { beforeEach, expect, test, vi } from "vitest";

import { uiCallbacks } from "../src/app/callbacks.ts";
import { loopFor } from "../src/app/frame.ts";
import { Game } from "../src/app/game.ts";
import type { Meter } from "../src/app/meter.ts";
import type { GameAudio } from "../src/audio/audio.ts";
import { loadSettings } from "../src/profile.ts";
import { type Sink, RunRecorder } from "../src/recorder/recorder.ts";
import type { Renderer } from "../src/render/renderer/renderer.ts";
import { BOSS_SECONDS, DT } from "../src/sim/constants.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import type { World } from "../src/sim/types.ts";
import type { UiCallbacks } from "../src/ui/types.ts";

/** What the HUD's button was told, in order. */
const { button } = vi.hoisted(() => ({ button: [] as [number, boolean][] }));

vi.mock("../src/ui/ui.ts", () => ({
  createUi: () =>
    new Proxy(
      {},
      {
        get: (_, name: string) =>
          name === "setSpeed" ? (speed: number, dropped: boolean) => button.push([speed, dropped]) : () => undefined,
      },
    ),
}));
vi.mock("../src/ui/hud/announce.ts", () => ({
  ENDLESS_CARD: { name: "", title: "" },
  REAVER_CARD: { name: "", title: "" },
  arrivalCard: () => ({ name: "", title: "" }),
  rageCard: () => ({ name: "", title: "" }),
  createAnnouncer: () => ({ arrive() {}, warn() {}, clear() {}, tick() {} }),
}));
vi.mock("../src/input.ts", () => ({ createInput: () => ({ read: () => ({ x: 0, y: 0, dash: false }) }) }));

beforeEach(() => {
  const store = new Map<string, string>();
  button.length = 0;
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
});

const silent = (): unknown => new Proxy({}, { get: () => () => undefined });

/** The page as it loads, over whatever is stored. */
function openPage() {
  let press!: UiCallbacks;
  const game = new Game(
    silent() as Renderer,
    silent() as GameAudio,
    loadSettings(),
    {} as HTMLElement,
    (g) => (press = uiCallbacks(g)),
  );
  const [tick, render, scale] = loopFor(game, silent() as Meter);
  const frame = (dt = DT): void => {
    tick();
    render(1, dt);
  };
  return { game, press, tick, frame, scale };
}

type Page = ReturnType<typeof openPage>;

function start(speed: number): Page {
  const page = openPage();
  page.game.setSpeed(speed);
  page.press.onStart("arrival", []);
  page.game.world.weapons = [];
  return page;
}

const jumpTo = (world: World, seconds: number): void => {
  world.tick = Math.round(seconds / DT);
  world.time = world.tick * DT;
};

/** The next tick brings the Reaver in. */
function reaverDue({ miniBoss, tick }: World): void {
  miniBoss.status = "warned";
  miniBoss.due = tick;
}

const bossDue = (world: World): void => jumpTo(world, BOSS_SECONDS);

/** Fells the boss and goes on, to one tick before the next one. */
function onToEndless({ game, press, frame }: Page): void {
  game.world.bosses[0].dead = true;
  frame();
  frame(2);
  press.onKeepGoing();
  jumpTo(game.world, game.world.endless!.nextBoss);
}

test.each([
  ["the Reaver", reaverDue],
  ["the boss", bossDue],
])("%s arriving drops the speed to 1x in that very tick", (_, due) => {
  const { game, tick, scale } = start(5);
  tick();
  expect(game.speed).toBe(5);
  due(game.world);
  tick();
  expect(game.speed).toBe(1);
  expect(scale()).toBe(1);
  expect(button.at(-1)).toStrictEqual([1, true]);
});

test("every endless boss drops it again, and nothing in between does", () => {
  const page = start(5);
  const { game, frame } = page;
  bossDue(game.world);
  frame();
  onToEndless(page);
  // Still 1x after the fight, until the player changes it.
  expect(game.speed).toBe(1);
  for (const bosses of [0, 1]) {
    expect(game.world.endless!.bosses).toBe(bosses);
    game.setSpeed(5);
    frame();
    expect(game.world.bosses).toHaveLength(1);
    expect(game.speed).toBe(1);
    game.setSpeed(3);
    game.world.bosses[0].dead = true;
    frame();
    frame();
    expect(game.speed).toBe(3);
    jumpTo(game.world, game.world.endless!.nextBoss);
  }
});

test("the player can speed up at once and is then left alone", () => {
  const { game, press, frame } = start(5);
  reaverDue(game.world);
  frame();
  press.onCycleSpeed();
  expect(game.speed).toBe(2);
  expect(button.at(-1)).toStrictEqual([2, false]);
  for (let i = 0; i < 60; i++) frame();
  expect(game.world.miniBoss.status).toBe("here");
  expect(game.speed).toBe(2);
});

test("the drop leaves the chosen speed saved, for the next run and the next visit", () => {
  const { game, press, frame } = start(5);
  bossDue(game.world);
  frame();
  press.onVolume("music", 0.5);
  expect(loadSettings().speed).toBe(5);
  press.onRestart("next");
  expect(game.speed).toBe(5);
  expect(button.at(-1)).toStrictEqual([5, false]);
  bossDue(game.world);
  frame();
  press.onMenu();
  expect(game.speed).toBe(5);
  expect(openPage().game.speed).toBe(5);
});

test("a run continued in the middle of a fight starts at 1x without a fuss, and any other at the chosen speed", () => {
  const first = start(5);
  first.frame();
  first.game.persist();
  const calm = openPage();
  calm.press.onContinue();
  expect(calm.game.speed).toBe(5);
  reaverDue(calm.game.world);
  calm.press.onResume();
  calm.frame();
  calm.game.persist();

  const { game, press, frame } = openPage();
  press.onContinue();
  expect(game.world.miniBoss.status).toBe("here");
  expect(game.speed).toBe(1);
  expect(button.at(-1)).toStrictEqual([1, false]);
  expect(loadSettings().speed).toBe(5);
  press.onResume();
  game.setSpeed(5);
  frame();
  expect(game.speed).toBe(5);
});

test("at 1x an arrival changes nothing", () => {
  const { game, frame } = start(1);
  button.length = 0;
  bossDue(game.world);
  frame();
  expect(game.world.bosses).toHaveLength(1);
  expect(game.speed).toBe(1);
  expect(button).toStrictEqual([]);
});

/** A drifter on top of a player with `hp` left, so the next tick hurts. */
function touched(world: World, hp: number): void {
  const { player } = world;
  player.hp = hp;
  player.invuln = 0;
  addEnemy(world, "drifter", player.x, player.y, 1);
}

const half = (world: World): number => Math.ceil(world.player.maxHp / 2);

test("a hit that leaves the player under half health drops the speed in that very tick, once", () => {
  const { game, tick, scale } = start(5);
  touched(game.world, half(game.world));
  tick();
  expect(game.speed).toBe(1);
  expect(scale()).toBe(1);
  expect(button.at(-1)).toStrictEqual([1, true]);
  expect(loadSettings().speed).toBe(5);
  game.setSpeed(5);
  touched(game.world, game.world.player.hp);
  tick();
  expect(game.speed).toBe(5);
});

test("a hit taken at 1x changes nothing, and speeding up afterwards is left alone", () => {
  const { game, tick } = start(1);
  button.length = 0;
  touched(game.world, half(game.world));
  tick();
  expect(button).toStrictEqual([]);
  game.setSpeed(5);
  touched(game.world, game.world.player.hp);
  tick();
  expect(game.speed).toBe(5);
});

test("continuing a run on low health keeps the chosen speed", () => {
  const first = start(5);
  first.frame();
  first.game.world.player.hp = 10;
  first.game.persist();
  const { game, press, frame } = openPage();
  press.onContinue();
  press.onResume();
  frame();
  expect(game.speed).toBe(5);
});

test("the recorder's samples show the drop from the arrival on", () => {
  const { game, tick } = start(5);
  const samples: Record<string, unknown>[] = [];
  const sink: Sink = {
    write(_, text) {
      const line = JSON.parse(text) as Record<string, unknown>;
      if (line.e === "sample") samples.push(line);
    },
    recall: () => null,
    remember() {},
  };
  const recorder = new RunRecorder(sink, "test");
  recorder.observe(game);
  expect(samples.at(-1)).toMatchObject({ speed: 5 });
  bossDue(game.world);
  tick();
  recorder.observe(game);
  expect(samples.at(-1)).toMatchObject({ speed: 1, boss: expect.anything() });
});
