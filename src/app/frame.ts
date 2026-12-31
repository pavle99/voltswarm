/** What happens on every tick and every frame. */
import { bossFight } from "../feel.ts";
import { BOSS_SECONDS } from "../sim/constants.ts";
import { step } from "../sim/step.ts";
import type { Game } from "./game.ts";
import type { Meter } from "./meter.ts";

/** Lets the death or victory effects play before the summary covers them. */
const SUMMARY_DELAY = 1;

function update(game: Game, meter: Meter): void {
  // Read even when frozen, so a dash pressed just before a pause doesn't fire after it.
  const controls = game.input.read();
  if (!game.playing) return;
  controls.hold = game.settings.holdLevels;
  controls.pick = game.settings.pickLevels;
  const t0 = performance.now();
  const fighting = bossFight(game.world);
  const lastHit = game.world.hits.at(-1);
  step(game.world, controls);
  meter.sim(performance.now() - t0);
  const hurt = game.beats.health.low(game.world, lastHit);
  if (hurt || (!fighting && bossFight(game.world))) game.slowDown();
}

function drawScene(game: Game, alpha: number, frameDt: number): void {
  const { world, renderer, beats } = game;
  renderer.showRun(game.screen !== "start");
  // A hit stop holds the picture: no sim time passed, and effects don't age.
  // A frozen world must not be interpolated, or it jitters between two ticks.
  renderer.draw(world, game.playing ? alpha : 1, beats.hitStop.active ? 0 : frameDt);
}

function present(game: Game, alpha: number, frameDt: number): void {
  const { world, audio, beats, ui, renderer } = game;
  const shownDt = game.screen === "paused" ? 0 : frameDt;
  drawScene(game, alpha, shownDt);
  audio.handle(world.events);
  beats.play(world, game.screen === "run", shownDt);
  beats.announcer.tick(shownDt);
  world.events.clear();
  // A message must not run out behind a pause or a choice, so its clock stands still there.
  if (game.screen !== "start") ui.updateHud(world, game.playing ? frameDt : 0, renderer.shipOffset);
}

function duringRun(game: Game, frameDt: number): void {
  const { world } = game;
  game.audio.setIntensity(world.bossSpawned ? 1 : world.time / BOSS_SECONDS);
  game.openScreens(frameDt);
}

function awaitSummary(game: Game, frameDt: number): void {
  game.overFor += frameDt;
  if (game.overFor < SUMMARY_DELAY) return;
  game.summaryShown = true;
  if (game.endlessResult) game.ui.showEndless(game.world, game.endlessResult);
  else game.ui.showSummary(game.world, game.result!);
}

function advance(game: Game, frameDt: number): void {
  if (game.screen === "run") duringRun(game, frameDt);
  else if (game.screen === "over" && !game.summaryShown) awaitSummary(game, frameDt);
}

function render(game: Game, meter: Meter, alpha: number, frameDt: number): void {
  const t0 = performance.now();
  present(game, alpha, frameDt);
  // CPU time only: the GPU finishes the frame later.
  meter.draw(performance.now() - t0);
  advance(game, frameDt);
  game.autosave(frameDt);
  meter.frame(frameDt, game.world, game.renderer, game.ui);
}

/** How fast sim time runs against real time. */
function timeScale(game: Game): number {
  if (game.beats.hitStop.active) return 0;
  return game.screen === "run" ? game.world.rules.timeScale * game.speed : 1;
}

/** The three callbacks of the main loop. */
export const loopFor = (game: Game, meter: Meter) =>
  [
    () => update(game, meter),
    (alpha: number, frameDt: number) => render(game, meter, alpha, frameDt),
    () => timeScale(game),
  ] as const;
