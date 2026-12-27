import { clampToArena } from "./arena.ts";
import { DT } from "./constants.ts";
import { dashMove } from "./dash.ts";
import { pushOut } from "./terrain/cover.ts";
import { veilTakes } from "./traits/traits.ts";
import type { Input, World } from "./types.ts";
import { damageTaken } from "./upgrades/boon-info.ts";
import { tryRevive } from "./upgrades/mythics.ts";

export function movePlayer(world: World, input: Input): void {
  const p = world.player;
  p.px = p.x;
  p.py = p.y;
  if (p.invuln > 0) p.invuln -= DT;
  const len = Math.hypot(input.x, input.y);
  const nx = len > 0 ? input.x / len : 0;
  const ny = len > 0 ? input.y / len : 0;
  if (len > 0) {
    p.faceX = nx;
    p.faceY = ny;
  }
  if (!dashMove(world, input.dash === true) && len > 0) {
    p.x = clampToArena(p.x + nx * world.stats.moveSpeed * DT, p.radius);
    p.y = clampToArena(p.y + ny * world.stats.moveSpeed * DT, p.radius);
  }
  // Mid-dash it passes over cover; on its own or at the end of one it stays out.
  if (world.dash.ticks <= 0) pushOut(world.terrain, p, p.radius);
}

/** `source` only names what hit, for whoever reads the event. */
export function hurtPlayer(world: World, damage: number, source = "unknown"): void {
  const p = world.player;
  if (world.godMode || p.invuln > 0 || world.status !== "playing") return;
  if (veilTakes(world)) return;
  // Whole numbers keep the HUD honest.
  damage = Math.round(damage * damageTaken(world));
  p.hp -= damage;
  p.invuln = 0.6;
  world.events.push("hurt", p.x, p.y, damage, source);
  if (p.hp <= 0 && !tryRevive(world)) {
    p.hp = 0;
    world.status = "lost";
    world.events.push("death", p.x, p.y);
  }
}
