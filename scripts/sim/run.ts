import { BOSS_SECONDS, DT } from "../../src/sim/constants.ts";
import { keepGoing } from "../../src/sim/meta/endless.ts";
/** Plays one whole run without graphics. */
import type { Loadout } from "../../src/sim/meta/meta.ts";
import type { ModifierPick } from "../../src/sim/meta/rules.ts";
import { step } from "../../src/sim/step.ts";
import type { DamageSource, EvolutionId, Input, World } from "../../src/sim/types.ts";
import { cacheForms } from "../../src/sim/upgrades/cache.ts";
import { slotsUsed } from "../../src/sim/upgrades/slots.ts";
import { chooseUpgrade, claimChest, waitingCount } from "../../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../../src/sim/world.ts";
import { type BotOptions, chooseCard, steer, THINK_EVERY } from "./bot.ts";
import { type EliteTally, newTally, tallyHits } from "./elite-tally.ts";
import { type Lifetimes, LifetimeWatch } from "./lifetimes.ts";

export interface RunSpec extends BotOptions {
  seed: string;
  loadout: Loadout;
  modifiers: readonly ModifierPick[];
  /** Level-ups wait, and are opened once this many do. Without it they stop the game as they come. */
  openAt?: number;
  /** Seconds before the bot's moves reach the ship, as a person's would. */
  reaction?: number;
  /** Carry on into endless after a win, until the run is lost. */
  endless?: boolean;
  /** In endless the ship stays where it is, as a player who lets the swarm come does. */
  stand?: boolean;
  /** Endless level-ups are taken by the game at random, as the setting does, and not by the bot. */
  pick?: boolean;
}

/** won; died before the boss; died to it; ran out of time; or the sim broke. */
export type Outcome = "won" | "died" | "boss" | "timeout" | "crash";

/** What a weapon the run ended with did in endless, under its form. */
export interface WeaponDamage {
  form: string;
  damage: number;
  /** Its share of all damage done in endless. */
  share: number;
}

export interface RunReport {
  seed: string;
  outcome: Outcome;
  time: number;
  kills: number;
  level: number;
  /** When its boss was due. */
  bossAt: number;
  forms: EvolutionId[];
  /**
   * Average share of max health up to the win or the loss, with 0 counted from a death to about
   * when a won run would have ended.
   */
  health: number;
  damage: Partial<Record<DamageSource, number>>;
  /** How many Mythics it ended with, and when the fourth came, if it did. */
  mythics: number;
  fourthAt?: number;
  /** What elites did to the player, by phase of the run. */
  elites: EliteTally;
  /** How long a won run lasted in endless and the levels it gained there, if it was played on. */
  endless?: { seconds: number; levels: number; lives: Lifetimes; damage: WeaponDamage[] };
  error?: string;
}

/** Longer than any run can last, so a stuck one is reported instead of hanging. */
const TICK_LIMIT = 700 * 60;
/** Added for endless: an hour. A run that gets there is taken to go on forever. */
const ENDLESS_LIMIT = 3600 * 60;
/** About how long a won boss fight takes. A run that died is counted as dead until then. */
const BOSS_FIGHT_SECONDS = 30;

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
function resolve(world: World, spec: RunSpec, notes: Notes): void {
  if (world.status === "levelup") {
    const card = chooseCard(world, world.offers, spec);
    notes.lives.take(world, world.offers[card]);
    chooseUpgrade(world, card);
  } else claimChest(world, chooseCard(world, cacheForms(world.reward), spec));
}

/** The setting, and the key once enough are waiting. */
function ask(world: World, spec: RunSpec, input: Input): void {
  input.hold = spec.openAt !== undefined;
  input.pick = spec.pick === true;
  input.open = input.hold && waitingCount(world) >= spec.openAt!;
}

/** What is written down while a run is played. */
interface Notes {
  elites: EliteTally;
  lives: LifetimeWatch;
  fourthAt?: number;
  /** Share of max health, summed over the seconds played. */
  health: number;
}

/** The bot's moves on their way to the ship, oldest first. */
type Pending = { due: number; input: Input }[];

const standing = (world: World, spec: RunSpec): boolean => spec.stand === true && world.endless !== null;

const move = (world: World, spec: RunSpec): Input => (standing(world, spec) ? { x: 0, y: 0 } : steer(world, spec));

/** Advances one tick, and returns the input held after it. */
function tick(world: World, spec: RunSpec, held: Input, pending: Pending, notes: Notes): Input {
  let input = held;
  if (world.tick % THINK_EVERY === 0) {
    // A person's delay covers more of the game when Overclock runs it faster.
    const due = world.tick + Math.round(((spec.reaction ?? 0) * world.rules.timeScale) / DT);
    pending.push({ due, input: move(world, spec) });
  }
  while (pending.length && pending[0].due <= world.tick) input = pending.shift()!.input;
  ask(world, spec, input);
  const before = world.time;
  step(world, input);
  const { hp, maxHp } = world.player;
  notes.health += (Math.max(0, hp) / maxHp) * (world.time - before);
  // A press is delivered once.
  input.dash = false;
  tallyHits(notes.elites, world);
  notes.lives.look(world);
  if (slotsUsed(world, "mythic") > 3) notes.fourthAt ??= world.time;
  world.events.clear();
  if (!Number.isFinite(world.player.hp) || !Number.isFinite(world.player.x)) throw new Error("player state is NaN");
  return input;
}

const unfinished = (world: World): string | undefined =>
  isOver(world) ? undefined : `still ${world.status} at the tick limit`;

/** Plays until the run is over, and says so if it never was. */
function drive(world: World, spec: RunSpec, notes: Notes): string | undefined {
  let input: Input = { x: 0, y: 0 };
  const pending: Pending = [];
  const limit = TICK_LIMIT + (spec.endless ? ENDLESS_LIMIT : 0);
  for (let i = 0; i < limit; i++) {
    if (isOver(world)) return undefined;
    if (world.status !== "playing") resolve(world, spec, notes);
    else input = tick(world, spec, input, pending, notes);
  }
  return unfinished(world);
}

/** Call when the run is first over, so that endless does not count. */
function averageHealth(world: World, outcome: Outcome, sum: number): number {
  const died = outcome === "died" || outcome === "boss";
  const length = died ? Math.max(world.time, world.rules.bossAt + BOSS_FIGHT_SECONDS) : world.time;
  return length > 0 ? sum / length : 0;
}

const describe = (e: unknown): string => (e instanceof Error ? (e.stack ?? e.message) : String(e));

/** `world` is null when the run broke before there was one. */
function reportOf(
  seed: string,
  world: World | null,
  { elites, fourthAt, health }: Notes,
  error: string | undefined,
): RunReport {
  if (!world) {
    const nothing = { time: 0, kills: 0, level: 0, bossAt: BOSS_SECONDS, forms: [], damage: {}, mythics: 0, health: 0 };
    return { seed, outcome: "crash", ...nothing, elites, error };
  }
  const outcome = error ? "crash" : outcomeOf(world);
  return {
    seed,
    outcome,
    health: averageHealth(world, outcome, health),
    time: world.time,
    kills: world.kills,
    level: world.player.level,
    bossAt: world.rules.bossAt,
    forms: world.weapons.flatMap((w) => (w.evolved ? [w.evolved] : [])),
    damage: world.damageBy,
    mythics: slotsUsed(world, "mythic"),
    fourthAt,
    elites,
    error,
  };
}

function weaponDamage(world: World, before: World["damageBy"]): WeaponDamage[] {
  const since = (source: DamageSource): number => (world.damageBy[source] ?? 0) - (before[source] ?? 0);
  const total = (Object.keys(world.damageBy) as DamageSource[]).reduce((sum, source) => sum + since(source), 0);
  return world.weapons.map(({ id, evolved }) => ({
    form: evolved ?? id,
    damage: since(id),
    share: since(id) / Math.max(1, total),
  }));
}

/** Goes on from a win the way the player would, until that is lost too. */
function playOn(world: World, spec: RunSpec, notes: Notes, report: RunReport): RunReport {
  const level = world.player.level;
  const dealt = { ...world.damageBy };
  if (!spec.endless || report.outcome !== "won" || !keepGoing(world)) return report;
  const error = drive(world, spec, notes);
  const seconds = world.time - report.time;
  const endless = {
    seconds,
    levels: world.player.level - level,
    lives: notes.lives.seen,
    damage: weaponDamage(world, dealt),
  };
  const { fourthAt } = notes;
  return {
    ...report,
    endless,
    mythics: slotsUsed(world, "mythic"),
    fourthAt,
    outcome: error ? "crash" : report.outcome,
    error,
  };
}

export function playRun(spec: RunSpec): RunReport {
  let world: World | null = null;
  let error: string | undefined;
  const notes: Notes = { elites: newTally(), lives: new LifetimeWatch(), health: 0 };
  try {
    world = createWorld(spec.seed, spec.modifiers, spec.loadout);
    error = drive(world, spec, notes);
  } catch (e) {
    error = describe(e);
  }
  const report = reportOf(spec.seed, world, notes, error);
  if (!world || error) return report;
  try {
    return playOn(world, spec, notes, report);
  } catch (e) {
    return { ...report, outcome: "crash", error: describe(e) };
  }
}
