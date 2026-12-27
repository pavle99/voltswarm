/** Counts what elites did to the player in each phase of a run. */
import type { World } from "../../src/sim/types.ts";

/** Where each phase starts, in seconds, and what it is called in the summary. */
const PHASES = [
  { from: 0, name: "0-3" },
  { from: 180, name: "3-5" },
  { from: 300, name: "5-9" },
  { from: 540, name: "boss" },
];

export interface EliteTally {
  hits: number[];
  damage: number[];
}

export const newTally = (): EliteTally => ({ hits: PHASES.map(() => 0), damage: PHASES.map(() => 0) });

/** Anything whose source says it is an elite's, or a splinter of one. Read before the events are cleared. */
export function tallyHits(tally: EliteTally, world: World): void {
  const { items, count } = world.events;
  for (let i = 0; i < count; i++) {
    const { type, kind, value } = items[i];
    if (type !== "hurt" || !/elite|splinter/.test(kind)) continue;
    const phase = PHASES.findLastIndex((p) => world.time >= p.from);
    tally.hits[phase]++;
    tally.damage[phase] += value;
  }
}

/** Averages per run, over all runs, so phases that few runs reach count for less. */
export function tallyLine(tallies: readonly EliteTally[]): string {
  const per = (pick: (t: EliteTally) => number): string =>
    (tallies.reduce((sum, t) => sum + pick(t), 0) / Math.max(1, tallies.length)).toFixed(2);
  const phases = PHASES.map((p, i) => `${p.name} ${per((t) => t.hits[i])} hits / ${per((t) => t.damage[i])} dmg`);
  return `Elites, per run: ${phases.join(", ")}`;
}
