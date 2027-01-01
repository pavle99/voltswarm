/** Saves what each seed came to, and says what a change did to the same seeds. */
import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

import type { RunReport } from "./run.ts";

/** What is kept of one run. */
export type Played = Pick<RunReport, "seed" | "outcome" | "time" | "kills" | "level" | "health" | "damage"> & {
  endless?: { seconds: number; levels: number };
};

/** The command line options the runs were played with. */
export type Options = Record<string, string | boolean | undefined>;

export interface Saved {
  options: Options;
  runs: Played[];
}

export function recordOf({ seed, outcome, time, kills, level, health, damage, endless }: RunReport): Played {
  const played: Played = { seed, outcome, time, kills, level, health, damage };
  if (endless) played.endless = { seconds: endless.seconds, levels: endless.levels };
  return played;
}

export function saveResults(path: string, saved: Saved): void {
  writeFileSync(path, `${JSON.stringify(saved)}\n`);
}

export function loadResults(path: string): Saved {
  const saved = JSON.parse(readFileSync(path, "utf8")) as Partial<Saved>;
  if (!saved.options || !Array.isArray(saved.runs)) throw new Error(`${path} was not written by --save`);
  return saved as Saved;
}

/** Runs are compared pair by pair, so both sides must have played the same seeds. */
export function checkSeeds(saved: Saved, seeds: readonly string[]): void {
  if (saved.runs.length !== seeds.length)
    throw new Error(`--against: the saved file has ${saved.runs.length} runs, this asks for ${seeds.length}`);
  const at = seeds.findIndex((seed, i) => saved.runs[i].seed !== seed);
  if (at >= 0) throw new Error(`--against: the saved file has seed "${saved.runs[at].seed}", this has "${seeds[at]}"`);
}

const shown = (value: string | boolean | undefined): string =>
  value === undefined || value === "" ? "(none)" : String(value);

function changedOptions(before: Options, after: Options): string {
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const changed = names
    .filter((name) => before[name] !== after[name])
    .map((name) => `${name} ${shown(before[name])} -> ${shown(after[name])}`);
  return changed.length > 0 ? `options that differ: ${changed.join(", ")}` : "same options";
}

/** One measure over pairs of runs: where it was, where it is, and how sure the difference is. */
interface Measure {
  name: string;
  pairs: [number, number][];
  show: (value: number) => string;
  /** The unit of a difference. */
  unit: string;
}

const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

const signed = (value: number): string => `${value < 0 ? "-" : "+"}${Math.abs(value).toFixed(1)}`;

/** More of each measure means an easier game. The margin is that of a 95% interval. */
function line({ name, pairs, show, unit }: Measure): string {
  const label = `  ${name.padEnd(16)}`;
  if (pairs.length < 2) return `${label}too few pairs to say`;
  const differences = pairs.map(([before, after]) => after - before);
  const difference = mean(differences);
  const variance = differences.reduce((sum, d) => sum + (d - difference) ** 2, 0) / (pairs.length - 1);
  const margin = 1.96 * Math.sqrt(variance / pairs.length);
  let verdict = "no clear difference";
  if (Math.abs(difference) > margin) verdict = difference > 0 ? "clearly easier" : "clearly harder";
  const averages = `${show(mean(pairs.map(([b]) => b)))} -> ${show(mean(pairs.map(([, a]) => a)))}`;
  return `${label}${averages.padEnd(18)}${signed(difference)}${unit} ± ${margin.toFixed(1)}  ${verdict}`;
}

const pointsMeasure = (name: string, pairs: [number, number][]): Measure => ({
  name,
  pairs,
  show: (v) => `${v.toFixed(1)}%`,
  unit: " points",
});

function measures({ runs: before }: Saved, { runs: after }: Saved): Measure[] {
  const pairs = (of: (r: Played) => number): [number, number][] => before.map((b, i) => [of(b), of(after[i])]);
  const list = [
    pointsMeasure(
      "wins",
      pairs((r) => (r.outcome === "won" ? 100 : 0)),
    ),
    pointsMeasure(
      "average health",
      pairs((r) => 100 * r.health),
    ),
  ];
  // Endless only where both sides got there: a run that was lost before has no time in it.
  const both = before.flatMap((b, i): [number, number][] => {
    const a = after[i];
    return b.endless && a.endless ? [[b.endless.seconds, a.endless.seconds]] : [];
  });
  if (both.length > 0) list.push({ name: "endless time", pairs: both, show: (v) => `${v.toFixed(0)}s`, unit: "s" });
  return list;
}

/** `name` is what the saved side is called. The seeds must have been checked. */
export function compare(before: Saved, after: Saved, name: string): string {
  checkSeeds(
    before,
    after.runs.map((r) => r.seed),
  );
  const options = changedOptions(before.options, after.options);
  const n = after.runs.length;
  if (isDeepStrictEqual(before.runs, after.runs)) return `Against ${name}: identical in all ${n} runs (${options})`;
  const changed = after.runs.filter((run, i) => !isDeepStrictEqual(before.runs[i], run)).length;
  const list = measures(before, after);
  const both = list.find((m) => m.name === "endless time")?.pairs.length;
  return [
    `Against ${name}: ${changed} of ${n} runs came out differently, ${options}`,
    ...list.map(line),
    ...(both === undefined ? [] : [`  (endless time over the ${both} seeds that got there both times)`]),
  ].join("\n");
}
