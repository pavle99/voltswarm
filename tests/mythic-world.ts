/** What the Mythic tests share. */
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { defaultLoadout, type Loadout } from "../src/sim/meta/meta.ts";
import { step } from "../src/sim/step.ts";
import type { Enemy, EnemyKind, Input, MythicId, World } from "../src/sim/types.ts";
import { grantMythic } from "../src/sim/upgrades/apply.ts";
import { createWorld } from "../src/sim/world.ts";

/** An empty arena: no weapons, no crits, no level-ups, and nothing arrives by itself. */
export function emptyWorld(mythics: readonly MythicId[] = [], loadout: Partial<Loadout> = {}): World {
  const w = createWorld("mythic", [], { ...defaultLoadout(), ...loadout });
  w.weapons = [];
  w.godMode = true;
  w.spawnBudget = -1e9;
  w.nextElite = 1e9;
  w.player.xpToNext = 1e9;
  mythics.forEach((id, slot) => grantMythic(w, id, slot));
  w.stats.critChance = 0;
  w.events.clear();
  return w;
}

/** An enemy that stands still, is worth nothing and, unless told otherwise, survives. */
export function dummy(w: World, x: number, y: number, hp = 1e6, kind: EnemyKind = "bulwark"): Enemy {
  const e = addEnemy(w, kind, x, y)!;
  e.speed = 0;
  e.xp = 0;
  e.hp = e.maxHp = hp;
  return e;
}

export const lost = (e: Enemy): number => e.maxHp - e.hp;

export function run(w: World, ticks: number, input: Input = { x: 0, y: 0 }): void {
  for (let i = 0; i < ticks; i++) {
    w.events.clear();
    step(w, input);
  }
}

/** How many events of this type, and kind if given, are waiting to be drawn. */
export const seen = (w: World, type: string, kind?: string): number =>
  w.events.items.slice(0, w.events.count).filter((e) => e.type === type && (kind === undefined || e.kind === kind))
    .length;

/** Makes every enemy out there an elite. */
export function crown(w: World): void {
  for (let i = 0; i < w.enemies.count; i++) w.enemies.items[i].elite = true;
}
