import { DT } from './constants.ts';
import { xpForLevel } from './world.ts';
import type { World } from './types.ts';

const PULL_START = 120;
const PULL_ACCEL = 1400;

export function dropGem(world: World, x: number, y: number, value: number): void {
  const g = world.gems.acquire();
  if (!g) {
    // Full: fold the XP into an existing gem so none is lost.
    world.gems.items[world.nextId++ % world.gems.count]!.value += value;
    return;
  }
  g.x = g.px = x;
  g.y = g.py = y;
  g.value = value;
  g.pulled = false;
  g.speed = PULL_START;
  g.dead = false;
}

export function gainXp(world: World, amount: number): void {
  const p = world.player;
  p.xp += amount;
  while (p.xp >= p.xpToNext) {
    p.xp -= p.xpToNext;
    p.level++;
    p.xpToNext = xpForLevel(p.level);
    world.pendingLevels++;
    world.events.push('levelup', p.x, p.y);
  }
}

export function updateGems(world: World): void {
  const { gems, player, stats } = world;
  const range2 = stats.pickupRadius * stats.pickupRadius;
  for (let i = gems.count - 1; i >= 0; i--) {
    const g = gems.items[i]!;
    g.px = g.x;
    g.py = g.y;
    const dx = player.x - g.x;
    const dy = player.y - g.y;
    const d2 = dx * dx + dy * dy;
    if (!g.pulled && d2 > range2) continue;
    g.pulled = true;
    g.speed += PULL_ACCEL * DT;
    const d = Math.sqrt(d2);
    const move = g.speed * DT;
    if (d <= move + player.radius) {
      world.events.push('pickup', g.x, g.y, g.value);
      gainXp(world, g.value);
      gems.release(i);
      continue;
    }
    g.x += (dx / d) * move;
    g.y += (dy / d) * move;
  }
}
