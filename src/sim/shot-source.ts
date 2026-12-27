/**
 * Who fired each shot in the air, for the hurt event's label. Kept beside the world rather than on
 * the shot, so saves keep their shape: after a reload the shots already flying are just "shot".
 */
import type { Shot } from "./types.ts";

const sources = new WeakMap<Shot, string>();

/** Call for every shot sent out: pooled shots are reused. */
export function tagShot(shot: Shot, source: string): void {
  sources.set(shot, source);
}

export const shotSource = (shot: Shot): string => sources.get(shot) ?? "shot";
