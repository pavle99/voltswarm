import { VENT_SHOTS, WIRE_HALF_WIDTH } from "../../sim/enemies/foundry.ts";
/** The Foundry's live floor, the warnings of its enemies and its events. */
import type { EventType } from "../../sim/events.ts";
import { BEAT_SECONDS, CHARGE_SECONDS } from "../../sim/floor/discharge.ts";
import {
  circuitOf,
  type Floor,
  floorTaken,
  PLATE_COLS,
  PLATE_SIZE,
  plateAt,
  plateX,
  plateY,
} from "../../sim/floor/plates.ts";
import type { Enemy, World } from "../../sim/types.ts";
import { BASE, SOLID_SIZE } from "../art/metrics.ts";
import { HUB, PIP_RADIUS, PIPS } from "../foundry-backdrop.ts";
import { WHITE } from "../layer.ts";
import { FOUNDRY_COLOR, KILL_COLORS, TAU } from "./palette.ts";
import type { Handler, Scene } from "./scene.ts";

const PLATES = PLATE_COLS * PLATE_COLS;
const HALF = PLATE_SIZE / 2;
/** Room for every plate at once. */
export const FLOOR_PARTICLES = 2048;

/** Seconds before a discharge in which its plate burns brighter. */
const HOT_SECONDS = 0.4;
/** How long a plate keeps glowing after its discharge. */
const FLARE_SECONDS = 0.45;

export const createFlares = (): Float32Array => new Float32Array(PLATES);

function square(scene: Scene, x: number, y: number, half: number, color: number, alpha: number): void {
  const size = (half * 2) / SOLID_SIZE;
  scene.floor.push(scene.atlas.solid, x, y, size, size, 0, color, alpha);
}

/** A sharp square outline whose outer edge is `half` from the middle. */
function frame(scene: Scene, x: number, y: number, half: number, width: number, color: number, alpha: number): void {
  const long = (half * 2) / SOLID_SIZE;
  const thin = width / SOLID_SIZE;
  const side = half - width / 2;
  for (const s of [-1, 1]) {
    scene.floor.push(scene.atlas.solid, x, y + s * side, long, thin, 0, color, alpha);
    scene.floor.push(scene.atlas.solid, x + s * side, y, thin, long - thin * 2, 0, color, alpha);
  }
}

function drawPips(scene: Scene, plate: number, alpha: number): void {
  const scale = (PIP_RADIUS * 1.1) / BASE.spark;
  for (const [x, y] of PIPS[circuitOf(plate)])
    scene.floor.push(scene.atlas.spark, plateX(plate) + x, plateY(plate) + y, scale, scale, 0, FOUNDRY_COLOR, alpha);
}

/** Outlined at once, with a square growing from the dial that reaches the edge as it goes off. */
function drawCharging(scene: Scene, plate: number, left: number, full: number): void {
  const x = plateX(plate);
  const y = plateY(plate);
  const t = 1 - left / full;
  const hot = Math.max(0, 1 - left / HOT_SECONDS);
  const grown = HUB + (HALF - HUB) * t;
  square(scene, x, y, HALF, FOUNDRY_COLOR, 0.15 + 0.08 * hot);
  square(scene, x, y, grown, FOUNDRY_COLOR, 0.12 + 0.1 * hot);
  frame(scene, x, y, grown, 3, FOUNDRY_COLOR, 0.55 + 0.35 * hot);
  frame(scene, x, y, HALF, 5 + 3 * hot, FOUNDRY_COLOR, 0.85 + 0.15 * hot);
  drawPips(scene, plate, 0.9);
}

/** The flash of a discharge, gone quickly. */
function drawFlare(scene: Scene, plate: number, k: number): void {
  const x = plateX(plate);
  const y = plateY(plate);
  square(scene, x, y, HALF, FOUNDRY_COLOR, scene.view.flashed(0.5, 0.16) * k * k);
  frame(scene, x, y, HALF, 8 * k, WHITE, scene.view.flashed(0.8, 0.35) * k);
}

/** Draws and fades the flashes. */
function drawFlares(scene: Scene, dt: number): void {
  const { flares } = scene;
  for (let i = 0; i < PLATES; i++) {
    if (flares[i] <= 0) continue;
    drawFlare(scene, i, flares[i]);
    flares[i] = Math.max(0, flares[i] - dt / FLARE_SECONDS);
  }
}

/** Its pips glow, brighter as its turn comes, so there is time to plan. */
function drawNext(scene: Scene, floor: Floor, plate: number): void {
  drawPips(scene, plate, 0.5 + 0.35 * Math.max(0, 1 - floor.next / (BEAT_SECONDS - CHARGE_SECONDS)));
}

function drawPlate(scene: Scene, floor: Floor, plate: number, taken: boolean): void {
  if (floor.left[plate] > 0) drawCharging(scene, plate, floor.left[plate], floor.full[plate]);
  else if (!taken && circuitOf(plate) === floor.circuit) drawNext(scene, floor, plate);
}

/** Under everything else on the arena. */
export function drawFloor(scene: Scene, world: World, dt: number): void {
  const { floor } = world;
  if (!floor) return;
  const taken = floorTaken(world);
  for (let i = 0; i < PLATES; i++) {
    if (scene.view.visible(plateX(i), plateY(i), HALF)) drawPlate(scene, floor, i, taken);
  }
  drawFlares(scene, dt);
}

function halo(scene: Scene, x: number, y: number, radius: number, color: number, alpha: number): void {
  const scale = radius / BASE.glow;
  scene.enemies.push(scene.atlas.glow, x, y, scale, scale, 0, color, alpha);
}

/** A dynamo full of current: a glow, and a line along each of its shots' ways. */
export function drawVent(scene: Scene, e: Enemy, x: number, y: number, t: number): void {
  const first = Math.atan2(e.dirY, e.dirX);
  const from = e.radius * 1.3;
  const reach = from + 40 + 140 * t;
  halo(scene, x, y, e.radius * (3 + 1.2 * t), FOUNDRY_COLOR, 0.75 + 0.25 * t);
  // Over the body too, and additive, so the steel itself lights up.
  const lit = (e.radius * (1.7 + 0.5 * t)) / BASE.glow;
  scene.fx.push(scene.atlas.glow, x, y, lit, lit, 0, FOUNDRY_COLOR, scene.view.flashed(0.7 + 0.3 * t, 0.6));
  for (let i = 0; i < VENT_SHOTS; i++) {
    const a = first + (i / VENT_SHOTS) * TAU;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    scene.warnings.segment(
      scene.atlas.line,
      x + cos * from,
      y + sin * from,
      x + cos * reach,
      y + sin * reach,
      2.5,
      FOUNDRY_COLOR,
      0.3 + 0.5 * t,
    );
  }
}

/** The glow around a pylon with its wire out. */
export function drawCharged(scene: Scene, e: Enemy, x: number, y: number, t: number): void {
  halo(scene, x, y, e.radius * 2.4, FOUNDRY_COLOR, 0.25 + 0.45 * t);
}

/** Fire in front of a stoker's mouth. */
export function drawHeat(scene: Scene, e: Enemy, x: number, y: number, t: number): void {
  halo(scene, x, y, e.radius * (1.8 + t), KILL_COLORS.stoker, 0.4 + 0.5 * t);
}

const DASH = 13;
const DASH_STEP = 24;

/** Dashes running from (x, y) to (tx, ty), as far as `reach` (0 to 1) of the way. */
function dashes(
  scene: Scene,
  x: number,
  y: number,
  tx: number,
  ty: number,
  reach: number,
  width: number,
  color: number,
  alpha: number,
): void {
  const length = Math.hypot(tx - x, ty - y) || 1;
  const ux = (tx - x) / length;
  const uy = (ty - y) / length;
  const end = length * reach;
  for (let at = (scene.view.spin * 60) % DASH_STEP; at < end; at += DASH_STEP) {
    const to = Math.min(end, at + DASH);
    scene.warnings.segment(scene.atlas.line, x + ux * at, y + uy * at, x + ux * to, y + uy * to, width, color, alpha);
  }
}

const BOLT_STEP = 22;
/** Times a second the live wire takes a new shape. */
const BOLT_RATE = 18;

/** A different value from -1 to 1 for every pair, with no state to keep. */
function noise(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

/** A thin bolt that never strays outside the wire it runs along. */
function bolt(scene: Scene, e: Enemy, x: number, y: number): void {
  const dx = e.dirX - x;
  const dy = e.dirY - y;
  const length = Math.hypot(dx, dy) || 1;
  const steps = Math.max(2, Math.round(length / BOLT_STEP));
  const shape = Math.floor(scene.view.spin * scene.view.flashed(BOLT_RATE, 5)) + e.id;
  let px = x;
  let py = y;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const off = i === steps ? 0 : noise(shape, i) * (WIRE_HALF_WIDTH - 1);
    const nx = x + dx * k - (dy / length) * off;
    const ny = y + dy * k + (dx / length) * off;
    scene.warnings.segment(scene.atlas.line, px, py, nx, ny, 2.6, WHITE, 0.95);
    px = nx;
    py = ny;
  }
}

/** The far end of a wire. */
function anchor(scene: Scene, e: Enemy, t: number): void {
  const { warnings, atlas, view } = scene;
  const size = 0.55 + 0.25 * t;
  warnings.push(atlas.parts.pylon.normal, e.dirX, e.dirY, size, size, view.spin * 3, WHITE, 0.5 + 0.5 * t);
  warnings.circle(atlas.line, e.dirX, e.dirY, 13, 2, FOUNDRY_COLOR, 0.4 + 0.5 * t);
}

/** A pylon's wire, first shown and then live. */
export function drawWire(scene: Scene, e: Enemy, x: number, y: number, t: number): void {
  const { warnings, atlas } = scene;
  const { dirX, dirY } = e;
  if (e.phase !== "wire") {
    // The whole way is there from the start; the dashes fill it as it comes live.
    warnings.segment(atlas.line, x, y, dirX, dirY, 1.5, FOUNDRY_COLOR, 0.3);
    dashes(scene, x, y, dirX, dirY, t, 3, FOUNDRY_COLOR, 0.5 + 0.4 * t);
    anchor(scene, e, 0.5 * t);
    return;
  }
  // The solid band is as wide as what burns.
  warnings.segment(atlas.line, x, y, dirX, dirY, WIRE_HALF_WIDTH * 2, FOUNDRY_COLOR, 0.8);
  bolt(scene, e, x, y);
  anchor(scene, e, 1);
}

/** The corners of a plate, growing until they close into its outline. */
function corners(scene: Scene, x: number, y: number, t: number, color: number): void {
  const { solid } = scene.atlas;
  const arm = HALF * (0.25 + 0.75 * t);
  const width = 5;
  const side = HALF - width / 2;
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const long = arm / SOLID_SIZE;
      const thin = width / SOLID_SIZE;
      const alpha = 0.55 + 0.4 * t;
      scene.floor.push(solid, x + sx * (HALF - arm / 2), y + sy * side, long, thin, 0, color, alpha);
      scene.floor.push(solid, x + sx * side, y + sy * (HALF - arm / 2), thin, long, 0, color, alpha);
    }
}

/** The plate a stoker is about to charge. */
export function drawStoke(scene: Scene, e: Enemy, x: number, y: number, t: number): void {
  const color = KILL_COLORS.stoker;
  dashes(scene, x, y, e.dirX, e.dirY, 0.3 + 0.7 * t, 3, color, 0.45 + 0.45 * t);
  if (!scene.view.visible(e.dirX, e.dirY, HALF)) return;
  corners(scene, e.dirX, e.dirY, t, color);
}

/** Bolts from the middle of the plate to its edges. */
function discharged(scene: Scene, x: number, y: number): void {
  if (!scene.view.visible(x, y, HALF)) return;
  const fx = scene.effects;
  scene.flares[plateAt(x, y)] = 1;
  const turn = Math.random() * TAU;
  for (let i = 0; i < 4; i++) {
    const a = turn + (i / 4) * TAU;
    // Out to the square's edge, not to a circle.
    const reach = (HALF - 8) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    fx.arc(x, y, x + Math.cos(a) * reach, y + Math.sin(a) * reach, "floor", scene.view.flashed(1, 0.6));
  }
  fx.burst(x, y, 7, 520, 0.35, 3.5, FOUNDRY_COLOR, true);
}

export const FOUNDRY_EVENTS: Partial<Record<EventType, Handler>> = {
  discharge: (scene, e) => {
    discharged(scene, e.x, e.y);
  },
  vent: ({ effects: fx, view }, e) => {
    if (!view.visible(e.x, e.y, 60)) return;
    fx.pop(e.x, e.y, 60, 0.25, FOUNDRY_COLOR, view.flashed(0.8, 0.3));
    fx.burst(e.x, e.y, 10, 300, 0.3, 3, FOUNDRY_COLOR, true);
  },
  wire: ({ effects: fx, view }, e) => {
    fx.beam(e.x, e.y, e.x2, e.y2, view.flashed(5, 3), FOUNDRY_COLOR);
    for (const [x, y] of [
      [e.x, e.y],
      [e.x2, e.y2],
    ])
      if (view.visible(x, y, 40)) fx.burst(x, y, 8, 240, 0.3, 3, FOUNDRY_COLOR, true);
  },
  stoke: ({ effects: fx, view }, e) => {
    fx.beam(e.x, e.y, e.x2, e.y2, view.flashed(8, 4), KILL_COLORS.stoker);
    if (!view.visible(e.x2, e.y2, 60)) return;
    fx.pop(e.x2, e.y2, 90, 0.3, KILL_COLORS.stoker, view.flashed(0.6, 0.25));
    fx.burst(e.x2, e.y2, 12, 300, 0.35, 3.5, KILL_COLORS.stoker, true);
  },
};
