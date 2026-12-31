import { DT } from "../../src/sim/constants.ts";
/** Plays one whole run without graphics. */
import type { Loadout } from "../../src/sim/meta/meta.ts";
import { step } from "../../src/sim/step.ts";
import type { DamageSource, EvolutionId, Input, ModifierId, World } from "../../src/sim/types.ts";
import { chooseUpgrade, claimChest, waitingCount } from "../../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../../src/sim/world.ts";
import { type BotOptions, chooseCard, steer, THINK_EVERY } from "./bot.ts";
import { type EliteTally, newTally, tallyHits } from "./elite-tally.ts";

export interface RunSpec extends BotOptions {
  seed: string;
  loadout: Loadout;
  modifiers: readonly ModifierId[];
  /** Level-ups wait, and are opened once this many do. Without it they stop the game as they come. */
  openAt?: number;
  /** Seconds before the bot's moves reach the ship, as a person's would. */
  reaction?: number;
}

/** won; died before the boss; died to it; ran out of time; or the sim broke. */
export type Outcome = "won" | "died" | "boss" | "timeout" | "crash";

export interface RunReport {
  seed: string;
  outcome: Outcome;
  time: number;
  kills: number;
  level: number;
  forms: EvolutionId[];
  damage: Partial<Record<DamageSource, number>>;
  /** What elites did to the player, by phase of the run. */
  elites: EliteTally;
  error?: string;
}

/** Longer than any run can last, so a stuck one is reported instead of hanging. */
const TICK_LIMIT = 700 * 60;

/** How a lost run was lost. */
function lossOf(world: World): Outcome {
  if (world.player.hp > 0) return "timeout";
  return world.bossSpawned ? "boss" : "died";
}

function outcomeOf(world: World): Outcome {
  if (world.status === "lost") return lossOf(world);
  return world.status === "won" ? "won" : "crash";
}

const isOver = (world: World): boolean => world.status === "won" || world.status === "lost";

/** Takes whatever screen is open. */
function resolve(world: World, spec: RunSpec): void {
  if (world.status === "levelup") chooseUpgrade(world, chooseCard(world, world.offers, spec));
  else claimChest(world, chooseCard(world, world.reward, spec));
}

/** The setting, and the key once enough are waiting. */
function ask(world: World, spec: RunSpec, input: Input): void {
  input.hold = spec.openAt !== undefined;
  input.open = input.hold && waitingCount(world) >= spec.openAt!;
}

/** The bot's moves on their way to the ship, oldest first. */
type Pending = { due: number; input: Input }[];

/** Advances one tick, and returns the input held after it. */
function tick(world: World, spec: RunSpec, held: Input, pending: Pending, elites: EliteTally): Input {
  let input = held;
  if (world.tick % THINK_EVERY === 0) {
    // A person's delay covers more of the game when Overclock runs it faster.
    const due = world.tick + Math.round(((spec.reaction ?? 0) * world.rules.timeScale) / DT);
    pending.push({ due, input: steer(world, spec) });
  }
  while (pending.length && pending[0].due <= world.tick) input = pending.shift()!.input;
  ask(world, spec, input);
  step(world, input);
  // A press is delivered once.
  input.dash = false;
  tallyHits(elites, world);
  world.events.clear();
  if (!Number.isFinite(world.player.hp) || !Number.isFinite(world.player.x)) throw new Error("player state is NaN");
  return input;
}

const unfinished = (world: World): string | undefined =>
  isOver(world) ? undefined : `still ${world.status} at the tick limit`;

/** Plays until the run is over, and says so if it never was. */
function drive(world: World, spec: RunSpec, elites: EliteTally): string | undefined {
  let input: Input = { x: 0, y: 0 };
  const pending: Pending = [];
  for (let i = 0; i < TICK_LIMIT; i++) {
    if (isOver(world)) return undefined;
    if (world.status !== "playing") resolve(world, spec);
    else input = tick(world, spec, input, pending, elites);
  }
  return unfinished(world);
}

const describe = (e: unknown): string => (e instanceof Error ? (e.stack ?? e.message) : String(e));

/** `world` is null when the run broke before there was one. */
function reportOf(seed: string, world: World | null, elites: EliteTally, error: string | undefined): RunReport {
  if (!world) return { seed, outcome: "crash", time: 0, kills: 0, level: 0, forms: [], damage: {}, elites, error };
  return {
    seed,
    outcome: error ? "crash" : outcomeOf(world),
    time: world.time,
    kills: world.kills,
    level: world.player.level,
    forms: world.weapons.flatMap((w) => (w.evolved ? [w.evolved] : [])),
    damage: world.damageBy,
    elites,
    error,
  };
}

export function playRun(spec: RunSpec): RunReport {
  let world: World | null = null;
  let error: string | undefined;
  const elites = newTally();
  try {
    world = createWorld(spec.seed, spec.modifiers, spec.loadout);
    error = drive(world, spec, elites);
  } catch (e) {
    error = describe(e);
  }
  return reportOf(spec.seed, world, elites, error);
}
