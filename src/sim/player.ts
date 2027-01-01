import { clampToArena } from "./arena.ts";
import { DT } from "./constants.ts";
import { dashMove } from "./dash.ts";
import { shedAfterimage } from "./decoy/decoy.ts";
import { rememberHit } from "./last-hits.ts";
import { updateMomentum } from "./passives/bonus.ts";
import { shieldHit } from "./repair.ts";
import { scar } from "./scars.ts";
import { pushOut } from "./terrain/cover.ts";
import { veilTakes } from "./traits/traits.ts";
import type { Input, World } from "./types.ts";
import { damageTaken } from "./upgrades/boon-info.ts";
import { tryRevive } from "./upgrades/mythics.ts";
import { cageShare } from "./weapons/faraday-shield.ts";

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
  const dashed = dashMove(world, input.dash === true);
  if (!dashed && len > 0) {
    p.x = clampToArena(p.x + nx * world.stats.moveSpeed * DT, p.radius);
    p.y = clampToArena(p.y + ny * world.stats.moveSpeed * DT, p.radius);
  }
  // Mid-dash it passes over cover; on its own or at the end of one it stays out.
  if (world.dash.ticks <= 0) pushOut(world.terrain, p, p.radius);
  // A blink leaves no distance between px and x, and pushing into a wall or cover gets nowhere.
  updateMomentum(world, dashed || Math.hypot(p.x - p.px, p.y - p.py) > 0.1);
}

/** `source` only names what hit, for whoever reads the event or the last hits. */
export function hurtPlayer(world: World, damage: number, source = "unknown"): void {
  const p = world.player;
  if (world.godMode || p.invuln > 0 || world.status !== "playing") return;
  if (veilTakes(world)) return;
  // Whole numbers keep the HUD honest.
  damage = Math.round(damage * damageTaken(world) * cageShare(world, source));
  const lost = shieldHit(world, damage);
  p.hp -= lost;
  if (lost > 0) scar(world);
  p.invuln = 0.6;
  rememberHit(world, damage, source);
  world.events.push("hurt", p.x, p.y, damage, source);
  if (p.hp <= 0 && !tryRevive(world)) {
    p.hp = 0;
    world.status = "lost";
    world.events.push("death", p.x, p.y);
  } else if (lost > 0) shedAfterimage(world);
}
