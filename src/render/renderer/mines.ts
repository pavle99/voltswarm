import type { World } from "../../sim/types.ts";
import { MAX_MINES, type Mine, type MinePhase } from "../../sim/weapons/mine-state.ts";
/** Draws mines: dark spiked shells on the ground that light up once armed, Limpet's charges, and the blasts. */
import { TRIPWIRE } from "../../sim/weapons/tripwire.ts";
import { BASE } from "../art/metrics.ts";
import { MINE_BASE } from "../art/mine-textures.ts";
import { bgr, WHITE } from "../layer.ts";
import type { Handler, Scene } from "./scene.ts";
import { lerp } from "./view.ts";

/**
 * Most particles this takes in the additive `fx` layer and in the `gems` layer: four and two for one mine,
 * and on the ground two more for each of the two wires Tripwire may run from it.
 */
export const MINE_PARTICLES = { fx: MAX_MINES * 4, ground: MAX_MINES * (2 + TRIPWIRE.links * 2) };

/** Cobalt: green belongs to the gems lying between the mines, warm colours to enemies and warnings. */
export const MINE_COLOR = bgr(0x4a70ff);
/** The heart of an armed mine, and a charge's outline, which has to show on a red enemy. */
const HOT_COLOR = bgr(0xdce6ff);
/** Tint of a shell that isn't armed yet: unlit, but still there to see. */
const DORMANT = bgr(0x9aa3b8);
const SHADOW = 0;
/** Radius of a shell, and how high a throw goes, in world units. */
const SIZE = 14;
const HEIGHT = 46;
/** The ring's pace, width and opacity, and the core's size and brightness. */
const HUNT = { pace: 1.8, reach: 40, alpha: 0.4, core: 17, glow: 0.85 };
const WAIT = { pace: 0.6, reach: 26, alpha: 0.2, core: 13, glow: 0.6 };
/** Blasts wider than this are Limpet's, on its host. */
const HEAVY = 95;

/** Tripwire's mines this close to one already drawn add no light of their own, so a heap doesn't glare. */
const HEAP = 40;

/** What its "fire" events look like, by the event's `kind`. The blast itself is drawn from the pool. */
export const MINE_EVENTS: Record<string, Handler> = {
  mineblast: ({ effects, view }, e) => {
    if (view.visible(e.x, e.y, 40)) effects.burst(e.x, e.y, e.value > HEAVY ? 9 : 4, 240, 0.25, 3, MINE_COLOR, true);
  },
};

function drawCore(scene: Scene, x: number, y: number, size: number, alpha: number, color = MINE_COLOR): void {
  const scale = size / BASE.glow;
  scene.fx.push(scene.atlas.glow, x, y, scale, scale, 0, color, alpha);
}

function drawRing(scene: Scene, x: number, y: number, radius: number, alpha: number): void {
  const scale = radius / MINE_BASE.ring;
  scene.fx.push(scene.atlas.mines.ring, x, y, scale, scale, 0, MINE_COLOR, alpha);
}

/** Tumbling through the air over its own shadow, larger the higher it is. */
function drawThrown(scene: Scene, m: Mine, x: number, y: number): void {
  const { body } = scene.atlas.mines;
  const k = 1 - m.t / m.full;
  const height = Math.sin(Math.max(0, k) * Math.PI);
  const scale = SIZE / MINE_BASE.shell;
  const raised = scale * (1 + 0.45 * height);
  scene.gems.push(body, x, y, scale, scale, k * 5, SHADOW, 0.4);
  scene.gems.push(body, x, y - HEIGHT * height, raised, raised, k * 5, DORMANT, 1);
}

function drawShell(scene: Scene, x: number, y: number, turn: number, tint: number): void {
  const scale = SIZE / MINE_BASE.shell;
  scene.gems.push(scene.atlas.mines.body, x, y, scale, scale, turn, tint, 1);
}

/** Armed: a lit core, and a ring that spreads faster and wider once it senses an enemy. */
function drawArmed(scene: Scene, m: Mine, x: number, y: number, heaped: boolean): void {
  const { spin } = scene.view;
  const look = m.hunting ? HUNT : WAIT;
  // Offset by the time it was thrown, so they don't all pulse as one.
  const beat = (spin * look.pace + m.born * 0.37) % 1;
  drawShell(scene, x, y, m.born + spin * 0.8, WHITE);
  if (heaped) return;
  drawCore(scene, x, y, look.core * 1.6, look.glow);
  drawCore(scene, x, y, look.core * 0.6, look.glow, HOT_COLOR);
  drawRing(scene, x, y, SIZE + (look.reach - SIZE) * beat, look.alpha * (1 - beat));
}

/** Set off by a blast next to it. */
function drawLit(scene: Scene, m: Mine, x: number, y: number): void {
  drawShell(scene, x, y, m.born, WHITE);
  drawCore(scene, x, y, 30, scene.view.flashed(0.9, 0.5));
}

/** A Limpet charge, above its host. Its light quickens as the fuse runs down. */
function drawCharge(scene: Scene, m: Mine, x: number, y: number): void {
  const stuck = m.phase === "stuck";
  const k = 1 - m.t / m.full;
  const scale = SIZE / MINE_BASE.shell;
  scene.fx.push(scene.atlas.mines.clamp, x, y, scale, scale, m.born + (stuck ? 0 : k * 6), HOT_COLOR, 0.9);
  const blink = 0.5 + 0.5 * Math.sin(k * k * 32);
  drawCore(scene, x, y, 20, stuck ? scene.view.flashed(0.3 + 0.5 * blink, 0.3 + 0.3 * k) : 0.5);
  if (stuck) drawRing(scene, x, y, 34 - 22 * k, 0.35 * k);
}

/** A short disc of the size that was hurt, with a brighter rim. */
function drawBlast(scene: Scene, m: Mine, _x: number, _y: number, heaped: boolean): void {
  if (heaped) return;
  const { atlas, fx, view } = scene;
  const left = Math.max(0, m.t / m.full);
  const radius = m.blast * (1 - 0.45 * left ** 4);
  const disc = radius / BASE.disc;
  fx.push(atlas.disc, m.x, m.y, disc, disc, 0, MINE_COLOR, view.flashed(0.15, 0.08) * left);
  drawRing(scene, m.x, m.y, radius, 0.45 * left);
  drawCore(scene, m.x, m.y, radius * 0.7, view.flashed(0.5, 0.2) * left * left);
}

const LOOKS: Record<MinePhase, (scene: Scene, m: Mine, x: number, y: number, heaped: boolean) => void> = {
  air: drawThrown,
  arm: (scene, m, x, y) => drawShell(scene, x, y, m.born, DORMANT),
  live: drawArmed,
  lit: drawLit,
  leap: drawCharge,
  stuck: drawCharge,
  blast: drawBlast,
  gone: () => {},
};

const near = (a: Mine, b: Mine): boolean =>
  a.phase === b.phase && Math.abs(a.x - b.x) < HEAP && Math.abs(a.y - b.y) < HEAP;

/** Whether, with Tripwire, an earlier mine in the same phase lies all but on top of this one. */
function inHeap(world: World, i: number): boolean {
  const { items } = world.mines;
  return (
    world.weapons.some((w) => w.evolved === "tripwire") && items.slice(0, i).some((other) => near(other, items[i]))
  );
}

export function drawMines(scene: Scene, world: World, alpha: number): void {
  const { items, count } = world.mines;
  for (let i = 0; i < count; i++) {
    const m = items[i];
    const x = lerp(m.px, m.x, alpha);
    const y = lerp(m.py, m.y, alpha);
    if (scene.view.visible(x, y, m.phase === "blast" ? m.blast : HEIGHT * 2))
      LOOKS[m.phase](scene, m, x, y, inHeap(world, i));
  }
}
