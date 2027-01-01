import { DT } from "../constants.ts";
import { ENDLESS_LEVEL_XP } from "../endless.ts";
import { gemMultiplier, luckOf } from "../luck.ts";
import { canOweMod, isModLevel } from "../mods/choice.ts";
import { mythicGem } from "../mythics/triggers.ts";
import { chargeGem } from "../passives/charge.ts";
import { repair } from "../repair.ts";
import { computeStats } from "../stats.ts";
import { pushOut } from "../terrain/cover.ts";
import type { Gem, World } from "../types.ts";
import { xpForLevel } from "./level-price.ts";

const PULL_START = 120;
const PULL_ACCEL = 1400;
/** Past this many gems on the floor, those lying close together combine. */
export const GEM_MERGE_FROM = 200;
const MERGE_EVERY = 30;
const MERGE_CELL = 70;
/** Which gem holds each cell during one merge. Reused, so merging doesn't allocate every time. */
const cells = new Map<number, Gem>();

/**
 * Folds each resting gem into the first one found in its cell. The total XP stays the same. Gems that Luck made
 * bigger only fold into their own kind, so their look stays true and doesn't spread to the whole floor.
 */
function mergeGems(world: World): void {
  const { gems } = world;
  cells.clear();
  for (let i = gems.count - 1; i >= 0; i--) {
    const g = gems.items[i];
    // Gems already flying to the player are left alone.
    if (g.pulled) continue;
    const cell = Math.floor(g.x / MERGE_CELL) * 100_000 + Math.floor(g.y / MERGE_CELL);
    const key = cell * 10 + g.multiplier;
    const into = cells.get(key);
    if (!into) {
      cells.set(key, g);
      continue;
    }
    into.value += g.value;
    gems.release(i);
  }
}

export function dropGem(world: World, x: number, y: number, value: number): void {
  const multiplier = gemMultiplier(world.rng.gem.next(), luckOf(world));
  const g = world.gems.acquire();
  if (!g) {
    // Full: fold the XP into an existing gem so none is lost.
    world.gems.items[world.nextId++ % world.gems.count].value += value * multiplier;
    return;
  }
  g.x = x;
  g.y = y;
  pushOut(world.terrain, g, 8);
  g.px = g.x;
  g.py = g.y;
  g.value = value * multiplier;
  g.multiplier = multiplier;
  g.pulled = false;
  g.speed = PULL_START;
  g.dead = false;
}

/** See `noteModLevel` in upgrades.ts. */
function oweMod(world: World): void {
  world.pendingMods++;
  if (!world.queue.hold) return;
  world.queue.counted++;
  world.boons.modLevels++;
}

/** In endless every level makes the hull bigger, and repairs by what it added where the run allows repair. */
function growHull(world: World): void {
  const p = world.player;
  const before = p.maxHp;
  world.boons.grown = (world.boons.grown ?? 0) + 1;
  world.stats = computeStats(world);
  p.maxHp = world.stats.maxHp;
  if (world.rules.healDrops) repair(world, p.maxHp - before);
}

export function gainXp(world: World, amount: number): void {
  const p = world.player;
  p.xp += amount;
  // A run saved in endless before the price was fixed still carries the old one.
  if (world.endless) p.xpToNext = ENDLESS_LEVEL_XP;
  while (p.xp >= p.xpToNext) {
    p.xp -= p.xpToNext;
    p.level++;
    p.xpToNext = world.endless ? ENDLESS_LEVEL_XP : xpForLevel(p.level);
    world.pendingLevels++;
    if (world.endless) growHull(world);
    // Once every weapon is full, levels stop owing a mod.
    if (isModLevel(p.level) && canOweMod(world)) oweMod(world);
    world.events.push("levelup", p.x, p.y);
  }
}

export function updateGems(world: World): void {
  const { gems, player, stats } = world;
  const range2 = stats.pickupRadius * stats.pickupRadius;
  if (gems.count > GEM_MERGE_FROM && world.tick % MERGE_EVERY === 0) mergeGems(world);
  for (let i = gems.count - 1; i >= 0; i--) {
    const g = gems.items[i];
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
      world.events.push("pickup", g.x, g.y, g.value);
      gainXp(world, g.value);
      mythicGem(world, g.value);
      chargeGem(world, g.value);
      gems.release(i);
      continue;
    }
    g.x += (dx / d) * move;
    g.y += (dy / d) * move;
  }
}
