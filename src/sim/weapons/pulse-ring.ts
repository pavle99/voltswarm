/** Sending out the pulse weapon's rings. */
import type { World } from "../types.ts";

const SPEED = 520;
/** Distance between the rings Splitter adds, so they arrive one after another. */
const ECHO_GAP = 90;
/** Damage of each extra ring Splitter adds, as a share of the first. */
export const ECHO_SHARE = 0.35;

/** A ring from (x, y), and the weaker echoes behind it. */
export function launchRings(
  world: World,
  x: number,
  y: number,
  radius: number,
  damage: number,
  undertow = false,
): void {
  for (let i = 0; i <= world.stats.extraProjectiles; i++) {
    const ring = world.rings.acquire();
    if (!ring) break;
    ring.x = x;
    ring.y = y;
    // Echoes start "below zero" and become visible once they grow past it.
    ring.radius = ring.prevRadius = -i * ECHO_GAP;
    ring.maxRadius = radius;
    ring.speed = SPEED;
    ring.damage = damage * (i > 0 ? ECHO_SHARE : 1);
    ring.id = world.nextId++;
    ring.hits.clear();
    ring.undertow = undertow;
    ring.returning = false;
    ring.dead = false;
  }
}
