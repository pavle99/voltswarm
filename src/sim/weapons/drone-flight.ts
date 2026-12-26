/** How the Drones move: with momentum, a limited turn, and always back to the ship. */
import { DT } from "../constants.ts";
import type { Player } from "../types.ts";
import type { Drone } from "./drone-state.ts";

/** A drone that can't get round to its goal turns tighter by this much per second, so it never circles it for good. */
const IMPATIENCE = 1.6;
/** Share of its speed lost in the hardest turn. */
const BRAKE = 0.35;
/** Radians per second a drone drifts to its own side after ramming, so a pack comes back from different sides. */
const DRIFT = 2.4;
/** Beyond this far from the ship a drone on its way home gains speed with the distance, in case the ship jumps away. */
const CATCH_UP = 300;
/** Close enough to its place by the ship to dock. */
const DOCK = 60;
/** Share of the way to its place a docked drone covers per tick. */
const SETTLE = 0.2;

/** The way from one heading to another, in -PI..PI. */
function turnTo(from: number, to: number): number {
  const d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) return d - Math.PI * 2;
  return d < -Math.PI ? d + Math.PI * 2 : d;
}

function advance(d: Drone, speed: number): void {
  d.x += Math.cos(d.angle) * speed * DT;
  d.y += Math.sin(d.angle) * speed * DT;
}

/** Flies on, turning towards (x, y) as far as `turn` (radians per second) allows. */
export function flyTo(d: Drone, x: number, y: number, speed: number, turn: number): void {
  d.chase += DT;
  const off = turnTo(d.angle, Math.atan2(y - d.y, x - d.x));
  const most = turn * (1 + IMPATIENCE * d.chase) * DT;
  d.angle += Math.max(-most, Math.min(most, off));
  d.bank += (Math.max(-1, Math.min(1, off * 1.5)) - d.bank) * 0.2;
  advance(d, speed * (1 - (BRAKE * Math.min(Math.abs(off), Math.PI / 2)) / (Math.PI / 2)));
}

/** Shoots on past what it rammed, drifting to a side of its own. */
export function coast(d: Drone, index: number, speed: number): void {
  d.coast -= DT;
  const side = (index % 2 ? 1 : -1) * (0.4 + 0.3 * (index % 3));
  d.angle += side * DRIFT * DT;
  d.bank += (side * 0.5 - d.bank) * 0.2;
  advance(d, speed);
}

const place = { x: 0, y: 0 };

/** Its place in the formation: two wings behind the ship, in ranks of eight. */
function placeOf(player: Player, index: number): typeof place {
  const row = Math.floor(index / 2);
  const side = (index % 2 ? 1 : -1) * (30 + 13 * (row % 4));
  const back = 10 + 15 * (row % 4) + 24 * Math.floor(row / 4);
  place.x = player.x - player.faceX * back - player.faceY * side;
  place.y = player.y - player.faceY * back + player.faceX * side;
  return place;
}

/** Hovers beside the ship. */
export function hover(d: Drone, index: number, player: Player): void {
  const { x, y } = placeOf(player, index);
  d.x += (x - d.x) * SETTLE;
  d.y += (y - d.y) * SETTLE;
  d.angle += turnTo(d.angle, Math.atan2(player.faceY, player.faceX)) * SETTLE;
  d.bank *= 0.8;
}

/** Heads for its place by the ship. True once it is close enough to dock. */
export function flyHome(d: Drone, index: number, player: Player, speed: number, turn: number): boolean {
  const { x, y } = placeOf(player, index);
  const away = Math.hypot(player.x - d.x, player.y - d.y);
  flyTo(d, x, y, speed + 4 * Math.max(0, away - CATCH_UP), turn);
  return Math.hypot(x - d.x, y - d.y) < DOCK;
}
