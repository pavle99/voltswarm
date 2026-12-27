/** Wake's burning trail. It lies under everything else the ship does, and stays dim: it is always there. */
import type { EvolutionId, World } from "../../sim/types.ts";
import { BASE } from "../art/metrics.ts";
import { bgr, WHITE } from "../layer.ts";
import { BURNER_COLOR, LIVEWIRE_COLOR, WAKE_COLOR } from "./palette.ts";
import type { Scene } from "./scene.ts";

/** Most particles one ember takes. */
export const EMBER_PARTICLES = 2;

/** The glow texture is too faint near its rim to be seen. */
const GLOW_SPREAD = 1.3;
/** Snare's trail and the loops it closes. */
export const SNARE_COLOR = bgr(0x59f0c8);
/** Neighbouring patches overlap and add up, more so the wider they are, so wider ones are fainter. */
const USUAL_WIDTH = 40;

interface Look {
  color: number;
  /** Opacity of one patch of burning ground of USUAL_WIDTH, about as wide as it hurts. */
  ground: number;
  /** Width and opacity of the bright thread down the middle. */
  thread: number;
  glow: number;
  threadColor: number;
  /** How far the thread jumps to the sides, in world units. */
  jitter: number;
  /** The thread keeps its width as it ages, to be seen and crossed. */
  steady?: boolean;
}

const PLAIN: Look = { color: WAKE_COLOR, ground: 0.23, thread: 5, glow: 0.45, threadColor: WAKE_COLOR, jitter: 0 };
const WIRE_CORE = bgr(0xb8f4ff);
/** A live cable: a wide faint bed with a crackling thread. */
const WIRE: Look = {
  color: LIVEWIRE_COLOR,
  ground: 0.14,
  thread: 3,
  glow: 0.6,
  threadColor: WIRE_CORE,
  jitter: 13,
};
/** A jet: short, hot, white in the middle. */
const JET: Look = { color: BURNER_COLOR, ground: 0.2, thread: 6, glow: 0.6, threadColor: WHITE, jitter: 0 };

/** A cord: little fire around it, and a thread that stays clear as long as it can close a loop. */
const CORD: Look = {
  color: SNARE_COLOR,
  ground: 0.12,
  thread: 4,
  glow: 0.65,
  threadColor: SNARE_COLOR,
  jitter: 0,
  steady: true,
};

const LOOKS: Partial<Record<EvolutionId, Look>> = { livewire: WIRE, snare: CORD, afterburner: JET };

function lookOf(world: World): Look {
  const form = world.weapons.find((w) => w.id === "wake")?.evolved;
  return (form && LOOKS[form]) || PLAIN;
}

/** A sideways offset that stays put for a moment, then jumps. Neighbouring stretches share their ends. */
export function kink(x: number, y: number, beat: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + beat * 37.719) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
}

/** Steps eight times a second. With flashing off it holds still. */
export const crackleBeat = (view: Scene["view"]): number => (view.flashEnabled ? Math.floor(view.clock * 8) : 0);

/** One stretch, `k` from 1 when fresh to 0 when burnt out. */
function drawStretch(
  scene: Scene,
  look: Look,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  width: number,
  k: number,
): void {
  if (!scene.view.visible(bx, by, width * 2)) return;
  const { line, glow } = scene.atlas;
  // Holds its brightness, then goes out over the last part of its life.
  const fade = Math.min(1, k * 2.5);
  // Discs, like the area that burns, so corners stay round. The glow fades out towards its edge.
  const size = (width * GLOW_SPREAD * (0.7 + 0.3 * fade)) / BASE.glow;
  scene.fx.push(glow, bx, by, size, size, 0, look.color, (look.ground * fade * USUAL_WIDTH) / width);
  if (!look.jitter) {
    scene.fx.segment(line, ax, ay, bx, by, look.thread * (look.steady ? 1 : k), look.threadColor, look.glow * fade);
    return;
  }
  // With flashing off the wire keeps its shape instead of crackling.
  const beat = crackleBeat(scene.view);
  const a = kink(ax, ay, beat) * look.jitter;
  const b = kink(bx, by, beat) * look.jitter;
  scene.fx.segment(line, ax + a, ay - a, bx + b, by - b, look.thread, look.threadColor, look.glow * fade);
}

/** The trail starts under the ship: the stretch still being laid is shorter than the ship is long. */
export function drawEmbers(scene: Scene, world: World): void {
  const look = lookOf(world);
  const { items, count } = world.embers;
  for (let i = 0; i < count; i++) {
    const m = items[i];
    drawStretch(scene, look, m.fromX, m.fromY, m.x, m.y, m.width, m.life / m.full);
  }
}
