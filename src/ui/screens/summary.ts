/** The end of run screen. */
import { canKeepGoing } from "../../sim/meta/endless.ts";
import type { RunResult } from "../../sim/meta/meta.ts";
import { runScore, scoreMultiplier } from "../../sim/meta/modifiers.ts";
import type { World } from "../../sim/types.ts";
import { buildList, damageList, modifierList } from "../build.ts";
import { button, el, formatMultiplier, formatTime } from "../dom.ts";
import { icon } from "../icons.ts";
import { lettering } from "../lettering.ts";
import { payout } from "../meta.ts";
import { heading, section } from "../pieces.ts";
import { runLabel } from "../threat.ts";
import type { UiCallbacks } from "../types.ts";

function runStats(world: World): HTMLElement {
  const stats = el("dl", "vs-stats");
  for (const [name, value] of [
    ["Time", formatTime(world.time)],
    ["Kills", world.kills.toLocaleString("en-US")],
    ["Level", String(world.player.level)],
    ["Multiplier", formatMultiplier(scoreMultiplier(world.modifiers, world.loadout.threat))],
  ] as const) {
    stats.append(el("div", "", el("dt", "", name), el("dd", "", value)));
  }
  return stats;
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

function actions(world: World, callbacks: UiCallbacks): HTMLElement {
  const daily = world.daily !== null;
  return el(
    "div",
    "vs-row",
    ...(canKeepGoing(world) ? [button("vs-button", () => callbacks.onKeepGoing(), "Keep going")] : []),
    button("vs-button vs-primary", () => callbacks.onRestart(""), daily ? "Retry daily" : "Play again"),
    ...(daily ? [] : [button("vs-button", () => callbacks.onRestart(world.seed), "Retry same seed")]),
    button("vs-button", () => callbacks.onMenu(), "Main menu"),
  );
}

// A daily's seed alone would not reproduce it: it also fixes the loadout.
function origin(world: World): HTMLElement {
  return world.daily === null ? seedLine(world.seed) : el("div", "vs-seed-line", `Daily run · ${world.daily} (UTC)`);
}

const OUTCOMES = {
  won: { className: "vs-panel vs-summary vs-won", title: "Swarm broken", verdict: "You won" },
  lost: { className: "vs-panel vs-summary vs-lost", title: "Core offline", verdict: "You lost" },
};

/** `opened` is the threat level this run unlocked, or 0. */
export function summaryPanel(world: World, result: RunResult, opened: number, callbacks: UiCallbacks): HTMLElement {
  const { stage, threat } = world.loadout;
  const outcome = OUTCOMES[world.status === "won" ? "won" : "lost"];
  const stats = runStats(world);
  const seed = origin(world);

  const score = el("div", "vs-score", el("span", "", "Score"));
  score.append(lettering(runScore(world).toLocaleString("en-US")));

  return el(
    "div",
    outcome.className,
    heading("h2", outcome.title),
    el("p", "vs-muted", `${outcome.verdict} the run · ${runLabel(stage, threat)}`),
    score,
    payout(result, world.cheated, opened),
    stats,
    section("Build", buildList(world)),
    section("Damage dealt", damageList(world)),
    ...(world.modifiers.length ? [section("Modifiers", modifierList(world.modifiers))] : []),
    seed,
    actions(world, callbacks),
  );
}
