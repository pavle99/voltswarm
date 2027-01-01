/**
 * The types an elite can have: their names, when they first come and what they don't go with. From
 * Threat 9 an elite has two.
 */
import type { EnemyKind } from "../types.ts";

export type Affix = "shielded" | "splitting" | "volatile" | "warding" | "hunter" | "pulling";

/** In the order they join. Events and recordings number them from 1 in this order. */
export const AFFIXES: readonly Affix[] = ["shielded", "splitting", "volatile", "warding", "hunter", "pulling"];

interface AffixInfo {
  name: string;
  /** Seconds into the run before it can come up. */
  from: number;
  /** Kinds it would make no sense on, or stack unfairly with. */
  not: readonly EnemyKind[];
  /** What its attack does, as said when it arrives. */
  attack: string;
}

export const AFFIX_INFO: Record<Affix, AffixInfo> = {
  shielded: { name: "Shielded", from: 0, not: [], attack: "Rams you behind its shield" },
  splitting: { name: "Splitting", from: 0, not: ["cluster"], attack: "Throws pieces at marked spots" },
  volatile: { name: "Volatile", from: 120, not: ["burster"], attack: "Drops a blast ahead of you" },
  warding: { name: "Warding", from: 180, not: ["herald"], attack: "Sends its circle's enemies at you" },
  hunter: { name: "Hunter", from: 180, not: ["dart", "blinker", "spitter"], attack: "Charges down a marked lane" },
  pulling: { name: "Pulling", from: 300, not: ["siphon"], attack: "Drags you towards it" },
};

export const SHIELD = { share: 0.35, rest: 3, refill: 1 };
export const WARD = { radius: 240, taken: 0.5, linger: 0.25 };
export const SPLIT = { count: 3, hp: 0.18, damage: 0.5, size: 1.25, xp: 2, speed: 240, seconds: 0.4 };
export const HUNT = { range: 620, windup: 0.85, speed: 700, charge: 0.65, pause: 2.4 };
export const PULL = { radius: 430, windup: 0.9, speed: 340, seconds: 0.35, pause: 3 };
/** A shorter, slower charge than the hunter's, made once. */
export const RAM = { range: 420, windup: 1, speed: 560, charge: 0.7 };
/** Three pieces land in a line across the way: one on the ship and one to each side. */
export const THROW = { range: 520, windup: 1.2, radius: 72, spread: 185, damage: 16, after: 0.3 };
/** The blast it drops lands this far ahead of the ship. */
export const DROP = { range: 520, windup: 1.4, radius: 170, ahead: 130, after: 0.3 };
/** Everything in its circle runs at where the ship was; it calls in drifters if fewer than `crowd` are there. */
export const RUSH = { range: 480, windup: 1, speed: 340, past: 90, seconds: 1.3, crowd: 8, ring: 150 };
/**
 * An elite can't be destroyed until its first attack is over. It starts once it is within `near` of the
 * ship, holds its health at `floor` of the full amount and gives up after `seconds` without an attack.
 */
export const LOCK = { near: 700, floor: 0.2, seconds: 7 };
/**
 * Elites in endless aren't locked, and this share is what their bodies and the attacks above do there:
 * they get to attack far more often than they used to, and endless is not to get harder for it. ELITE_GUARD
 * gives them more time still, which this makes up for.
 */
export const ENDLESS_DAMAGE = 0.2;
/**
 * What keeps an elite in endless from being gone before it was seen: it takes full damage for about
 * `seconds` from its first hit to its last, however strong the build, with `bank` of them saved up so that a
 * heavy shot lands. Of a hit beyond that only `glance` of its health counts: next to nothing, but still a hit.
 */
export const ELITE_GUARD = { seconds: 4.5, bank: 0.5, glance: 1 / 50_000 };
/** `damage` is before time and difficulty scaling. */
export const VOLATILE = { radius: 200, fuse: 1.4, damage: 24 };

/** An elite's type and what it needs to act on it, as every enemy carries it. */
export type Affixed = typeof NO_AFFIX;

/** Two that would be unfair together, on one elite or on two that arrive at once: dragged into a blast. */
export const clash = (a: Affix, b: Affix): boolean =>
  (a === "pulling" && b === "volatile") || (a === "volatile" && b === "pulling");

const affixCode = (affix: Affix | null): number => (affix ? AFFIXES.indexOf(affix) + 1 : 0);
/** Room in a code for each of the two. */
const PLACE = 10;

/** How an event carries an elite's types: 0 for none. */
export const affixCodes = (first: Affix | null, second: Affix | null = null): number =>
  affixCode(first) + PLACE * affixCode(second);
export const affixesOf = (code: number): Affix[] =>
  [code % PLACE, Math.floor(code / PLACE)].flatMap((n) => AFFIXES[n - 1] ?? []);

export const hasAffix = (e: Affixed, affix: Affix): boolean => e.affix === affix || e.affix2 === affix;
/** The type whose attack it is on, or makes next. */
export const attacking = (e: Affixed): Affix | null => (e.turn ? e.affix2 : e.affix);

/** What a type adds to an enemy. Every enemy carries these, at rest on a plain one. */
export const NO_AFFIX = {
  /** An elite's type. The pieces of a splitting elite keep it without being elites. */
  affix: null as Affix | null,
  /** The second type of an elite that has two. */
  affix2: null as Affix | null,
  /** Which of the two attacks next (1 for the second), and whether one of them has been made. */
  turn: 0 as 0 | 1,
  opened: false,
  /** 0 at rest, 1 showing what is about to happen, 2 doing it. */
  affixStep: 0 as 0 | 1 | 2,
  /** Seconds left of that step. */
  affixT: 0,
  aimX: 0,
  aimY: 0,
  /** Damage a shield still takes, and the seconds it has to be left alone before it comes back. */
  shield: 0,
  calm: 0,
  /** Seconds left under a warding elite's protection. */
  ward: 0,
  /** A new elite still on its way in: it neither attacks nor is locked yet. */
  incoming: false,
  /** Seconds the elite still can't be destroyed; 0 once it can. See LOCK. */
  lock: 0,
  /** In endless: damage it still took in full at the last hit, and the tick of that hit. See ELITE_GUARD. */
  room: 0,
  roomAt: 0,
};
