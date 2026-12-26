import type { Budget } from "../../feel.ts";
import type { GameEvent } from "../../sim/events.ts";
import type { ShipId } from "../../sim/meta/meta.ts";
import type { World } from "../../sim/types.ts";
import type { Atlas } from "../art/atlas.ts";
import type { BossArmour } from "../art/bossParts.ts";
import type { Debris, Piece } from "../effects/debris.ts";
import type { Effects } from "../effects/effects.ts";
import type { DamageNumbers } from "../effects/numbers.ts";
import type { Strands } from "../effects/strands.ts";
import type { Layer } from "../layer.ts";
import type { KillKind } from "./palette.ts";
import type { Aftershocks, Wake } from "./state.ts";
import type { View } from "./view.ts";

/** Draws one of the simulation's events. */
export type Handler = (scene: Scene, e: GameEvent, world: World) => void;

/** Everything the drawing modules share. */
export interface Scene {
  readonly atlas: Atlas;
  readonly view: View;
  readonly wake: Wake;
  readonly aftershocks: Aftershocks;
  /** What is left of each plate's flash after its discharge, 1 to 0. */
  readonly flares: Float32Array;
  readonly effects: Effects;
  readonly strands: Strands;
  readonly armour: BossArmour;
  readonly debris: Debris;
  readonly damage: DamageNumbers;
  // Caps on the minor effects, so thousands of hits can't bury the screen or overwrite the big ones.
  readonly hitSparks: Budget;
  readonly deaths: Budget;
  readonly enemyPieces: ReadonlyMap<KillKind, Piece[]>;
  readonly shipPieces: Record<ShipId, Piece[]>;
  /** The Foundry's live plates. */
  readonly floor: Layer;
  readonly motes: Layer;
  readonly gems: Layer;
  readonly enemies: Layer;
  readonly warnings: Layer;
  readonly boss: Layer;
  readonly fx: Layer;
  readonly pickups: Layer;
  readonly top: Layer;
  readonly arrows: Layer;
  readonly bars: Layer;
  readonly numbers: Layer;
}
