/** Turns many runs into the few numbers worth comparing. */
import { tallyLine } from "./elite-tally.ts";
import { lifetimeLines } from "./lifetimes.ts";
import type { RunReport } from "./run.ts";

const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const median = (values: number[]): number => {
  const sorted = values.toSorted((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const percent = (part: number, whole: number): string => `${Math.round((100 * part) / Math.max(whole, 1))}%`;

/** When the early deaths came and how long the won boss fights took, where there were any. */
function timingLines(runs: readonly RunReport[]): string[] {
  const lines: string[] = [];
  const early = runs.filter((r) => r.outcome === "died").map((r) => r.time);
  if (early.length > 0)
    lines.push(`Deaths before the boss: median ${clock(median(early))}, earliest ${clock(Math.min(...early))}`);

  const fights = runs.filter((r) => r.outcome === "won").map((r) => r.time - r.bossAt);
  if (fights.length > 0)
    lines.push(`Boss fights won: median ${median(fights).toFixed(1)}s, fastest ${Math.min(...fights).toFixed(1)}s`);
  return lines;
}

/** What each form did a second in endless, averaged over the runs that ended with it. */
function weaponLine(played: readonly NonNullable<RunReport["endless"]>[]): string {
  const forms = new Map<string, { rate: number; share: number; runs: number }>();
  for (const { seconds, damage } of played)
    for (const { form, damage: dealt, share } of damage) {
      const f = forms.get(form) ?? { rate: 0, share: 0, runs: 0 };
      f.rate += dealt / Math.max(seconds, 1);
      f.share += share;
      f.runs++;
      forms.set(form, f);
    }
  const rows = [...forms]
    .toSorted((a, b) => b[1].runs - a[1].runs)
    .map(([form, f]) => `${form} ${Math.round(f.rate / f.runs)} (${percent(f.share, f.runs)}, ${f.runs} runs)`);
  return `Endless damage a second by weapon, and share of all: ${rows.join(", ")}`;
}

function endlessLines(runs: readonly RunReport[]): string[] {
  const played = runs.flatMap((r) => (r.endless ? [r.endless] : []));
  if (played.length === 0) return [];
  const seconds = played.map((e) => e.seconds);
  const total = seconds.reduce((a, b) => a + b, 0);
  const levels = played.reduce((sum, e) => sum + e.levels, 0);
  return [
    `Endless, ${played.length} runs: median ${clock(median(seconds))}, shortest ${clock(Math.min(...seconds))}, longest ${clock(Math.max(...seconds))}, ${((60 * levels) / total).toFixed(1)} levels a minute`,
    ...lifetimeLines(
      played.map((e) => e.lives),
      total / 60,
    ),
    weaponLine(played),
  ];
}

/** How many runs got the Mythic only a shrine brings, and when. */
function mythicLine(runs: readonly RunReport[]): string {
  const came = runs.flatMap((r) => r.fourthAt ?? []);
  const when =
    came.length > 0 ? `, the fourth came at ${clock(median(came))} (median), earliest ${clock(Math.min(...came))}` : "";
  return `Four Mythics at the end: ${percent(runs.filter((r) => r.mythics > 3).length, runs.length)}${when}`;
}

function damageLine(runs: readonly RunReport[]): string {
  const damage = new Map<string, number>();
  for (const r of runs)
    for (const [source, value] of Object.entries(r.damage)) damage.set(source, (damage.get(source) ?? 0) + value);
  const total = [...damage.values()].reduce((a, b) => a + b, 0);
  return `Damage: ${[...damage]
    .toSorted((a, b) => b[1] - a[1])
    .map(([source, value]) => `${source} ${percent(value, total)}`)
    .join(", ")}`;
}

function formLines(runs: readonly RunReport[]): string[] {
  const forms = new Map<string, { taken: number; won: number }>();
  for (const r of runs)
    for (const form of r.forms) {
      const f = forms.get(form) ?? { taken: 0, won: 0 };
      f.taken++;
      if (r.outcome === "won") f.won++;
      forms.set(form, f);
    }
  if (forms.size === 0) return [];
  const rows = [...forms]
    .toSorted((a, b) => b[1].taken - a[1].taken)
    .map(([form, f]) => `  ${form.padEnd(12)} in ${f.taken} runs, ${percent(f.won, f.taken)} won`);
  return ["Evolutions, among the runs that got that far:", ...rows];
}

function healthLine(runs: readonly RunReport[]): string {
  const mean = runs.reduce((sum, r) => sum + r.health, 0) / Math.max(1, runs.length);
  return `Average health ${(100 * mean).toFixed(1)}%, counting 0 after a death`;
}

export function summarize(runs: readonly RunReport[]): string {
  const n = runs.length;
  const count = (outcome: RunReport["outcome"]) => runs.filter((r) => r.outcome === outcome).length;
  const lines = [
    `Won ${percent(count("won"), n)} of ${n} runs`,
    healthLine(runs),
    `Lost: ${count("died")} died before the boss, ${count("boss")} died to it, ${count("timeout")} ran out of time`,
    `Median: ended ${clock(median(runs.map((r) => r.time)))}, level ${median(runs.map((r) => r.level))}, ${Math.round(median(runs.map((r) => r.kills)))} kills`,
    ...timingLines(runs),
    ...endlessLines(runs),
    mythicLine(runs),
    damageLine(runs),
    tallyLine(runs.map((r) => r.elites)),
    ...formLines(runs),
  ];

  for (const failed of runs.filter((r) => r.error).slice(0, 3))
    lines.push(`CRASH seed ${failed.seed}: ${failed.error}`);
  return lines.join("\n");
}
