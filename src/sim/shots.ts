import { DT } from './constants.ts';
import { hurtPlayer } from './player.ts';
import type { World } from './types.ts';

export function updateShots(world: World): void {
  const { shots, player } = world;
  for (let i = shots.count - 1; i >= 0; i--) {
    const s = shots.items[i]!;
    s.px = s.x;
    s.py = s.y;
    s.x += s.vx * DT;
    s.y += s.vy * DT;
    s.life -= DT;
    const min = s.radius + player.radius;
    const hit = (s.x - player.x) ** 2 + (s.y - player.y) ** 2 < min * min;
    if (hit) hurtPlayer(world, s.damage);
    if (hit || s.life <= 0) shots.release(i);
  }
}
