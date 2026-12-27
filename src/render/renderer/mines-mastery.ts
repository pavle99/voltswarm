/** Draws mines's third form and signature mod: Tripwire's wires, and Lodestone's closing ring. */
import type { World } from "../../sim/types.ts";
import { LODESTONE } from "../../sim/weapons/lodestone.ts";
import { MAX_MINES, type Mine } from "../../sim/weapons/mine-state.ts";
import { TRIPWIRE, wiresOf } from "../../sim/weapons/tripwire.ts";
import { MINE_BASE } from "../art/mine-textures.ts";
import { bgr } from "../layer.ts";
import { crackleBeat, kink } from "./embers.ts";
import { MINE_COLOR } from "./mines.ts";
import type { Handler, Scene } from "./scene.ts";
import { lerp } from "./view.ts";

const WIRE_CORE = bgr(0xc4d4ff);
/** How far a wire's middle shakes to the side, in world units. */
const SHAKE = 5;

/** Most particles this takes in the additive `fx` layer and in the `top` layer: two pieces a wire, two passes. */
export const MINES_MASTERY_PARTICLES = { fx: MAX_MINES * TRIPWIRE.links * 4 + MAX_MINES, top: 0 };

/** What its "fire" events look like, by the event's `kind`. */
export const MINES_MASTERY_EVENTS: Record<string, Handler> = {};

/** A thin live line in two halves, so its middle can crackle. */
function drawWire(scene: Scene, ax: number, ay: number, bx: number, by: number): void {
  const x = (ax + bx) / 2;
  const y = (ay + by) / 2;
  if (!scene.view.visible(x, y, TRIPWIRE.link)) return;
  const beat = crackleBeat(scene.view);
  const jump = kink(ax + bx, ay + by, beat) * SHAKE;
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const mx = x - ((by - ay) / length) * jump;
  const my = y + ((bx - ax) / length) * jump;
  const { line } = scene.atlas;
  for (const [width, color, alpha] of [
    [7, MINE_COLOR, 0.35],
    [2, WIRE_CORE, 0.6],
  ]) {
    scene.fx.segment(line, ax, ay, mx, my, width, color, alpha);
    scene.fx.segment(line, mx, my, bx, by, width, color, alpha);
  }
}

const pulling = (m: Mine): boolean => m.phase === "lit" || (m.phase === "stuck" && m.t <= LODESTONE.seconds);

/** Closes in on a mine that is about to blow, showing what it drags. */
function drawPull(scene: Scene, m: Mine, alpha: number): void {
  if (!pulling(m)) return;
  const x = lerp(m.px, m.x, alpha);
  const y = lerp(m.py, m.y, alpha);
  const reach = m.blast * LODESTONE.reach;
  if (!scene.view.visible(x, y, reach)) return;
  const left = Math.min(1, Math.max(0, m.t / LODESTONE.seconds));
  const scale = (reach * (0.2 + 0.8 * left)) / MINE_BASE.ring;
  scene.fx.push(scene.atlas.mines.ring, x, y, scale, scale, 0, MINE_COLOR, 0.15 + 0.4 * (1 - left));
}

function drawPulls(scene: Scene, world: World, alpha: number): void {
  const { items, count } = world.mines;
  for (let i = 0; i < count; i++) drawPull(scene, items[i], alpha);
}

function drawWires(scene: Scene, world: World, alpha: number): void {
  for (const { a, b } of wiresOf(world))
    drawWire(scene, lerp(a.px, a.x, alpha), lerp(a.py, a.y, alpha), lerp(b.px, b.x, alpha), lerp(b.py, b.y, alpha));
}

export function drawMinesMastery(scene: Scene, world: World, alpha: number): void {
  const weapon = world.weapons.find((w) => w.id === "mines");
  if (!weapon) return;
  if (weapon.evolved === "tripwire") drawWires(scene, world, alpha);
  if (weapon.mods?.includes("lodestone")) drawPulls(scene, world, alpha);
}
