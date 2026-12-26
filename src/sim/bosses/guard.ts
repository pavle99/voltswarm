/**
 * What keeps a boss from being melted in a second. Damage above a rate mostly glances off, and
 * at two thirds and one third health a shield goes up. Builds below the rate only meet the shields.
 * The single-target weapon forms push far more of their excess through.
 */
import { DT } from "../constants.ts";
import type { BossGuard, DamageSource, Enemy, EvolutionId, World } from "../types.ts";

/** A boss takes full damage for at most this share of its health per second. */
const SECONDS_TO_KILL = 24;
/** Full damage that can be saved up, in seconds of the rate, so a single heavy shot still lands. */
const BANK_SECONDS = 1.5;
/** Share of the damage above the rate that still gets through. */
export const EXCESS_SHARE = 0.04;
const FOCUS_EXCESS_SHARE = 0.3;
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

export const createGuard = (): BossGuard => ({ room: 0, shield: 0, gates: 0, broke: false });

const rate = (boss: Enemy): number => boss.maxHp / SECONDS_TO_KILL;

export function armGuard(world: World, boss: Enemy): void {
  world.guard = { ...createGuard(), room: rate(boss) * BANK_SECONDS };
}

export function tickGuard(world: World, boss: Enemy): void {
  const { guard } = world;
  guard.shield = Math.max(0, guard.shield - DT);
  guard.room = Math.min(rate(boss) * BANK_SECONDS, guard.room + rate(boss) * DT);
}

/** What a hit of `amount` really takes off the boss. Raises the shield when it reaches a gate. */
export function guardHit(world: World, boss: Enemy, amount: number, source: DamageSource): number {
  const { guard } = world;
  if (guard.shield > 0) return 0;
  const full = Math.min(amount, guard.room);
  guard.room -= full;
  const form = world.weapons.find((w) => w.id === source)?.evolved;
  const share = form && FOCUS_FORMS.has(form) ? FOCUS_EXCESS_SHARE : EXCESS_SHARE;
  const through = full + (amount - full) * share;
  const gate = GATES[guard.gates];
  if (gate === undefined || boss.hp - through > boss.maxHp * gate) return through;
  guard.gates++;
  guard.shield = SHIELD_SECONDS;
  guard.broke = true;
  world.events.push("bossShield", boss.x, boss.y);
  return Math.max(0, boss.hp - boss.maxHp * gate);
}

/** The pause between attacks, shorter with every shield lost. */
export const chaseSeconds = (world: World, base: number): number => base * (1 - 0.3 * world.guard.gates);
