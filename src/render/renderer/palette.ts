/** Colours and angles shared by the renderer's modules. */
import type { PickupKind, StageId } from "../../sim/types.ts";
import { PICKUP_COLORS } from "../art/metrics.ts";
import { bgr } from "../layer.ts";

export const TAU = Math.PI * 2;

export const KILL_COLORS = {
  drifter: bgr(0xff7a45),
  dart: bgr(0xffca3a),
  bulwark: bgr(0xff3d68),
  boss: bgr(0xff2d5e),
  spitter: bgr(0xe45cff),
  cluster: bgr(0x35f0c8),
  shard: bgr(0x35f0c8),
  herald: bgr(0xe9f2ff),
  blinker: bgr(0x8f7bff),
  burster: bgr(0xff4fa0),
  siphon: bgr(0x4d7dff),
  dynamo: bgr(0x9fb4d8),
  pylon: bgr(0xb07bff),
  stoker: bgr(0xff4fd8),
  reaver: bgr(0xf2f6ff),
  writher: bgr(0xb45cff),
  skitter: bgr(0xecd4ff),
  burrower: bgr(0x22d9b4),
  roller: bgr(0xff8a3d),
  piston: bgr(0xff4438),
  anvil: bgr(0xe9d5ae),
};

export type KillKind = keyof typeof KILL_COLORS;

export const RIFT_COLOR = bgr(0x2affc8);
/** Whatever is live on the Foundry's floor. */
export const FOUNDRY_COLOR = bgr(0xb58cff);
export const HURT_COLOR = bgr(0xff4a4a);
export const BAR_BACK = bgr(0x05070f);
export const ELITE_COLOR = bgr(0xffd86b);
/** One per elite type, as 0xRRGGBB: the announcement uses them too. Gold stays "drops a cache". */
export const AFFIX_HEX = {
  shielded: 0x5ab8ff,
  splitting: 0x7dff5a,
  volatile: 0xff6a1f,
  warding: 0xf0f4ff,
  hunter: 0xff2f6a,
  pulling: 0xb070ff,
};
export const PLAYER_COLOR = bgr(0x6af0ff);
export const WARN_COLOR = bgr(0xff3355);
/** The wave when a stage's boss drops below half health. */
export const ENRAGED_COLORS: Record<StageId, number> = {
  grid: WARN_COLOR,
  rift: RIFT_COLOR,
  foundry: FOUNDRY_COLOR,
};
export const WARN_HOT = bgr(0xffb13d);
/** The mini-boss and its warnings, per stage. */
export const REAVER_COLORS: Record<StageId, number> = {
  grid: bgr(0xc6ff3d),
  rift: RIFT_COLOR,
  foundry: FOUNDRY_COLOR,
};
export const MYTHIC_COLOR = bgr(0xff4d5e);
export const SHIELD_COLOR = bgr(0x9fdcff);
export const SLAM_COLOR = bgr(0xffb13d);
/** Mirage's decoys and its trait. */
export const DECOY_COLOR = bgr(0x6dffc4);
export const UNDERTOW_BACK = bgr(0xffd35c);
export const SURGE_COLOR = bgr(PICKUP_COLORS.surge);
export const ICE_COLOR = bgr(PICKUP_COLORS.stasis);
export const NOVA_COLOR = bgr(0x8fd8ff);
export const RAIL_COLOR = bgr(0x7dffea);
export const WAKE_COLOR = bgr(0x38b0ff);
export const LIVEWIRE_COLOR = bgr(0x2fd8ff);
export const BURNER_COLOR = bgr(0x5fd4ff);
export const PICKUP_BGR: Record<PickupKind, number> = {
  heal: bgr(PICKUP_COLORS.heal),
  magnet: bgr(PICKUP_COLORS.magnet),
  surge: SURGE_COLOR,
  bomb: bgr(PICKUP_COLORS.bomb),
  stasis: ICE_COLOR,
};
