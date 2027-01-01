import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "vitest";

import { isRunFile, runsDir } from "../scripts/recorder/plugin.ts";
import { recordChoices } from "../src/recorder/choices.ts";
import { RunRecorder, type Sink, type Watched } from "../src/recorder/recorder.ts";
import { VERSION } from "../src/release-notes.ts";
import { radialShot } from "../src/sim/bosses/boss-shots.ts";
import { spawnBoss } from "../src/sim/bosses/boss.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { updateShots } from "../src/sim/shots.ts";
import { step } from "../src/sim/step.ts";
import { chooseUpgrade, closeWaiting, openLevelUp, openWaiting } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import type { UiCallbacks } from "../src/ui/types.ts";

type Line = Record<string, unknown> & { e: string; t: number; file: string };

function setup(start = Date.UTC(2026, 0, 1)) {
  const lines: Line[] = [];
  let last: ReturnType<Sink["recall"]> = null;
  let clock = start;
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
    /** As if the run on record had been filed under this name. */
    keptAs: (file: string) => (last = { key: last!.key, file }),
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
  expect(of("run")[0]).toMatchObject({ seed: "rec", version: VERSION, commit: "abc123", weapon: "arc", midway: false });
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

test.each([
  ["grid", "matriarch"],
  ["rift", "sunderer"],
  ["foundry", "turbine"],
] as const)("names the boss that is there on the %s", (stage, boss) => {
  const { game, recorder, of } = setup();
  game.world = createWorld("rec", [], { ...defaultLoadout(), stage, boss: "matriarch" });
  recorder.observe(game);
  spawnBoss(game.world);
  recorder.observe(game);
  expect(of("bossArrived")).toMatchObject([{ boss }]);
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

test("notes the setting, each opening with how many were waiting, and cards closed again", () => {
  const { game, recorder, of } = setup();
  const { world } = game;
  world.queue.hold = true;
  recorder.observe(game);
  expect(of("run")[0]).toMatchObject({ holdLevels: true });
  world.pendingLevels = 2;
  openWaiting(world);
  recorder.observe(game);
  expect(of("open")).toMatchObject([{ waiting: 2 }]);
  const callbacks = recordChoices(
    { onChoose: (i) => chooseUpgrade(world, i), onLater: () => closeWaiting(world) } as UiCallbacks,
    game,
    recorder,
  );
  // Picks in a row are one opening.
  callbacks.onChoose(0);
  recorder.observe(game);
  expect(of("open")).toHaveLength(1);
  callbacks.onLater();
  recorder.observe(game);
  expect(of("later")).toMatchObject([{ waiting: 1 }]);
  world.queue.hold = false;
  recorder.observe(game);
  expect(of("holdLevels")).toMatchObject([{ on: false }]);
});

test("logs what came without a screen, and marks such a cache", () => {
  const { game, recorder, of } = setup();
  recorder.observe(game);
  game.world.given["quiet:arc:rare"] = 2;
  recorder.observe(game);
  game.world.given["cache:arc:epic"] = 1;
  game.world.given["cache:heal:common"] = 1;
  recorder.observe(game);
  recorder.observe(game);
  expect(of("amplify")).toMatchObject([{ weapon: "arc", rarity: "rare", times: 2 }]);
  expect(of("cache")).toMatchObject([
    {
      automatic: true,
      offers: [
        { kind: "amplify", id: "arc", rarity: "epic" },
        { kind: "heal", id: "heal", rarity: "common" },
      ],
    },
  ]);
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

// Built from local parts, so what is expected holds in every time zone.
test.each([
  ["in winter", new Date(2026, 11, 27, 12, 24, 37, 604), "2026-12-27", "12:24:37.604"],
  ["in summer time", new Date(2026, 6, 15, 18, 5, 9, 7), "2026-07-15", "18:05:09.007"],
  ["just after midnight", new Date(2027, 0, 1, 0, 0, 5), "2027-01-01", "00:00:05.000"],
])("names and stamps a run by the clock of the computer, %s", (_, start, day, time) => {
  const { game, recorder, of } = setup(start.getTime());
  recorder.observe(game);
  const [line] = of("run");
  const at = line.at as string;
  expect(line.file).toBe(`${day}_${time.slice(0, 8).replaceAll(":", "-")}_rec.jsonl`);
  expect(at.slice(0, -6)).toBe(`${day}T${time}`);
  expect(at.slice(-6)).toMatch(/^[+-]\d\d:\d\d$/);
  // The offset keeps it exact.
  expect(new Date(at).getTime()).toBe(start.getTime());
});

test("a run filed under an old name in UTC is carried on there", () => {
  const { game, recorder, tick, keptAs, of } = setup();
  recorder.observe(game);
  for (let i = 0; i < 30; i++) tick();
  const saved = serializeRun(game.world);
  Object.assign(game, { screen: "start", world: createWorld("menu") });
  recorder.observe(game);
  keptAs("2025-12-31_23-00-00_rec.jsonl");
  Object.assign(game, { screen: "run", world: restoreRun(saved)! });
  recorder.observe(game);
  expect(of("resume")[0].file).toBe("2025-12-31_23-00-00_rec.jsonl");
});

test("only takes plain file names, and keeps runs in the main checkout", () => {
  expect(isRunFile("2026-01-01_10-00-00_ab12.jsonl")).toBe(true);
  for (const bad of ["../x.jsonl", "a/b.jsonl", "x.json", ".jsonl", ""]) expect(isRunFile(bad)).toBe(false);
  const outside = mkdtempSync(join(tmpdir(), "runs-"));
  expect(runsDir(outside)).toBe(join(outside, "runs"));
  rmSync(outside, { recursive: true });
});
