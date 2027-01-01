/**
 * What keeps a boss from being melted in a second. Damage above a rate mostly glances off, and
 * at two thirds and one third health a shield goes up. Builds below the rate only meet the shields.
 * The little that leaks through can't bring the fight ahead of a set pace, however strong the build.
 * The single-target weapon forms push far more of their excess through, and have a faster pace.
 */
import { DT } from "../constants.ts";
import type { Boss, DamageSource, EvolutionId, World } from "../types.ts";

/** A boss's defences. */
export interface BossGuard {
  /** World time when this boss arrived. */
  arrived: number;
  /** Damage it will still take in full right now. */
  room: number;
  /** Seconds left of the current shield. */
  shield: number;
  /** How many shields have gone up. */
  gates: number;
  /** How much longer than a boss alone it holds: its rate and pace are this much slower for its health. */
  stretch: number;
  /** A shield just went up, and its reinforcements are due. */
  broke: boolean;
}

/** A boss takes full damage for at most this share of its health per second. */
const SECONDS_TO_KILL = 24;
/** Full damage that can be saved up, in seconds of the rate, so a single heavy shot still lands. */
const BANK_SECONDS = 1.5;
/** Share of the damage above the rate that still gets through. */
export const EXCESS_SHARE = 0.04;
const FOCUS_EXCESS_SHARE = 0.3;
/**
 * Excess only counts while the boss has lost less than this pace would have taken by now, in seconds
 * from full health to none, shields aside. So it helps a build catch up, but not melt the boss.
 */
const PACE_SECONDS = SECONDS_TO_KILL;
const FOCUS_PACE_SECONDS = 13;
const FOCUS_FORMS: ReadonlySet<EvolutionId> = new Set([
  "thunderhead",
  "grinder",
  "nova",
  "railgun",
  "afterburner",
  "limpet",
  "wolfpack",
  "impaler",
]);
/** Health fractions where the shield goes up, in order. */
export const GATES: readonly number[] = [2 / 3, 1 / 3];
export const SHIELD_SECONDS = 3;
/**
 * No kill is quicker than this, however strong the build: the fastest that excess or full damage is
 * let through, plus every shield.
 */
export const FASTEST_KILL_SECONDS =
  Math.min(PACE_SECONDS, FOCUS_PACE_SECONDS, SECONDS_TO_KILL - BANK_SECONDS) + GATES.length * SHIELD_SECONDS;

export const createGuard = (): BossGuard => ({ arrived: 0, room: 0, shield: 0, gates: 0, stretch: 1, broke: false });

const rate = (boss: Boss): number => boss.maxHp / (SECONDS_TO_KILL * boss.fight.guard.stretch);

export function armGuard(world: World, boss: Boss, stretch = 1): void {
  boss.fight.guard = { ...createGuard(), arrived: world.time, stretch };
  boss.fight.guard.room = rate(boss) * BANK_SECONDS;
}

export function tickGuard(boss: Boss): void {
  const { guard } = boss.fight;
  // Nothing is saved up behind a shield, or strong builds would open every third with a burst.
  if (guard.shield > 0) {
    guard.shield = Math.max(0, guard.shield - DT);
    return;
  }
  guard.room = Math.min(rate(boss) * BANK_SECONDS, guard.room + rate(boss) * DT);
}

/** Health the boss must still have for excess damage to count: what is left at that pace. */
function paceHp(world: World, boss: Boss, seconds: number): number {
  const fought = world.time - boss.fight.guard.arrived - boss.fight.guard.gates * SHIELD_SECONDS;
  return boss.maxHp * (1 - fought / (seconds * boss.fight.guard.stretch));
}

/** What a hit of `amount` really takes off the boss. Raises the shield when it reaches a gate. */
export function guardHit(world: World, boss: Boss, amount: number, source: DamageSource): number {
  const { guard } = boss.fight;
  if (guard.shield > 0) return 0;
  const full = Math.min(amount, guard.room);
  guard.room -= full;
  const form = world.weapons.find((w) => w.id === source)?.evolved;
  const focus = form ? FOCUS_FORMS.has(form) : false;
  const behind = boss.hp - full - paceHp(world, boss, focus ? FOCUS_PACE_SECONDS : PACE_SECONDS);
  const leak = (amount - full) * (focus ? FOCUS_EXCESS_SHARE : EXCESS_SHARE);
  const through = full + Math.min(leak, Math.max(0, behind));
  const gate = GATES[guard.gates];
  if (gate === undefined || boss.hp - through > boss.maxHp * gate) return through;
  guard.gates++;
  guard.shield = SHIELD_SECONDS;
  guard.broke = true;
  world.events.push("bossShield", boss.x, boss.y);
  return Math.max(0, boss.hp - boss.maxHp * gate);
}
