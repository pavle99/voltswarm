/** Turns the simulation's events into effects, shake and damage numbers. */
import { INTRO_SECONDS } from "../../feel.ts";
import { BOMB_RADIUS } from "../../sim/constants.ts";
import type { EventType, GameEvent } from "../../sim/events.ts";
import type { PickupKind, World } from "../../sim/types.ts";
import { sightFade } from "../clarity.ts";
import type { NumberStyle } from "../effects/number-pool.ts";
import { bgr, WHITE } from "../layer.ts";
import { bossDown, enemyKilled, shipDown } from "./deaths.ts";
import { DRONE_EVENTS } from "./drones.ts";
import { FOUNDRY_EVENTS } from "./foundry.ts";
import { HARPOON_EVENTS } from "./harpoon.ts";
import { MASTERY_EVENTS } from "./mastery.ts";
import { MINE_EVENTS } from "./mines.ts";
import { MYTHIC_EVENTS, mythicBlast, mythicTaken } from "./mythics.ts";
import {
  AFFIX_HEX,
  BURNER_COLOR,
  ELITE_COLOR,
  HURT_COLOR,
  KILL_COLORS,
  MYTHIC_COLOR,
  NOVA_COLOR,
  PICKUP_BGR,
  PLAYER_COLOR,
  RAIL_COLOR,
  REAVER_COLORS,
  RIFT_COLOR,
  SHIELD_COLOR,
  SLAM_COLOR,
  UNDERTOW_BACK,
  WAKE_COLOR,
  WARN_COLOR,
  WARN_HOT,
  type KillKind,
} from "./palette.ts";
import type { Handler, Scene } from "./scene.ts";
import { GHOST_LIFE } from "./state.ts";
import { TERRAIN_EVENTS } from "./terrain.ts";
import { TRAIT_EVENTS } from "./traits.ts";
import { TURBINE_EVENTS } from "./turbine.ts";

const THUNDER_COLOR = bgr(0xffd84a);
const CRIT_COLOR = bgr(0xff5ce1);
const HIT_COLOR = bgr(0xfff1d0);
const PICKUP_COLOR = bgr(0x9dff5c);
const BLINK_COLOR = bgr(0xb98bff);
const MAGNET_COLOR = PICKUP_BGR.magnet;
const LEECH_COLOR = bgr(0x5dff9e);

/** Weapons whose "fire" events are drawn, by the event's `kind`. */
const FIRED: Partial<Record<string, Handler>> = {
  nova: (scene, e) => novaBlast(scene, e.x, e.y, e.value),
  railgun: (scene, e) => railShot(scene, e.x, e.y, e.x2, e.y2, e.value),
  afterburner: (scene, e) => scorch(scene, e.x, e.y, e.x2, e.y2),
  ...MINE_EVENTS,
  ...DRONE_EVENTS,
  ...HARPOON_EVENTS,
  ...MYTHIC_EVENTS,
  ...MASTERY_EVENTS,
};

const lightning: Handler = ({ effects }, e) => {
  effects.arc(e.x, e.y, e.x2, e.y2);
};

/** "arc" events that are not plain lightning, by the event's `kind`. */
const ARCS: Partial<Record<string, Handler>> = {
  thunderhead: (scene, e) => thunder(scene, e.x2, e.y2, e.value),
  wake: (scene, e) => wakeSpark(scene, e.x, e.y, e.x2, e.y2),
  stormweb: ({ effects }, e) => effects.arc(e.x, e.y, e.x2, e.y2, "web"),
  entangle: thread,
};

const HANDLERS: Partial<Record<EventType, Handler>> = {
  ...FOUNDRY_EVENTS,
  ...TURBINE_EVENTS,
  ...TRAIT_EVENTS,
  ...TERRAIN_EVENTS,
  arc: (scene, e, world) => {
    (ARCS[e.kind] ?? lightning)(scene, e, world);
  },
  block: ({ effects: fx }, e) => {
    fx.burst(e.x, e.y, 6, 200, 0.2, 2.5, WHITE, true);
  },
  fire: (scene, e, world) => {
    FIRED[e.kind]?.(scene, e, world);
  },
  evolve: ({ effects: fx }, e) => {
    fx.burst(e.x, e.y, 90, 520, 0.9, 5, UNDERTOW_BACK, true);
    fx.wave(e.x, e.y, 10, 320, 0.7, 10, UNDERTOW_BACK);
    fx.wave(e.x, e.y, 10, 220, 0.5, 5, WHITE);
  },
  blast: mythicBlast,
  mythic: mythicTaken,
  revive: ({ effects: fx }, e) => {
    fx.burst(e.x, e.y, 120, 620, 1, 6, MYTHIC_COLOR, true);
    fx.wave(e.x, e.y, 20, 420, 0.6, 8, MYTHIC_COLOR);
  },
  dash: (scene, e, world) => {
    dashed(scene, e.x, e.y, e.x2, e.y2, e.kind, world);
  },
  land: ({ effects: fx, view }, e) => {
    fx.wave(e.x, e.y, 20, e.value, 0.32, 12, SLAM_COLOR);
    fx.wave(e.x, e.y, 10, e.value * 0.7, 0.45, 5, WHITE);
    fx.burst(e.x, e.y, 34, 520, 0.45, 4.5, SLAM_COLOR, true);
    fx.pop(e.x, e.y, e.value, 0.3, SLAM_COLOR, view.flashed(0.8, 0.25));
    view.jolt(0.5);
  },
  shockwave: magnetPulse,
  warp: ({ effects: fx }, e) => {
    fx.wave(e.x, e.y, 30, 4, 0.25, 3, KILL_COLORS.blinker);
    fx.wave(e.x2, e.y2, 4, 40, 0.3, 3, KILL_COLORS.blinker);
    fx.burst(e.x2, e.y2, 10, 220, 0.3, 3, KILL_COLORS.blinker, true);
  },
  burst: ({ effects: fx, view }, e) => {
    // A burster's, or a spot an elite marked.
    const by = e.kind as keyof typeof AFFIX_HEX;
    const color = AFFIX_HEX[by] ? bgr(AFFIX_HEX[by]) : KILL_COLORS.burster;
    fx.wave(e.x, e.y, 10, e.value, 0.3, 9, color);
    fx.burst(e.x, e.y, 26, 420, 0.4, 4.5, color, true);
    fx.pop(e.x, e.y, e.value, 0.25, color, view.flashed(0.8, 0.3));
  },
  cleave: ({ effects: fx, view }, e) => {
    fx.beam(e.x, e.y, e.x2, e.y2, e.value, RIFT_COLOR);
    view.jolt(0.15);
  },
  collapse: ({ effects: fx, view }, e) => {
    fx.wave(e.x, e.y, e.value, 10, 0.3, 10, RIFT_COLOR);
    fx.burst(e.x, e.y, 40, 380, 0.5, 4.5, RIFT_COLOR, true);
    view.jolt(0.3);
  },
  beam: ({ effects: fx }, e) => {
    fx.beam(e.x, e.y, e.x2, e.y2, e.value);
  },
  crit: (scene, e) => {
    showNumber(scene, e, e.x2 >= 3 ? "crit3" : e.x2 === 2 ? "crit2" : "crit");
    if (!takeHitSparks(scene, e, 6)) return;
    scene.effects.burst(e.x, e.y, 5, 320, 0.22, 3.4, CRIT_COLOR, true);
    scene.effects.pop(e.x, e.y, 26, 0.12, CRIT_COLOR, scene.view.flashed(0.9, 0.4));
  },
  hit: enemyHit,
  kill: (scene, e, world) => {
    if (e.kind === "boss") bossDown(scene, e.x, e.y);
    else enemyKilled(scene, world, e.x, e.y, e.kind as KillKind);
    if (e.kind === "reaver") reaverDown(scene, e, world);
  },
  miniSpawn: ({ effects: fx, view }, e, world) => {
    const color = REAVER_COLORS[world.loadout.stage];
    fx.burst(e.x, e.y, 60, 440, 0.8, 5, color, true);
    fx.wave(e.x, e.y, 360, 50, 0.6, 8, color);
    fx.wave(e.x, e.y, 40, 260, 0.7, 4, WHITE);
    fx.pop(e.x, e.y, 170, 0.5, color, view.flashed(0.8, 0.3));
    view.jolt(0.35);
  },
  miniStrike: miniStrike,
  miniGone: ({ effects: fx }, e, world) => {
    const color = REAVER_COLORS[world.loadout.stage];
    fx.wave(e.x, e.y, e.value * 3, 4, 0.5, 6, color);
    fx.burst(e.x, e.y, 30, 220, 0.6, 4, color);
  },
  elite: ({ view }) => {
    view.jolt(0.25);
  },
  unlock: ({ effects: fx }, e) => {
    fx.wave(e.x, e.y, 30, 120, 0.35, 5, WHITE);
    fx.burst(e.x, e.y, 16, 260, 0.35, 3, WHITE);
  },
  eliteDown: ({ effects: fx, view }, e) => {
    fx.burst(e.x, e.y, 60, 460, 0.8, 5, ELITE_COLOR, true);
    fx.wave(e.x, e.y, 20, 220, 0.5, 8, ELITE_COLOR);
    fx.wave(e.x, e.y, 10, 130, 0.3, 5, WHITE);
    fx.pop(e.x, e.y, 150, 0.35, ELITE_COLOR, view.flashed(0.9, 0.35));
    view.jolt(0.5);
  },
  muster: ({ effects: fx }, e) => {
    fx.wave(e.x, e.y, 34, 4, 0.3, 3, WARN_HOT);
  },
  siteDone: ({ effects: fx }, e) => {
    fx.burst(e.x, e.y, 70, 480, 0.9, 5, ELITE_COLOR, true);
    fx.wave(e.x, e.y, 20, 240, 0.5, 8, ELITE_COLOR);
  },
  chest: ({ effects: fx, view }, e) => {
    fx.burst(e.x, e.y, 80, 520, 1, 5, ELITE_COLOR, true);
    fx.pop(e.x, e.y, 120, 0.4, ELITE_COLOR, view.flashed(0.8, 0.35));
  },
  hurt: ({ effects: fx, view }, e) => {
    fx.burst(e.x, e.y, 18, 300, 0.4, 4, HURT_COLOR, false, true);
    view.hurt = 1;
    view.jolt(0.45);
  },
  pickup: ({ effects: fx }, e) => {
    fx.burst(e.x, e.y, 2, 90, 0.25, 2.5, PICKUP_COLOR);
  },
  // A ring closing on the ship, for the repairs that are pulling it back from the edge.
  leech: ({ effects: fx }, e) => {
    fx.wave(e.x, e.y, 46, 8, 0.3, 3, LEECH_COLOR);
    fx.burst(e.x, e.y, 5, 90, 0.35, 3, LEECH_COLOR);
  },
  levelup: ({ effects: fx }, _e, world) => {
    fx.burst(world.player.x, world.player.y, 60, 420, 0.7, 4.5, PLAYER_COLOR);
    fx.wave(world.player.x, world.player.y, 10, 170, 0.5, 6, PLAYER_COLOR);
  },
  drop: ({ effects: fx, view }, e) => {
    const color = PICKUP_BGR[e.kind as PickupKind] ?? WHITE;
    fx.wave(e.x, e.y, 110, 24, 0.45, 4, color);
    fx.pop(e.x, e.y, 70, 0.45, color, view.flashed(0.8, 0.4));
    fx.burst(e.x, e.y, 14, 170, 0.5, 3, color);
  },
  collect: (scene, e) => {
    collect(scene, e.x, e.y, e.kind as PickupKind);
  },
  bossSpawn: ({ effects: fx, view }, e) => {
    fx.burst(e.x, e.y, 90, 500, 0.9, 6, KILL_COLORS.boss);
    fx.wave(e.x, e.y, 520, 80, 0.7, 10, WARN_COLOR);
    fx.wave(e.x, e.y, 360, 80, 0.5, 6, WARN_HOT);
    fx.wave(e.x, e.y, 70, 420, 0.9, 5, WHITE);
    fx.pop(e.x, e.y, 260, 0.6, WARN_COLOR, view.flashed(0.8, 0.3));
    view.intro = INTRO_SECONDS;
    view.jolt(0.6);
  },
  bossShield: shieldRaised,
  bossAttack: ({ view }) => {
    view.jolt(0.5);
  },
  death: (scene, e, world) => {
    shipDown(scene, world, e.x, e.y);
  },
  win: ({ effects: fx }, _e, world) => {
    fx.burst(world.player.x, world.player.y, 160, 520, 1.6, 5, PLAYER_COLOR);
  },
};

function enemyHit(scene: Scene, e: GameEvent, world: World): void {
  showNumber(scene, e, world.buffs.surge > 0 ? "surge" : "normal");
  if (!takeHitSparks(scene, e, 3)) return;
  // Thrown away from the player, with a bright point where it landed.
  const heading = Math.atan2(e.y - world.player.y, e.x - world.player.x);
  scene.effects.spray(e.x, e.y, 3, heading, 340, 0.18, 3, HIT_COLOR);
  scene.effects.pop(e.x, e.y, 13, 0.08, HIT_COLOR, scene.view.flashed(0.8, 0.3));
}

/** A landing shakes the ground; the other attacks only need their sound. */
function miniStrike({ effects: fx, view }: Scene, e: GameEvent, world: World): void {
  if (e.kind !== "slam") return;
  const color = REAVER_COLORS[world.loadout.stage];
  fx.wave(e.x, e.y, 20, e.value, 0.3, 11, color);
  fx.burst(e.x, e.y, 40, 420, 0.45, 4.5, color, true);
  fx.pop(e.x, e.y, e.value, 0.2, color, view.flashed(0.7, 0.25));
  view.jolt(0.4);
}

/** Its own colour on top of the ordinary break-up. */
function reaverDown({ effects: fx, view }: Scene, e: GameEvent, world: World): void {
  const color = REAVER_COLORS[world.loadout.stage];
  fx.burst(e.x, e.y, 110, 520, 1.1, 6, color, true);
  fx.wave(e.x, e.y, 30, 340, 0.7, 10, color);
  fx.pop(e.x, e.y, 220, 0.5, color, view.flashed(0.9, 0.35));
  view.jolt(0.6);
}

function shieldRaised(scene: Scene, e: GameEvent, world: World): void {
  const { effects: fx, view } = scene;
  const boss = world.bosses.find((b) => b.x === e.x && b.y === e.y) ?? world.bosses[0];
  if (boss) scene.armour.shed(boss, world.time, fx, view.flashEnabled);
  fx.wave(e.x, e.y, 60, 320, 0.5, 9, SHIELD_COLOR);
  fx.wave(e.x, e.y, 40, 220, 0.4, 4, WHITE);
  view.jolt(0.5);
}

/** What says where an enemy is: numbers, sparks and deaths. */
const TELLS: ReadonlySet<EventType> = new Set(["hit", "crit", "kill"]);

/** Seen from anywhere. */
const ALWAYS_SEEN: ReadonlySet<string> = new Set(["boss", "reaver"]);

/** Blackout: nothing of that kind from the dark. */
function hidden(e: GameEvent, { player, rules }: World): boolean {
  const tells = TELLS.has(e.type) && !ALWAYS_SEEN.has(e.kind);
  return tells && sightFade(e.x - player.x, e.y - player.y, rules.sight) === 0;
}

/** Reads world.events without clearing it. */
export function readEvents(scene: Scene, world: World): void {
  const { events } = world;
  for (let i = 0; i < events.count; i++) {
    const e = events.items[i];
    if (!hidden(e, world)) HANDLERS[e.type]?.(scene, e, world);
  }
}

/** Numbers only for what is on screen, or they'd crowd out the visible ones. */
function showNumber(scene: Scene, e: GameEvent, style: NumberStyle): void {
  if (scene.view.numbersEnabled && scene.view.visible(e.x, e.y, 0)) scene.damage.add(e.x, e.y, e.value, style);
}

function takeHitSparks(scene: Scene, e: GameEvent, cost: number): boolean {
  return scene.view.visible(e.x, e.y, 40) && scene.hitSparks.take(cost);
}

function dashed(scene: Scene, x: number, y: number, tx: number, ty: number, ship: string, world: World): void {
  const fx = scene.effects;
  if (ship === "wisp") blinked(scene, x, y, tx, ty, world);
  else if (ship === "bastion") {
    fx.wave(x, y, 10, 60, 0.3, 5, SLAM_COLOR);
    fx.burst(x, y, 14, 220, 0.4, 3.5, SLAM_COLOR);
  } else {
    fx.burst(x, y, 12, 260, 0.3, 3, PLAYER_COLOR, true);
  }
}

function blinked(scene: Scene, x: number, y: number, tx: number, ty: number, world: World): void {
  const { effects: fx, view, wake } = scene;
  const angle = Math.atan2(world.player.faceY, world.player.faceX);
  // The afterimage stays where it was, fading out along the way to the new spot.
  for (let i = 0; i < 5; i++) {
    const k = i / 5;
    wake.ghost(x + (tx - x) * k, y + (ty - y) * k, angle, GHOST_LIFE * (1.4 - k), BLINK_COLOR);
  }
  fx.wave(x, y, 34, 4, 0.25, 4, BLINK_COLOR);
  fx.wave(tx, ty, 4, 46, 0.3, 4, BLINK_COLOR);
  fx.burst(tx, ty, 16, 240, 0.35, 3.2, BLINK_COLOR, true);
  if (view.flashEnabled) fx.pop(tx, ty, 70, 0.25, BLINK_COLOR, 0.8);
  view.lagX += x - tx;
  view.lagY += y - ty;
  wake.trailStale = true;
}

type Flourish = (scene: Scene, x: number, y: number, color: number) => void;

const FLOURISHES: Partial<Record<PickupKind, Flourish>> = {
  bomb: ({ effects: fx, view }, x, y, color) => {
    fx.wave(x, y, 0, BOMB_RADIUS, 0.65, 34, color);
    fx.wave(x, y, 0, BOMB_RADIUS, 0.8, 10, WHITE);
    fx.wave(x, y, 0, BOMB_RADIUS * 0.7, 0.55, 12, WARN_HOT);
    fx.burst(x, y, 140, 1500, 0.7, 7, color, true);
    if (view.flashEnabled) fx.pop(x, y, 560, 0.45, color, 0.7);
    view.trauma = 1;
  },
  // Closing rings read as "everything comes to you".
  magnet: ({ effects: fx }, x, y, color) => {
    fx.wave(x, y, 620, 20, 0.6, 7, color);
    fx.wave(x, y, 420, 20, 0.45, 4, color);
  },
  stasis: ({ effects: fx }, x, y, color) => {
    fx.wave(x, y, 0, 800, 0.7, 12, color);
    fx.burst(x, y, 60, 800, 0.8, 4, color, true);
  },
};

const ripple: Flourish = ({ effects: fx }, x, y, color) => {
  fx.wave(x, y, 10, 120, 0.4, 6, color);
};

function collect(scene: Scene, x: number, y: number, kind: PickupKind): void {
  const color = PICKUP_BGR[kind] ?? WHITE;
  scene.effects.burst(x, y, 30, 340, 0.55, 4, color);
  scene.effects.pop(x, y, 90, 0.35, color, scene.view.flashed(0.8, 0.35));
  (FLOURISHES[kind] ?? ripple)(scene, x, y, color);
}

/** A Thunderhead strike from overhead, heavier as the ramp (0 to 1) builds. */
function thunder(scene: Scene, x: number, y: number, ramp: number): void {
  const fx = scene.effects;
  scene.effects.arc(x + (Math.random() - 0.5) * 60, y - 300, x, y, "thunder", 1 + ramp);
  fx.pop(x, y, 34 + 36 * ramp, 0.18, THUNDER_COLOR, scene.view.flashed(0.8, 0.3));
  fx.burst(x, y, 4 + Math.round(6 * ramp), 260, 0.25, 3, THUNDER_COLOR, true);
}

function novaBlast(scene: Scene, x: number, y: number, radius: number): void {
  const fx = scene.effects;
  fx.pop(x, y, radius, 0.35, NOVA_COLOR, scene.view.flashed(0.85, 0.3));
  fx.wave(x, y, 20, radius, 0.35, 18, NOVA_COLOR);
  fx.wave(x, y, 10, radius * 0.7, 0.5, 7, WHITE);
  fx.burst(x, y, 60, 700, 0.45, 5, NOVA_COLOR, true);
  scene.view.jolt(0.4);
}

/** Magnet's pulse: a thin double ring with field lines, pulling back in behind itself. */
function magnetPulse({ effects: fx, view }: Scene, e: GameEvent): void {
  const reach = e.value;
  fx.wave(e.x, e.y, 20, reach, 0.3, 6, MAGNET_COLOR);
  fx.wave(e.x, e.y, 10, reach * 0.8, 0.36, 2.5, WHITE);
  fx.wave(e.x, e.y, reach, reach * 0.55, 0.42, 3, MAGNET_COLOR);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const x = Math.cos(a) * reach;
    const y = Math.sin(a) * reach;
    fx.beam(e.x + x * 0.72, e.y + y * 0.72, e.x + x, e.y + y, view.flashed(3, 2), MAGNET_COLOR);
  }
  view.jolt(0.12);
}

/** A hit passed on by Entangle. */
function thread(scene: Scene, e: GameEvent): void {
  if (scene.view.visible(e.x2, e.y2, 100)) scene.strands.thread(e.x, e.y, e.x2, e.y2);
}

/** A spark from the Wake's trail, with a small glow where it lands. Thinner with flashing off. */
function wakeSpark(scene: Scene, x: number, y: number, tx: number, ty: number): void {
  if (!scene.view.visible(tx, ty, 200)) return;
  scene.effects.arc(x, y, tx, ty, "wake", scene.view.flashed(1, 0.6));
  scene.effects.pop(tx, ty, 24, 0.16, WAKE_COLOR, scene.view.flashed(0.6, 0.2));
}

/** A jet leaps from the Afterburner's trail and flares up on its target. */
function scorch(scene: Scene, fromX: number, fromY: number, x: number, y: number): void {
  const fx = scene.effects;
  fx.beam(fromX, fromY, x, y, scene.view.flashed(9, 5), BURNER_COLOR);
  fx.wave(x, y, 46, 12, 0.22, 4, BURNER_COLOR);
  fx.pop(x, y, 46, 0.2, BURNER_COLOR, scene.view.flashed(0.7, 0.25));
  fx.burst(x, y, 6, 240, 0.3, 3, BURNER_COLOR, true);
}

function railShot(scene: Scene, x: number, y: number, tx: number, ty: number, width: number): void {
  const fx = scene.effects;
  scene.effects.beam(x, y, tx, ty, width * 1.3, RAIL_COLOR);
  fx.burst(x, y, 24, 420, 0.3, 4, RAIL_COLOR, true);
  fx.wave(x, y, 60, 6, 0.2, 5, WHITE);
  scene.view.jolt(0.25);
}
