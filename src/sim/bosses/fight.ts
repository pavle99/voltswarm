/**
 * The bosses on the field. There is one, or two at once in Last Stand (threat level 10), and each
 * carries everything about its own fight. `world.bosses` holds the living ones: whatever deals with
 * "the boss" goes through that list, so nothing can forget the second.
 */
import { DT } from "../constants.ts";
import type { Loadout } from "../meta/meta.ts";
import type { Boss, Enemy, EnemyPhase, StageId, World } from "../types.ts";
import { armGuard, type BossGuard, createGuard } from "./guard.ts";

export type BossKind = "core" | "matriarch" | "sunderer" | "turbine";

/** What only a boss has, kept on it. */
export interface BossFight {
  kind: BossKind;
  guard: BossGuard;
  /** It alternates two attacks: true when the second is due. */
  second: boolean;
  /** It came together with another one. */
  paired: boolean;
}

/** The threat level that brings two bosses. */
const PAIR_THREAT = 10;
/** Who comes along, per stage. On the Grid it is the boss that wasn't picked. */
const GUESTS: Record<Exclude<StageId, "grid">, BossKind> = { rift: "matriarch", foundry: "core" };

/** The boss of the run. The Rift and the Foundry bring their own, whatever was picked. */
export function bossOf({ stage, boss }: Pick<Loadout, "stage" | "boss">): BossKind {
  if (stage === "rift") return "sunderer";
  return stage === "foundry" ? "turbine" : boss;
}

/** The bosses a run with this loadout has to destroy, the picked one first. */
export function bossesOf(loadout: Pick<Loadout, "stage" | "boss" | "threat">): BossKind[] {
  const { stage, threat } = loadout;
  const first = bossOf(loadout);
  if (threat < PAIR_THREAT) return [first];
  if (stage !== "grid") return [first, GUESTS[stage]];
  return [first, first === "core" ? "matriarch" : "core"];
}

/** The bosses that arrive next, in endless as in the run before it. */
export const arrivals = (world: World): BossKind[] => bossesOf(world.loadout);

/** Whether this is a fight against two, also once one of them is down. Between fights: whether the next one is. */
export const pairFight = (world: World): boolean =>
  world.bosses.length > 0 ? world.bosses.some((b) => b.fight.paired) : arrivals(world).length > 1;

export const isBoss = (e: Enemy): e is Boss => e.fight !== null;

/** Who a splash around the struck `e` also reaches, besides the swarm: the other boss, if `e` is one. */
export const othersThan = (world: World, e: Enemy): Boss[] => (isBoss(e) ? world.bosses.filter((b) => b !== e) : []);

/**
 * Turns an enemy into a boss with a fresh guard. Its health has to be final. For one of a pair, `pairHp`
 * is how many times its health alone that is: what it takes a second stays the same, so it lasts longer.
 */
export function enterFight(world: World, e: Enemy, kind: BossKind, pairHp?: number): Boss {
  const paired = pairHp !== undefined;
  const boss = Object.assign(e, { fight: { kind, guard: createGuard(), second: false, paired } });
  armGuard(world, boss, pairHp);
  world.bosses.push(boss);
  return boss;
}

/** Left alone by the one it came with: faster, and quicker to attack again. */
export const raging = (world: World, boss: Boss): boolean => boss.fight.paired && world.bosses.length === 1;
export const RAGE = { speed: 1.35, pause: 0.6 };
/** What the pauses between its attacks are multiplied by. */
export const haste = (world: World, boss: Boss): number => (raging(world, boss) ? RAGE.pause : 1);

/** These lead into more of the same attack, so its end can't be told yet. */
const OPENERS: ReadonlySet<EnemyPhase> = new Set(["chargeWindup", "spiralWindup", "cleaveWindup", "armsWindup"]);
const CALM: ReadonlySet<EnemyPhase> = new Set(["chase", "recover"]);
/** Seconds before the end of one boss's attack at which the other may start to show its own. */
const OVERLAP = 0.3;

/** While the Turbine plays the floor, which takes seconds, the Core still throws its rings. It never dashes then. */
export const floorPlayed = (world: World): boolean => world.bosses.some((b) => b.phase === "board" && !b.dead);

/**
 * Whether the other boss is in the middle of an attack. Two at once, a dash through a checkerboard
 * say, could leave nowhere to go, so the blows take turns while the warnings run on without a break.
 */
export function mustWait(world: World, boss: Boss): boolean {
  return world.bosses.some((b) => {
    if (b === boss || b.dead || CALM.has(b.phase)) return false;
    if (b.phase === "board" && boss.fight.kind === "core") return false;
    return OPENERS.has(b.phase) || b.phaseT > OVERLAP + DT / 2;
  });
}
