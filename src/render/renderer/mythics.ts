/** What the Mythics add to the ship: Redline's exhaust and the Shard Halo. Also how their events look. */
import { DT } from "../../sim/constants.ts";
import type { GameEvent } from "../../sim/events.ts";
import { fireRate } from "../../sim/mythics/bonus.ts";
import { shardAngle } from "../../sim/mythics/halo.ts";
import { HALO, REDLINE } from "../../sim/mythics/tuning.ts";
import type { World } from "../../sim/types.ts";
import { BASE } from "../art/metrics.ts";
import { MYTHIC_BASE } from "../art/mythic-textures.ts";
import { bgr, WHITE } from "../layer.ts";
import { SIEGE_FULL_COLOR } from "./mythic-ground.ts";
import { MYTHIC_COLOR, TAU } from "./palette.ts";
import type { Handler, Scene } from "./scene.ts";
import { lerp } from "./view.ts";

/** More than the places Splitter and Twin Core can add up to. */
const MAX_SHARDS = 32;
/** Flames behind the ship, and how far apart they point. */
const FLAMES = 3;
const FLAME_SPREAD = 0.3;

/** Most particles this takes: shard glows, the flames and their glow in `fx`, the shards in `top`. */
export const MYTHIC_PARTICLES = { fx: MAX_SHARDS + FLAMES * 2 + 1, top: MAX_SHARDS };

const SHARD_COLOR = bgr(0xa07dff);
/** Shards are drawn a little larger than they touch. */
const SHARD_SIZE = HALO.size * 1.3;
/** Redline from full health to none. */
const WARM = 0xff9a3d;
const RED = 0xff2222;

/** Between two 0xRRGGBB colours, as BGR. */
function blend(from: number, to: number, k: number): number {
  const mix = (shift: number): number => Math.round(lerp((from >> shift) & 0xff, (to >> shift) & 0xff, k)) << shift;
  return bgr(mix(16) | mix(8) | mix(0));
}

/** How much of the extra fire rate for missing health is there, 0 to 1. */
const heatOf = (world: World): number =>
  Math.min(1, Math.max(0, (fireRate(world) - 1 - REDLINE.base) / REDLINE.missing));

/** Flames behind the ship and a glow around it, longer, stronger and redder the lower its health. */
function drawRedline(scene: Scene, world: World, x: number, y: number): void {
  const { atlas, fx, view } = scene;
  const { faceX, faceY, radius } = world.player;
  const heat = heatOf(world);
  const color = blend(WARM, RED, heat);
  const beat = 0.5 + 0.5 * Math.sin(view.clock * 9);
  const glow = (64 + 46 * heat) / BASE.glow;
  fx.push(atlas.glow, x, y, glow, glow, 0, color, 0.2 + 0.4 * heat + view.flashed(0.15, 0.03) * heat * beat);
  const back = Math.atan2(-faceY, -faceX);
  for (let i = 0; i < FLAMES; i++) {
    const side = i - (FLAMES - 1) / 2;
    const cos = Math.cos(back + side * FLAME_SPREAD);
    const sin = Math.sin(back + side * FLAME_SPREAD);
    const flicker = 1 + view.flashed(0.18, 0.06) * Math.sin(view.clock * 31 + i * 2.1);
    const length = (24 + 52 * heat) * flicker * (side === 0 ? 1 : 0.7);
    const ax = x + cos * radius;
    const ay = y + sin * radius;
    const width = 5 + 4 * heat;
    fx.segment(atlas.line, ax, ay, ax + cos * length, ay + sin * length, width, color, 0.4 + 0.4 * heat);
    const core = length * 0.5;
    fx.segment(atlas.line, ax, ay, ax + cos * core, ay + sin * core, width * 0.4, WHITE, 0.3 + 0.3 * heat);
  }
}

function drawHalo(scene: Scene, world: World, x: number, y: number, alpha: number): void {
  const { atlas, fx, top, view } = scene;
  const { shards } = world.mythicState;
  // Between the last tick and this one, like the ship.
  const time = (world.tick - 1 + alpha) * DT;
  const scale = SHARD_SIZE / MYTHIC_BASE.shard;
  const glow = (SHARD_SIZE * 2.2) / BASE.glow;
  for (let i = 0; i < shards.length; i++) {
    if (!shards[i]) continue;
    const a = shardAngle(world, i, time);
    const sx = x + Math.cos(a) * HALO.radius;
    const sy = y + Math.sin(a) * HALO.radius;
    fx.push(atlas.glow, sx, sy, glow, glow, 0, SHARD_COLOR, 0.45);
    // Points along its way and rocks a little.
    const turn = a + TAU / 4 + 0.35 * Math.sin(view.spin * 3 + i * 1.7);
    top.push(atlas.mythics.shard, sx, sy, scale, scale, turn, WHITE, 1);
  }
}

export function drawMythics(scene: Scene, world: World, alpha: number): void {
  if (world.status === "lost") return;
  const { player: p, mythics } = world;
  if (mythics.includes("redline")) drawRedline(scene, world, lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha));
  if (mythics.includes("halo")) drawHalo(scene, world, lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha), alpha);
}

function volleyBolt(scene: Scene, e: GameEvent): void {
  if (scene.view.visible(e.x2, e.y2, 40)) scene.strands.bolt(e.x, e.y, e.x2, e.y2);
}

/** What their "fire" events look like, by the event's `kind`. */
export const MYTHIC_EVENTS: Record<string, Handler> = {
  volley: volleyBolt,
  // Fully charged; `value` is the circle's radius.
  siege: ({ effects, view }, e) => {
    effects.wave(e.x, e.y, e.value, e.value * 1.3, 0.4, 9, SIEGE_FULL_COLOR);
    effects.wave(e.x, e.y, e.value, e.value * 0.3, 0.35, 4, WHITE);
    effects.pop(e.x, e.y, e.value * 1.2, 0.35, SIEGE_FULL_COLOR, view.flashed(0.5, 0.18));
  },
};

/** A Mythic's explosion; `value` is its radius. */
export function mythicBlast({ effects, view }: Scene, e: GameEvent): void {
  if (e.kind !== "halo") {
    effects.wave(e.x, e.y, 8, e.value, 0.28, 3, MYTHIC_COLOR);
    return;
  }
  // No ring: these come often, and there are only a few rings to go round.
  if (!view.visible(e.x, e.y, e.value)) return;
  effects.pop(e.x, e.y, e.value, 0.18, SHARD_COLOR, view.flashed(0.7, 0.3));
  effects.burst(e.x, e.y, 7, 300, 0.25, 3, SHARD_COLOR, true);
}

/** One was taken: three rings and a storm of shards around the ship. */
export function mythicTaken({ effects, view }: Scene, e: GameEvent): void {
  effects.burst(e.x, e.y, 130, 680, 1.1, 6, MYTHIC_COLOR, true);
  effects.burst(e.x, e.y, 40, 380, 0.8, 4, WHITE, true);
  effects.wave(e.x, e.y, 10, 460, 0.9, 12, MYTHIC_COLOR);
  effects.wave(e.x, e.y, 10, 300, 0.7, 6, WHITE);
  effects.wave(e.x, e.y, 240, 20, 0.45, 5, MYTHIC_COLOR);
  effects.pop(e.x, e.y, 260, 0.6, MYTHIC_COLOR, view.flashed(0.85, 0.3));
  view.jolt(0.45);
}
