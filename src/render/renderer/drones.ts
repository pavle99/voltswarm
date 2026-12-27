/** Draws the drones: pale little craft that bank as they turn, each with a thin exhaust. */
import type { EvolutionId, WeaponState, World } from "../../sim/types.ts";
import { MAX_DRONES, type Drone } from "../../sim/weapons/drone-state.ts";
import { WOLFPACK } from "../../sim/weapons/drones.ts";
import { DRONE_BASE } from "../art/drone-textures.ts";
import { BASE } from "../art/metrics.ts";
import { bgr, WHITE } from "../layer.ts";
import type { Handler, Scene } from "./scene.ts";
import { lerp } from "./view.ts";

/** Most particles this takes in the additive `fx` layer (exhaust and glow) and in the `top` layer. */
export const DRONE_PARTICLES = { fx: MAX_DRONES * 2, top: MAX_DRONES };

const DRONE_COLOR = bgr(0xb9a4ff);
/** How long the exhaust is, in ticks of flight. */
const EXHAUST = 4;
/** A docked drone waits, so it is dim. */
const DOCKED_ALPHA = 0.45;

interface Look {
  texture: "body" | "wolf";
  /** Half its length in world units. */
  size: number;
  /** Width of the exhaust. */
  exhaust: number;
  /** How bright a docked one is, if not dim: escorts are on duty. */
  docked: number;
}

const PLAIN: Look = { texture: "body", size: 14, exhaust: 2.6, docked: DOCKED_ALPHA };
const HIVE: Look = { texture: "body", size: 10.5, exhaust: 1.8, docked: DOCKED_ALPHA };
const WOLF: Look = { texture: "wolf", size: 19, exhaust: 4, docked: DOCKED_ALPHA };
const ESCORT: Look = { texture: "body", size: 13, exhaust: 2.2, docked: 0.9 };

/** What its "fire" events look like, by the event's `kind`. */
export const DRONE_EVENTS: Record<string, Handler> = {
  drones: ({ effects, view }, e) => {
    if (!view.visible(e.x, e.y, 40)) return;
    // Kicked out behind it as it leaves.
    effects.spray(e.x, e.y, 3, Math.atan2(e.y - e.y2, e.x - e.x2), 150, 0.22, 2.4, DRONE_COLOR);
  },
  // `value` is how far the pack's ramp has built up, 0 to 1.
  dronebite: ({ effects, view }, e) => {
    if (!view.visible(e.x, e.y, 40)) return;
    const heading = Math.atan2(e.y2 - e.y, e.x2 - e.x);
    effects.spray(e.x, e.y, 3 + Math.round(3 * e.value), heading, 300, 0.2, 2.6 + 1.4 * e.value, DRONE_COLOR);
    effects.pop(e.x, e.y, 15 + 15 * e.value, 0.12, DRONE_COLOR, view.flashed(0.6, 0.2));
  },
};

function drawExhaust(scene: Scene, d: Drone, x: number, y: number, { size, exhaust }: Look): void {
  const length = Math.hypot(d.x - d.px, d.y - d.py) * EXHAUST;
  const cos = Math.cos(d.angle);
  const sin = Math.sin(d.angle);
  const tailX = x - cos * size * 0.4;
  const tailY = y - sin * size * 0.4;
  scene.fx.segment(
    scene.atlas.line,
    tailX - cos * length,
    tailY - sin * length,
    tailX,
    tailY,
    exhaust,
    DRONE_COLOR,
    0.5,
  );
}

function drawDrone(scene: Scene, d: Drone, x: number, y: number, look: Look, glow: number): void {
  if (!scene.view.visible(x, y, 60)) return;
  const { atlas, fx, top } = scene;
  const scale = look.size / DRONE_BASE;
  const flying = d.phase !== "docked";
  if (flying) {
    drawExhaust(scene, d, x, y, look);
    const halo = (look.size * 1.8) / BASE.glow;
    fx.push(atlas.glow, x, y, halo, halo, 0, DRONE_COLOR, glow);
  }
  // Banking into a turn narrows it.
  const wings = scale * (1 - 0.4 * Math.abs(d.bank));
  top.push(atlas.drones[look.texture], x, y, scale, wings, d.angle, WHITE, flying ? 1 : look.docked);
}

function lookOf(form: EvolutionId | undefined): Look {
  if (form === "wolfpack") return WOLF;
  if (form === "aegis") return ESCORT;
  return form === "hive" ? HIVE : PLAIN;
}

/** The pack glows brighter the longer it stays on its target. */
const glowOf = ({ evolved, ramp = 0 }: WeaponState): number =>
  0.22 + (evolved === "wolfpack" ? (0.4 * ramp) / WOLFPACK.most : 0);

export function drawDrones(scene: Scene, world: World, alpha: number): void {
  const weapon = world.weapons.find((w) => w.id === "drones");
  if (!weapon || world.status === "lost") return;
  const look = lookOf(weapon.evolved);
  const glow = glowOf(weapon);
  const { items, count } = world.drones;
  for (let i = 0; i < count; i++) {
    const d = items[i];
    drawDrone(scene, d, lerp(d.px, d.x, alpha), lerp(d.py, d.y, alpha), look, glow);
  }
}
