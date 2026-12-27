import { DT } from "./constants.ts";
import { airborne } from "./dash.ts";
import { hurtPlayer } from "./player.ts";
import { shotSource } from "./shot-source.ts";
import { stopsShot } from "./terrain/cover.ts";
import type { World } from "./types.ts";

export function updateShots(world: World): void {
  const { shots, player } = world;
  // Stasis: shots hang in the air, and still hurt if walked into.
  const dt = world.buffs.stasis > 0 ? 0 : DT;
  for (let i = shots.count - 1; i >= 0; i--) {
    const s = shots.items[i];
    s.px = s.x;
    s.py = s.y;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    const min = s.radius + player.radius;
    const blocked = stopsShot(world, s);
    const hit = !blocked && !airborne(world) && (s.x - player.x) ** 2 + (s.y - player.y) ** 2 < min * min;
    if (hit) hurtPlayer(world, s.damage, shotSource(s));
    if (blocked || hit || s.life <= 0) shots.release(i);
  }
}
