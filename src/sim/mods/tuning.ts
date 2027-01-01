/** The numbers behind the mods. Damage shares are of the hit that set them off. */
export const ECHO = { share: 0.12, delayTicks: 15 };
export const CINDERS = { radius: 42, share: 0.08, pulses: 4, everyTicks: 30, most: 24 };
export const OVERLOAD = { power: 1.45, rate: 0.85 };
export const REPULSOR = { push: 22, everyTicks: 21, within: 170 };
export const FRACTURE = { every: 6, radius: 65, share: 0.6 };
export const CHILL = { seconds: 0.35 };
export const SPLINTER = { every: 5, range: 170, share: 0.5 };
export const CULL = { below: 0.07, elite: 0.03 };
/**
 * `share` of max HP a second is the most all Leech mods repair together, and `seconds` of it can be saved up.
 * With health under `low.below` of the full amount both the repair and the cap are `low`'s.
 */
export const LEECH = { kills: 10, heal: 1, share: 0.005, seconds: 2, low: { below: 0.4, heal: 4, share: 0.02 } };
/** An elite hit within `seconds` of falling repairs `share` of max HP. */
export const SALVAGE = { seconds: 4, share: 0.1 };
export const OPENER = { above: 0.7, power: 1.35 };
/** Bursts and jumps that can wait for the end of one tick. */
export const MOST_STRIKES = 48;
