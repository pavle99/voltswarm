/** Draws the harpoons: a barbed steel head on a cable, and the arc its catch sweeps. */
import type { GameEvent } from "../../sim/events.ts";
import type { EvolutionId, World } from "../../sim/types.ts";
import { ploughRadius } from "../../sim/weapons/harpoon-hits.ts";
import { DRAGNET } from "../../sim/weapons/harpoon.ts";
import { MAX_HOOKS, type Hook } from "../../sim/weapons/hook-state.ts";
import { HEAD_LENGTH, LINK_LENGTH } from "../art/harpoon-textures.ts";
import { BASE } from "../art/metrics.ts";
import { bgr, WHITE } from "../layer.ts";
import type { Handler, Scene } from "./scene.ts";
import { lerp } from "./view.ts";

const MAX_LINKS = 30;
/** Pieces of the smear behind a catch, and the radians each covers. */
const SMEARS = 7;
const SMEAR_ANGLE = 0.13;

/** Most particles this takes: a glow, the smear and a two-part charge in `fx`, the cable and head in `top`. */
export const HARPOON_PARTICLES = { fx: MAX_HOOKS * (SMEARS + 3), top: MAX_HOOKS * (MAX_LINKS + 1) };

const STEEL_COLOR = bgr(0xc8d6e8);
/** The accent: a cold, barely blue white no other weapon uses. */
const COLD_COLOR = bgr(0xc4d2ff);
/** World units between links while the cable is short enough for that many. */
const LINK_SPACING = 14;
/** Where the cable leaves the ship. */
const SHIP_EDGE = 16;
/** Impacts from this size on are the Impaler's. */
const HEAVY_IMPACT = 50;
/** How much of its light a widened sweep keeps. */
const WIDE_LIGHT = 0.65;

/** How large the head is, by form. */
const HEAD_SCALE: Partial<Record<EvolutionId, number>> = { dragnet: 0.55, impaler: 0.95, wrecker: 0.9 };
const PLAIN_HEAD = 0.65;
/** The Impaler's side harpoons. */
const SIDE_HEAD = 0.5;

function formScale(world: World): number {
  const form = world.weapons.find((w) => w.id === "harpoon")?.evolved;
  return (form && HEAD_SCALE[form]) ?? PLAIN_HEAD;
}

/** What the form adds to the radius its hooks sweep. */
const formWide = (world: World): number =>
  world.weapons.some((w) => w.id === "harpoon" && w.evolved === "dragnet") ? DRAGNET.wide : 0;

/** One hook as drawn this frame. */
interface Pose {
  /** The ship. */
  sx: number;
  sy: number;
  /** The hook. */
  x: number;
  y: number;
  /** Direction and distance from the ship to it. */
  angle: number;
  distance: number;
  /** From `formWide`. */
  wide: number;
}

const pose: Pose = { sx: 0, sy: 0, x: 0, y: 0, angle: 0, distance: 0, wide: 0 };

function takePose(world: World, h: Hook, alpha: number): void {
  const p = world.player;
  pose.sx = lerp(p.px, p.x, alpha);
  pose.sy = lerp(p.py, p.y, alpha);
  pose.x = lerp(h.px, h.x, alpha);
  pose.y = lerp(h.py, h.y, alpha);
  pose.angle = Math.atan2(pose.y - pose.sy, pose.x - pose.sx);
  pose.distance = Math.hypot(pose.x - pose.sx, pose.y - pose.sy);
}

/** How far the cable hangs to the side at `t` of its length. Under load it is straight. */
function sag(h: Hook, t: number, length: number): number {
  if (h.phase === "fly") return Math.sin(t * Math.PI * 2) * Math.min(12, length * 0.05);
  if (h.phase === "home") return Math.sin(t * Math.PI) * Math.min(26, length * 0.16);
  return 0;
}

/** The chain from the ship to (x, y). */
function drawCable(scene: Scene, h: Hook, x: number, y: number, scale: number): void {
  const dx = x - pose.sx;
  const dy = y - pose.sy;
  const whole = Math.hypot(dx, dy);
  const length = whole - SHIP_EDGE;
  if (length <= 0) return;
  const nx = dx / whole;
  const ny = dy / whole;
  const links = Math.min(MAX_LINKS, Math.max(1, Math.round(length / LINK_SPACING)));
  const thick = 0.55 + 0.35 * scale;
  let ax = pose.sx + nx * SHIP_EDGE;
  let ay = pose.sy + ny * SHIP_EDGE;
  for (let i = 1; i <= links; i++) {
    const along = SHIP_EDGE + (i / links) * length;
    const side = sag(h, i / links, length);
    const bx = pose.sx + nx * along - ny * side;
    const by = pose.sy + ny * along + nx * side;
    const long = Math.hypot(bx - ax, by - ay) / LINK_LENGTH;
    const turn = Math.atan2(by - ay, bx - ax);
    // Every other link is seen edge on.
    const width = i % 2 ? thick : thick * 0.6;
    scene.top.push(scene.atlas.harpoons.link, (ax + bx) / 2, (ay + by) / 2, long, width, turn, WHITE, 0.85);
    ax = bx;
    ay = by;
  }
}

/** A fading band along the arc it has just swept, as wide as what it hits. */
function drawSmear(scene: Scene, h: Hook, width: number, light: number): void {
  const { fx, atlas } = scene;
  const { sx, sy, angle, distance } = pose;
  let ax = pose.x;
  let ay = pose.y;
  for (let i = 1; i <= SMEARS && i * SMEAR_ANGLE <= h.turned; i++) {
    const a = angle - h.spin * i * SMEAR_ANGLE;
    const bx = sx + Math.cos(a) * distance;
    const by = sy + Math.sin(a) * distance;
    const k = 1 - i / (SMEARS + 1);
    fx.segment(atlas.line, ax, ay, bx, by, width * (0.35 + 0.5 * k), COLD_COLOR, 0.17 * light * k);
    ax = bx;
    ay = by;
  }
}

/** The next charge on its way down the cable; it lands as the countdown ends. */
function drawCharge(scene: Scene, h: Hook, x: number, y: number, scale: number): void {
  const t = Math.min(1, Math.max(0, 1 - h.beat / h.pace));
  const dx = x - pose.sx;
  const dy = y - pose.sy;
  const back = Math.max(0, t - 0.16);
  const cx = pose.sx + dx * t;
  const cy = pose.sy + dy * t;
  const size = (30 * scale) / BASE.glow;
  const bright = scene.view.flashed(0.8, 0.5);
  scene.fx.segment(scene.atlas.line, pose.sx + dx * back, pose.sy + dy * back, cx, cy, 7 * scale, COLD_COLOR, bright);
  scene.fx.push(scene.atlas.glow, cx, cy, size, size, 0, COLD_COLOR, bright);
}

/** A faint glow over all it hits, with the smear behind. */
function drawSweep(scene: Scene, h: Hook): void {
  const width = ploughRadius(h.size) + pose.wide;
  // A wider band is fainter, so that several at once don't wash out the crowd.
  const light = pose.wide > 0 ? WIDE_LIGHT : 1;
  const glow = (width * 1.2) / BASE.glow;
  scene.fx.push(scene.atlas.glow, pose.x, pose.y, glow, glow, 0, COLD_COLOR, 0.16 * light);
  drawSmear(scene, h, width, light);
}

/** In flight it points where it goes, which after a second throw is not away from the ship. */
const headingOf = (h: Hook): number => (h.phase === "fly" ? h.angle : pose.angle);

/** It sits in the near side of a catch, not on top of it. One that is stuck already does. */
const depthOf = (h: Hook): number => (h.phase === "stick" ? 0 : h.size * 0.7);

/** What a swinging harpoon sweeps, and the charge on its way down a stuck one. */
function drawPower(scene: Scene, h: Hook, x: number, y: number, scale: number): void {
  if (h.phase === "swing") drawSweep(scene, h);
  if (h.phase === "stick") drawCharge(scene, h, x, y, scale);
}

/** The Wrecking Ball's line is all one: it has a look of its own around the ball, and no charges. */
function drawHook(scene: Scene, h: Hook, scale: number, towed: boolean): void {
  const angle = headingOf(h);
  const depth = depthOf(h);
  const x = pose.x - Math.cos(angle) * depth;
  const y = pose.y - Math.sin(angle) * depth;
  const tail = HEAD_LENGTH * scale * 0.9;
  drawCable(scene, h, x - Math.cos(angle) * tail, y - Math.sin(angle) * tail, scale);
  if (!towed) drawPower(scene, h, x, y, scale);
  scene.top.push(scene.atlas.harpoons.head, x, y, scale, scale, angle, WHITE, 1);
}

export function drawHarpoons(scene: Scene, world: World, alpha: number): void {
  if (world.status === "lost") return;
  const { items, count } = world.hooks;
  const scale = formScale(world);
  const towed = world.weapons.some((w) => w.id === "harpoon" && w.evolved === "wrecker");
  pose.wide = formWide(world);
  for (let i = 0; i < count; i++) {
    const h = items[i];
    takePose(world, h, alpha);
    drawHook(scene, h, h.share < 1 ? SIDE_HEAD : scale, towed);
  }
}

/** Shards fly on past what was hit; (x2, y2) is the ship. */
function impact({ effects }: Scene, e: GameEvent): void {
  effects.spray(e.x, e.y, 3, Math.atan2(e.y - e.y2, e.x - e.x2), 260, 0.2, 2.4, STEEL_COLOR);
}

function heavyImpact({ effects, view }: Scene, e: GameEvent): void {
  effects.spray(e.x, e.y, 9, Math.atan2(e.y - e.y2, e.x - e.x2), 420, 0.3, 3.4, STEEL_COLOR);
  effects.pop(e.x, e.y, e.value * 0.7, 0.16, COLD_COLOR, view.flashed(0.45, 0.18));
}

/** What its "fire" events look like, by the event's `kind`. */
export const HARPOON_EVENTS: Record<string, Handler> = {
  harpoon: ({ effects }, e) => {
    effects.spray(e.x, e.y, 3, Math.atan2(e.y2 - e.y, e.x2 - e.x), 260, 0.18, 2.2, STEEL_COLOR);
  },
  // `value` is the size of the impact.
  harpoonbite: (scene, e) => (e.value < HEAVY_IMPACT ? impact(scene, e) : heavyImpact(scene, e)),
};
