/** Where a swinging hook goes: round the ship, never close to it, and never through the arena's edge. */
import { clampToArena } from "../arena.ts";
import { DT } from "../constants.ts";
import type { World } from "../types.ts";
import type { Hook } from "./hook-state.ts";

/** A catch stays at least this far from the ship, so swinging it can't hurt the player. */
const SAFE = 130;
/** For rounding, when a spot is checked against that distance. */
const ROUNDING = 1;
/** Units a second the cable is reeled in, and let out: something caught beside the ship is thrust away from it. */
const REEL = 620;
const PAY_OUT = 1100;
/** Most a hook moves in a tick: after a blink the catch is pulled along instead of appearing beside the ship. */
const MAX_STEP = 46;
/** Radians a second a hook gains or loses to find its place in the circle. */
const CATCH_UP = 2.6;
/** Radians tried at a time when looking for a way off the wall. */
const WALL_STEP = 0.1;

const TAU = Math.PI * 2;

/** An angle brought into [-PI, PI]. */
const wrap = (a: number): number => a - TAU * Math.round(a / TAU);
const limit = (v: number, most: number): number => Math.max(-most, Math.min(most, v));

/** The wanted spot for an angle, kept inside the arena. */
const spot = { x: 0, y: 0, distance: 0 };

function aimAt(world: World, angle: number, length: number, size: number): void {
  const { x, y } = world.player;
  spot.x = clampToArena(x + Math.cos(angle) * length, size);
  spot.y = clampToArena(y + Math.sin(angle) * length, size);
  spot.distance = Math.hypot(spot.x - x, spot.y - y);
}

/** The least distance to the ship right now. A catch taken closer than SAFE gets there as the cable runs out. */
const floorOf = (h: Hook): number => Math.min(SAFE, h.length) - ROUNDING;

/** Swings back where the wall leaves too little room between it and the ship. */
function bounce(world: World, h: Hook): void {
  h.spin = -h.spin;
  h.turned = 0;
  for (let tried = 0; tried < TAU && spot.distance < floorOf(h); tried += WALL_STEP) {
    h.angle += h.spin * WALL_STEP;
    aimAt(world, h.angle, h.length, h.size);
  }
}

/** Moves a catch that is too close to the ship to the nearest free spot at a safe distance. */
export function keepOff(world: World, h: Hook): void {
  const { x, y } = world.player;
  if (Math.hypot(h.x - x, h.y - y) >= floorOf(h)) return;
  const angle = Math.atan2(h.y - y, h.x - x);
  // Straight out first, then further and further to either side of that.
  for (let i = 0; i * WALL_STEP < TAU; i++) {
    const off = Math.ceil(i / 2) * WALL_STEP;
    aimAt(world, angle + (i % 2 ? off : -off), Math.min(SAFE, h.length), h.size);
    if (spot.distance >= floorOf(h)) break;
  }
  h.x = spot.x;
  h.y = spot.y;
}

/** Moves the hook one tick along its circle. `speed` is in radians a second. */
export function swingOn(world: World, h: Hook, length: number, speed: number): void {
  let turn = speed * h.spin * DT;
  // One that came back from the wall has lost its place for good.
  if (h.spin > 0) turn += limit(wrap(h.lane + world.tick * DT * speed - h.angle - turn), CATCH_UP * DT);
  h.angle = wrap(h.angle + turn);
  h.turned += Math.abs(turn);
  h.length = Math.max(Math.min(h.length + PAY_OUT * DT, length), h.length - REEL * DT);
  aimAt(world, h.angle, h.length, h.size);
  if (h.size > 0 && spot.distance < floorOf(h)) bounce(world, h);
  const dx = spot.x - h.x;
  const dy = spot.y - h.y;
  const k = Math.min(1, MAX_STEP / (Math.hypot(dx, dy) || 1));
  h.x += dx * k;
  h.y += dy * k;
  if (h.size > 0) keepOff(world, h);
}
