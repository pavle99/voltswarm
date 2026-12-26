/** Stage and threat level as the screens word them. No DOM, so it can be tested in Node. */
import { STAGES, type Profile } from "../sim/meta/meta.ts";
import type { StageId } from "../sim/types.ts";

/** The level a new run would use: the pick, held to what is open on the picked stage. */
export const pickedThreat = (p: Profile): number => Math.min(p.threat, p.threats[p.stage]);

export const runLabel = (stage: StageId, threat: number): string =>
  threat ? `${STAGES[stage].name} · Threat ${threat}` : STAGES[stage].name;

/** The level a run has just opened on its stage, or 0. */
export function openedThreat(before: Profile["threats"], after: Profile["threats"], stage: StageId): number {
  return after[stage] > before[stage] ? after[stage] : 0;
}
