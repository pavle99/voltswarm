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

/** The ship's own colour: a Pylon's wires, which hurt, are thick and violet. */
const WIRE_COLOR = bgr(0x35f2ff);
/** How far a wire's middle shakes to the side, in world units. */
const SHAKE = 4;
/** Mines closer than this get no line drawn between them: there is nothing to see but glare. */
const SHORT = 45;

/** Most particles this takes in the additive `fx` layer and in the `top` layer: one ring a mine. */
export const MINES_MASTERY_PARTICLES = { fx: MAX_MINES, top: 0 };

/** What its "fire" events look like, by the event's `kind`. */
export const MINES_MASTERY_EVENTS: Record<string, Handler> = {};

/**
 * A thin live line in two halves, so its middle can crackle. It lies on the ground, under the enemies and their
 * shots, and is not additive, so however many cross they never add up to more than their own colour.
 */
function drawWire(scene: Scene, ax: number, ay: number, bx: number, by: number): void {
  const x = (ax + bx) / 2;
  const y = (ay + by) / 2;
  const length = Math.hypot(bx - ax, by - ay);
  if (length < SHORT || !scene.view.visible(x, y, TRIPWIRE.link)) return;
  const jump = kink(ax + bx, ay + by, crackleBeat(scene.view)) * SHAKE;
  const mx = x - ((by - ay) / length) * jump;
  const my = y + ((bx - ax) / length) * jump;
  const { line } = scene.atlas;
  scene.gems.segment(line, ax, ay, mx, my, 2, WIRE_COLOR, 0.5);
  scene.gems.segment(line, mx, my, bx, by, 2, WIRE_COLOR, 0.5);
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
