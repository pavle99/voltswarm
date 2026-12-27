import type { KinKind } from "../../sim/enemies/breeds.ts";
/** How the Drifter, Dart and Bulwark of each stage turn, and what warns of their lunges. */
import { LUNGES } from "../../sim/enemies/kin.ts";
import type { Enemy, EnemyKind, World } from "../../sim/types.ts";
import { bgr } from "../layer.ts";
import { progress } from "./boss.ts";
import { KILL_COLORS, TAU, WARN_HOT } from "./palette.ts";
import type { Scene } from "./scene.ts";

/** How the enemy being drawn turns and how big it is. */
export interface Look {
  rotation: number;
  scale: number;
}

/** Kinds whose moving part turns with the body, not on its own. */
export const TURNS_WITH_BODY: ReadonlySet<EnemyKind> = new Set(["writher", "burrower", "anvil"]);

/** Where it is heading: along its aim, its last step, or towards the player when standing. */
export function dartHeading(world: World, e: Enemy): number {
  if (e.phase === "windup" || e.phase === "rebound") return Math.atan2(e.dirY, e.dirX);
  const dx = e.x - e.px;
  const dy = e.y - e.py;
  if (dx * dx + dy * dy < 1e-4) return Math.atan2(world.player.y - e.y, world.player.x - e.x);
  return Math.atan2(dy, dx);
}

/** The line a lunge will take, reaching out as the windup runs. */
export function drawDartWindup(scene: Scene, e: Enemy, x: number, y: number, look: Look, reach = 200): void {
  const { atlas, view } = scene;
  const t = progress(e);
  const pulse = view.flashed(0.5 + 0.5 * Math.sin(view.clock * TAU * 4), 1);
  look.scale *= 1.15 + 0.25 * t;
  const length = reach * (0.3 + 0.7 * t);
  scene.warnings.segment(
    atlas.line,
    x,
    y,
    x + e.dirX * length,
    y + e.dirY * length,
    2.5,
    WARN_HOT,
    0.45 + 0.4 * t * (0.6 + 0.4 * pulse),
  );
  scene.enemies.push(atlas.halo, x, y, e.radius / 30, e.radius / 30, 0, bgr(0xff9030), 0.5 + 0.3 * pulse);
}

/** Where a Burrower's surge starts, how it zigzags, and how far to each side. */
const CRACK = [0, 1, -0.7, 0.9, -1, 0.3] as const;
const CRACK_WIDTH = 9;

/** The floor splitting ahead of a Burrower: it opens as it winds up, and closes behind its surge. */
function drawCrack(scene: Scene, e: Enemy, x: number, y: number): void {
  const t = progress(e);
  const surging = e.phase === "lunge";
  const { seconds, speed } = LUNGES.burrower;
  const whole = seconds * speed + e.radius;
  // While surging, what is left runs from it to where it will stop.
  const length = surging ? whole * (1 - t) : whole * Math.min(1, t * 1.4);
  let ax = x;
  let ay = y;
  for (let i = 1; i < CRACK.length; i++) {
    const along = (i / (CRACK.length - 1)) * length;
    const side = i === CRACK.length - 1 ? 0 : CRACK[i] * CRACK_WIDTH;
    const bx = x + e.dirX * along - e.dirY * side;
    const by = y + e.dirY * along + e.dirX * side;
    scene.warnings.segment(scene.atlas.line, ax, ay, bx, by, 6, KILL_COLORS.burrower, 0.5);
    scene.warnings.segment(scene.atlas.line, ax, ay, bx, by, 2, KILL_COLORS.skitter, 0.8);
    ax = bx;
    ay = by;
  }
}

/** The sparks a Roller leaves while it bursts ahead. */
function drawStreak(scene: Scene, e: Enemy, x: number, y: number): void {
  scene.warnings.segment(
    scene.atlas.line,
    x - e.dirX * 40,
    y - e.dirY * 40,
    x,
    y,
    5,
    KILL_COLORS.roller,
    0.55 * (1 - progress(e) * 0.6),
  );
}

type Stance = (scene: Scene, world: World, e: Enemy, x: number, y: number, look: Look) => void;

export const KIN_STANCES: Record<KinKind, Stance> = {
  writher: (_scene, world, e, _x, _y, look) => {
    look.rotation = Math.atan2(world.player.y - e.y, world.player.x - e.x);
  },
  skitter: (scene, world, e, x, y, look) => {
    look.rotation = dartHeading(world, e);
    if (e.phase === "windup") drawDartWindup(scene, e, x, y, look, 110);
  },
  burrower: (scene, world, e, x, y, look) => {
    const locked = e.phase === "windup" || e.phase === "lunge";
    look.rotation = locked ? Math.atan2(e.dirY, e.dirX) : Math.atan2(world.player.y - e.y, world.player.x - e.x);
    if (locked) drawCrack(scene, e, x, y);
  },
  roller: (scene, world, e, x, y, look) => {
    look.rotation = dartHeading(world, e);
    if (e.phase === "roll") drawStreak(scene, e, x, y);
  },
  piston: (scene, world, e, x, y, look) => {
    look.rotation = e.phase === "lunge" ? Math.atan2(e.dirY, e.dirX) : dartHeading(world, e);
    if (e.phase === "windup") drawDartWindup(scene, e, x, y, look, 185);
  },
  // Its plate faces where the sim says, so what you see is what softens a hit.
  anvil: (_scene, _world, e, _x, _y, look) => {
    look.rotation = Math.atan2(e.dirY, e.dirX);
  },
};
