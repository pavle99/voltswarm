/** The end of the endless part of a won run. */
import type { EndlessResult } from "../../sim/meta/endless.ts";
import type { World } from "../../sim/types.ts";
import { deathReport } from "../death.ts";
import { el, formatTime } from "../dom.ts";
import { achievementNews, payoutBox } from "../payout.ts";
import { heading, headline, scroller, statGrid } from "../pieces.ts";
import { runLabel } from "../threat.ts";
import type { UiCallbacks } from "../types.ts";
import { runActions, runDetails } from "./summary.ts";

/** What the endless part paid. The win before it was settled on its own. */
function endlessPayout({ earned, record, achieved, profile }: EndlessResult, cheated: boolean): HTMLElement[] {
  if (cheated) {
    const text = "Debug tools used: endless earns no Charge or records. The win keeps the result it got.";
    return [el("p", "vs-muted", text)];
  }
  return [
    payoutBox(earned, profile.charge, [
      ...achievementNews(achieved),
      ...(record ? ["New record: longest endless"] : []),
    ]),
    el("p", "vs-muted vs-hint", "Your win was already counted and paid. This is for what came after it."),
  ];
}

export function endlessPanel(world: World, result: EndlessResult, callbacks: UiCallbacks): HTMLElement {
  const { stage, threat } = world.loadout;
  return el(
    "div",
    "vs-panel vs-summary vs-won",
    heading("h2", "Endless over"),
    el("p", "vs-muted", `Your win stands · ${runLabel(stage, threat)}`),
    scroller(
      deathReport(world),
      headline("Survived past the boss", formatTime(result.seconds)),
      ...endlessPayout(result, world.cheated),
      statGrid([
        ["Extra score", result.score.toLocaleString("en-US")],
        ["More bosses", String(result.bosses)],
        ["Level", String(world.player.level)],
        ["Longest", formatTime(result.profile.records.longestEndless)],
      ]),
      ...runDetails(world),
    ),
    runActions(world, callbacks),
  );
}
