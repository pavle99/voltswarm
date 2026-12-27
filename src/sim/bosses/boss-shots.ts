import { ruleNow } from "../meta/threat.ts";
import { tagShot } from "../shot-source.ts";
import type { World } from "../types.ts";

/**
 * Sends one boss shot out at `angle`, starting `rim` away from (x, y).
 * False when the pool is full.
 */
export function radialShot(
  world: World,
  x: number,
  y: number,
  rim: number,
  angle: number,
  speed: number,
  damage: number,
  life: number,
  source: string,
): boolean {
  const s = world.shots.acquire();
  if (!s) return false;
  s.vx = Math.cos(angle) * speed;
  s.vy = Math.sin(angle) * speed;
  s.x = s.px = x + Math.cos(angle) * rim;
  s.y = s.py = y + Math.sin(angle) * rim;
  s.radius = 8;
  s.damage = damage * ruleNow(world, "enemyDamage");
  s.life = life;
  s.near = 0;
  s.dead = false;
  tagShot(s, source);
  return true;
}
