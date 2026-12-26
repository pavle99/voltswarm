/** What the Foundry's boss shows of its attacks. */
import { ARM_HALF_WIDTH, ARM_LENGTH, armAngle, armCount } from "../../sim/bosses/turbine.ts";
import { DT } from "../../sim/constants.ts";
import type { Enemy, World } from "../../sim/types.ts";
import { boardCharge } from "../art/bossParts.ts";
import { BASE, SOLID_SIZE } from "../art/metrics.ts";
import { bgr, WHITE } from "../layer.ts";
import { FOUNDRY_COLOR, TAU } from "./palette.ts";
import type { Handler, Scene } from "./scene.ts";

/** Pale enough to read over plates of the same violet. */
const HOT_COLOR = bgr(0xe9dcff);
const DARK_COLOR = bgr(0x12071f);
/** Where the arms leave their couplings, in boss radii. */
const ROOT = 1.27;
/** Sparks along a live arm: how many bends, and how often they change. */
const BENDS = 14;
const FLICKER = 18;
const FLICKER_CALM = 3;
/** Where the arrows showing the turn sit along an arm, and how far ahead they point in the windup. */
const HINTS = [250, 480];
const HINT_ANGLE = 0.3;
/** Seconds ahead a live arm's arrow points, so it shrinks away before the arms turn back. */
const HINT_AHEAD = 0.6;
const HINT_STEPS = 6;
/** How far the pulses of the board run out. */
const PULSE_REACH = 460;

/** Its events, by type. */
export const TURBINE_EVENTS: Record<"arms", Handler> = {
  arms: ({ effects, view }, e) => {
    effects.wave(e.x, e.y, 80, ARM_LENGTH * 0.6, 0.45, 7, FOUNDRY_COLOR);
    effects.wave(e.x, e.y, 60, 200, 0.3, 4, WHITE);
    effects.burst(e.x, e.y, 36, 520, 0.4, 4, FOUNDRY_COLOR, true);
    effects.pop(e.x, e.y, 150, 0.3, FOUNDRY_COLOR, view.flashed(0.7, 0.25));
    view.jolt(0.3);
  },
};

/** One arm on the screen: its root and its direction. */
interface Arm {
  x: number;
  y: number;
  ux: number;
  uy: number;
  from: number;
}

function band(scene: Scene, a: Arm, to: number, width: number, color: number, alpha: number): void {
  const mid = (a.from + to) / 2;
  const { warnings, atlas } = scene;
  const long = (to - a.from) / SOLID_SIZE;
  const angle = Math.atan2(a.uy, a.ux);
  warnings.push(atlas.solid, a.x + a.ux * mid, a.y + a.uy * mid, long, width / SOLID_SIZE, angle, color, alpha);
}

function line(scene: Scene, a: Arm, to: number, width: number, color: number, alpha: number, side = 0): void {
  const ox = a.x - a.uy * side;
  const oy = a.y + a.ux * side;
  const { from, ux, uy } = a;
  scene.warnings.segment(
    scene.atlas.line,
    ox + ux * from,
    oy + uy * from,
    ox + ux * to,
    oy + uy * to,
    width,
    color,
    alpha,
  );
}

/** The arm's exact width, empty, with a line running out along it. */
function drawComing(scene: Scene, a: Arm, t: number): void {
  band(scene, a, ARM_LENGTH, ARM_HALF_WIDTH * 2, FOUNDRY_COLOR, 0.14 + 0.18 * t);
  for (const side of [-ARM_HALF_WIDTH, ARM_HALF_WIDTH])
    line(scene, a, ARM_LENGTH, 1.5, FOUNDRY_COLOR, 0.55 + 0.4 * t, side);
  const tip = a.from + (ARM_LENGTH - a.from) * t;
  line(scene, a, tip, 2, HOT_COLOR, 0.9);
  const dot = 9 / BASE.spark;
  scene.warnings.push(scene.atlas.spark, a.x + a.ux * tip, a.y + a.uy * tip, dot, dot, 0, HOT_COLOR, 1);
}

/** Steady noise in -1 to 1. */
function noise(seed: number): number {
  const v = Math.sin(seed * 127.1) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

/** Sparks that never leave the arm. */
function drawSparks(scene: Scene, a: Arm, seed: number): void {
  const { warnings, atlas } = scene;
  const step = (ARM_LENGTH - a.from) / BENDS;
  let px = a.x + a.ux * a.from;
  let py = a.y + a.uy * a.from;
  for (let i = 1; i <= BENDS; i++) {
    const off = i === BENDS ? 0 : noise(seed + i) * (ARM_HALF_WIDTH - 2);
    const along = a.from + step * i;
    const x = a.x + a.ux * along - a.uy * off;
    const y = a.y + a.uy * along + a.ux * off;
    warnings.segment(atlas.line, px, py, x, y, 1.6, WHITE, 0.7);
    px = x;
    py = y;
  }
}

function drawLive(scene: Scene, a: Arm, seed: number): void {
  const { atlas, view, warnings } = scene;
  const width = ARM_HALF_WIDTH * 2;
  const tx = a.x + a.ux * ARM_LENGTH;
  const ty = a.y + a.uy * ARM_LENGTH;
  const cap = ARM_HALF_WIDTH / BASE.disc;
  const glow = 46 / BASE.glow;
  line(scene, a, ARM_LENGTH, 13, FOUNDRY_COLOR, 0.55);
  // The dark edge parts it from a charged floor.
  band(scene, a, ARM_LENGTH, width + 10, DARK_COLOR, 0.8);
  for (const [gx, gy] of [
    [a.x + a.ux * a.from, a.y + a.uy * a.from],
    [tx, ty],
  ])
    warnings.push(atlas.glow, gx, gy, glow, glow, 0, FOUNDRY_COLOR, 0.8);
  warnings.push(atlas.disc, tx, ty, cap, cap, 0, FOUNDRY_COLOR, 1);
  band(scene, a, ARM_LENGTH, width, FOUNDRY_COLOR, 1);
  line(scene, a, ARM_LENGTH, 4, WHITE, view.flashed(0.8 + 0.2 * noise(seed), 0.9));
  drawSparks(scene, a, seed);
}

/** A curved arrow from one angle to another, `radius` out from the boss. */
function drawTurn(scene: Scene, x: number, y: number, radius: number, from: number, to: number, alpha: number): void {
  const { atlas, warnings } = scene;
  if (Math.abs(to - from) * radius < 24) return;
  const at = (k: number): [number, number] => {
    const a = from + (to - from) * k;
    return [x + Math.cos(a) * radius, y + Math.sin(a) * radius];
  };
  let [px, py] = at(0);
  for (let i = 1; i <= HINT_STEPS; i++) {
    const [nx, ny] = at(i / HINT_STEPS);
    warnings.segment(atlas.line, px, py, nx, ny, 2.5, HOT_COLOR, (alpha * i) / HINT_STEPS);
    [px, py] = [nx, ny];
  }
  const size = 11 / BASE.arrow;
  warnings.push(atlas.arrow, px, py, size, size, to + (Math.sign(to - from) * Math.PI) / 2, HOT_COLOR, alpha);
}

function drawHints(scene: Scene, x: number, y: number, from: number, to: number, alpha: number): void {
  for (const radius of HINTS) drawTurn(scene, x, y, radius, from, to, alpha);
}

/** How far the arrows reach past the arms. */
const turnAhead = (e: Enemy, ahead: number, t: number): number =>
  e.phase === "arms" ? armAngle(e, ahead + HINT_AHEAD) - armAngle(e, ahead) : HINT_ANGLE * Math.min(1, t * 2);

/** The boss's arms, first shown and then live, with arrows for the way they turn. */
export function drawArms(scene: Scene, e: Enemy, x: number, y: number, t: number, world: World): void {
  const { view } = scene;
  const live = e.phase === "arms";
  // Between two ticks, like the positions.
  const ahead = view.lastTime - world.time - DT;
  const first = armAngle(e, ahead);
  const turn = turnAhead(e, ahead, t);
  const tick = Math.floor(view.lastTime * view.flashed(FLICKER, FLICKER_CALM));
  const count = armCount(e);
  for (let i = 0; i < count; i++) {
    const a = first + (i / count) * TAU;
    drawHints(scene, x, y, a, a + turn, live ? 0.5 : 0.85);
    const arm = { x, y, ux: Math.cos(a), uy: Math.sin(a), from: e.radius * ROOT };
    if (live) drawLive(scene, arm, (tick % 997) + i * 31);
    else drawComing(scene, arm, t);
  }
}

/** Pulses run out from the boss as each half of the floor charges. */
export function drawBoard(scene: Scene, e: Enemy, x: number, y: number, _t: number, world: World): void {
  const { atlas, warnings } = scene;
  const charge = boardCharge(world);
  for (const delay of [0, 0.16]) {
    const k = (charge - delay) / 0.6;
    if (k <= 0 || k >= 1) continue;
    const radius = e.radius * 1.2 + PULSE_REACH * (1 - (1 - k) ** 2);
    warnings.circle(atlas.line, x, y, radius, 4 - 2 * k, FOUNDRY_COLOR, 0.6 * (1 - k));
  }
}
