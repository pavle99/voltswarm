/** Colours and angles shared by the renderer's modules. */
import type { PickupKind } from "../../sim/types.ts";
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
};

export type KillKind = keyof typeof KILL_COLORS;

export const RIFT_COLOR = bgr(0x2affc8);
export const HURT_COLOR = bgr(0xff4a4a);
export const BAR_BACK = bgr(0x05070f);
export const ELITE_COLOR = bgr(0xffd86b);
export const PLAYER_COLOR = bgr(0x6af0ff);
export const WARN_COLOR = bgr(0xff3355);
export const WARN_HOT = bgr(0xffb13d);
export const MYTHIC_COLOR = bgr(0xff4d5e);
export const SHIELD_COLOR = bgr(0x9fdcff);
export const SLAM_COLOR = bgr(0xffb13d);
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
