/** The ship's weapons, drawn from their state. */
import { cooldown } from "../../sim/combat.ts";
import type { Blade, Ring, WeaponState, World } from "../../sim/types.ts";
import { BOOMERANG } from "../../sim/weapons/boomerang.ts";
import { DAYBREAK, DAYBREAK_FADE, DAYBREAK_TURN, LENGTH as BEAM_LENGTH, RAILGUN } from "../../sim/weapons/lance.ts";
import { GRINDER, MAELSTROM } from "../../sim/weapons/orbit.ts";
import { NOVA, PULSE_CORE } from "../../sim/weapons/pulse.ts";
import { BASE } from "../art/metrics.ts";
import { bgr, WHITE } from "../layer.ts";
import { NOVA_COLOR, RAIL_COLOR, TAU, UNDERTOW_BACK } from "./palette.ts";
import type { Scene } from "./scene.ts";
import { lerp } from "./view.ts";

/** World units a blade is drawn with; blades carry no radius of their own. */
const BLADE_RADIUS = 14;
const GRINDER_COLOR = bgr(0xffa53d);
const STORM_COLOR = bgr(0xd04bff);
const RING_COLOR = bgr(0x4fc3ff);
const UNDERTOW_COLOR = bgr(0x3dffd0);
const BOOMERANG_COLOR = bgr(0x6dff8a);
const AFTERSHOCK_COLOR = bgr(0x9a7dff);
const DAY_COLOR = bgr(0xffc23d);
const DAY_CORE = bgr(0xfff6d6);
/** Fading copies behind each Daybreak beam. */
export const DAYBREAK_GHOSTS = 3;

export function drawRings(scene: Scene, world: World, alpha: number): void {
  const { items, count } = world.rings;
  const color = ringColor(world);
  for (let i = 0; i < count; i++) {
    const r = items[i];
    if (r.dead) continue;
    const radius = lerp(r.prevRadius, r.radius, alpha);
    if (radius <= 1) continue;
    drawRing(scene, r, radius, color);
  }
}

/** Aftershock's rings don't start at the ship, so they have their own colour. */
function ringColor(world: World): number {
  return world.weapons.some((w) => w.evolved === "aftershock") ? AFTERSHOCK_COLOR : RING_COLOR;
}

function drawRing(scene: Scene, r: Ring, radius: number, color: number): void {
  if (r.undertow) drawUndertow(scene, r, radius);
  else drawPulse(scene, r, radius, color);
}

function drawPulse(scene: Scene, r: Ring, radius: number, color: number): void {
  const fade = 1 - 0.65 * Math.min(1, radius / Math.max(1, r.maxRadius));
  // Thick while it hits at full strength, thin once it has spent itself.
  const near = radius <= r.maxRadius * PULSE_CORE;
  scene.fx.circle(scene.atlas.line, r.x, r.y, radius, near ? 6 : 3, color, 0.75 * fade);
}

/** A double crest, gold on the way back. */
function drawUndertow(scene: Scene, r: Ring, radius: number): void {
  const color = r.returning ? UNDERTOW_BACK : UNDERTOW_COLOR;
  scene.fx.circle(scene.atlas.line, r.x, r.y, radius, 7, color, 0.8);
  scene.fx.circle(scene.atlas.line, r.x, r.y, Math.max(1, radius + (r.returning ? 18 : -18)), 3, color, 0.4);
}

/** Drawn from the weapon's state, as the beam lasts many frames. */
export function drawDaybreak(scene: Scene, world: World, alpha: number): void {
  for (const w of world.weapons) {
    if (sweeping(world, w)) drawSweep(scene, world, w, alpha);
  }
}

function sweeping(world: World, w: WeaponState): boolean {
  return w.evolved === "daybreak" && Boolean(w.sweep) && world.status !== "lost";
}

function drawSweep(scene: Scene, world: World, w: WeaponState, alpha: number): void {
  const p = world.player;
  const x = lerp(p.px, p.x, alpha);
  const y = lerp(p.py, p.y, alpha);
  const beams = 1 + world.stats.extraProjectiles;
  // The stored angle is where the sweep goes next.
  const head = w.sweepAngle! - DAYBREAK_TURN * (2 - alpha);
  const turned = (DAYBREAK.ticks - w.sweep!) * DAYBREAK_TURN;
  // It sweeps the whole view over and over, so it stays faint, and fainter the more beams pass.
  const dim = scene.view.flashed(1, 0.6) / Math.sqrt(beams);
  for (let i = 0; i < beams; i++) {
    const angle = head + (i / beams) * TAU;
    drawBeam(scene, x, y, angle, turned, dim);
  }
}

/** One beam and the fading copies behind it, as far back as it has turned. */
function drawBeam(scene: Scene, x: number, y: number, angle: number, turned: number, dim: number): void {
  for (let g = 0; g <= DAYBREAK_GHOSTS; g++) {
    const back = g * 0.09;
    if (back > turned) break;
    const cos = Math.cos(angle - back);
    const sin = Math.sin(angle - back);
    if (g > 0) drawBeamGhost(scene, x, y, cos, sin, 1 - g / (DAYBREAK_GHOSTS + 1), dim);
    else drawBeamHead(scene, x, y, cos, sin, dim);
  }
}

function drawBeamGhost(scene: Scene, x: number, y: number, cos: number, sin: number, k: number, dim: number): void {
  const ex = x + cos * BEAM_LENGTH;
  const ey = y + sin * BEAM_LENGTH;
  scene.fx.segment(scene.atlas.line, x, y, ex, ey, DAYBREAK.width * 0.6 * k, DAY_COLOR, 0.08 * k * dim);
}

function drawBeamHead(scene: Scene, x: number, y: number, cos: number, sin: number, dim: number): void {
  const { line } = scene.atlas;
  const ex = x + cos * BEAM_LENGTH;
  const ey = y + sin * BEAM_LENGTH;
  // Brighter only where it burns at full strength.
  const nx = x + cos * DAYBREAK_FADE.core;
  const ny = y + sin * DAYBREAK_FADE.core;
  scene.fx.segment(line, x, y, ex, ey, DAYBREAK.width * 0.3, DAY_COLOR, 0.22 * dim);
  scene.fx.segment(line, x, y, nx, ny, DAYBREAK.width * 0.55, DAY_COLOR, 0.4 * dim);
  scene.fx.segment(line, x, y, nx, ny, DAYBREAK.width * 0.15, DAY_CORE, 0.7 * dim);
}

/** Nova gathering light, and the Railgun's sight narrowing onto its target. */
export function drawCharges(scene: Scene, world: World, alpha: number): void {
  if (world.status === "lost") return;
  const p = world.player;
  for (const w of world.weapons) drawCharge(scene, world, w, lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha));
}

function drawCharge(scene: Scene, world: World, w: WeaponState, x: number, y: number): void {
  if (w.evolved === "nova") drawNovaCharge(scene, world, w, x, y);
  else if (w.evolved === "railgun" && w.sweep) drawRailSight(scene, w, x, y);
}

function drawNovaCharge(scene: Scene, world: World, w: WeaponState, x: number, y: number): void {
  const { line, glow } = scene.atlas;
  const full = cooldown(world, NOVA.cooldown);
  const t = Math.min(1, Math.max(0, 1 - w.timer / full));
  const size = (20 + 50 * t * t) / BASE.glow;
  scene.fx.push(glow, x, y, size, size, 0, NOVA_COLOR, 0.15 + 0.5 * t * t);
  // Over the last third a ring closes in on the ship.
  if (t < 0.65) return;
  const k = (t - 0.65) / 0.35;
  scene.fx.circle(line, x, y, NOVA.radius * (1 - k) + 30, 2 + 4 * k, NOVA_COLOR, 0.15 + 0.6 * k);
}

function drawRailSight(scene: Scene, w: WeaponState, x: number, y: number): void {
  const { line, glow } = scene.atlas;
  const t = 1 - w.sweep! / RAILGUN.charge;
  const angle = w.sweepAngle!;
  const spread = 60 * (1 - t);
  const ex = x + Math.cos(angle) * RAILGUN.range;
  const ey = y + Math.sin(angle) * RAILGUN.range;
  const ox = -Math.sin(angle) * spread;
  const oy = Math.cos(angle) * spread;
  scene.fx.segment(line, x, y, ex + ox, ey + oy, 1 + 3 * t, RAIL_COLOR, 0.2 + 0.5 * t);
  scene.fx.segment(line, x, y, ex - ox, ey - oy, 1 + 3 * t, RAIL_COLOR, 0.2 + 0.5 * t);
  const size = (16 + 40 * t) / BASE.glow;
  scene.fx.push(glow, x, y, size, size, 0, RAIL_COLOR, 0.3 + 0.6 * t);
}

/** How the blades of each form of the orbit weapon look. */
const BLADE_LOOKS = {
  plain: { size: BLADE_RADIUS, texture: "blade", glow: null },
  maelstrom: { size: MAELSTROM.size, texture: "stormBlade", glow: STORM_COLOR },
  grinder: { size: GRINDER.size, texture: "grinderBlade", glow: GRINDER_COLOR },
  boomerang: { size: BOOMERANG.size, texture: "blade", glow: BOOMERANG_COLOR },
} as const;
/** A Boomerang blade waiting at home is drawn this much smaller, and without its glow. */
const RESTING = 0.6;

function bladeForm(world: World): keyof typeof BLADE_LOOKS {
  let form: WeaponState["evolved"];
  for (const w of world.weapons) if (w.id === "orbit") form = w.evolved;
  return evolvedBlade(form) ? form : "plain";
}

function evolvedBlade(form: WeaponState["evolved"]): form is Exclude<keyof typeof BLADE_LOOKS, "plain"> {
  return form !== undefined && form in BLADE_LOOKS;
}

/** Whether blade `i` is riding at home, waiting to be thrown. */
function resting(world: World, form: keyof typeof BLADE_LOOKS, i: number): boolean {
  return form === "boomerang" && !world.rigs.orbit.flights[i]?.ticks;
}

export function drawBlades(scene: Scene, world: World, alpha: number): void {
  const { items, count } = world.blades;
  const form = bladeForm(world);
  if (form === "grinder") drawGrinderEdge(scene, world, alpha, count);
  for (let i = 0; i < count; i++) drawBlade(scene, items[i], form, resting(world, form, i), alpha);
}

function drawBlade(scene: Scene, b: Blade, form: keyof typeof BLADE_LOOKS, idle: boolean, alpha: number): void {
  const blade = BLADE_LOOKS[form];
  const x = lerp(b.px, b.x, alpha);
  const y = lerp(b.py, b.y, alpha);
  const scale = (blade.size / BASE.blade) * (idle ? RESTING : 1);
  const glow = 44 / BASE.glow;
  if (blade.glow !== null && !idle) scene.fx.push(scene.atlas.glow, x, y, glow, glow, 0, blade.glow, glowAlpha(form));
  scene.top.push(scene.atlas[blade.texture], x, y, scale, scale, b.angle + Math.PI / 2, WHITE, 1);
}

function glowAlpha(form: keyof typeof BLADE_LOOKS): number {
  return form === "grinder" ? 0.45 : 0.55;
}

/** The edge that stops shots. */
function drawGrinderEdge(scene: Scene, world: World, alpha: number, blades: number): void {
  if (blades <= 0) return;
  const p = world.player;
  const x = lerp(p.px, p.x, alpha);
  const y = lerp(p.py, p.y, alpha);
  scene.fx.circle(scene.atlas.line, x, y, GRINDER.radius + GRINDER.size, 3, GRINDER_COLOR, 0.4);
}
