/** `pnpm sim --help` explains the options. */
import { availableParallelism, constants, setPriority, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { fullMastery, type MasteryRanks, THIRD_RANK } from "../../src/sim/meta/mastery.ts";
import {
  defaultLoadout,
  type Loadout,
  type ShipId,
  SHIPS,
  STAGE_IDS,
  UPGRADE_IDS,
  UPGRADES,
} from "../../src/sim/meta/meta.ts";
import { MODIFIER_IDS, MODIFIER_PICKS } from "../../src/sim/meta/modifiers.ts";
import { START_WEAPONS } from "../../src/sim/meta/start-weapons.ts";
import { MAX_THREAT } from "../../src/sim/meta/threat.ts";
import type { EvolutionId } from "../../src/sim/types.ts";
import { EVOLUTIONS, THIRD } from "../../src/sim/upgrades/evolutions.ts";
import { MYTHIC_IDS } from "../../src/sim/upgrades/mythics.ts";
import { checkSeeds, compare, loadResults, type Options, recordOf, type Saved, saveResults } from "./compare.ts";
import { acquireLock } from "./lock.ts";
import { summarize } from "./report.ts";
import { playRun, type RunReport, type RunSpec } from "./run.ts";

const HELP = `Plays whole runs without graphics and summarises them.

  pnpm sim [options]

  --runs N          how many seeds to play (default 30)
  --seed NAME       seed prefix (default "sim"); the same options and seed give the same result
  --ship NAME       ${Object.keys(SHIPS).join(", ")}
  --weapon NAME     starting weapon: ${START_WEAPONS.join(", ")}
  --evolve A,B      forms to aim for: ${Object.keys(EVOLUTIONS).join(", ")}
  --mythics A,B     Mythics to take whenever they come up: ${MYTHIC_IDS.join(", ")}
  --stage NAME      ${STAGE_IDS.join(", ")}
  --boss NAME       core, matriarch (Grid only)
  --threat N        0 to ${MAX_THREAT}
  --modifiers A,B   ${MODIFIER_IDS.join(", ")}
                    higher ranks as hardened:2, swarm:2 or frenzy:3
  --upgrades        max out the Workshop
  --mastery         every weapon at full mastery; without it only the weapons of third forms in --evolve are
  --endless         carry on after a win, and report how long that lasts
  --stand           with --endless, the ship stands still from the win on
  --plain A,B       weapons to leave unevolved: ${START_WEAPONS.join(", ")}
  --pick-levels     with --endless, the game takes endless level-ups at random, as its setting does
  --events          go for shrines, zones and the split
  --open-at N       play with "Open level-ups yourself" on, and open them once N are waiting
  --reaction S      the bot's moves reach the ship this many real seconds later (default 0; 0.25 is like a person)
  --save FILE       keep each seed's result, and the options, to compare with later
  --against FILE    play the seeds of a saved file again and say what changed, seed by seed
  --jobs N          runs in parallel (default: two thirds of the CPU threads)

Only one pnpm sim plays at a time on a computer. Others wait for it.`;

const LOCK = join(tmpdir(), "voltswarm-sim.lock");
const DEFAULT_JOBS = Math.max(1, Math.round((availableParallelism() * 2) / 3));

/** A third form is only offered to a weapon mastered that far. */
const masteryFor = (evolve: readonly EvolutionId[]): MasteryRanks =>
  Object.fromEntries(
    evolve
      .map((id) => ({ id, weapon: EVOLUTIONS[id].weapon }))
      .filter(({ id, weapon }) => THIRD[weapon] === id)
      .map(({ weapon }) => [weapon, THIRD_RANK]),
  );

/** The value if it is one of the allowed ones; otherwise say what was wrong. */
function oneOf<T extends string>(flag: string, value: string, allowed: readonly T[]): T {
  if (!(allowed as readonly string[]).includes(value))
    throw new Error(`--${flag}: "${value}" is not one of ${allowed.join(", ")}`);
  return value as T;
}

function whole(flag: string, value: string, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max)
    throw new Error(`--${flag} takes a whole number from ${min} to ${max}`);
  return n;
}

function seconds(flag: string, value: string, max: number): number {
  const n = Number(value);
  if (!(n >= 0 && n <= max)) throw new Error(`--${flag} takes seconds from 0 to ${max}`);
  return n;
}

/** The options that shape the loadout, as parseArgs gives them. */
type LoadoutFlags = Record<"ship" | "weapon" | "boss" | "stage" | "threat", string> &
  Record<"upgrades" | "mastery", boolean>;

function loadoutFrom(values: LoadoutFlags, evolve: readonly EvolutionId[]): Loadout {
  const loadout: Loadout = {
    ...defaultLoadout(),
    ship: oneOf("ship", values.ship, Object.keys(SHIPS) as ShipId[]),
    weapon: oneOf("weapon", values.weapon, START_WEAPONS),
    boss: oneOf("boss", values.boss, ["core", "matriarch"]),
    stage: oneOf("stage", values.stage, STAGE_IDS),
    threat: whole("threat", values.threat, 0, MAX_THREAT),
    lance: evolve.some((id) => EVOLUTIONS[id].weapon === "lance"),
  };
  loadout.mastery = values.mastery ? fullMastery() : masteryFor(evolve);
  if (values.upgrades) for (const id of UPGRADE_IDS) loadout.ranks[id] = UPGRADES[id].max;
  return loadout;
}

interface Parsed {
  specs: RunSpec[];
  jobs: number;
  /** What was asked for, as it is saved: everything that shapes the runs. */
  options: Options;
  save?: string;
  against?: string;
}

function parse(args: string[]): Parsed | null {
  const { values } = parseArgs({
    args,
    options: {
      help: { type: "boolean" },
      runs: { type: "string", default: "30" },
      seed: { type: "string", default: "sim" },
      ship: { type: "string", default: "spark" },
      weapon: { type: "string", default: "arc" },
      evolve: { type: "string", default: "" },
      mythics: { type: "string", default: "" },
      stage: { type: "string", default: "grid" },
      boss: { type: "string", default: "core" },
      threat: { type: "string", default: "0" },
      modifiers: { type: "string", default: "" },
      upgrades: { type: "boolean", default: false },
      mastery: { type: "boolean", default: false },
      events: { type: "boolean", default: false },
      endless: { type: "boolean", default: false },
      "pick-levels": { type: "boolean", default: false },
      stand: { type: "boolean" },
      plain: { type: "string" },
      "open-at": { type: "string" },
      reaction: { type: "string", default: "0" },
      save: { type: "string" },
      against: { type: "string" },
      jobs: { type: "string", default: String(DEFAULT_JOBS) },
    },
  });
  if (values.help) return null;
  const list = (value: string) => value.split(",").filter(Boolean);
  const evolve = list(values.evolve).map((v) => oneOf("evolve", v, Object.keys(EVOLUTIONS) as EvolutionId[]));
  const mythics = list(values.mythics).map((v) => oneOf("mythics", v, MYTHIC_IDS));
  const loadout = loadoutFrom(values, evolve);
  const plain = list(values.plain ?? "").map((v) => oneOf("plain", v, START_WEAPONS));
  const modifiers = list(values.modifiers).map((v) => oneOf("modifiers", v, MODIFIER_PICKS));
  const openAt = values["open-at"] === undefined ? undefined : whole("open-at", values["open-at"], 1, 1000);
  const reaction = seconds("reaction", values.reaction, 2);
  const specs = Array.from({ length: whole("runs", values.runs, 1, 100_000) }, (_, i) => ({
    seed: `${values.seed}-${i}`,
    loadout,
    modifiers,
    evolve,
    mythics,
    events: values.events,
    endless: values.endless,
    stand: values.stand,
    plain,
    pick: values["pick-levels"],
    openAt,
    reaction,
  }));
  const { save, against, jobs, ...options } = values;
  return { specs, jobs: Math.min(whole("jobs", jobs, 1, 256), specs.length), options, save, against };
}

/** Each worker plays every `jobs`th run; the order of the results does not depend on timing. */
async function playAll(specs: RunSpec[], jobs: number): Promise<RunReport[]> {
  const results: RunReport[] = [];
  await Promise.all(
    Array.from({ length: jobs }, (_unused, w) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: specs.filter((_, i) => i % jobs === w) });
      return new Promise<void>((done, fail) => {
        let at = w;
        worker.on("message", (report: RunReport) => {
          results[at] = report;
          at += jobs;
        });
        worker.on("error", fail);
        worker.on("exit", (code) => (code === 0 ? done() : fail(new Error(`a worker stopped with code ${code}`))));
      });
    }),
  );
  return results;
}

/** The saved file to compare with, refused before anything is played if its seeds are others. */
function baselineFor({ against, specs }: Parsed): Saved | undefined {
  if (against === undefined) return undefined;
  const saved = loadResults(against);
  checkSeeds(
    saved,
    specs.map((s) => s.seed),
  );
  return saved;
}

/** Waits for the computer to be free, then plays, and says how long the playing took. */
async function playInTurn({ specs, jobs }: Parsed): Promise<{ runs: RunReport[]; took: number }> {
  const release = await acquireLock(LOCK, (pid) =>
    console.error(`Waiting for another pnpm sim (process ${pid}) to finish...`),
  );
  try {
    // Lower, so that a game being played meanwhile stays smooth. The workers inherit it.
    setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
    const started = Date.now();
    return { runs: await playAll(specs, jobs), took: (Date.now() - started) / 1000 };
  } finally {
    release();
  }
}

/** Prints what the runs came to, and what is different from the saved ones. */
function tell({ jobs, options, save, against }: Parsed, runs: RunReport[], took: number, baseline?: Saved): void {
  console.log(summarize(runs));
  console.log(`\n${took.toFixed(1)}s with ${jobs} in parallel`);
  const now: Saved = { options, runs: runs.map(recordOf) };
  if (baseline) console.log(`\n${compare(baseline, now, against!)}`);
  if (save !== undefined) saveResults(save, now);
}

async function main(): Promise<void> {
  const parsed = parse(process.argv.slice(2).filter((a) => a !== "--"));
  if (!parsed) return console.log(HELP);
  const baseline = baselineFor(parsed);
  const { runs, took } = await playInTurn(parsed);
  tell(parsed, runs, took, baseline);
  if (runs.some((r) => r.outcome === "crash")) process.exitCode = 1;
}

if (isMainThread) {
  await main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
} else {
  // A thread's port, not a window: there is no origin to name.
  // oxlint-disable-next-line unicorn/require-post-message-target-origin
  for (const spec of workerData as RunSpec[]) parentPort!.postMessage(playRun(spec));
}
