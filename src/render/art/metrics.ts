import type { PickupKind } from "../../sim/types.ts";

/** Radius in atlas pixels of the shape inside each texture: particle scale = world radius / BASE. */
export const BASE = {
  enemy: 32,
  boss: 128,
  player: 40,
  gem: 16,
  shot: 20,
  blade: 32,
  spark: 8,
  disc: 120,
  pickup: 36,
  pickupRing: 52,
  glow: 60,
  arrow: 24,
} as const;

/** 0xRRGGBB, used for the badge and every effect belonging to that pickup. */
export const PICKUP_COLORS: Record<PickupKind, number> = {
  heal: 0xf4fff8,
  magnet: 0x3d7bff,
  surge: 0xffd21f,
  bomb: 0xff7a1a,
  stasis: 0xa8f0ff,
};

/** Thickness in atlas pixels of the bright core of the `line` texture, and its drawn length. */
export const LINE_CORE = 6;
export const LINE_LENGTH = 64;
export const SOLID_SIZE = 16;
/** Atlas pixels between the centres of neighbouring digits. */
export const DIGIT_ADVANCE = 24;
