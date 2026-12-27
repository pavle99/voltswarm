import { clampToArena } from "../arena.ts";
import { cooldown, damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
/** Harpoon: hooks the toughest enemy in reach and swings it round the ship, through the others. */
import { anchored } from "../enemies/enemy-core.ts";
import { pushOut } from "../terrain/cover.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { catchOf, claim, daze, findCatches, nextTarget, plough, splash, type Search } from "./harpoon-hits.ts";
import { keepOff, swingOn } from "./harpoon-swing.ts";
import { MAX_HOOKS, type Hook } from "./hook-state.ts";

/** Units a second. */
const FLY_SPEED = 1150;
const HOME_SPEED = 2000;
const FLING_SPEED = 950;
/** Seconds each of those takes at most. */
const FLY_SECONDS = 0.7;
const HOME_SECONDS = 0.3;
const FLING_SECONDS = 0.2;
/** Damage of the fling to the catch, and to what it is flung through, in hits. */
const FLING_HIT = 2;
const FLING_PLOUGH = 1.5;
/** Charges into a boss, in hits: it can't be swung, so the cable makes up for it. */
const BOSS_CHARGE = 2.5;
/** Seconds before a hook that lost its catch can take the next one it runs into. */
const RECATCH = 0.15;
/** The cable breaks when something it is stuck in gets this far beyond the reach. */
const SLACK = 160;
/** How deep the head sits in what it is stuck in, as a share of the radius. */
const DEPTH = 0.7;
/** How much bigger an impact of the great harpoon's charges looks. */
const HEAVY = 40;
/** Seconds until it looks again when there is nothing to throw at. */
const RETRY = 0.1;

/** Levels 1 and 2 hit harder and throw sooner than the growth below would: a run can start with only this. */
const EARLY = [
  { damage: 17, cooldown: 2.35 },
  { damage: 20, cooldown: 2.32 },
];

/** `hold` is how long a catch is swung, `pace` the seconds between two charges down the cable. */
export function harpoonStats(level: number) {
  const early = EARLY[level - 1];
  return {
    damage: early?.damage ?? 9 + 7 * (level - 1),
    hold: 1.5 + 0.2 * (level - 1),
    cooldown: early?.cooldown ?? 2.6 - 0.15 * (level - 1),
    hooks: 1,
    reach: 340 + 15 * (level - 1),
    length: 165 + 7 * (level - 1),
    spin: 5.4,
    pace: 0.5,
  };
}

/** Dragnet, the crowd path: a ring of hooks, evenly spread, on a longer cable. */
export const DRAGNET = { damage: 24, hold: 3, cooldown: 3.1, hooks: 4, reach: 400, length: 215, spin: 4.6, pace: 0.5 };

/**
 * Impaler, the focus path: stays stuck and drives a charge down the cable every `pace`. `splash` of it reaches
 * the others within `around`. Extra harpoons are smaller ones for the next toughest, worth `side` of the damage,
 * or `sideOnBoss` where they would only add to the great one.
 */
export const IMPALER = {
  damage: 250,
  hold: 3.2,
  cooldown: 3.4,
  hooks: 1,
  reach: 420,
  length: 170,
  spin: 5,
  pace: 0.45,
  splash: 0.3,
  around: 105,
  side: 0.25,
  sideOnBoss: 0.1,
};

type HookStats = ReturnType<typeof harpoonStats>;

function formStats(weapon: WeaponState): HookStats {
  if (weapon.evolved === "dragnet") return DRAGNET;
  return weapon.evolved === "impaler" ? IMPALER : harpoonStats(weapon.level);
}

/** What one update of the weapon works with. */
interface Shot {
  stats: HookStats;
  /** With the weapon's boost. */
  damage: number;
  impaler: boolean;
}

/** The metal hits something. `size` is how big that looks, in world units. */
const bite = (world: World, h: Hook, size: number): void =>
  world.events.push("fire", h.x, h.y, size, "harpoonbite", world.player.x, world.player.y);

function enter(h: Hook, phase: Hook["phase"], seconds: number): void {
  h.phase = phase;
  h.clock = seconds;
}

function reelIn(h: Hook): void {
  h.target = -1;
  h.size = 0;
  enter(h, "home", HOME_SECONDS);
}

/** Starts circling from wherever the hook is. */
function startSwing(world: World, h: Hook): void {
  const { x, y } = world.player;
  h.angle = Math.atan2(h.y - y, h.x - x);
  h.length = Math.hypot(h.x - x, h.y - y);
  h.turned = 0;
  enter(h, "swing", 0);
}

/** The Impaler's great harpoon always takes the very toughest; its side ones spread out while they can. */
function searchFor(shot: Shot, great: boolean): Search {
  const taken = !shot.impaler ? "never" : great ? "any" : "last";
  return { reach: shot.stats.reach, taken, within: Math.PI, angle: 0 };
}

/** Nothing on the hook: the Impaler takes it back, the others swing it bare. */
function miss(world: World, h: Hook, shot: Shot): void {
  h.target = -1;
  h.size = 0;
  if (shot.impaler) reelIn(h);
  else startSwing(world, h);
}

/** The enemy it was after is gone: on to the next one. */
function moveOn(world: World, h: Hook, shot: Shot): void {
  const next = nextTarget(world, searchFor(shot, h.share === 1));
  if (!next) {
    miss(world, h, shot);
    return;
  }
  h.size = 0;
  claim(h, next);
  enter(h, "fly", FLY_SECONDS);
}

/** Moves the hook to an enemy, which a knock can have thrown over the arena's edge. */
function takeAt(h: Hook, e: Enemy): void {
  h.size = e.radius;
  h.x = clampToArena(e.x, e.radius);
  h.y = clampToArena(e.y, e.radius);
}

/** It reached its enemy. The boss can't be swung, and the Impaler doesn't want to. */
function hookUp(world: World, h: Hook, e: Enemy, shot: Shot): void {
  takeAt(h, e);
  daze(e);
  h.pace = cooldown(world, shot.stats.pace);
  h.beat = h.pace;
  bite(world, h, e.radius);
  damageEnemy(world, e, shot.damage * h.share, "harpoon");
  if (shot.impaler || anchored(e)) enter(h, "stick", 0);
  else startSwing(world, h);
}

function fly(world: World, h: Hook, shot: Shot): void {
  const e = catchOf(h);
  if (!e) {
    moveOn(world, h, shot);
    return;
  }
  if (h.clock <= 0) {
    miss(world, h, shot);
    return;
  }
  const dx = e.x - h.x;
  const dy = e.y - h.y;
  const d = Math.hypot(dx, dy);
  h.angle = Math.atan2(dy, dx);
  if (d <= FLY_SPEED * DT + e.radius) {
    hookUp(world, h, e, shot);
    return;
  }
  h.x += (dx / d) * FLY_SPEED * DT;
  h.y += (dy / d) * FLY_SPEED * DT;
  plough(world, h, shot.impaler ? shot.damage * IMPALER.splash : shot.damage);
}

/** Puts the catch where the hook is, whatever it did by itself this tick. */
function carry(world: World, h: Hook, e: Enemy): void {
  e.x = h.x;
  e.y = h.y;
  // The hook swings over cover; what hangs on it goes round.
  pushOut(world.terrain, e, e.radius);
  e.px = h.px;
  e.py = h.py;
  daze(e);
}

/** Counts down to the next charge. True when it arrives. */
function charged(world: World, h: Hook, pace: number): boolean {
  h.beat -= DT;
  if (h.beat > 0) return false;
  h.pace = cooldown(world, pace);
  h.beat += h.pace;
  return true;
}

function release(world: World, h: Hook): void {
  const { x, y } = world.player;
  const d = Math.hypot(h.x - x, h.y - y) || 1;
  const nx = (h.x - x) / d;
  const ny = (h.y - y) / d;
  // Mostly outward, partly the way it was swinging.
  h.vx = (nx * 0.85 - ny * h.spin * 0.53) * FLING_SPEED;
  h.vy = (ny * 0.85 + nx * h.spin * 0.53) * FLING_SPEED;
  enter(h, "fling", FLING_SECONDS);
}

/** The hold is over: a catch is flung away, a bare hook comes back. */
function endSwing(world: World, h: Hook, e: Enemy | null): void {
  if (e) release(world, h);
  else reelIn(h);
}

/** The bare hook takes an enemy it has just run into. */
function recatch(world: World, h: Hook, e: Enemy): void {
  claim(h, e);
  daze(e);
  takeAt(h, e);
  bite(world, h, e.radius);
}

function swingBare(world: World, h: Hook, shot: Shot): void {
  // It has just lost its catch.
  if (h.size > 0) h.clock = RECATCH;
  h.target = -1;
  h.size = 0;
  swingOn(world, h, shot.stats.length, shot.stats.spin);
  const struck = plough(world, h, shot.damage);
  if (struck && h.clock <= 0) recatch(world, h, struck);
}

function swingCatch(world: World, h: Hook, e: Enemy, shot: Shot): void {
  swingOn(world, h, shot.stats.length, shot.stats.spin);
  carry(world, h, e);
  plough(world, h, shot.damage);
  if (charged(world, h, shot.stats.pace)) damageEnemy(world, e, shot.damage * h.share, "harpoon");
}

function swing(world: World, h: Hook, shot: Shot): void {
  const e = catchOf(h);
  if (h.life <= 0) endSwing(world, h, e);
  else if (e) swingCatch(world, h, e, shot);
  else swingBare(world, h, shot);
}

function fling(world: World, h: Hook, shot: Shot): void {
  const e = catchOf(h);
  if (!e) {
    reelIn(h);
    return;
  }
  h.x = clampToArena(h.x + h.vx * DT, h.size);
  h.y = clampToArena(h.y + h.vy * DT, h.size);
  keepOff(world, h);
  carry(world, h, e);
  plough(world, h, shot.damage * FLING_PLOUGH);
  if (h.clock > 0) return;
  bite(world, h, e.radius);
  damageEnemy(world, e, shot.damage * h.share * FLING_HIT, "harpoon");
  reelIn(h);
}

/** One charge arriving in the enemy it is stuck in. Side harpoons stay quiet: there can be many. */
function charge(world: World, h: Hook, e: Enemy, shot: Shot): void {
  const share = shot.impaler && h.share < 1 && e.kind === "boss" ? IMPALER.sideOnBoss : h.share;
  const amount = shot.damage * share * (shot.impaler ? 1 : BOSS_CHARGE);
  if (h.share === 1) bite(world, h, e.radius + (shot.impaler ? HEAVY : 0));
  if (shot.impaler) splash(world, e, IMPALER.around, amount * IMPALER.splash);
  damageEnemy(world, e, amount, "harpoon");
}

function stick(world: World, h: Hook, shot: Shot): void {
  const { player } = world;
  const e = catchOf(h);
  if (h.life <= 0) {
    reelIn(h);
    return;
  }
  const d = e ? Math.hypot(e.x - player.x, e.y - player.y) || 1 : 0;
  if (!e || d > shot.stats.reach + SLACK + e.radius) {
    moveOn(world, h, shot);
    return;
  }
  if (!anchored(e)) {
    // Pinned: whatever step it took this tick is taken back.
    e.x = e.px;
    e.y = e.py;
    daze(e);
  }
  h.angle = Math.atan2(e.y - player.y, e.x - player.x);
  // In the side that faces the ship.
  h.x = e.x - Math.cos(h.angle) * e.radius * DEPTH;
  h.y = e.y - Math.sin(h.angle) * e.radius * DEPTH;
  if (charged(world, h, shot.stats.pace)) charge(world, h, e, shot);
}

function home(world: World, h: Hook): void {
  const dx = world.player.x - h.x;
  const dy = world.player.y - h.y;
  const d = Math.hypot(dx, dy);
  const move = Math.min(d, HOME_SPEED * DT);
  if (d <= move) h.clock = 0;
  if (d > 0) {
    h.x += (dx / d) * move;
    h.y += (dy / d) * move;
  }
}

const PHASES: Record<Hook["phase"], (world: World, h: Hook, shot: Shot) => void> = { fly, swing, stick, fling, home };

/** Returns false once the hook is back at the ship. */
function updateHook(world: World, h: Hook, shot: Shot): boolean {
  h.px = h.x;
  h.py = h.y;
  h.clock -= DT;
  if (h.phase === "swing" || h.phase === "stick") h.life -= DT;
  PHASES[h.phase](world, h, shot);
  return h.phase !== "home" || h.clock > 0;
}

/** Throws one harpoon at `target`, or without one lets it out to circle at `lane`. */
function launch(world: World, shot: Shot, target: Enemy | null, lane: number, share: number): void {
  const h = world.hooks.acquire();
  if (!h) return;
  const { x, y } = world.player;
  h.x = h.px = x;
  h.y = h.py = y;
  h.target = -1;
  h.size = 0;
  h.life = shot.stats.hold;
  h.spin = 1;
  h.lane = lane;
  h.pace = cooldown(world, shot.stats.pace);
  h.beat = h.pace;
  h.share = share;
  h.length = h.turned = h.vx = h.vy = 0;
  h.angle = target ? Math.atan2(target.y - y, target.x - x) : lane + world.tick * DT * shot.stats.spin;
  if (target) claim(h, target);
  enter(h, target ? "fly" : "swing", target ? FLY_SECONDS : 0);
  world.events.push("fire", x, y, share, "harpoon", x + Math.cos(h.angle), y + Math.sin(h.angle));
}

/** A volley: the first harpoon at the toughest enemy, the others spread evenly round the ship from there. */
function throwAll(world: World, weapon: WeaponState, shot: Shot): void {
  const { stats, impaler } = shot;
  const count = stats.hooks + world.stats.extraProjectiles;
  const first = world.hooks.count + count <= MAX_HOOKS ? nextTarget(world, searchFor(shot, true)) : null;
  if (!first) {
    weapon.timer = RETRY;
    return;
  }
  weapon.timer = cooldown(world, stats.cooldown);
  const { x, y } = world.player;
  const angle = Math.atan2(first.y - y, first.x - x);
  const lane = angle - world.tick * DT * stats.spin;
  launch(world, shot, first, lane, 1);
  const search = searchFor(shot, false);
  // The Dragnet looks in every direction, so its catches start out spread.
  if (weapon.evolved === "dragnet") search.within = Math.PI / count;
  for (let i = 1; i < count; i++) {
    const turn = (i / count) * Math.PI * 2;
    search.angle = angle + turn;
    const target = nextTarget(world, search);
    if (target || !impaler) launch(world, shot, target, lane + turn, impaler ? IMPALER.side : 1);
  }
}

export function updateHarpoon(world: World, weapon: WeaponState): void {
  const { hooks } = world;
  const stats = formStats(weapon);
  const shot = { stats, damage: stats.damage * weapon.boost, impaler: weapon.evolved === "impaler" };
  findCatches(world);
  for (let i = hooks.count - 1; i >= 0; i--) if (!updateHook(world, hooks.items[i], shot)) hooks.release(i);
  if (weapon.timer <= 0) throwAll(world, weapon, shot);
}
