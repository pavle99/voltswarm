/** Boomerang, orbit's third form: the blades take turns flying out to a target and swinging back. */
import { cooldown, damageEnemy } from "../combat.ts";
import { DT, MAX_BLADES } from "../constants.ts";
import { touches } from "../enemies/enemy-core.ts";
import { eachNear } from "../near.ts";
import type { Blade, Enemy, World, WeaponState } from "../types.ts";
import { distanceInReach } from "./focus.ts";
import { parry } from "./orbit-parry.ts";
import type { Flight } from "./orbit-rig.ts";

export const BOOMERANG = {
  damage: 48,
  blades: 3,
  size: 26,
  /** How far off a target can be picked, and how far past it the blade turns. */
  range: 360,
  past: 20,
  minReach: 110,
  /** Half the width of the loop: it goes out on one side and comes back on the other. */
  width: 36,
  /** Seconds out and back, and from one blade's throw to its next. */
  flight: 0.85,
  cycle: 1.15,
  /** How close to the ship a waiting blade rides, and how fast those turn round it. */
  rest: 42,
  restSpin: 2.6,
  spin: 16,
  push: 8,
};

const flying = (f: Flight): boolean => f.ticks > 0;

/** The enemy nearest the ship that no blade was last thrown at; failing that, the nearest. */
function pick(world: World): Enemy | null {
  const { x, y } = world.player;
  const { flights, thrown } = world.rigs.orbit;
  const boss = world.boss;
  if (boss && thrown % 2 === 0 && distanceInReach(boss, x, y, BOOMERANG.range) >= 0) return boss;
  let best: Enemy | null = null;
  let bestScore = Infinity;
  eachNear(world, x, y, BOOMERANG.range, (e) => {
    const d = distanceInReach(e, x, y, BOOMERANG.range);
    if (d < 0) return;
    const taken = flights.some((f) => f.target === e.id);
    const score = d + (taken ? BOOMERANG.range * 2 : 0);
    if (score >= bestScore) return;
    best = e;
    bestScore = score;
  });
  return best;
}

/** Throws the first blade that is home, if there is one and something to throw it at. */
function launch(world: World, weapon: WeaponState, count: number): void {
  const flight = world.rigs.orbit.flights.find((f) => !flying(f));
  const target = flight && pick(world);
  if (!target) {
    weapon.timer = 0;
    return;
  }
  const { x, y } = world.player;
  flight.at = 0;
  flight.ticks = Math.max(2, Math.round(cooldown(world, BOOMERANG.flight) / DT));
  flight.angle = Math.atan2(target.y - y, target.x - x);
  flight.reach = Math.max(BOOMERANG.minReach, Math.hypot(target.x - x, target.y - y) + BOOMERANG.past);
  flight.target = target.id;
  flight.cut.length = 0;
  world.rigs.orbit.thrown++;
  weapon.timer = cooldown(world, BOOMERANG.cycle) / count;
  world.events.push("fire", x, y, 0, "boomerang");
}

/** Where the blade is now: at home, or along its loop. */
function place(world: World, flight: Flight, i: number, count: number, b: Blade): void {
  const { x, y } = world.player;
  if (!flying(flight)) {
    const at = world.time * BOOMERANG.restSpin + (i / count) * Math.PI * 2;
    b.x = x + Math.cos(at) * BOOMERANG.rest;
    b.y = y + Math.sin(at) * BOOMERANG.rest;
    b.angle = at;
    return;
  }
  const s = flight.at / flight.ticks;
  const out = flight.reach * Math.sin(Math.PI * s);
  const side = BOOMERANG.width * Math.sin(Math.PI * 2 * s);
  const cos = Math.cos(flight.angle);
  const sin = Math.sin(flight.angle);
  b.x = x + cos * out - sin * side;
  b.y = y + sin * out + cos * side;
  b.angle = world.time * BOOMERANG.spin + i;
}

/** Cuts what the blade touches, once a leg. */
function cut(world: World, flight: Flight, b: Blade, damage: number): void {
  eachNear(world, b.x, b.y, BOOMERANG.size, (e) => {
    if (e.dead || flight.cut.includes(e.id) || !touches(e, b.x, b.y, BOOMERANG.size)) return;
    flight.cut.push(e.id);
    const dx = e.x - b.x;
    const dy = e.y - b.y;
    const k = BOOMERANG.push / (Math.hypot(dx, dy) || 1);
    damageEnemy(world, e, damage, "orbit", dx * k, dy * k);
  });
}

function fly(world: World, flight: Flight, b: Blade, i: number, count: number, damage: number): void {
  if (flying(flight)) {
    flight.at++;
    // Turning for home, it may cut everything again.
    if (flight.at === Math.ceil(flight.ticks / 2)) flight.cut.length = 0;
    if (flight.at >= flight.ticks) flight.ticks = flight.at = 0;
  }
  b.px = b.x;
  b.py = b.y;
  place(world, flight, i, count, b);
  if (flying(flight)) cut(world, flight, b, damage);
}

export function updateBoomerang(world: World, weapon: WeaponState): void {
  const count = Math.min(MAX_BLADES, BOOMERANG.blades + world.stats.extraProjectiles);
  const damage = BOOMERANG.damage * weapon.boost;
  const { flights } = world.rigs.orbit;
  const { blades } = world;
  // Twin Core can be swapped away, and its blades with it.
  if (flights.length > count) flights.length = count;
  while (flights.length < count) flights.push({ at: 0, ticks: 0, angle: 0, reach: 0, target: 0, cut: [] });
  const before = blades.count;
  blades.count = Math.min(before, count);
  while (blades.count < count) blades.acquire();

  if (weapon.timer <= 0) launch(world, weapon, count);
  for (let i = 0; i < count; i++) {
    const b = blades.items[i];
    fly(world, flights[i], b, i, count, damage);
    // A new blade has no previous position, and one left from before evolving jumps home.
    if (i >= before) {
      b.px = b.x;
      b.py = b.y;
    }
  }
  parry(world, weapon, BOOMERANG.size, damage);
}
