/** Mines: the ship tosses mines behind it. Once armed they creep towards enemies and blow up; none is ever wasted. */
import { clampToArena } from "../arena.ts";
import { cooldown } from "../combat.ts";
import { DT } from "../constants.ts";
import { pushOut } from "../terrain/cover.ts";
import type { World, WeaponState } from "../types.ts";
import { toughest } from "./focus.ts";
import { pull, pullTime } from "./lodestone.ts";
import { goOff, hunt, LOOK_EVERY, setOff } from "./mine-blast.ts";
import { findHosts, leapTo, pickHost, ride, setOffCharges, tallyCharges } from "./mine-limpet.ts";
import { fly, enterPhase, type Mine, type MinePhase } from "./mine-state.ts";
import { burnWires, steppedOn, TRIPWIRE } from "./tripwire.ts";

/** Seconds in the air, then lying dormant, then armed. The last varies a little, so a drop doesn't time out at once. */
const FLIGHT = 0.4;
const ARMING = 0.35;
const LIFE = 6;
const LIFE_SPREAD = 1.5;
/** A drop fans out behind the ship over this angle, near and far in turns. */
const FAN = 1.9;
const NEAR = 70;
const FAR = 135;

/** Share of the damage in each mine that Splitter adds to a plain drop. The Minefield's are full ones. */
const EXTRA = 0.5;

/** `blast` is the radius of an explosion. Splitter adds a mine to each drop, in every form. */
export function mineStats(level: number) {
  return {
    damage: 14 + 11 * (level - 1),
    mines: 2 + Math.floor(level / 2),
    blast: 62 + 6 * (level - 1),
    cooldown: 1.5 - 0.1 * (level - 1),
  };
}

/** Minefield, the crowd path: mines all around, `near` to `far` from the ship. A blast sets off others within `chain`. */
export const MINEFIELD = { damage: 54, mines: 12, blast: 80, cooldown: 1.2, near: 80, far: 330, chain: 130 };

/**
 * Limpet, the focus path: charges leap onto the toughest enemies within `reach` and go off together after `fuse`.
 * Each further charge in one explosion adds `stack` to all of it, up to `most` of them. The ones Splitter adds
 * are smaller, worth `extra` of the damage. Enemies around the host take `splash` of it.
 * If the host dies first, a charge leaps once more, up to `hop`.
 */
export const LIMPET = {
  damage: 150,
  mines: 4,
  blast: 102,
  cooldown: 1,
  reach: 380,
  fuse: 0.9,
  hop: 240,
  splash: 0.3,
  stack: 0.08,
  most: 4,
  extra: 0.4,
};

/** Different irrational steps for angle and distance, so scattered mines never line up. */
const GOLDEN_ANGLE = 2.399963;
const DISTANCE_STEP = 0.7548777;

const chainOf = (weapon: WeaponState): number => (weapon.evolved === "minefield" ? MINEFIELD.chain : 0);

/** The mine to replace when the pool is full: a fading blast if there is one, else the oldest. */
function oldest(world: World): Mine {
  const { items, count } = world.mines;
  const age = (m: Mine): number => (m.phase === "blast" || m.phase === "gone" ? -1 : m.born);
  let best = items[0];
  for (let i = 1; i < count; i++) if (age(items[i]) < age(best)) best = items[i];
  return best;
}

/** Blows a mine up before its time. */
function retire(world: World, weapon: WeaponState, m: Mine): void {
  if (m.phase === "blast" || m.phase === "gone") return;
  if (m.host >= 0) setOffCharges(world, LIMPET, m);
  else goOff(world, m, chainOf(weapon));
}

/** A new mine at the ship, with every field set. */
function nextMine(world: World, weapon: WeaponState, damage: number, blast: number): Mine {
  let m = world.mines.acquire();
  if (!m) {
    m = oldest(world);
    retire(world, weapon, m);
  }
  const { x, y } = world.player;
  weapon.turn = ((weapon.turn ?? 0) + 1) % 10000;
  m.x = m.px = m.fromX = m.toX = x;
  m.y = m.py = m.fromY = m.toY = y;
  m.born = world.tick;
  m.damage = damage * weapon.boost;
  m.blast = blast;
  m.hunting = false;
  m.look = weapon.turn % LOOK_EVERY;
  m.host = -1;
  m.offX = m.offY = m.hops = 0;
  enterPhase(m, "air", FLIGHT);
  return m;
}

function toss(world: World, m: Mine, angle: number, distance: number): void {
  const to = {
    x: clampToArena(m.x + Math.cos(angle) * distance, m.blast / 4),
    y: clampToArena(m.y + Math.sin(angle) * distance, m.blast / 4),
  };
  // Wide enough that it never lands in cover.
  pushOut(world.terrain, to, 12);
  m.toX = to.x;
  m.toY = to.y;
}

/** A fan behind a moving ship, a turning circle around one that stands still. */
function dropBehind(world: World, weapon: WeaponState, extra: number): void {
  const stats = mineStats(weapon.level);
  const count = stats.mines + extra;
  const { x, y, px, py } = world.player;
  const moving = x !== px || y !== py;
  const back = Math.atan2(py - y, px - x);
  const turned = (weapon.turn ?? 0) * GOLDEN_ANGLE;
  for (let i = 0; i < count; i++) {
    const m = nextMine(world, weapon, stats.damage * (i < stats.mines ? 1 : EXTRA), stats.blast);
    const angle = moving ? back + ((i + 0.5) / count - 0.5) * FAN : turned + (i / count) * Math.PI * 2;
    toss(world, m, angle, i % 2 === 0 ? FAR : NEAR);
  }
}

/** Lays a form's mines all around the ship, each the next step on by the golden angle. */
function ringOf(
  world: World,
  weapon: WeaponState,
  count: number,
  { damage, blast, near, far }: { damage: number; blast: number; near: number; far: number },
  spread: (share: number) => number,
): void {
  for (let i = 0; i < count; i++) {
    const m = nextMine(world, weapon, damage, blast);
    const n = weapon.turn ?? 0;
    toss(world, m, n * GOLDEN_ANGLE, near + (far - near) * spread((n * DISTANCE_STEP) % 1));
  }
}

/** A net all around the ship, far enough apart for wires between the mines. */
function string(world: World, weapon: WeaponState, count: number): void {
  ringOf(world, weapon, count, TRIPWIRE, (share) => share);
}

function scatter(world: World, weapon: WeaponState, count: number): void {
  // The root spreads them evenly over the ground instead of crowding the middle.
  ringOf(world, weapon, count, MINEFIELD, Math.sqrt);
}

/** Throws charges at the toughest enemies, no more on each than it takes. False when nothing is in reach. */
function throwCharges(world: World, weapon: WeaponState, count: number): boolean {
  const { x, y } = world.player;
  tallyCharges(world);
  for (let i = 0; i < count; i++) {
    const host = pickHost(world, x, y, LIMPET.reach) ?? toughest(world, LIMPET.reach);
    if (!host) return i > 0;
    const m = nextMine(world, weapon, LIMPET.damage * (i < LIMPET.mines ? 1 : LIMPET.extra), LIMPET.blast);
    leapTo(world, m, host, weapon.turn ?? 0);
  }
  return true;
}

function drop(world: World, weapon: WeaponState): void {
  const extra = world.stats.extraProjectiles;
  const { x, y } = world.player;
  let recharge: number;
  if (weapon.evolved === "limpet") {
    findHosts(world);
    if (!throwCharges(world, weapon, LIMPET.mines + extra)) {
      weapon.timer = 0.1;
      return;
    }
    recharge = LIMPET.cooldown;
  } else if (weapon.evolved === "tripwire") {
    string(world, weapon, TRIPWIRE.mines + extra);
    recharge = TRIPWIRE.cooldown;
  } else if (weapon.evolved === "minefield") {
    scatter(world, weapon, MINEFIELD.mines + extra);
    recharge = MINEFIELD.cooldown;
  } else {
    const stats = mineStats(weapon.level);
    dropBehind(world, weapon, extra);
    recharge = stats.cooldown;
  }
  weapon.timer = cooldown(world, recharge);
  world.events.push("fire", x, y, 0, "mines");
}

type Step = (world: World, weapon: WeaponState, m: Mine) => void;

const rideOn: Step = (world, weapon, m) => ride(world, LIMPET, m, pullTime(weapon));

function liveStep(world: World, weapon: WeaponState, m: Mine): void {
  if (weapon.evolved !== "tripwire") hunt(world, m, chainOf(weapon), pullTime(weapon));
  else if (m.t <= 0 || steppedOn(world, m)) setOff(world, m, 0, pullTime(weapon));
}

/** What a mine does each tick, by phase. */
const STEPS: Record<MinePhase, Step> = {
  air: (_world, _weapon, m) => {
    fly(m, m.toX, m.toY);
    if (m.t <= 0) enterPhase(m, "arm", ARMING);
  },
  arm: (_world, weapon, m) => {
    const life = weapon.evolved === "tripwire" ? TRIPWIRE.life : LIFE;
    if (m.t <= 0) enterPhase(m, "live", life + (LIFE_SPREAD * m.look) / LOOK_EVERY);
  },
  live: liveStep,
  lit: (world, weapon, m) => {
    const wait = pullTime(weapon);
    if (wait > 0) pull(world, m.x, m.y, m.blast);
    if (m.t <= 0) goOff(world, m, chainOf(weapon), wait);
  },
  leap: rideOn,
  stuck: rideOn,
  blast: (_world, _weapon, m) => {
    if (m.t <= 0) m.phase = "gone";
  },
  gone: () => {},
};

function advance(world: World, weapon: WeaponState, m: Mine): void {
  m.px = m.x;
  m.py = m.y;
  m.t -= DT;
  STEPS[m.phase](world, weapon, m);
}

export function updateMines(world: World, weapon: WeaponState): void {
  const { mines } = world;
  if (weapon.timer <= 0) drop(world, weapon);
  findHosts(world);
  for (let i = 0; i < mines.count; i++) advance(world, weapon, mines.items[i]);
  for (let i = mines.count - 1; i >= 0; i--) if (mines.items[i].phase === "gone") mines.release(i);
  if (weapon.evolved === "tripwire") burnWires(world, weapon);
}
