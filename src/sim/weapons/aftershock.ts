/**
 * Aftershock, pulse's third form: rings start where the ship was a moment ago,
 * and where strong enemies die.
 */
import { cooldown } from "../combat.ts";
import { DT } from "../constants.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { launchRings } from "./pulse-ring.ts";

export const AFTERSHOCK = {
  damage: 64,
  radius: 260,
  cooldown: 2.1,
  /** The ship's place is noted every `every` ticks, and a ring starts `samples` notes back. */
  every: 6,
  samples: 10,
  /** An elite, or anything this tough, is strong. */
  strongHp: 80,
  /** Seconds before another death can send out a ring, so rings can't chain off each other. */
  deathGap: 1.5,
};

const strong = (e: Enemy): boolean => !e.dead && (e.elite || e.maxHp >= AFTERSHOCK.strongHp);

function note(world: World): void {
  if (world.tick % AFTERSHOCK.every !== 0) return;
  const { trail } = world.rigs.pulse;
  trail.push(world.player.x, world.player.y);
  if (trail.length > AFTERSHOCK.samples * 2) trail.splice(0, 2);
}

function quake(world: World, weapon: WeaponState, x: number, y: number): void {
  launchRings(world, x, y, AFTERSHOCK.radius, AFTERSHOCK.damage * weapon.boost);
  world.events.push("fire", x, y, AFTERSHOCK.radius, "aftershock");
}

/**
 * A ring for a strong enemy that has died since last tick. Watched from here rather than told,
 * so it counts whatever killed it.
 */
function mourn(world: World, weapon: WeaponState): void {
  const rig = world.rigs.pulse;
  const alive = new Map<number, Enemy>();
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (strong(e)) alive.set(e.id, e);
  }
  const fallen = rig.watched.find((w) => !alive.has(w.id));
  rig.watched = Array.from(alive.values(), ({ id, x, y }) => ({ id, x, y }));
  if (!fallen || world.tick < rig.readyAt) return;
  rig.readyAt = world.tick + Math.round(cooldown(world, AFTERSHOCK.deathGap) / DT);
  quake(world, weapon, fallen.x, fallen.y);
}

export function updateAftershock(world: World, weapon: WeaponState): void {
  note(world);
  mourn(world, weapon);
  if (weapon.timer > 0) return;
  const { trail } = world.rigs.pulse;
  const { x, y } = world.player;
  quake(world, weapon, trail[0] ?? x, trail[1] ?? y);
  weapon.timer = cooldown(world, AFTERSHOCK.cooldown);
}
