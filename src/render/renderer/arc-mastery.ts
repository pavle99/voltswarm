/** Draws arc's third form and signature mod. */
import type { Enemy, WeaponState, World } from "../../sim/types.ts";
import { cageRadius } from "../../sim/weapons/faraday.ts";
import { bgr } from "../layer.ts";
import { TAU } from "./palette.ts";
import type { Handler, Scene } from "./scene.ts";
import { lerp } from "./view.ts";

const CAGE_COLOR = bgr(0x3d8bff);
const GROUND_COLOR = bgr(0xe6fbff);
const BARS = 12;
/** Jagged pieces between two bars. */
const PIECES = 4;
/** World units a held enemy's earthing mark is from another's line. */
const MARK = 9;

/** Most particles this takes in the additive `fx` layer and in the `top` layer. */
export const ARC_MASTERY_PARTICLES = { fx: BARS * (PIECES + 1) + 12 * 3, top: 0 };

/** What its "fire" events look like, by the event's `kind`. */
export const ARC_MASTERY_EVENTS: Record<string, Handler> = {};

/** Where the wall runs at piece `i`: its corners stay put, the points between them crackle. */
function wallPoint(clock: number, radius: number, i: number): { angle: number; reach: number } {
  const jitter = i % PIECES === 0 ? 0 : Math.sin(clock * 37 + (i % (BARS * PIECES)) * 12.9) * 6;
  return { angle: (i / (BARS * PIECES)) * TAU + clock * 0.35, reach: radius + jitter };
}

/** The wall: a crackling ring with a bar at every corner, faint so what is inside stays readable. */
function drawCage(scene: Scene, world: World, x: number, y: number): void {
  const { line } = scene.atlas;
  const radius = cageRadius(world);
  let px = 0;
  let py = 0;
  for (let i = 0; i <= BARS * PIECES; i++) {
    const { angle, reach } = wallPoint(scene.view.clock, radius, i);
    const nx = x + Math.cos(angle) * reach;
    const ny = y + Math.sin(angle) * reach;
    if (i > 0) {
      scene.fx.segment(line, px, py, nx, ny, 2.5, CAGE_COLOR, 0.55);
      if (i % PIECES === 0) drawBar(scene, x, y, angle, radius);
    }
    px = nx;
    py = ny;
  }
}

function drawBar(scene: Scene, x: number, y: number, angle: number, radius: number): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const inner = radius - 14;
  const { line } = scene.atlas;
  scene.fx.segment(line, x + cos * inner, y + sin * inner, x + cos * radius, y + sin * radius, 2, CAGE_COLOR, 0.45);
}

/** An earth symbol under an enemy Grounding holds. */
function drawEarth(scene: Scene, e: Enemy, alpha: number): void {
  const x = lerp(e.px, e.x, alpha);
  const y = lerp(e.py, e.y, alpha) + e.radius;
  for (let row = 0; row < 3; row++) {
    const half = e.radius * (1 - row * 0.3);
    const ry = y + row * MARK * 0.6;
    scene.fx.segment(scene.atlas.line, x - half, ry, x + half, ry, 2, GROUND_COLOR, 0.6);
  }
}

function drawHeld(scene: Scene, world: World, alpha: number): void {
  const { held } = world.rigs.arc;
  if (held.length === 0) return;
  const ids = new Set(held.map((h) => h.id));
  const { items, count } = world.enemies;
  for (let i = 0; i < count; i++) if (ids.has(items[i].id)) drawEarth(scene, items[i], alpha);
}

const caged = (w: WeaponState): boolean => w.evolved === "faraday";

export function drawArcMastery(scene: Scene, world: World, alpha: number): void {
  if (world.status === "lost") return;
  drawHeld(scene, world, alpha);
  if (!world.weapons.some(caged)) return;
  const p = world.player;
  drawCage(scene, world, lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha));
}
