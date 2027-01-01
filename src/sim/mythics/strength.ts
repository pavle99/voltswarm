import { ruleNow } from "../meta/threat.ts";
import { hpScale } from "../scaling.ts";
import type { World } from "../types.ts";

/** Grows with the enemies' health, so a Mythic's own damage is worth as much at 8:00 as at 3:00. */
export const strength = (world: World): number => hpScale(world.time, world.rules.bossAt) * ruleNow(world, "enemyHp");
