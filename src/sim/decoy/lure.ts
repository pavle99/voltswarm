/**
 * Who an enemy goes for: the ship, or one of Mirage's decoys. Common enemies fall for a decoy; elites,
 * the Reaver and bosses never do, or the ship could take them out of the fight. What a lured enemy
 * would do to the ship it does to the decoy: walk and lunge at it, shoot at it, blink next to it,
 * string a wire to it or charge the plate under it. A Siphon drags nothing while lured, and a swarm's
 * march holds its course until it is over.
 */
import { anchored } from "../enemies/enemy-core.ts";
import type { Enemy, World } from "../types.ts";
import { DECOY, TURN } from "./tuning.ts";

/** One decoy. Plain data, so a saved run keeps it. */
export interface Decoy {
  x: number;
  y: number;
  /** The way the ship faced, for drawing it. */
  faceX: number;
  faceY: number;
  /** Seconds until it explodes. Below zero it is gone, and its enemies are turning back. */
  left: number;
}

/** What an enemy goes for. A decoy faces nowhere, so nothing aims ahead of it. */
export interface Mark {
  x: number;
  y: number;
  faceX: number;
  faceY: number;
}

/** One object for every answer that is not the ship: read it before asking again. */
const mark: Mark = { x: 0, y: 0, faceX: 0, faceY: 0 };

/** How far back towards the ship an enemy has turned from a decoy that is gone: 0 not yet, 1 fully. */
const turned = (decoy: Decoy, e: Enemy): number =>
  Math.min(1, Math.max(0, (-decoy.left - (e.id % TURN.steps) * TURN.stagger) / TURN.seconds));

/** The ship itself if the enemy has fallen for nothing, so callers can tell by comparing. */
export function markOf(world: World, e: Enemy): Mark {
  const { decoys, player } = world;
  if (decoys.length === 0 || e.elite || anchored(e)) return player;
  let found: Decoy | null = null;
  let back = 1;
  let nearest = DECOY.lure * DECOY.lure;
  for (const decoy of decoys) {
    const d2 = (decoy.x - e.x) ** 2 + (decoy.y - e.y) ** 2;
    if (d2 > DECOY.lure * DECOY.lure) continue;
    const k = decoy.left > 0 ? 0 : turned(decoy, e);
    // One still standing beats one that is gone; between equals the nearer.
    if (k > back || (k === back && d2 >= nearest)) continue;
    found = decoy;
    back = k;
    nearest = d2;
  }
  if (!found || back >= 1) return player;
  mark.x = found.x + (player.x - found.x) * back;
  mark.y = found.y + (player.y - found.y) * back;
  return mark;
}
