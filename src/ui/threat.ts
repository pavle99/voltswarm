/** Stage and threat level as the screens word them. No DOM, so it can be tested in Node. */
import { canUseStage, openThreat, STAGE_IDS, STAGES, type Profile } from "../sim/meta/meta.ts";
import type { StageId } from "../sim/types.ts";

/** The level a new run would use: the pick, held to what is open on the picked stage. */
export const pickedThreat = (p: Profile): number => Math.min(p.threat, openThreat(p, p.stage));

export const runLabel = (stage: StageId, threat: number): string =>
  threat ? `${STAGES[stage].name} · Threat ${threat}` : STAGES[stage].name;

/** The level a stage can be played at, or 0 while it is locked. */
const usable = (p: Profile, stage: StageId): number => (canUseStage(p, stage) ? openThreat(p, stage) : 0);

/** The end screen's lines for the levels a run on `stage` has just opened, there and on the other stages. */
export function threatNews(before: Profile, after: Profile, stage: StageId): string[] {
  const raised = STAGE_IDS.filter((id) => usable(after, id) > usable(before, id));
  const others = raised.filter((id) => id !== stage);
  return [
    ...(raised.includes(stage) ? [`Threat ${usable(after, stage)} unlocked`] : []),
    // A win carries the same level to every other stage it raises.
    ...(others.length
      ? [`Threat ${usable(after, others[0])} opened on ${others.map((id) => STAGES[id].name).join(" and ")}`]
      : []),
  ];
}
