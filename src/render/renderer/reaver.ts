import {
  noose,
  NOOSE_HALF_WIDTH,
  POUNCE_RADIUS,
  SAW_RADIUS,
  sawAt,
  sawCount,
} from "../../sim/bosses/reaver-attacks.ts";
/** The Reaver, its saws and the warnings of its attacks, in the colour of the stage. */
import { LEAVE_SECONDS } from "../../sim/bosses/reaver.ts";
import { DT } from "../../sim/constants.ts";
import type { Enemy, EnemyPhase, World } from "../../sim/types.ts";
import { BASE } from "../art/metrics.ts";
import { WHITE } from "../layer.ts";
import { drawArrowHead } from "./arrows.ts";
import { progress } from "./boss.ts";
import { REAVER_COLORS, TAU, WARN_HOT } from "./palette.ts";
import type { Scene } from "./scene.ts";

/** Drawn a little bigger than what touches, for its arms. */
const SIZE = 1.3;
const PATH_STEPS = 28;
const SAWING: ReadonlySet<EnemyPhase> = new Set(["sawWindup", "saws"]);
const POUNCING: ReadonlySet<EnemyPhase> = new Set(["pounceWindup", "pounce"]);
/** Where its two saws ride while it holds them. */
const HOLSTER = { along: 0.15, side: 1.25, size: 0.6 };

interface Drawing {
  scene: Scene;
  world: World;
  e: Enemy;
  color: number;
  /** Where the body is drawn, and how far through its phase. */
  x: number;
  y: number;
  t: number;
}

/** The paths the saws will take, with the band each one cuts. */
function sawPaths({ scene, world, e, color }: Drawing, strength: number): void {
  const { line } = scene.atlas;
  for (let i = 0; i < sawCount(e); i++) {
    let from = sawAt(e, world.miniBoss, i, 0);
    for (let step = 1; step <= PATH_STEPS; step++) {
      const to = sawAt(e, world.miniBoss, i, step / PATH_STEPS);
      scene.warnings.segment(line, from.x, from.y, to.x, to.y, SAW_RADIUS * 2, color, 0.07 * strength);
      scene.warnings.segment(line, from.x, from.y, to.x, to.y, 3, color, 0.75 * strength);
      from = to;
    }
  }
}

function saw(scene: Scene, x: number, y: number, radius: number, color: number): void {
  const scale = radius / BASE.blade;
  scene.top.push(scene.atlas.reaverSaw, x, y, scale, scale, scene.view.spin * 14, color, 1);
}

function sawsAway(d: Drawing): void {
  const { scene, world, e, color, t } = d;
  sawPaths(d, 0.45);
  for (let i = 0; i < sawCount(e); i++) {
    const at = sawAt(e, world.miniBoss, i, t);
    saw(scene, at.x, at.y, SAW_RADIUS * 1.15, color);
  }
}

/** The wire, with a post at each side of the way out. */
function wire({ scene, world, e, color, t }: Drawing): void {
  const { line, disc } = scene.atlas;
  const { x, y } = world.miniBoss;
  const { radius, gap, half } = noose(e, world.miniBoss);
  const closing = e.phase === "noose";
  const beat = scene.view.flashed(Math.sin(scene.view.clock * 14), 0);
  const alpha = closing ? 0.95 : 0.4 + 0.35 * t + 0.1 * beat;
  const turn = TAU - half * 2;
  scene.warnings.arc(line, x, y, radius, gap + half, turn, NOOSE_HALF_WIDTH * 2, color, alpha * 0.25);
  scene.warnings.arc(line, x, y, radius, gap + half, turn, closing ? 5 : 3, color, alpha);
  const post = 10 / BASE.disc;
  for (const side of [-half, half]) {
    const px = x + Math.cos(gap + side) * radius;
    const py = y + Math.sin(gap + side) * radius;
    scene.warnings.push(disc, px, py, post, post, 0, WARN_HOT, 1);
  }
}

/** Where it will come down, filling as the time runs out. */
function landing({ scene, world, e, color, t }: Drawing): void {
  const { disc, line } = scene.atlas;
  const { x, y } = world.miniBoss;
  const filled = e.phase === "pounce" ? 1 : t;
  const scale = (POUNCE_RADIUS * filled) / BASE.disc;
  scene.warnings.push(disc, x, y, scale, scale, 0, color, 0.16 + 0.12 * filled);
  scene.warnings.circle(line, x, y, POUNCE_RADIUS, 3.5, color, 0.6 + 0.35 * filled);
  scene.warnings.circle(line, x, y, POUNCE_RADIUS * filled, 2, WARN_HOT, 0.9);
}

const WARNINGS: Partial<Record<EnemyPhase, (d: Drawing) => void>> = {
  sawWindup: (d) => sawPaths(d, 0.4 + 0.6 * d.t),
  saws: sawsAway,
  nooseWindup: wire,
  noose: wire,
  pounceWindup: landing,
  pounce: landing,
};

/** While it throws, along the saws; while it leaps, at the landing; else at the player. */
function facing({ world, e, x, y }: Drawing): number {
  const mini = world.miniBoss;
  if (SAWING.has(e.phase)) return mini.angle;
  const at = POUNCING.has(e.phase) ? mini : world.player;
  return Math.atan2(at.y - y, at.x - x);
}

/** It crouches before a leap, rises through it and folds away as it leaves. */
function stretch({ e, t }: Drawing): number {
  if (e.phase === "pounceWindup") return 1 - 0.15 * t;
  if (e.phase === "pounce") return 1 + 0.45 * Math.sin(Math.PI * t);
  if (e.phase === "leaving") return Math.max(0.05, e.phaseT / LEAVE_SECONDS);
  return 1;
}

/** Blended over, as a flash on every hit would strobe something this big. */
function hitFlash({ scene, x, y }: Drawing, scale: number, rotation: number): void {
  const { atlas, view, enemies } = scene;
  const flash = view.flashEnabled ? atlas.reaver.flash : atlas.reaver.soft;
  enemies.push(flash, x, y, scale, scale, rotation, WHITE, view.flashed(0.45, 0.25));
}

function body(d: Drawing): void {
  const { scene, e, x, y, color } = d;
  const { atlas, view, enemies } = scene;
  const rotation = facing(d);
  const scale = (e.radius * SIZE * stretch(d)) / BASE.enemy;
  const glow = (e.radius * 3) / BASE.glow;
  const shadow = e.radius / BASE.disc;
  if (e.phase === "pounce") enemies.push(atlas.disc, x, y, shadow, shadow, 0, 0, 0.45);
  enemies.push(atlas.glow, x, y, glow, glow, 0, color, 0.3);
  enemies.push(atlas.reaver.normal, x, y, scale, scale, rotation, color, 1);
  if (e.flash > view.still) hitFlash(d, scale, rotation);
  if (e.phase !== "saws") held(d, rotation, scale);
}

/** The saws on its flanks, gone while they are in the air. */
function held(d: Drawing, rotation: number, scale: number): void {
  const { scene, e, x, y, color } = d;
  const ux = Math.cos(rotation);
  const uy = Math.sin(rotation);
  const along = HOLSTER.along * e.radius;
  // Drawn out wide while it takes aim.
  const side = HOLSTER.side * e.radius * (e.phase === "sawWindup" ? 1 + 0.35 * d.t : 1);
  const radius = SAW_RADIUS * HOLSTER.size * Math.min(1, scale);
  for (const s of [-side, side]) saw(scene, x + ux * along - uy * s, y + uy * along + ux * s, radius, color);
}

function markOffscreen({ scene, e, x, y, color }: Drawing): void {
  const { atlas, view, arrows } = scene;
  if (view.visible(x, y, e.radius)) return;
  const { ax, ay } = view.edgePoint(x, y);
  const ring = 20 / BASE.pickupRing;
  const icon = 11 / BASE.enemy;
  arrows.push(atlas.pickupRing, ax, ay, ring, ring, -view.clock * 2, color, 1);
  arrows.push(atlas.reaver.normal, ax, ay, icon, icon, 0, color, 1);
  drawArrowHead(scene, ax, ay, x, y, 32, 18 / BASE.arrow, color, 1);
}

export function drawReaver(scene: Scene, world: World, e: Enemy, x: number, y: number, alpha: number): void {
  // Between ticks, so the saws move as smoothly as everything else.
  const t = Math.max(0, progress(e) - ((1 - alpha) * DT) / e.phaseDur);
  const drawing: Drawing = { scene, world, e, color: REAVER_COLORS[world.loadout.stage], x, y, t };
  markOffscreen(drawing);
  // Before culling: a noose or a landing can be on screen when the Reaver is not.
  WARNINGS[e.phase]?.(drawing);
  if (scene.view.visible(x, y, e.radius * 3)) body(drawing);
}
