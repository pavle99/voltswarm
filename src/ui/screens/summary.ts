/** The end of run screen. */
import { canKeepGoing } from "../../sim/meta/endless.ts";
import type { RunResult } from "../../sim/meta/meta.ts";
import { runMultiplier, runScore, scoreMultiplier } from "../../sim/meta/modifiers.ts";
import type { World } from "../../sim/types.ts";
import { WEAPON_INFO } from "../../sim/upgrades/weapon-info.ts";
import { buildList, damageSection, modifierList } from "../build.ts";
import { deathReport } from "../death.ts";
import { button, el, formatMultiplier, formatTime } from "../dom.ts";
import { icon } from "../icons.ts";
import { payout } from "../payout.ts";
import { heading, headline, scroller, section, statGrid } from "../pieces.ts";
import { runLabel } from "../threat.ts";
import type { UiCallbacks } from "../types.ts";

/** Says so when a lost run was paid at less than its picks were worth. */
function limitNote(world: World): HTMLElement[] {
  const full = scoreMultiplier(world.modifiers, world.loadout.threat, world.loadout.stage);
  if (runMultiplier(world) >= full) return [];
  const text = `Multiplier limited from ${formatMultiplier(full)}, since the run was lost.`;
  return [el("p", "vs-muted vs-hint", text)];
}

function runStats(world: World): HTMLElement {
  return statGrid([
    ["Time", formatTime(world.time)],
    ["Kills", world.kills.toLocaleString("en-US")],
    ["Level", String(world.player.level)],
    ["Multiplier", formatMultiplier(runMultiplier(world))],
  ]);
}

/** The run's seed with a button that copies it. */
function seedLine(seed: string): HTMLElement {
  const code = el("code", "", seed);
  const copyLabel = el("span", "", "Copy");
  const copy = button(
    "vs-toggle",
    () => {
      const fail = () => {
        // Clipboard refused: select the seed so it can be copied by hand.
        window.getSelection()?.selectAllChildren(code);
        copyLabel.textContent = "Press Ctrl+C";
      };
      if (!navigator.clipboard) return fail();
      navigator.clipboard.writeText(seed).then(() => {
        copyLabel.textContent = "Copied";
      }, fail);
    },
    icon("copy"),
    copyLabel,
  );
  return el("div", "vs-seed-line", "Seed ", code, copy);
}

/** The buttons that leave the run. */
export function runActions(world: World, callbacks: UiCallbacks): HTMLElement {
  const daily = world.daily !== null;
  return el(
    "div",
    "vs-row",
    button("vs-button vs-primary", () => callbacks.onRestart(""), daily ? "Retry daily" : "Play again"),
    ...(daily ? [] : [button("vs-button", () => callbacks.onRestart(world.seed), "Retry same seed")]),
    button("vs-button", () => callbacks.onMenu(), "Main menu"),
  );
}

/** The way on from a win, apart from the buttons that leave the run. */
function keepGoing(callbacks: UiCallbacks): HTMLElement {
  return el(
    "div",
    "vs-keep-going",
    button("vs-button", () => callbacks.onKeepGoing(), "Keep going"),
    el("p", "vs-muted vs-hint", "Same build, until the swarm wins. This result stays as it is."),
  );
}

// A daily's seed alone would not reproduce it: it also fixes the loadout.
function origin(world: World): HTMLElement {
  return world.daily === null ? seedLine(world.seed) : el("div", "vs-seed-line", `Daily run · ${world.daily} (UTC)`);
}

/** The build, where its damage came from and the seed. */
export function runDetails(world: World): HTMLElement[] {
  return [
    section("Build", buildList(world)),
    damageSection(world),
    ...(world.modifiers.length ? [section("Modifiers", modifierList(world.modifiers))] : []),
    origin(world),
  ];
}

const OUTCOMES = {
  won: { className: "vs-panel vs-summary vs-won", title: "Swarm broken", verdict: "You won" },
  lost: { className: "vs-panel vs-summary vs-lost", title: "Core offline", verdict: "You lost" },
};

/** The bounty is part of the Charge shown, so the line says how much of it. */
function bountyNews(world: World, { bounty }: RunResult): string[] {
  if (!bounty) return [];
  const name = WEAPON_INFO[world.loadout.weapon].name;
  return [`Bounty: first win with ${name} at this level (+${bounty.toLocaleString("en-US")})`];
}

/** `opened` has a line for the threat levels this run unlocked. */
export function summaryPanel(world: World, result: RunResult, opened: string[], callbacks: UiCallbacks): HTMLElement {
  const { stage, threat } = world.loadout;
  const outcome = OUTCOMES[world.status === "won" ? "won" : "lost"];
  return el(
    "div",
    outcome.className,
    heading("h2", outcome.title),
    el("p", "vs-muted", `${outcome.verdict} the run · ${runLabel(stage, threat)}`),
    scroller(
      ...(world.status === "lost" ? [deathReport(world)] : []),
      headline("Score", runScore(world).toLocaleString("en-US")),
      payout(result, world.cheated, [...bountyNews(world, result), ...opened]),
      runStats(world),
      ...limitNote(world),
      ...runDetails(world),
    ),
    // Outside the scrolled part: a long list of what was paid must not hide the way on.
    ...(canKeepGoing(world) ? [keepGoing(callbacks)] : []),
    runActions(world, callbacks),
  );
}
