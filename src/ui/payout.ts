/** What a run paid: the Charge earned and the good news that came with it. */
import { type AchievementId, ACHIEVEMENTS } from "../sim/meta/achievements.ts";
import { type RunResult, UNLOCKS } from "../sim/meta/meta.ts";
import { MOD_INFO } from "../sim/mods/info.ts";
import { el } from "./dom.ts";
import { number } from "./meta.ts";

/** Charge earned, what there is to spend, and lines of good news. */
export function payoutBox(earned: number, charge: number, news: string[]): HTMLElement {
  const box = el(
    "div",
    "vs-payout",
    el("b", "", `+${number(earned)} Charge`),
    el("span", "vs-muted", `${number(charge)} to spend`),
  );
  if (news.length) box.append(el("ul", "vs-news", ...news.map((text) => el("li", "", text))));
  return box;
}

/** A line for each goal just reached. */
export const achievementNews = (ids: readonly AchievementId[]): string[] =>
  ids.flatMap((id) => {
    const { name, reward, opens } = ACHIEVEMENTS[id];
    const line = `Achievement: ${name} (+${reward})`;
    return opens ? [line, `New weapon mod: ${MOD_INFO[opens].name}`] : [line];
  });

/** Charge earned, unlocks, achievements and records, for the run summary. */
export function payout(result: RunResult, cheated: boolean, threatOpened: string[]): HTMLElement {
  if (cheated) return el("p", "vs-muted", "Debug tools used: this run earns no Charge or records.");
  const news = [
    ...threatOpened,
    ...result.unlocked.map((id) => `Unlocked: ${UNLOCKS[id].name}`),
    ...achievementNews(result.achieved),
    ...result.records.map(
      (key) =>
        ({
          bestScore: "New best score",
          fastestBoss: "Fastest boss kill",
          topMultiplier: "Highest multiplier won",
          dailyBest: "New daily best",
        })[key],
    ),
  ];
  return payoutBox(result.earned, result.profile.charge, news);
}
