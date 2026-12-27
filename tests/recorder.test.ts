import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "vitest";

import { isRunFile, runsDir } from "../scripts/recorder/plugin.ts";
import { recordChoices } from "../src/recorder/choices.ts";
import { RunRecorder, type Sink, type Watched } from "../src/recorder/recorder.ts";
import { radialShot } from "../src/sim/bosses/boss-shots.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { updateShots } from "../src/sim/shots.ts";
import { step } from "../src/sim/step.ts";
import { chooseUpgrade, openLevelUp } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import type { UiCallbacks } from "../src/ui/types.ts";

type Line = Record<string, unknown> & { e: string; t: number; file: string };

function setup() {
  const lines: Line[] = [];
  let last: ReturnType<Sink["recall"]> = null;
  let clock = Date.UTC(2026, 0, 1);
  const sink: Sink = {
    write: (file, line) => lines.push({ file, ...(JSON.parse(line) as Omit<Line, "file">) } as Line),
    recall: () => last,
    remember: (key, file) => (last = { key, file }),
  };
  const recorder = new RunRecorder(sink, "abc123", () => clock);
  const game: Watched = { screen: "run", world: createWorld("rec"), speed: 1 };
  return {
    lines,
    recorder,
    game,
    wait: (seconds: number) => (clock += seconds * 1000),
    /** One tick as the main loop would run it, with a frame after it. */
    tick: () => {
      step(game.world, { x: 0, y: 0, dash: false });
      recorder.observe(game);
      game.world.events.clear();
      recorder.cleared();
    },
    of: (e: string) => lines.filter((line) => line.e === e),
  };
}

test("starts a run with its header and samples once a second", () => {
  const { game, recorder, tick, of } = setup();
  recorder.observe(game);
  for (let i = 0; i < 150; i++) tick();
  expect(of("run")[0]).toMatchObject({ seed: "rec", commit: "abc123", weapon: "arc", midway: false });
  expect(of("sample").map((s) => Math.floor(s.t))).toEqual([0, 1, 2]);
  expect(of("sample")[0]).toMatchObject({ hp: game.world.player.maxHp, level: 1, speed: 1 });
});

test("says what did the damage, and how the run ended", () => {
  const { game, recorder, of } = setup();
  recorder.observe(game);
  hurtPlayer(game.world, 10, "floor");
  recorder.observe(game);
  recorder.observe(game);
  game.world.player.invuln = 0;
  hurtPlayer(game.world, 9999, "boss contact");
  recorder.observe(game);
  expect(of("hurt").map((h) => h.source)).toEqual(["floor", "boss contact"]);
  expect(of("end")[0]).toMatchObject({ outcome: "lost", lastHurt: "boss contact", hp: 0 });
});

test("notes lost health even if its event was dropped", () => {
  const { game, recorder, of } = setup();
  recorder.observe(game);
  game.world.player.hp -= 5;
  recorder.observe(game);
  expect(of("hurt")[0]).toMatchObject({ source: "unknown", damage: 5 });
});

test("names who fired the shot that hit", () => {
  const { game, recorder, of } = setup();
  const { world } = game;
  recorder.observe(game);
  radialShot(world, world.player.x, world.player.y, 0, 0, 0, 14, 1, "boss shot");
  updateShots(world);
  recorder.observe(game);
  expect(of("hurt")).toMatchObject([{ source: "boss shot" }]);
});

test("times pauses", () => {
  const { game, recorder, wait, of } = setup();
  recorder.observe(game);
  game.screen = "paused";
  recorder.observe(game);
  wait(42);
  game.screen = "run";
  recorder.observe(game);
  expect(of("pause")).toMatchObject([{ seconds: 42 }]);
});

test("records what was offered, what was picked and how long it took", () => {
  const { game, recorder, wait, of } = setup();
  recorder.observe(game);
  game.world.pendingLevels = 1;
  openLevelUp(game.world);
  recorder.observe(game);
  const offered = game.world.offers.map((o) => o.id);
  wait(3);
  const inner = { onChoose: (index: number) => chooseUpgrade(game.world, index) } as unknown as UiCallbacks;
  recordChoices(inner, game, recorder).onChoose(1);
  const [line] = of("levelup");
  expect(line).toMatchObject({ pick: offered[1], seconds: 3 });
  expect((line.offers as { id: string }[]).map((o) => o.id)).toEqual(offered);
});

test("a saved run that is continued stays in its file, and another run gets its own", () => {
  const { game, recorder, tick, wait, lines, of } = setup();
  recorder.observe(game);
  for (let i = 0; i < 90; i++) tick();
  const saved = serializeRun(game.world);
  const menu = createWorld("menu");
  Object.assign(game, { screen: "start", world: menu });
  recorder.observe(game);
  wait(60);
  Object.assign(game, { screen: "run", world: restoreRun(saved)! });
  recorder.observe(game);
  expect(of("quit")).toHaveLength(1);
  expect(of("resume")[0].t).toBeCloseTo(1.5);
  expect(new Set(lines.map((l) => l.file)).size).toBe(1);

  Object.assign(game, { world: createWorld("rec") });
  wait(60);
  recorder.observe(game);
  expect(of("run")).toHaveLength(2);
  expect(new Set(lines.map((l) => l.file)).size).toBe(2);
});

test("only takes plain file names, and keeps runs in the main checkout", () => {
  expect(isRunFile("2026-01-01_10-00-00_ab12.jsonl")).toBe(true);
  for (const bad of ["../x.jsonl", "a/b.jsonl", "x.json", ".jsonl", ""]) expect(isRunFile(bad)).toBe(false);
  const outside = mkdtempSync(join(tmpdir(), "runs-"));
  expect(runsDir(outside)).toBe(join(outside, "runs"));
  rmSync(outside, { recursive: true });
});
