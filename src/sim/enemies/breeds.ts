/**
 * Which kind of Drifter, Dart and Bulwark each stage has. Spawning code names the Grid's three;
 * `addEnemy` turns them into the stage's own. Everything else asks `breedOf` instead of listing names.
 */
import type { EnemyKind, StageId } from "../types.ts";

/** The Rift's and the Foundry's kinds, and the phases only they have (kin.ts). */
export type KinKind = "writher" | "skitter" | "burrower" | "roller" | "piston" | "anvil";
/** roll: a roller's burst of speed. rebound: a piston thrown back from its lunge. */
export type KinPhase = "roll" | "rebound";
type Breed = "drifter" | "dart" | "bulwark";

const BREEDS: Record<StageId, Record<Breed, EnemyKind>> = {
  grid: { drifter: "drifter", dart: "dart", bulwark: "bulwark" },
  rift: { drifter: "writher", dart: "skitter", bulwark: "burrower" },
  foundry: { drifter: "roller", dart: "piston", bulwark: "anvil" },
};

const BREED_OF = new Map<EnemyKind, Breed>(
  Object.values(BREEDS).flatMap((kinds) => (Object.keys(kinds) as Breed[]).map((b) => [kinds[b], b] as const)),
);

/** The breed a kind is one stage's version of, or the kind itself if it has no versions. */
export const breedOf = (kind: EnemyKind): EnemyKind => BREED_OF.get(kind) ?? kind;

/** What this stage spawns when `kind` is asked for. */
export const onStage = (kind: EnemyKind, stage: StageId): EnemyKind => BREEDS[stage][kind as Breed] ?? kind;
