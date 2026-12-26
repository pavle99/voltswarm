/**
 * The bosses' armour: plates around the hull and a casing over the core. Each shield breaks one
 * layer off, so how much is left is read from `world.guard.gates` alone. Also the parts that move
 * with their attacks. The hull underneath (atlas.ts) still marks the hitbox once all is gone.
 */
import { CanvasSource, Rectangle, Texture } from "pixi.js";

import { cleaveSpokes, collapseProgress } from "../../sim/bosses/sunderer.ts";
import { armAngle, armCount } from "../../sim/bosses/turbine.ts";
import { DT } from "../../sim/constants.ts";
import type { Enemy, EnemyPhase, World } from "../../sim/types.ts";
import { drift } from "../effects/debris.ts";
import type { Effects } from "../effects/effects.ts";
import { bgr, Layer, WHITE } from "../layer.ts";
import { type Atlas } from "./atlas.ts";
import { BASE } from "./metrics.ts";
import { createShelf } from "./shelf.ts";

const TAU = Math.PI * 2;
const SIZE = 1024;
/** Room around a shape for its stroke and glow. */
const MARGIN = 14;
const MAX_DEBRIS = 32;
const DEBRIS_LIFE = 1.1;

type BossId = "core" | "matriarch" | "sunderer" | "turbine";

/**
 * A part facing +x, as pairs of (distance from the boss's centre in boss radii, degrees).
 * Plates stay within 1.2 radii, inside the shield ring.
 */
type Shape = readonly number[];

interface Edge {
  color: string;
  width: number;
  glow: number;
}

/** Lines drawn on a part, each an open run of points like a Shape's. */
interface Marks {
  color: string;
  lines: readonly Shape[];
}

interface Design {
  /** The core's glow and the burst when a layer breaks, and the outline of its parts unless `metal` is set. */
  color: string;
  metal?: Edge;
  dark: string;
  /** Lost at the first shield. */
  plate: Shape;
  plates: number;
  /** Over the core; lost at the second. */
  casing: Shape;
  casings: number;
  /** What shows during an attack. */
  weapon: Shape;
  marks?: Partial<Record<keyof Parts, Marks>>;
}

const DESIGNS: Record<BossId, Design> = {
  core: {
    color: "#ff2d5e",
    dark: "#3d0a1c",
    plate: [0.82, -23, 1.04, -24, 1.12, -10, 1.2, 0, 1.12, 10, 1.04, 24, 0.82, 23, 0.9, 0],
    plates: 6,
    casing: [0.17, -48, 0.6, -55, 0.68, -20, 0.6, 0, 0.68, 20, 0.6, 55, 0.17, 48],
    casings: 3,
    // Ram prong.
    weapon: [0.8, -9, 1.3, 0, 0.8, 9, 0.95, 0],
  },
  matriarch: {
    color: "#b44dff",
    dark: "#2c0a4a",
    plate: [0.7, 0, 0.84, -16, 1.03, -15, 1.2, 0, 1.03, 15, 0.84, 16],
    plates: 9,
    casing: [0.12, 0, 0.3, -34, 0.55, -30, 0.66, -12, 0.66, 12, 0.55, 30, 0.3, 34],
    casings: 5,
    // Spiral nozzle.
    weapon: [0.86, -10, 1.15, -6, 1.24, -9, 1.19, 0, 1.24, 9, 1.15, 6, 0.86, 10],
  },
  sunderer: {
    color: "#2affc8",
    dark: "#063a30",
    plate: [0.68, -8, 0.9, -19, 1.2, -5, 0.98, 2, 1.04, 17, 0.76, 11],
    plates: 7,
    casing: [0.14, 0, 0.56, -42, 0.5, -16, 0.68, -4, 0.52, 8, 0.6, 40],
    casings: 4,
    // Cleaving blade, one along each spoke.
    weapon: [0.55, -10, 1.05, -5, 1.32, 0, 1.05, 5, 0.55, 10, 0.75, 0],
  },
  turbine: {
    color: "#b58cff",
    metal: { color: "#e08a4a", width: 4, glow: 5 },
    dark: "#3a2115",
    // A swept blade, wide enough to lie over the next one.
    plate: [
      0.74, 21, 0.86, 28, 0.98, 30, 1.09, 26, 1.17, 16, 1.2, 4, 1.19, -10, 1.15, -24, 1.08, -40, 1.02, -26, 0.93, -12,
      0.83, 2, 0.76, 12,
    ],
    plates: 8,
    casing: [
      0.2, 28, 0.42, 45, 0.53, 42, 0.62, 31, 0.66, 16, 0.65, -2, 0.61, -20, 0.52, -40, 0.44, -32, 0.35, -26, 0.2, -30,
    ],
    casings: 4,
    // Coupling, one at the root of each arm.
    weapon: [0.7, -15, 0.98, -15, 1.04, -10, 1.32, -9, 1.32, 9, 1.04, 10, 0.98, 15, 0.7, 15],
    marks: {
      plate: { color: "#7a4526", lines: [[0.87, 18, 0.98, 18, 1.06, 10, 1.09, -3, 1.08, -18]] },
      casing: { color: "#7a4526", lines: [[0.42, 28, 0.51, 18, 0.54, 4, 0.51, -12]] },
      weapon: {
        color: "#b58cff",
        lines: [
          [0.84, 0, 1.28, 0],
          [1.1, -5, 1.1, 5],
          [1.2, -5, 1.2, 5],
        ],
      },
    },
  },
};

interface Part {
  normal: Texture;
  flash: Texture;
  soft: Texture;
  /** Where the texture's middle sits from the boss's centre, in atlas pixels, facing +x. */
  cx: number;
  cy: number;
}

interface Parts {
  plate: Part;
  casing: Part;
  weapon: Part;
}

interface Debris {
  texture: Texture | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  scale: number;
  life: number;
}

function bossId({ loadout }: World): BossId {
  if (loadout.stage === "rift") return "sunderer";
  if (loadout.stage === "foundry") return "turbine";
  return loadout.boss === "matriarch" ? "matriarch" : "core";
}

/** A part's outline in boss radii, facing +x. */
function outline(shape: Shape): [number, number][] {
  const points: [number, number][] = [];
  for (let i = 0; i < shape.length; i += 2) {
    const a = (shape[i + 1] * Math.PI) / 180;
    points.push([Math.cos(a) * shape[i], Math.sin(a) * shape[i]]);
  }
  return points;
}

function drawMarks(c: CanvasRenderingContext2D, lines: readonly Shape[], color: string): void {
  c.lineCap = "round";
  c.shadowBlur = 0;
  c.lineWidth = 4;
  c.strokeStyle = color;
  for (const line of lines) {
    c.beginPath();
    for (const [x, y] of outline(line)) c.lineTo(x * BASE.boss, y * BASE.boss);
    c.stroke();
  }
}

function createParts(): { base: Texture; parts: Record<BossId, Parts> } {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  const source = new CanvasSource({ resource: canvas, scaleMode: "linear" });
  const shelf = createShelf(SIZE, SIZE, "boss atlas full");

  function bake(shape: Shape, edge: Edge, dark: string, marks?: Marks): Part {
    const points = outline(shape).map(([x, y]) => [x * BASE.boss, y * BASE.boss]);
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const w = Math.ceil(Math.max(...xs) - Math.min(...xs)) + MARGIN * 2;
    const h = Math.ceil(Math.max(...ys) - Math.min(...ys)) + MARGIN * 2;

    const make = (stroke: string, fill: string, mark = stroke): Texture => {
      const [x, y] = shelf(w, h);
      const c = ctx!;
      c.save();
      c.translate(x + w / 2 - cx, y + h / 2 - cy);
      c.beginPath();
      for (const [px, py] of points) c.lineTo(px, py);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      c.lineJoin = "round";
      c.lineWidth = edge.width;
      c.strokeStyle = stroke;
      c.shadowColor = stroke;
      c.shadowBlur = edge.glow;
      c.stroke();
      c.stroke();
      if (marks) drawMarks(c, marks.lines, mark);
      c.restore();
      return new Texture({ source, frame: new Rectangle(x, y, w, h) });
    };

    return {
      normal: make(edge.color, dark, marks?.color),
      flash: make("#ffffff", "#ffe9d6"),
      soft: make("#ffd9bd", dark),
      cx,
      cy,
    };
  }

  const build = ({
    color,
    metal = { color, width: 5, glow: 10 },
    dark,
    plate,
    casing,
    weapon,
    marks,
  }: Design): Parts => ({
    plate: bake(plate, metal, dark, marks?.plate),
    casing: bake(casing, metal, dark, marks?.casing),
    weapon: bake(weapon, metal, dark, marks?.weapon),
  });
  const parts = {
    core: build(DESIGNS.core),
    matriarch: build(DESIGNS.matriarch),
    sunderer: build(DESIGNS.sunderer),
    turbine: build(DESIGNS.turbine),
  };
  source.update();
  return { base: new Texture({ source }), parts };
}

/** How far the half of the floor that is charging has got, 0 to 1. */
export function boardCharge({ floor }: World): number {
  if (!floor) return 0;
  // Neighbouring plates are on opposite halves, so one of these two is always in it.
  const charge = (i: number): number => (floor.left[i] > 0 ? 1 - floor.left[i] / floor.full[i] : 0);
  return Math.max(charge(0), charge(1));
}

/** Phases during which the plates open. */
const OPENING: ReadonlySet<EnemyPhase> = new Set(["novaWindup", "broodWindup", "cleaveWindup"]);

/** How far the plates stand out, in boss radii. */
function spreadOf(world: World, e: Enemy, t: number): number {
  // They open while a half of the floor charges and slam shut as it discharges.
  if (e.phase === "board") return 0.18 * boardCharge(world);
  if (OPENING.has(e.phase)) return 0.12 * t;
  return e.phase === "collapse" ? 0.12 * collapseProgress(e) : 0;
}

type Weapon = "prongs" | "nozzles" | "blades" | "couplings";

/** What each attack brings out, and whose attack it is if only one boss shows it. */
const WEAPONS: Partial<Record<EnemyPhase, { show: Weapon; owner?: BossId }>> = {
  chargeWindup: { show: "prongs", owner: "core" },
  charge: { show: "prongs", owner: "core" },
  spiralWindup: { show: "nozzles", owner: "matriarch" },
  spiral: { show: "nozzles", owner: "matriarch" },
  cleaveWindup: { show: "blades" },
  cleaveEcho: { show: "blades" },
  armsWindup: { show: "couplings" },
  arms: { show: "couplings" },
};

function weaponOut(id: BossId, phase: EnemyPhase): Weapon | null {
  const weapon = WEAPONS[phase];
  return weapon && (weapon.owner ?? id) === id ? weapon.show : null;
}

/** Where the hull and its armour point. */
const hullAngle = (time: number): number => time * 0.5;
const casingAngle = (time: number): number => -time * 0.3;

export class BossArmour {
  readonly layer: Layer;
  private readonly parts: Record<BossId, Parts>;
  private readonly debris: Debris[] = Array.from({ length: MAX_DEBRIS }, () => ({
    texture: null,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    spin: 0,
    scale: 0,
    life: 0,
  }));
  private nextDebris = 0;
  /** `turn` is where the Turbine's first arm points. */
  private readonly weapons: Record<Weapon, (part: Part, e: Enemy, t: number, turn: number) => void> = {
    prongs: (part, e, t) => this.prongs(part, e, t),
    nozzles: (part, e, t) => this.nozzles(part, e, t),
    blades: (part, e, t) => this.ring(part, cleaveSpokes(e), Math.atan2(e.dirY, e.dirX), -0.3 * (1 - t)),
    couplings: (part, e, t, turn) => this.couplings(part, e, t, turn),
  };
  /** The boss being drawn, set by draw() for put(). */
  private readonly pose = { x: 0, y: 0, scale: 0, hit: 0, flash: false };

  constructor() {
    const { base, parts } = createParts();
    this.parts = parts;
    // Debris, plus plates, casing and six weapons, each with a hit flash over it.
    this.layer = new Layer(MAX_DEBRIS + (9 + 5 + 6) * 2, base);
  }

  clear(): void {
    for (const d of this.debris) d.life = 0;
  }

  /** The core, under the casing. It swells and burns once the casing is gone. */
  drawCore(
    world: World,
    layer: Layer,
    atlas: Atlas,
    core: Texture,
    e: Enemy,
    x: number,
    y: number,
    scale: number,
    time: number,
    clock: number,
    flash: boolean,
  ): void {
    const { gates } = world.guard;
    const beat = flash ? 0.5 + 0.5 * Math.sin(clock * 7) : 0.5;
    if (gates >= 2) {
      const glow = (e.radius * (1.1 + 0.12 * beat)) / BASE.glow;
      layer.push(atlas.glow, x, y, glow, glow, 0, bgr(Number(`0x${DESIGNS[bossId(world)].color.slice(1)}`)), 0.9);
    }
    const size = scale * (gates >= 2 ? 1.3 + 0.08 * beat : 1);
    layer.push(core, x, y, size, size, -time * (1.4 + gates * 0.9), WHITE, 1);
  }

  /** What is left of the armour, and whatever the attack in progress brings out. */
  draw(world: World, e: Enemy, x: number, y: number, scale: number, time: number, t: number, flash: boolean): void {
    const id = bossId(world);
    const parts = this.parts[id];
    const pose = this.pose;
    pose.x = x;
    pose.y = y;
    pose.scale = scale;
    pose.hit = e.flash > 0 ? (flash ? 0.45 : 0.25) : 0;
    pose.flash = flash;
    this.armour(parts, DESIGNS[id], world.guard.gates, time, spreadOf(world, e, t));
    const show = weaponOut(id, e.phase);
    if (show) this.weapons[show](parts.weapon, e, t, armAngle(e, time - world.time - DT));
  }

  /** One part of the armour, turned to `angle` and `out` boss radii further from the centre. */
  private put(part: Part, angle: number, out: number): void {
    const { x, y, scale, hit, flash } = this.pose;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const reach = part.cx + out * BASE.boss;
    const px = x + (cos * reach - sin * part.cy) * scale;
    const py = y + (sin * reach + cos * part.cy) * scale;
    this.layer.push(part.normal, px, py, scale, scale, angle, WHITE, 1);
    if (hit > 0) this.layer.push(flash ? part.flash : part.soft, px, py, scale, scale, angle, WHITE, hit);
  }

  /** `count` of a part evenly round the boss, the first at `turn`. */
  private ring(part: Part, count: number, turn: number, out: number): void {
    for (let i = 0; i < count; i++) this.put(part, turn + (i / count) * TAU, out);
  }

  private armour(parts: Parts, design: Design, gates: number, time: number, spread: number): void {
    if (gates < 1) this.ring(parts.plate, design.plates, hullAngle(time), spread);
    if (gates < 2) this.ring(parts.casing, design.casings, casingAngle(time), spread * 0.5);
  }

  /** Couplings push out through the plates, at the root of each arm. */
  private couplings(part: Part, e: Enemy, t: number, turn: number): void {
    this.ring(part, armCount(e), turn, e.phase === "arms" ? 0 : -0.35 * (1 - t) ** 3);
  }

  /** Prongs slide out ahead of the dash. */
  private prongs(part: Part, e: Enemy, t: number): void {
    const heading = Math.atan2(e.dirY, e.dirX);
    const out = e.phase === "charge" ? 0 : -0.4 * (1 - t);
    for (let i = -1; i <= 1; i++) this.put(part, heading + i * 0.45, out);
  }

  /** Turned like the volleys in matriarch.ts, so the shots leave from the nozzles. */
  private nozzles(part: Part, e: Enemy, t: number): void {
    const arms = e.hp < e.maxHp / 2 ? 6 : 4;
    const turn = e.phase === "spiral" ? Math.round((e.phaseDur - e.phaseT) / DT / 8) * 0.23 : 0;
    const out = e.phase === "spiral" ? 0 : -0.3 * (1 - t);
    this.ring(part, arms, turn, out);
  }

  /** A shield just went up: throws off the layer it cost. */
  shed(world: World, e: Enemy, time: number, effects: Effects, flash: boolean): void {
    const { gates } = world.guard;
    if (gates < 1) return;
    const id = bossId(world);
    const design = DESIGNS[id];
    if (gates === 1) this.throwOff(this.parts[id].plate, design.plates, hullAngle(time), e);
    else this.throwOff(this.parts[id].casing, design.casings, casingAngle(time), e);
    const color = bgr(Number(`0x${design.color.slice(1)}`));
    effects.burst(e.x, e.y, 50, 620, 0.7, 5, color, true);
    if (flash) effects.pop(e.x, e.y, e.radius * 1.8, 0.3, color, 0.7);
  }

  private throwOff(part: Part, count: number, facing: number, e: Enemy): void {
    const scale = e.radius / BASE.boss;
    for (let i = 0; i < count; i++) {
      const angle = facing + (i / count) * TAU;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const d = this.debris[this.nextDebris];
      this.nextDebris = (this.nextDebris + 1) % MAX_DEBRIS;
      d.texture = part.normal;
      d.x = e.x + (cos * part.cx - sin * part.cy) * scale;
      d.y = e.y + (sin * part.cx + cos * part.cy) * scale;
      const speed = 420 + Math.random() * 240;
      d.vx = cos * speed;
      d.vy = sin * speed;
      d.angle = angle;
      d.spin = (Math.random() - 0.5) * 12;
      d.scale = scale;
      d.life = DEBRIS_LIFE;
    }
  }

  drawDebris(dt: number): void {
    const drag = Math.exp(-2.2 * dt);
    for (const d of this.debris) {
      if (d.life <= 0 || !d.texture) continue;
      this.layer.push(d.texture, d.x, d.y, d.scale, d.scale, d.angle, WHITE, Math.min(1, d.life / 0.5));
      drift(d, dt, drag);
    }
  }
}
