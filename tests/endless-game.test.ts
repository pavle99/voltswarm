// The session around a run: paying, saving and going on. Drawing, sound and the DOM are stubbed.
/// <reference lib="dom" />
/// <reference types="vite/client" />
import { beforeEach, expect, test, vi } from "vitest";

import { uiCallbacks } from "../src/app/callbacks.ts";
import { loopFor } from "../src/app/frame.ts";
import { Game } from "../src/app/game.ts";
import type { Meter } from "../src/app/meter.ts";
import type { GameAudio } from "../src/audio/audio.ts";
import { loadHistory, loadProfile, loadRun } from "../src/profile.ts";
import type { Renderer } from "../src/render/renderer/renderer.ts";
import { parseSettings } from "../src/settings.ts";
import { spawnBoss } from "../src/sim/bosses/boss.ts";
import { BOSS_SECONDS, DT } from "../src/sim/constants.ts";
import type { UiCallbacks } from "../src/ui/types.ts";

const RUN_KEY = "voltswarm.run";
const PROFILE_KEY = "voltswarm.profile";

const { shown } = vi.hoisted(() => ({ shown: [] as string[] }));

vi.mock("../src/ui/ui.ts", () => ({
  createUi: () => new Proxy({}, { get: (_, name: string) => () => void shown.push(name) }),
}));
vi.mock("../src/ui/hud/announce.ts", () => ({
  ENDLESS_CARD: { name: "Endless", title: "" },
  arrivalCard: () => ({ name: "", title: "" }),
  rageCard: () => ({ name: "", title: "" }),
  createAnnouncer: () => ({ arrive() {}, warn() {}, clear() {}, tick() {} }),
}));
vi.mock("../src/input.ts", () => ({ createInput: () => ({ read: () => ({ x: 0, y: 0, dash: false }) }) }));

const store = new Map<string, string>();
let writes: string[] = [];

beforeEach(() => {
  store.clear();
  writes = [];
  shown.length = 0;
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      writes.push(key);
      store.set(key, value);
    },
    removeItem: (key: string) => store.delete(key),
  });
});

/** Accepts any call. */
const silent = (): unknown => new Proxy({}, { get: () => () => undefined });

/** The page as it loads: a new session over whatever is stored. */
function openPage() {
  let press!: UiCallbacks;
  const game = new Game(
    silent() as Renderer,
    silent() as GameAudio,
    parseSettings(null),
    {} as HTMLElement,
    (g) => (press = uiCallbacks(g)),
  );
  const [tick, render] = loopFor(game, silent() as Meter);
  /** One tick and the frame that shows it. */
  const frame = (dt = DT) => {
    tick();
    render(1, dt);
  };
  return { game, press, frame };
}

type Page = ReturnType<typeof openPage>;

/** Starts a run and fells its boss, up to the end screen. */
function win(page: Page): void {
  const { game, press, frame } = page;
  press.onStart("flow", []);
  const { world } = game;
  world.weapons = [];
  world.tick = Math.round((BOSS_SECONDS + 20) / DT);
  world.kills = 3000;
  spawnBoss(world);
  frame();
  game.persist();
  expect(store.has(RUN_KEY)).toBe(true);
  world.bosses[0].dead = true;
  frame();
  frame(2);
}

/** Adds something to be paid for, then loses. */
function fall(page: Page): void {
  page.game.world.kills += 9000;
  page.game.world.status = "lost";
  page.frame();
  page.frame(2);
}

test("a win is paid at once and never comes back as unfinished", () => {
  const page = openPage();
  win(page);
  expect(page.game.screen).toBe("over");
  expect(shown).toContain("showSummary");
  expect(store.has(RUN_KEY)).toBe(false);
  const paid = loadProfile();
  expect(paid.records.wins).toBe(1);
  expect(paid.charge).toBeGreaterThan(0);

  // Leaving the page and the timers write nothing on the end screen.
  writes = [];
  page.game.persist();
  page.game.autosave(60);
  page.frame(60);
  expect(writes).toStrictEqual([]);

  const again = openPage();
  expect(loadRun()).toBe(null);
  again.press.onContinue();
  again.press.onKeepGoing();
  expect(again.game.screen).toBe("start");
  expect(loadProfile()).toStrictEqual(paid);
});

test("the menu after a win doesn't bring the run back either", () => {
  const page = openPage();
  win(page);
  const paid = store.get(PROFILE_KEY);
  page.press.onMenu();
  page.press.onKeepGoing();
  expect(page.game.screen).toBe("start");
  expect(store.has(RUN_KEY)).toBe(false);
  expect(store.get(PROFILE_KEY)).toBe(paid);
});

test("going on is saved at once and pays nothing yet", () => {
  const page = openPage();
  win(page);
  const paid = store.get(PROFILE_KEY);
  page.press.onKeepGoing();
  expect(page.game.screen).toBe("run");
  expect(page.game.playing).toBe(true);
  expect(loadRun()!.endless).toStrictEqual(page.game.world.endless);
  const { endless } = page.game.world;
  const from = structuredClone(endless);
  page.press.onKeepGoing();
  expect(page.game.world.endless).toStrictEqual(from);
  page.frame();
  expect(store.get(PROFILE_KEY)).toBe(paid);
});

test("reloading, continuing and falling pays the endless part once", () => {
  const first = openPage();
  win(first);
  const afterWin = loadProfile();
  first.press.onKeepGoing();

  const page = openPage();
  page.press.onContinue();
  expect(page.game.world.endless).not.toBe(null);
  expect(page.game.screen).toBe("paused");
  page.press.onResume();
  page.game.world.time += 30;
  page.game.world.tick += 30 / DT;
  fall(page);
  expect(page.game.screen).toBe("over");
  expect(shown.at(-1)).not.toBe("showSummary");
  expect(shown).toContain("showEndless");
  expect(store.has(RUN_KEY)).toBe(false);

  const end = loadProfile();
  const { earned } = page.game.endlessResult!;
  expect(earned).toBeGreaterThan(0);
  expect(end.records.longestEndless).toBeGreaterThan(29);
  expect(end).toStrictEqual({
    ...afterWin,
    charge: afterWin.charge + earned,
    records: { ...afterWin.records, longestEndless: end.records.longestEndless },
  });

  for (let i = 0; i < 5; i++) page.frame(10);
  page.press.onKeepGoing();
  expect(page.game.screen).toBe("over");
  const reloaded = openPage();
  reloaded.press.onContinue();
  expect(reloaded.game.screen).toBe("start");
  expect(loadProfile()).toStrictEqual(end);
});

test("an endless goal is paid and shown with the endless part, and never again", () => {
  const page = openPage();
  win(page);
  const afterWin = loadProfile();
  page.press.onKeepGoing();
  page.game.world.time += 500;
  page.game.world.tick += 500 / DT;
  fall(page);
  expect(page.game.endlessResult!.achieved).toStrictEqual(["overtime"]);
  const end = loadProfile();
  expect(new Set(end.achievements)).toStrictEqual(new Set([...afterWin.achievements, "overtime"]));
  expect(end.charge).toBe(afterWin.charge + page.game.endlessResult!.earned);
  expect(end.records.wins).toBe(1);
  openPage();
  expect(loadProfile()).toStrictEqual(end);
});

test("loading a profile that already proves a goal pays it once", () => {
  store.set(PROFILE_KEY, JSON.stringify({ version: 1, charge: 10, records: { wins: 2 } }));
  openPage();
  expect(shown).toContain("setCredit");
  const credited = loadProfile();
  expect(credited.achievements).toStrictEqual(["breaker"]);
  expect(credited.charge).toBe(50);
  shown.length = 0;
  openPage();
  expect(shown).not.toContain("setCredit");
  expect(loadProfile()).toStrictEqual(credited);
});

test("Save & quit and Continue in the endless part pay nothing by themselves", () => {
  const page = openPage();
  win(page);
  page.press.onKeepGoing();
  const paid = store.get(PROFILE_KEY);
  for (let i = 0; i < 3; i++) {
    page.game.setPaused(true);
    page.press.onMenu();
    expect(page.game.screen).toBe("start");
    page.press.onContinue();
    expect(page.game.world.endless).not.toBe(null);
    page.press.onResume();
    page.frame();
  }
  expect(store.get(PROFILE_KEY)).toBe(paid);
  fall(page);
  const { earned, profile } = page.game.endlessResult!;
  expect(profile.charge).toBe((JSON.parse(paid!) as { charge: number }).charge + earned);
  expect(loadProfile()).toStrictEqual(profile);
});

test("the next run after an endless one is a normal one, paid as a run", () => {
  const page = openPage();
  win(page);
  page.press.onKeepGoing();
  fall(page);
  const { runs } = page.game.profile.records;
  expect(runs).toBe(1);
  page.press.onRestart("");
  expect(page.game.world.endless).toBe(null);
  expect(page.game.endlessResult).toBe(null);
  expect(loadRun()!.endless).toBe(null);
  shown.length = 0;
  fall(page);
  expect(page.game.result).not.toBe(null);
  expect(page.game.endlessResult).toBe(null);
  expect(shown).toContain("showSummary");
  expect(loadProfile().records.runs).toBe(2);
});

test("a finished run goes into the history, and endless adds to that entry", () => {
  const page = openPage();
  win(page);
  expect(loadHistory()).toMatchObject([{ won: true, endless: null }]);
  page.press.onKeepGoing();
  fall(page);
  expect(loadHistory()).toHaveLength(1);
  expect(loadHistory()[0].endless).not.toBeNull();
});
