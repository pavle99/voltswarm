/**
 * Cover against whatever moved this tick. Enemies slide round it rather than stopping: one coming
 * straight on would otherwise stand against it for good, and a swarm would pile up behind.
 * Bosses and the Reaver pass over it.
 */
import { DT } from "../constants.ts";
import { anchored } from "../enemies/enemy-core.ts";
import type { Enemy, World } from "../types.ts";
import { pushOut } from "./cover.ts";
import type { Cover } from "./terrain-state.ts";

/** The most an enemy slides along cover in one tick: about the speed of a lunge. */
const SLIDE_STEP = 9;
/** Below this share of its movement going sideways it counts as head on, and its id picks a side. */
const HEAD_ON = 0.2;

function slide(c: Cover, e: Enemy): void {
  const dx = e.x - c.x;
  const dy = e.y - c.y;
  const min = c.radius + e.radius;
  const d2 = dx * dx + dy * dy;
  if (d2 >= min * min) return;
  const d = Math.sqrt(d2);
  const nx = d > 0 ? dx / d : 1;
  const ny = d > 0 ? dy / d : 0;
  const mx = e.x - e.px;
  const my = e.y - e.py;
  // How much of this tick's movement already goes round, one way or the other.
  const round = my * nx - mx * ny;
  const clear = Math.abs(round) > HEAD_ON * Math.hypot(mx, my);
  const side = clear ? Math.sign(round) : e.id % 2 === 0 ? 1 : -1;
  // What it lost against the face it gets back along it.
  const step = Math.min(min - d, Math.max(e.speed * DT, SLIDE_STEP)) * side;
  e.x = c.x + nx * min - ny * step;
  e.y = c.y + ny * min + nx * step;
}

/** After the enemies have moved and before the grid is rebuilt. */
export function blockCrowd(world: World): void {
  const { cover } = world.terrain;
  if (cover.length === 0) return;
  const { enemies, player, dash } = world;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (anchored(e)) continue;
    for (let k = 0; k < cover.length; k++) slide(cover[k], e);
  }
  // A Siphon may have dragged the ship into one. Mid-dash it is passing over.
  if (dash.ticks <= 0) pushOut(world.terrain, player, player.radius);
}
