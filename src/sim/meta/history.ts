/** The short summaries of finished runs: building them from a run and reading saved ones. */
import { MOD_INFO, type ModId } from "../mods/info.ts";
import type { EvolutionId, MythicId, PassiveId, StageId, WeaponId, World } from "../types.ts";
import { BOON_INFO, type BoonId } from "../upgrades/boon-info.ts";
import { EVOLUTIONS } from "../upgrades/evolutions.ts";
import { MYTHIC_INFO } from "../upgrades/mythics.ts";
import { PASSIVE_INFO } from "../upgrades/passive-info.ts";
import { ownedMythics } from "../upgrades/slots.ts";
import { WEAPON_INFO } from "../upgrades/weapon-info.ts";
import type { EndlessResult } from "./endless.ts";
import { SHIPS, STAGES, type RunResult, type ShipId } from "./meta.ts";
import { isModifierPick, runScore } from "./modifiers.ts";
import type { ModifierPick } from "./rules.ts";
import { MAX_THREAT } from "./threat.ts";

/** Older runs drop off. */
export const HISTORY_LIMIT = 50;

export interface HistoryWeapon {
  id: WeaponId;
  level: number;
  evolved?: EvolutionId;
  mods?: ModId[];
}

/** The part of a won run after the win. */
export interface HistoryEndless {
  seconds: number;
  bosses: number;
  score: number;
  charge: number;
}

/** One finished run. Its numbers are kept as they were, so a later change to scoring leaves them alone. */
export interface HistoryEntry {
  /** When it ended, in milliseconds since 1970. */
  at: number;
  seed: string;
  /** The UTC day of a daily run, else null. */
  daily: string | null;
  won: boolean;
  time: number;
  stage: StageId;
  threat: number;
  modifiers: ModifierPick[];
  ship: ShipId;
  weapons: HistoryWeapon[];
  passives: Partial<Record<PassiveId, number>>;
  mythics: MythicId[];
  boons: { taken: Partial<Record<BoonId, number>> };
  level: number;
  kills: number;
  score: number;
  charge: number;
  endless: HistoryEndless | null;
}

function weaponSummary({ id, level, evolved, mods }: HistoryWeapon): HistoryWeapon {
  return { id, level, ...(evolved ? { evolved } : {}), ...(mods?.length ? { mods: [...mods] } : {}) };
}

function historyEntry(world: World, charge: number, at: number): HistoryEntry {
  return {
    at,
    seed: world.seed,
    daily: world.daily,
    won: world.status === "won",
    time: world.time,
    stage: world.loadout.stage,
    threat: world.loadout.threat,
    modifiers: [...world.modifiers],
    ship: world.loadout.ship,
    weapons: world.weapons.map(weaponSummary),
    passives: { ...world.passives },
    mythics: ownedMythics(world),
    boons: { taken: { ...world.boons.taken } },
    level: world.player.level,
    kills: world.kills,
    score: runScore(world),
    charge,
    endless: null,
  };
}

/** The history with a run that was just paid, newest first. Debug runs are left out. */
export function recordRun(history: HistoryEntry[], world: World, { earned }: RunResult, at: number): HistoryEntry[] {
  if (world.cheated) return history;
  return [historyEntry(world, earned, at), ...history].slice(0, HISTORY_LIMIT);
}

/**
 * Adds the endless part to the entry of the win it followed, known by its seed and the moment of the
 * win. The win's own numbers and build stay as they were. Nothing changes if that entry is gone.
 */
export function recordEndless(history: HistoryEntry[], world: World, result: EndlessResult): HistoryEntry[] {
  const { endless, seed, cheated } = world;
  if (cheated || !endless) return history;
  const win = history.find((e) => e.won && !e.endless && e.seed === seed && e.time === endless.from);
  const { seconds, bosses, score, earned: charge } = result;
  return history.map((e) => (e === win ? { ...e, endless: { seconds, bosses, score, charge } } : e));
}

type Saved = Partial<Record<string, unknown>>;

const object = (value: unknown): Saved => (value && typeof value === "object" ? value : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const isId = <T extends string>(table: Record<T, unknown>, id: unknown): id is T =>
  typeof id === "string" && Object.hasOwn(table, id);
const ids = <T extends string>(table: Record<T, unknown>, saved: unknown): T[] =>
  list(saved).filter((id) => isId(table, id));

/** The known ids of a saved record that hold a usable number. */
function counts<T extends string>(table: Record<T, unknown>, saved: unknown): Partial<Record<T, number>> {
  const kept = Object.entries(object(saved)).filter(([id, n]) => isId(table, id) && isCount(n));
  return Object.fromEntries(kept) as Partial<Record<T, number>>;
}

function readWeapon(saved: unknown): HistoryWeapon[] {
  const { id, level, evolved, mods } = object(saved);
  if (!isId(WEAPON_INFO, id) || !isCount(level) || level > WEAPON_INFO[id].maxLevel) return [];
  const form = isId(EVOLUTIONS, evolved) ? evolved : undefined;
  return [weaponSummary({ id, level, evolved: form, mods: ids(MOD_INFO, mods) })];
}

function readPassives(saved: unknown): Partial<Record<PassiveId, number>> {
  const passives = counts(PASSIVE_INFO, saved);
  for (const id of Object.keys(passives) as PassiveId[]) {
    if (passives[id]! > PASSIVE_INFO[id].maxLevel) delete passives[id];
  }
  return passives;
}

function readEndless(saved: unknown): HistoryEndless | null {
  const { seconds, bosses, score, charge } = object(saved);
  if (![seconds, bosses, score, charge].every(isCount)) return null;
  return { seconds, bosses, score, charge } as HistoryEndless;
}

/** An entry that can be shown, or nothing if what it is about is broken or unknown. */
function readEntry(saved: unknown): HistoryEntry[] {
  const s = object(saved);
  const { seed, daily, won, stage, ship, at, time, threat, level, kills, score, charge } = s;
  const numbers = [at, time, threat, level, kills, score, charge];
  if (!numbers.every(isCount) || typeof won !== "boolean" || typeof seed !== "string") return [];
  if (!isId(STAGES, stage) || !isId(SHIPS, ship) || (threat as number) > MAX_THREAT) return [];
  return [
    {
      ...({ at, time, threat, level, kills, score, charge } as Pick<
        HistoryEntry,
        "at" | "time" | "threat" | "level" | "kills" | "score" | "charge"
      >),
      seed,
      daily: typeof daily === "string" ? daily : null,
      won,
      stage,
      ship,
      modifiers: list(s.modifiers).filter(isModifierPick),
      weapons: list(s.weapons).flatMap(readWeapon),
      passives: readPassives(s.passives),
      mythics: ids(MYTHIC_INFO, s.mythics),
      boons: { taken: counts(BOON_INFO, object(s.boons).taken) },
      endless: readEndless(s.endless),
    },
  ];
}

export const parseHistory = (saved: unknown): HistoryEntry[] => list(saved).flatMap(readEntry).slice(0, HISTORY_LIMIT);
