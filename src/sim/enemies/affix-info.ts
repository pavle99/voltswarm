/** The types an elite can have: their names, when they first come and what they don't go with. */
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
}

export const AFFIX_INFO: Record<Affix, AffixInfo> = {
  shielded: { name: "Shielded", from: 0, not: [] },
  splitting: { name: "Splitting", from: 0, not: ["cluster"] },
  volatile: { name: "Volatile", from: 120, not: ["burster"] },
  warding: { name: "Warding", from: 180, not: ["herald"] },
  hunter: { name: "Hunter", from: 180, not: ["dart", "blinker", "spitter"] },
  pulling: { name: "Pulling", from: 300, not: ["siphon"] },
};

export const SHIELD = { share: 0.35, rest: 3, refill: 1 };
export const WARD = { radius: 240, taken: 0.5, linger: 0.25 };
export const SPLIT = { count: 3, hp: 0.18, damage: 0.5, size: 1.25, xp: 2, speed: 240, seconds: 0.4 };
export const HUNT = { range: 620, windup: 0.85, speed: 700, charge: 0.65, pause: 2.4 };
export const PULL = { radius: 430, windup: 0.9, speed: 340, seconds: 0.35, pause: 3 };
/** `damage` is before time and difficulty scaling. */
export const VOLATILE = { radius: 200, fuse: 1.4, damage: 24 };

/** An elite's type and what it needs to act on it, as every enemy carries it. */
export type Affixed = typeof NO_AFFIX;

/** How an event carries a type: 0 for none. */
export const affixCode = (affix: Affix | null): number => (affix ? AFFIXES.indexOf(affix) + 1 : 0);
export const affixOf = (code: number): Affix | null => AFFIXES[code - 1] ?? null;

/** What a type adds to an enemy. Every enemy carries these, at rest on a plain one. */
export const NO_AFFIX = {
  /** An elite's type. The pieces of a splitting elite keep it without being elites. */
  affix: null as Affix | null,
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
};
