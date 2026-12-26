/** What the Mythics put on the ground: Slipstream's rifts, Siege Core's circle and Event Horizon's lens. */
import type { Rift } from "../../sim/mythics/state.ts";
import { HORIZON, RIFT, SIEGE } from "../../sim/mythics/tuning.ts";
import type { World } from "../../sim/types.ts";
import { BASE } from "../art/metrics.ts";
import { MYTHIC_BASE } from "../art/mythic-textures.ts";
import { bgr, MAX_CIRCLE_SEGMENTS, WHITE } from "../layer.ts";
import { kink } from "./embers.ts";
import { TAU } from "./palette.ts";
import type { Scene } from "./scene.ts";
import { lerp } from "./view.ts";

/** Glowing patches along a rift, and pieces of each of its torn lines. */
const PATCHES = 8;
const TEARS = 14;
/** Marks round a fully charged siege circle, and the sweeps round the lens. */
const MARKS = 12;
const SWEEPS = 2;

/** Most particles this takes in the additive `fx` layer and in the `gems` layer. */
export const MYTHIC_GROUND_PARTICLES = {
  fx: RIFT.most * TEARS + MAX_CIRCLE_SEGMENTS * (2 + SWEEPS) + MARKS,
  ground: RIFT.most * (PATCHES + TEARS * 2) + MAX_CIRCLE_SEGMENTS + 2,
};

const RIFT_GLOW = bgr(0x6a3dff);
const RIFT_EDGE = bgr(0x9a7bff);
const RIFT_CORE = bgr(0xd6c8ff);
/** Seconds a rift takes to open. */
const RIFT_OPENING = 0.12;
const LENS_COLOR = bgr(0x7d86ff);
/** Silver while it charges, pale gold once it is full. */
const SIEGE_COLOR = bgr(0xb8c8e8);
export const SIEGE_FULL_COLOR = bgr(0xffe68a);

/** Half the width of a rift `s` along its line: round at both ends, like the area it burns. */
function halfWidth(s: number, length: number): number {
  const past = Math.max(-s, s - length, 0);
  return Math.sqrt(Math.max(0, RIFT.width ** 2 - past ** 2));
}

/** The point last worked out by `tearPoint`. */
const torn = { x: 0, y: 0 };

/** Point `i` of a torn line. `side` is -1 or 1 for a rift's edges and 0 for the seam in the middle. */
function tearPoint(r: Rift, length: number, i: number, side: number, open: number, beat: number): void {
  const nx = (r.x2 - r.x) / (length || 1);
  const ny = (r.y2 - r.y) / (length || 1);
  const s = -RIFT.width + ((length + 2 * RIFT.width) * i) / TEARS;
  const jag = kink(r.x + i * 7, r.y - i * 3, beat);
  const off = halfWidth(s, length) * open * (side === 0 ? jag * 0.16 : side * (0.88 + 0.12 * jag));
  torn.x = r.x + nx * s - ny * off;
  torn.y = r.y + ny * s + nx * off;
}

function drawEdge(scene: Scene, r: Rift, length: number, side: number, open: number, fade: number): void {
  tearPoint(r, length, 0, side, open, side);
  for (let i = 1; i <= TEARS; i++) {
    const { x, y } = torn;
    tearPoint(r, length, i, side, open, side);
    scene.gems.segment(scene.atlas.line, x, y, torn.x, torn.y, 3, RIFT_EDGE, 0.6 * fade);
  }
}

/** The seam crackles, but keeps its shape with flashing off. */
function drawSeam(scene: Scene, r: Rift, length: number, open: number, fade: number): void {
  const beat = scene.view.flashEnabled ? Math.floor(scene.view.clock * 8) : 0;
  tearPoint(r, length, 0, 0, open, beat);
  for (let i = 1; i <= TEARS; i++) {
    const { x, y } = torn;
    tearPoint(r, length, i, 0, open, beat);
    scene.fx.segment(scene.atlas.line, x, y, torn.x, torn.y, 3.5, RIFT_CORE, 0.45 * fade);
  }
}

function drawRift(scene: Scene, r: Rift): void {
  const length = Math.hypot(r.x2 - r.x, r.y2 - r.y);
  if (!scene.view.visible((r.x + r.x2) / 2, (r.y + r.y2) / 2, length / 2 + RIFT.width)) return;
  // Holds its brightness, then goes out over the last part of its life.
  const fade = Math.min(1, Math.max(0, r.life / RIFT.life) * 2);
  const open = Math.min(1, 0.3 + (RIFT.life - r.life) / RIFT_OPENING);
  const size = (RIFT.width * 1.3 * open) / BASE.glow;
  for (let i = 0; i < PATCHES; i++) {
    const t = i / (PATCHES - 1);
    scene.gems.push(scene.atlas.glow, lerp(r.x, r.x2, t), lerp(r.y, r.y2, t), size, size, 0, RIFT_GLOW, 0.3 * fade);
  }
  drawEdge(scene, r, length, -1, open, fade);
  drawEdge(scene, r, length, 1, open, fade);
  drawSeam(scene, r, length, open, fade);
}

/** Full: gold ground, a double ring and marks that slowly turn round it. */
function drawFullSiege(scene: Scene, x: number, y: number): void {
  const { atlas, fx, gems, view } = scene;
  const disc = SIEGE.radius / BASE.disc;
  const breath = 0.5 + 0.5 * Math.sin(view.spin * 4);
  gems.push(atlas.disc, x, y, disc, disc, 0, SIEGE_FULL_COLOR, 0.09 + view.flashed(0.05, 0.02) * breath);
  gems.circle(atlas.line, x, y, SIEGE.radius - 10, 2, SIEGE_FULL_COLOR, 0.5);
  fx.circle(atlas.line, x, y, SIEGE.radius, 4.5, SIEGE_FULL_COLOR, 0.6);
  for (let i = 0; i < MARKS; i++) {
    const a = view.spin * 0.5 + (i / MARKS) * TAU;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const from = SIEGE.radius + 5;
    const to = from + (i % 3 === 0 ? 14 : 7);
    fx.segment(atlas.line, x + cos * from, y + sin * from, x + cos * to, y + sin * to, 3, SIEGE_FULL_COLOR, 0.7);
  }
}

/** Charging: a faint silver circle whose rim fills clockwise from the top. */
function drawChargingSiege(scene: Scene, x: number, y: number, charge: number): void {
  const { atlas, fx, gems } = scene;
  const disc = SIEGE.radius / BASE.disc;
  gems.push(atlas.disc, x, y, disc, disc, 0, SIEGE_COLOR, 0.05);
  gems.circle(atlas.line, x, y, SIEGE.radius, 2, SIEGE_COLOR, 0.4);
  fx.arc(atlas.line, x, y, SIEGE.radius, -TAU / 4, charge * TAU, 3.5, SIEGE_COLOR, 0.65);
}

function drawSiege(scene: Scene, world: World): void {
  const { x, y, charge } = world.mythicState.siege;
  if (!scene.view.visible(x, y, SIEGE.radius + 20)) return;
  if (charge >= 1) drawFullSiege(scene, x, y);
  else drawChargingSiege(scene, x, y, charge);
}

/** A dark lens round the ship, with two faint sweeps of light that turn along its rim. */
function drawLens(scene: Scene, world: World, alpha: number): void {
  const { atlas, fx, gems, view } = scene;
  const p = world.player;
  const x = lerp(p.px, p.x, alpha);
  const y = lerp(p.py, p.y, alpha);
  const scale = HORIZON.radius / MYTHIC_BASE.lens;
  gems.push(atlas.mythics.lens, x, y, scale, scale, 0, WHITE, 0.85);
  for (let i = 0; i < SWEEPS; i++) {
    fx.arc(atlas.line, x, y, HORIZON.radius, view.spin * 0.6 + (i / SWEEPS) * TAU, 1.1, 2, LENS_COLOR, 0.35);
  }
}

function drawAreas(scene: Scene, world: World, alpha: number): void {
  if (world.status === "lost") return;
  if (world.mythics.includes("horizon")) drawLens(scene, world, alpha);
  if (world.mythics.includes("siege")) drawSiege(scene, world);
}

/** Drawn before the gems, which have to show on top of it. */
export function drawMythicGround(scene: Scene, world: World, alpha: number): void {
  drawAreas(scene, world, alpha);
  // Rifts outlast a Slipstream that was swapped out.
  for (const r of world.mythicState.rifts) drawRift(scene, r);
}
