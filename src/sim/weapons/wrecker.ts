/**
 * Wrecking Ball, the Harpoon's third form: the hooked enemy is towed behind the ship, wagging on its line and
 * whipping round every turn, and smashes what it swings into. Bosses and the mini-boss can't be hooked: the
 * ball is slung into them instead, and with nothing to tow the bare harpoon strikes them.
 */
import { clampToArena } from "../arena.ts";
import { cooldown, damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { anchored, touches } from "../enemies/enemy-core.ts";
import { OVERLOAD } from "../mods/tuning.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { catchOf, claim, daze, findCatches, GAP, nextTarget, plough, type Search } from "./harpoon-hits.ts";
import { age, approach, bite, carry, enter, FLY_SECONDS, home, measure, reelIn, takeAt } from "./harpoon-line.ts";
import { keepOff } from "./harpoon-swing.ts";
import { MAX_HOOKS, type Hook } from "./hook-state.ts";
import { letGo } from "./keg.ts";

export const WRECKER = {
  /** One smash of the ball, before its size counts. */
  damage: 360,
  /** Seconds a catch lasts on the line, and seconds before the next one is thrown. */
  hold: 5,
  cooldown: 0.2,
  reach: 380,
  length: 165,
  /** World units the ball hits beyond what its size gives. */
  wide: 80,
  /** How far it wags to each side, radians, and how fast, in radians a second. */
  wag: 1.25,
  beat: 3.4,
  /** How hard the line pulls the ball back behind the ship, and how fast its swing dies down. */
  pull: 30,
  drag: 3,
  /** A ball at this speed smashes at full strength; a still one at `still` of it. */
  fast: 420,
  still: 0.55,
  /** Seconds between two slings into a boss, what one does in smashes, and how fast it goes. */
  slam: 1.2,
  slamHit: 5,
  slamSpeed: 1100,
  /** What the bare harpoon does to a boss, and what a worn-out catch takes as it is thrown off, in smashes. */
  strike: 2.5,
  wear: 2,
  /** A ball is let go seldom, so its keg counts as this many smashes. */
  keg: 2.5,
};

/** Seconds a worn-out catch flies before it lands, and its speed. */
const FLING_SECONDS = 0.2;
const FLING_SPEED = 950;
/** Radians between two balls towed at once. */
const SPREAD = 1.1;
const TAU = Math.PI * 2;

const wrap = (a: number): number => a - TAU * Math.round(a / TAU);

/** What one update of the weapon works with. */
interface Tow {
  weapon: WeaponState;
  /** One smash, with the weapon's boost. */
  damage: number;
  /** Below 1 under Overload: it has no steady recharge, so its smashes come further apart. */
  rate: number;
  /** The nearest boss or mini-boss in reach. */
  foe: Enemy | null;
}

function anchoredNear(world: World): Enemy | null {
  const { enemies, player } = world;
  let best: Enemy | null = null;
  let least = Infinity;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.dead || !anchored(e) || !touches(e, player.x, player.y, WRECKER.reach)) continue;
    const away = Math.hypot(e.x - player.x, e.y - player.y);
    if (away >= least) continue;
    best = e;
    least = away;
  }
  return best;
}

const loose: Search = { reach: WRECKER.reach, taken: "never", within: Math.PI, angle: 0, loose: true };

/** The throw goes again only after the weapon's recharge. */
function rest(world: World, h: Hook, tow: Tow): void {
  tow.weapon.timer = cooldown(world, WRECKER.cooldown);
  reelIn(h);
}

/** The ball starts trailing from wherever it is. `life` runs on. */
function trail(world: World, h: Hook): void {
  measure(world, h);
  h.vx = h.vy = 0;
  h.beat = h.pace = cooldown(world, WRECKER.slam);
  enter(h, "swing", 0);
}

/** It reached its enemy: a loose one goes on the line, a boss just takes the blow. */
function arrive(world: World, h: Hook, e: Enemy, tow: Tow): void {
  takeAt(h, e);
  bite(world, h, e.radius);
  if (anchored(e)) {
    damageEnemy(world, e, tow.damage * WRECKER.strike, "harpoon");
    h.size = 0;
    rest(world, h, tow);
    return;
  }
  daze(e);
  trail(world, h);
}

function fly(world: World, h: Hook, tow: Tow): void {
  let e = catchOf(h);
  if (!e) {
    e = nextTarget(world, loose);
    if (e) claim(h, e);
  }
  if (!e || h.clock <= 0) {
    reelIn(h);
    return;
  }
  if (approach(h, e)) arrive(world, h, e, tow);
}

/** Swings the ball one tick: pulled towards its place behind the ship, which wags from side to side. */
function drag(world: World, h: Hook, tow: Tow): void {
  const { player } = world;
  const wag = Math.sin(world.tick * DT * WRECKER.beat * tow.rate + h.lane) * WRECKER.wag;
  const behind = Math.atan2(-player.faceY, -player.faceX) + h.lane + wag;
  // `vx` is its angular velocity while it trails.
  h.vx += (wrap(behind - h.angle) * WRECKER.pull - h.vx * WRECKER.drag) * DT;
  h.angle = wrap(h.angle + h.vx * DT);
  h.length += (WRECKER.length - h.length) * 0.15;
  h.x = clampToArena(player.x + Math.cos(h.angle) * h.length, h.size);
  h.y = clampToArena(player.y + Math.sin(h.angle) * h.length, h.size);
  keepOff(world, h);
}

/** Smashes what the ball is on. The faster it goes, the harder. */
function smash(world: World, h: Hook, tow: Tow): void {
  const speed = Math.hypot(h.x - h.px, h.y - h.py) / DT;
  const force = WRECKER.still + (1 - WRECKER.still) * Math.min(1, speed / WRECKER.fast);
  const before = world.damageBy.harpoon ?? 0;
  plough(world, h, tow.damage * force, Math.round(GAP / tow.rate), WRECKER.wide);
  if ((world.damageBy.harpoon ?? 0) > before) {
    world.events.push("fire", h.x, h.y, h.size + WRECKER.wide, "wreckerhit", world.player.x, world.player.y);
  }
}

/** The catch is worn out: it is thrown off the line. */
function release(world: World, h: Hook): void {
  const { x, y } = world.player;
  const d = Math.hypot(h.x - x, h.y - y) || 1;
  h.vx = ((h.x - x) / d) * FLING_SPEED;
  h.vy = ((h.y - y) / d) * FLING_SPEED;
  enter(h, "fling", FLING_SECONDS);
}

/** True while it has its catch. A lost one sends the harpoon home. */
function holding(world: World, h: Hook, tow: Tow): Enemy | null {
  const e = catchOf(h);
  // A harpoon thrown before the weapon evolved can be stuck in something too big to tow.
  if (e && !anchored(e)) return e;
  letGo(world, tow.weapon, h, tow.damage * WRECKER.keg);
  rest(world, h, tow);
  return null;
}

function swing(world: World, h: Hook, tow: Tow): void {
  const e = holding(world, h, tow);
  if (!e) return;
  if (h.life <= 0) {
    release(world, h);
    return;
  }
  drag(world, h, tow);
  carry(world, h, e);
  smash(world, h, tow);
  h.beat -= DT * tow.rate;
  if (h.beat <= 0 && tow.foe) enter(h, "stick", 0);
}

/** On its way into a boss or the mini-boss ("stick"), then back on the line. */
function slam(world: World, h: Hook, tow: Tow): void {
  const e = holding(world, h, tow);
  if (!e) return;
  const { foe } = tow;
  if (!foe) {
    trail(world, h);
    return;
  }
  const dx = foe.x - h.x;
  const dy = foe.y - h.y;
  const d = Math.hypot(dx, dy) || 1;
  const move = Math.min(d, WRECKER.slamSpeed * DT);
  h.x = clampToArena(h.x + (dx / d) * move, h.size);
  h.y = clampToArena(h.y + (dy / d) * move, h.size);
  carry(world, h, e);
  plough(world, h, tow.damage, Math.round(GAP / tow.rate), WRECKER.wide);
  if (d > move + foe.radius + h.size) return;
  bite(world, h, foe.radius + h.size);
  damageEnemy(world, foe, tow.damage * WRECKER.slamHit, "harpoon");
  trail(world, h);
}

function fling(world: World, h: Hook, tow: Tow): void {
  const e = holding(world, h, tow);
  if (!e) return;
  h.x = clampToArena(h.x + h.vx * DT, h.size);
  h.y = clampToArena(h.y + h.vy * DT, h.size);
  carry(world, h, e);
  smash(world, h, tow);
  if (h.clock > 0) return;
  bite(world, h, e.radius);
  damageEnemy(world, e, tow.damage * WRECKER.wear, "harpoon");
  letGo(world, tow.weapon, h, tow.damage * WRECKER.keg);
  rest(world, h, tow);
}

const PHASES: Record<Hook["phase"], (world: World, h: Hook, tow: Tow) => void> = {
  fly,
  swing,
  stick: slam,
  fling,
  home,
};

/** Returns false once the hook is back at the ship. */
function updateHook(world: World, h: Hook, tow: Tow): boolean {
  age(h);
  PHASES[h.phase](world, h, tow);
  return h.phase !== "home" || h.clock > 0;
}

/** The first place in the line behind the ship that no harpoon has: 0, then either side in turn. */
function freeLane(world: World): number {
  for (let i = 0; ; i++) {
    const lane = Math.ceil(i / 2) * (i % 2 ? SPREAD : -SPREAD);
    let taken = false;
    for (let k = 0; k < world.hooks.count; k++) taken ||= world.hooks.items[k].lane === lane;
    if (!taken) return lane;
  }
}

/** Throws one harpoon, at a loose enemy if there is one, else at the boss or mini-boss. */
function throwOne(world: World, weapon: WeaponState, tow: Tow): void {
  const target = nextTarget(world, loose) ?? (world.hooks.count === 0 ? tow.foe : null);
  if (!target) return;
  const lane = freeLane(world);
  const h = world.hooks.acquire()!;
  const { x, y } = world.player;
  h.x = h.px = x;
  h.y = h.py = y;
  h.size = h.length = h.turned = h.vx = h.vy = h.beat = 0;
  h.life = WRECKER.hold;
  h.pace = h.share = h.spin = 1;
  h.lane = lane;
  h.angle = Math.atan2(target.y - y, target.x - x);
  claim(h, target);
  enter(h, "fly", FLY_SECONDS);
  weapon.timer = cooldown(world, WRECKER.cooldown);
  world.events.push("fire", x, y, 1, "wrecker", target.x, target.y);
}

export function updateWrecker(world: World, weapon: WeaponState): void {
  const { hooks } = world;
  const rate = weapon.mods?.includes("overload") ? OVERLOAD.rate : 1;
  const tow = { weapon, damage: WRECKER.damage * weapon.boost, rate, foe: anchoredNear(world) };
  findCatches(world);
  for (let i = hooks.count - 1; i >= 0; i--) if (!updateHook(world, hooks.items[i], tow)) hooks.release(i);
  const wanted = Math.min(MAX_HOOKS, 1 + world.stats.extraProjectiles);
  if (weapon.timer <= 0 && hooks.count < wanted) throwOne(world, weapon, tow);
}
