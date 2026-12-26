import type { Budget } from "../feel.ts";
import type { ShipId } from "../sim/meta.ts";
import type { Atlas } from "./atlas.ts";
import type { BossArmour } from "./bossParts.ts";
import type { Debris, Piece } from "./debris.ts";
import type { Effects } from "./effects.ts";
import type { Layer } from "./layer.ts";
import type { DamageNumbers } from "./numbers.ts";
import type { KillKind } from "./renderer-palette.ts";
import type { Aftershocks, Wake } from "./renderer-state.ts";
import type { View } from "./renderer-view.ts";

/** Everything the drawing modules share. */
export interface Scene {
  readonly atlas: Atlas;
  readonly view: View;
  readonly wake: Wake;
  readonly aftershocks: Aftershocks;
  readonly effects: Effects;
  readonly armour: BossArmour;
  readonly debris: Debris;
  readonly damage: DamageNumbers;
  // Caps on the minor effects, so thousands of hits can't bury the screen or overwrite the big ones.
  readonly hitSparks: Budget;
  readonly deaths: Budget;
  readonly enemyPieces: ReadonlyMap<KillKind, Piece[]>;
  readonly shipPieces: Record<ShipId, Piece[]>;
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
