/**
 * The one attack of each elite type, and the steps they all go through: show it (affixStep 1), carry it
 * out (2), rest (0). Only one is on the field at a time, so that each can be flown out of. An elite with
 * two types takes them in turn. Its lock ends once it has made the attack of each type it has.
 */
import { clampToArena } from "../arena.ts";
import { DT } from "../constants.ts";
import { airborne } from "../dash.ts";
import { ruleNow } from "../meta/threat.ts";
import { eachNear } from "../near.ts";
import { damageScale, hpScale } from "../scaling.ts";
import type { Enemy, World } from "../types.ts";
import { markBlast } from "./affix-hits.ts";
import { ENDLESS_DAMAGE, type Affix, DROP, HUNT, LOCK, PULL, RAM, RUSH, THROW, VOLATILE, WARD } from "./affix-info.ts";
import { addEnemy, anchored, moveAlong, setPhase } from "./enemy-core.ts";

/** Where an elite is from the ship: the offset towards the ship, and how far that is. */
export interface Toward {
  dx: number;
  dy: number;
  dist: number;
}

interface Attack {
  /** How close the ship has to be for it to start. */
  range: number;
  /** Seconds it is shown, and then carried out. */
  windup: number;
  seconds: number;
  /** Seconds before it can come again; absent if it is made only once. */
  pause?: number;
  /** Aims and marks, as the warning goes up. */
  start(world: World, e: Enemy, at: Toward): void;
  strike?(world: World, e: Enemy): void;
  run?(world: World, e: Enemy, at: Toward): void;
}

/** Long enough that it never comes again. Not Infinity, which a save can't hold. */
const NEVER = 1e9;
/** Seconds between the first attacks of an elite with two types. */
const BETWEEN = 1;

/** Takes aim along the straight line to the ship, held in (aimX, aimY). */
function aim(_world: World, e: Enemy, { dx, dy, dist }: Toward): void {
  e.aimX = dx / dist;
  e.aimY = dy / dist;
}

function drag(world: World, e: Enemy, { dx, dy, dist }: Toward): void {
  const p = world.player;
  // A leap is over the pull.
  if (dist >= PULL.radius || dist <= e.radius + p.radius || airborne(world)) return;
  p.x = clampToArena(p.x - (dx / dist) * PULL.speed * DT, p.radius);
  p.y = clampToArena(p.y - (dy / dist) * PULL.speed * DT, p.radius);
}

const scaled = (world: World, damage: number): number =>
  damage *
  damageScale(world.time, world.rules.bossAt) *
  ruleNow(world, "enemyDamage") *
  (world.endless ? ENDLESS_DAMAGE : 1);

/** Three marked spots across the line between them, so straight towards it and straight away stay open. */
function throwPieces(world: World, e: Enemy, { dx, dy, dist }: Toward): void {
  const p = world.player;
  const from = { x: e.x, y: e.y };
  for (const side of [-1, 0, 1]) {
    const x = clampToArena(p.x - (dy / dist) * THROW.spread * side, THROW.radius);
    const y = clampToArena(p.y + (dx / dist) * THROW.spread * side, THROW.radius);
    const damage = scaled(world, THROW.damage);
    markBlast(world, { by: "splitting", from, x, y, radius: THROW.radius, damage, t: THROW.windup });
  }
}

/** Lands where the ship is heading, so carrying straight on is the wrong way out. */
function dropBlast(world: World, e: Enemy): void {
  const p = world.player;
  const x = clampToArena(p.x + p.faceX * DROP.ahead, 0);
  const y = clampToArena(p.y + p.faceY * DROP.ahead, 0);
  const damage = scaled(world, VOLATILE.damage);
  markBlast(world, { by: "volatile", from: { x: e.x, y: e.y }, x, y, radius: DROP.radius, damage, t: DROP.windup });
}

/** Whether a warding elite can protect and send this one. Other typed enemies never, so two types don't stack. */
export const wardable = (e: Enemy): boolean => e.affix === null && !anchored(e);

/** Whether it can be sent: busy ones finish what they are at. */
export const sendable = (e: Enemy): boolean => !e.dead && !e.elite && wardable(e) && e.phase === "chase";

function inCircle(world: World, warder: Enemy, each: (e: Enemy) => void): void {
  eachNear(world, warder.x, warder.y, WARD.radius, (e) => {
    if (sendable(e) && (e.x - warder.x) ** 2 + (e.y - warder.y) ** 2 < WARD.radius ** 2) each(e);
  });
}

/** Marks the spot the ship is on, and makes sure there is someone to send there. */
function muster(world: World, warder: Enemy): void {
  // Here (aimX, aimY) is a spot in world units.
  warder.aimX = world.player.x;
  warder.aimY = world.player.y;
  let there = 0;
  inCircle(world, warder, () => there++);
  for (let i = there; i < RUSH.crowd; i++) {
    const a = (i / RUSH.crowd) * Math.PI * 2;
    const x = warder.x + Math.cos(a) * RUSH.ring;
    const y = warder.y + Math.sin(a) * RUSH.ring;
    if (!addEnemy(world, "drifter", x, y, hpScale(world.time, world.rules.bossAt))) return;
    world.events.push("muster", x, y);
  }
}

/** Sends one in a straight line at the spot and a little past it, then it chases again. */
function send(e: Enemy, x: number, y: number): void {
  const dx = x - e.x;
  const dy = y - e.y;
  const d = Math.hypot(dx, dy);
  if (d === 0) return;
  e.dirX = dx / d;
  e.dirY = dy / d;
  e.speed = RUSH.speed;
  // Marks it for the hurt label: affixStep means nothing else on an enemy without a type.
  e.affixStep = 2;
  setPhase(e, "march", Math.min(RUSH.seconds, (d + RUSH.past) / RUSH.speed));
}

/** A straight run along (aimX, aimY). */
const charge =
  (speed: number) =>
  (_world: World, e: Enemy): void =>
    moveAlong(e, e.aimX, e.aimY, speed);

const ATTACKS: Record<Affix, Attack> = {
  shielded: { range: RAM.range, windup: RAM.windup, seconds: RAM.charge, start: aim, run: charge(RAM.speed) },
  splitting: { range: THROW.range, windup: THROW.windup, seconds: THROW.after, start: throwPieces },
  volatile: { range: DROP.range, windup: DROP.windup, seconds: DROP.after, start: dropBlast },
  warding: {
    range: RUSH.range,
    windup: RUSH.windup,
    seconds: RUSH.seconds,
    start: muster,
    strike: (world, warder) => inCircle(world, warder, (e) => send(e, warder.aimX, warder.aimY)),
  },
  hunter: {
    range: HUNT.range,
    windup: HUNT.windup,
    seconds: HUNT.charge,
    pause: HUNT.pause,
    start: aim,
    run: charge(HUNT.speed),
  },
  pulling: {
    range: PULL.radius,
    windup: PULL.windup,
    seconds: PULL.seconds,
    pause: PULL.pause,
    start: aim,
    strike: (world, e) => world.events.push("pull", e.x, e.y, 0, e.kind),
    run: drag,
  },
};

export function setStep(e: Enemy, step: Enemy["affixStep"], seconds: number): void {
  e.affixStep = step;
  e.affixT = seconds;
}

/** An elite is showing or making an attack, or a marked spot has yet to blow. */
function underway(world: World): boolean {
  const { items, count } = world.enemies;
  for (let i = 0; i < count; i++) if (items[i].elite && !items[i].dead && items[i].affixStep !== 0) return true;
  return world.eliteBlasts.length > 0;
}

function unlock(world: World, e: Enemy): void {
  if (e.lock <= 0) return;
  e.lock = 0;
  world.events.push("unlock", e.x, e.y, 0, e.kind);
}

/** Starts the lock as it arrives, and runs it out on one that gets no attack in. */
export function keepLock(world: World, e: Enemy, dist: number): void {
  if (e.incoming) {
    if (dist > LOCK.near) return;
    e.incoming = false;
    if (!world.endless) e.lock = LOCK.seconds;
  } else if (e.lock > 0 && e.affixStep === 0 && !underway(world)) {
    // Waiting its turn behind another elite's attack doesn't count.
    if (e.lock <= DT) unlock(world, e);
    else e.lock -= DT;
  }
}

/** The first of two is done: the other's turn, and as long to get it in as the first had. */
function handOver(e: Enemy): void {
  e.opened = true;
  e.turn = e.turn ? 0 : 1;
  setStep(e, 0, BETWEEN);
  if (e.lock > 0) e.lock = LOCK.seconds;
}

/** An attack is over: sets up what comes next. */
function finish(world: World, e: Enemy, made: Attack): void {
  const other = e.turn ? e.affix : e.affix2;
  if (other && !e.opened) return handOver(e);
  unlock(world, e);
  const pause = other ? ATTACKS[other].pause : undefined;
  if (pause !== undefined) e.turn = e.turn ? 0 : 1;
  setStep(e, 0, pause ?? made.pause ?? NEVER);
}

/** Takes an elite's attack one tick on. True while it has hold of it, in place of the kind's movement. */
export function updateAttack(world: World, e: Enemy, affix: Affix, at: Toward): boolean {
  const attack = ATTACKS[affix];
  e.affixT -= DT;
  if (e.affixStep === 0) {
    const ready = e.affixT <= 0 && !e.incoming && e.phase === "chase" && at.dist <= attack.range;
    if (!ready || underway(world)) return false;
    attack.start(world, e, at);
    setStep(e, 1, attack.windup);
  } else if (e.affixStep === 1) {
    if (e.affixT > 0) return true;
    setStep(e, 2, attack.seconds);
    attack.strike?.(world, e);
  } else {
    attack.run?.(world, e, at);
    if (e.affixT > 0) return true;
    finish(world, e, attack);
  }
  return true;
}
