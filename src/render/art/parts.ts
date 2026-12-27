/** How enemies move on screen. Pure maths, nothing allocated per enemy. */
import type { EnemyKind, EnemyPhase } from "../../sim/types.ts";

/** With more enemies than this alive, only elites keep moving parts and nothing breaks into pieces. */
export const PART_LIMIT = 900;

/** Radians each spitter mandible swings open before its shot. */
const JAW_OPEN = 0.55;

export interface Pose {
  /** Multipliers on the body's scale, along and across its heading. */
  sx: number;
  sy: number;
  /** The moving part's rotation; for a spitter, how far each jaw is open. */
  partAngle: number;
  partScale: number;
}

/** 0 to 1 and back, `speed` radians a second. */
const beat = (time: number, speed: number, id: number): number => 0.5 + 0.5 * Math.sin(time * speed + id);

/** The rotor turns against the drum, and races while it holds a discharge. */
function dynamoPose(out: Pose, phase: EnemyPhase, t: number, time: number, id: number): void {
  const charged = phase === "vent";
  out.partAngle = -time * (charged ? 16 : 4) - id;
  if (charged) out.sx = out.sy = 1 + 0.12 * t;
}

/** Its electrode swells as the wire is strung and buzzes while it is live. */
function pylonPose(out: Pose, phase: EnemyPhase, t: number, time: number, id: number): void {
  const live = phase === "wire";
  out.sy = 1 + 0.06 * beat(time, 10, id);
  out.partAngle = time * (live ? 7 : 1.5) + id;
  if (live) out.partScale = 1.35 + 0.2 * beat(time, 22, id);
  else if (phase === "stringing") out.partScale = 1 + 0.35 * t;
}

/** Its fire flickers, and licks out of the mouth as it stokes. */
function stokerPose(out: Pose, phase: EnemyPhase, t: number, time: number, id: number): void {
  out.sx = 1 + 0.05 * beat(time, 4, id);
  out.partScale = phase === "stoke" ? 1 + 0.4 * t : 1 + 0.1 * beat(time, 13, id);
}

/** Its tail lashes from side to side in time with its sway. */
function writherPose(out: Pose, time: number, id: number): void {
  out.partAngle = 0.45 * Math.sin(time * 7 + id);
  out.sy = 1 + 0.08 * beat(time, 7, id);
}

/** Crouches wide before a hop and stretches into it. */
function skitterPose(out: Pose, phase: EnemyPhase, t: number, time: number, id: number): void {
  if (phase === "windup") out.sy = 1 + 0.3 * t;
  else if (phase === "lunge") out.sx = 1.4;
  else out.sy = 1 + 0.16 * beat(time, 17, id);
}

/** Its core throbs, and swells as it splits the floor. */
function burrowerPose(out: Pose, phase: EnemyPhase, t: number, time: number, id: number): void {
  out.partScale = phase === "windup" ? 1 + 0.35 * t : 1 + 0.12 * beat(time, 3, id);
  if (phase === "lunge") out.sx = 1.18;
}

/** Its spokes turn, and blur round while it bursts ahead. */
function rollerPose(out: Pose, phase: EnemyPhase, _t: number, time: number, id: number): void {
  out.partAngle = time * (phase === "roll" ? 17 : 5) + id;
  if (phase === "roll") out.sx = 1.12;
}

/** Squashes down to load, shoots out long and jars back. */
function pistonPose(out: Pose, phase: EnemyPhase, t: number): void {
  if (phase === "windup") out.sy = 1 + 0.35 * t;
  else if (phase === "lunge") out.sx = 1.5;
  else if (phase === "rebound") out.sy = 1 + 0.35 * (1 - t);
}

/** The vents on its back breathe. */
function anvilPose(out: Pose, _phase: EnemyPhase, _t: number, time: number, id: number): void {
  out.partScale = 1 + 0.08 * beat(time, 4, id);
}

type Poser = (out: Pose, phase: EnemyPhase, t: number, time: number, id: number) => void;

/** The kinds that belong to one stage. */
const STAGE_POSES: Partial<Record<EnemyKind, Poser>> = {
  dynamo: dynamoPose,
  pylon: pylonPose,
  stoker: stokerPose,
  writher: (out, _phase, _t, time, id) => writherPose(out, time, id),
  skitter: skitterPose,
  burrower: burrowerPose,
  roller: rollerPose,
  piston: pistonPose,
  anvil: anvilPose,
};

/**
 * Writes into `out`. `t` is how far through its phase the enemy is, `time` stands still during stasis.
 * Body multipliers never go below 1, so motion can't shrink an enemy inside its hitbox.
 */
export function enemyPose(out: Pose, kind: EnemyKind, phase: EnemyPhase, t: number, time: number, id: number): void {
  out.sx = 1;
  out.sy = 1;
  out.partAngle = 0;
  out.partScale = 1;
  switch (kind) {
    case "drifter":
      out.partAngle = -time * 3.2 - id;
      break;
    case "dart":
      // Draws itself out while winding up, longest in the lunge, and squats as it stops.
      if (phase === "windup") out.sx = 1 + 0.25 * t;
      else if (phase === "lunge") out.sx = 1.45;
      else if (phase === "recover") out.sy = 1 + 0.2 * (1 - t);
      else out.sx = 1 + 0.08 * beat(time, 9, id);
      break;
    case "bulwark":
      out.partAngle = -time * 1.5 - id;
      break;
    case "spitter":
      if (phase === "aim") out.partAngle = JAW_OPEN * t;
      else if (phase === "recover") out.partAngle = JAW_OPEN * (1 - t);
      break;
    case "cluster": {
      const wobble = beat(time, 6, id);
      out.sx = 1 + 0.14 * wobble;
      out.sy = 1 + 0.14 * (1 - wobble);
      break;
    }
    case "shard":
      out.sx = 1 + 0.25 * beat(time, 14, id);
      break;
    case "herald":
      out.partScale = 1 + 0.45 * beat(time, 5, id);
      break;
    case "blinker": {
      // The blades take turns reaching out. Its windup has its own shrink.
      if (phase === "blinkWindup") break;
      const reach = beat(time, 7, id);
      out.sx = 1 + 0.22 * reach;
      out.sy = 1 + 0.22 * (1 - reach);
      break;
    }
    case "burster": {
      // The fuse beats faster and faster.
      const swell = phase === "fuse" ? 0.14 * beat(t * t, 45, 0) : 0.12 * beat(time, 6, id);
      out.sx = out.sy = 1 + swell;
      break;
    }
    case "siphon":
      out.sx = out.sy = 1 + 0.07 * beat(time, 3, id);
      out.partAngle = time * (phase === "pull" ? 9 : 3) + id;
      break;
    default:
      STAGE_POSES[kind]?.(out, phase, t, time, id);
  }
}

/** The rectangles a texture is cut into when its owner breaks apart, as fractions of its size. */
export const PIECES: readonly (readonly [x: number, y: number, width: number, height: number])[] = [
  [0, 0, 0.5, 1],
  [0.5, 0, 0.5, 0.5],
  [0.5, 0.5, 0.5, 0.5],
];
